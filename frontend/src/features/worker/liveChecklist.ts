import { evaluateShowIf, MOCK_SCHEMA } from "@/lib/mockSchema";
import type { CanvasQualityResult } from "@/lib/canvasQuality";
import type { OfflineAuditEnvelope, TradeType } from "@/lib/types";

export interface LivePhotoEntry {
  id: string;
  filename: string;
  previewUrl: string;
  quality: CanvasQualityResult;
  status: "analyzing" | "done" | "error";
  envelope: OfflineAuditEnvelope | null;
  source: "live" | "mock_fallback";
}

export type ChecklistAnswer = string | string[];

export type LiveItemStatus = "filled" | "missing" | "conflict" | "needs_human" | "analyzing";

export interface LiveChecklistItem {
  id: string;
  label: string;
  type: string;
  description: string | null;
  options: string[];
  required: boolean;
  value: string | null;
  status: LiveItemStatus;
  note?: string;
  thumb?: string;
  /** True when the consultant set the value. False when it came from a photo or note. */
  fromAnswer: boolean;
}

export interface LiveChecklistSummary {
  filled: number;
  total: number;
}

export function computeLiveChecklistValues(params: {
  trades: TradeType[];
  capturedSlots: string[];
  entries: LivePhotoEntry[];
  overriddenSlotByEntry: Record<string, string>;
  keptAnywayIds: string[];
  resolvedConflicts: string[];
  fieldNote: string;
  transcriptText: string;
  onSiteSigned: boolean;
  /** Answers the consultant typed or picked in the form. They win over photo suggestions. */
  answers?: Record<string, ChecklistAnswer>;
}) {
  const combinedText = `${params.fieldNote} ${params.transcriptText}`.toLowerCase();
  const entryBySlot = new Map<string, LivePhotoEntry>();
  const allHazards = new Set<string>();
  let hasActiveTankConflict = false;
  let hasResolvedTankConflict = false;

  for (const e of params.entries) {
    const slot = params.overriddenSlotByEntry[e.id] ?? e.envelope?.audit.assigned_slot ?? null;
    if (
      slot &&
      slot !== "unknown" &&
      !entryBySlot.has(slot) &&
      (e.status === "analyzing" ||
        e.envelope?.audit.photo_action === "ACCEPT" ||
        params.keptAnywayIds.includes(e.id) ||
        Boolean(params.overriddenSlotByEntry[e.id]))
    ) {
      entryBySlot.set(slot, e);
    }
    e.envelope?.audit.hazards.forEach((h) => allHazards.add(h.code));
    if (e.envelope?.audit.source_conflict.has_conflict) {
      if (params.resolvedConflicts.includes(e.id)) hasResolvedTankConflict = true;
      else hasActiveTankConflict = true;
    }
  }

  const values: Record<
    string,
    {
      value: string | null;
      status: LiveItemStatus;
      note?: string;
      thumb?: string;
      source?: "photo" | "answer";
    }
  > = {};

  const formatPhotoProof = (entry: LivePhotoEntry | undefined): { value: string; note?: string } => {
    if (!entry) return { value: "Captured on site" };
    if (entry.status === "analyzing") {
      return { value: "Analyzing photo…" };
    }
    const keptWarning = params.keptAnywayIds.includes(entry.id);
    if (entry.envelope?.vision_mode === "clip" && typeof entry.envelope.vision_confidence === "number") {
      return {
        value: `Photo matches this item (${Math.round(entry.envelope.vision_confidence * 100)}% sure)`,
        note: keptWarning ? "Kept, but the photo may be unclear" : undefined,
      };
    }
    if (entry.envelope?.vision_mode === "clip") {
      return {
        value: "Photo matches this item",
        note: keptWarning ? "Kept, but the photo may be unclear" : undefined,
      };
    }
    return {
      value: "Captured photo",
      note: keptWarning ? "Kept w/ QA warning" : "On-device QA",
    };
  };

  for (const slot of params.capturedSlots) {
    const entry = entryBySlot.get(slot);
    const proof = formatPhotoProof(entry);
    values[slot] = {
      value: proof.value,
      status: entry?.status === "analyzing" ? "analyzing" : "filled",
      note: proof.note,
      thumb: entry?.previewUrl,
    };
  }
  for (const [slot, entry] of entryBySlot.entries()) {
    if (!values[slot]) {
      const proof = formatPhotoProof(entry);
      values[slot] = {
        value: proof.value,
        status: entry.status === "analyzing" ? "analyzing" : "filled",
        note: proof.note,
        thumb: entry.previewUrl,
      };
    }
  }

  if (allHazards.has("METER_CABINET_REPLACEMENT") || combinedText.includes("diazed") || combinedText.includes("kein sls")) {
    values.meter_cabinet_replacement_needed = { value: "Yes", status: "filled", note: "VDE-AR-N-4100" };
  }
  if (allHazards.has("ASBESTOS_SUSPICION") || combinedText.includes("eternit") || combinedText.includes("wellplatten")) {
    values.roof_tile_type = { value: "Corrugated fibre cement", status: "filled", note: "TRGS-519" };
  }
  const yearMatch = combinedText.match(/\b(19[5-9]\d|20[0-2]\d)\b/);
  if (yearMatch) {
    values.roof_build_year = { value: yearMatch[1], status: "filled", note: "From note/photo" };
  }
  if (hasActiveTankConflict) {
    values.hot_water_supply = { value: "Hot water tank vs Durchlauferhitzer", status: "conflict", note: "Conflict flagged" };
  } else if (hasResolvedTankConflict || combinedText.includes("160l") || combinedText.includes("tank")) {
    values.hot_water_supply = { value: "Hot water tank", status: "filled", note: "Photo verified" };
  }
  if (allHazards.has("HEAT_PUMP_CLEARANCE_OR_TANK") || combinedText.includes("<5")) {
    values.distance_to_neighbors = { value: "<5 m", status: "filled", note: "TA-LAERM" };
  }
  for (const [id, answer] of Object.entries(params.answers ?? {})) {
    const text = Array.isArray(answer) ? answer.join(", ") : answer.trim();
    if (text) values[id] = { value: text, status: "filled", source: "answer" };
  }
  values.customer_signature = params.onSiteSigned
    ? { value: "Signed on tablet", status: "filled", note: "Human verified" }
    : { value: null, status: "needs_human", note: "Human only · AI never auto-signs" };

  const rawValues: Record<string, unknown> = {};
  Object.entries(values).forEach(([k, v]) => {
    rawValues[k] = v.value;
  });

  const sections: Array<{
    blockTitle: string;
    items: LiveChecklistItem[];
  }> = [];

  let filled = 0;
  let total = 0;

  for (const block of MOCK_SCHEMA.blocks) {
    if (!evaluateShowIf(block.show_if, params.trades, rawValues)) continue;
    const blockItems: typeof sections[number]["items"] = [];
    for (const seg of block.segments) {
      if (!evaluateShowIf(seg.show_if, params.trades, rawValues)) continue;
      for (const spec of seg.items) {
        if (spec.type === "Title" || spec.type === "Description") continue;
        if (!evaluateShowIf(spec.show_if, params.trades, rawValues)) continue;
        total++;
        const state: (typeof values)[string] = values[spec.id] ?? {
          value: null,
          status: spec.type === "Signature" ? ("needs_human" as const) : ("missing" as const),
        };
        if (state.status === "filled") filled++;
        blockItems.push({
          id: spec.id,
          label: spec.label,
          type: spec.type,
          description: spec.description ?? null,
          options: spec.options,
          required: spec.required,
          value: state.value,
          status: state.status,
          note: state.note,
          thumb: state.thumb,
          fromAnswer: state.source === "answer",
        });
      }
    }
    if (blockItems.length > 0) {
      sections.push({ blockTitle: block.title, items: blockItems });
    }
  }

  return { sections, summary: { filled, total } };
}
