import { evaluateShowIf, MOCK_SCHEMA } from "@/lib/mockSchema";
import type { CanvasQualityResult } from "@/lib/canvasQuality";
import type { OfflineAuditEnvelope, TradeType } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface LivePhotoEntry {
  id: string;
  filename: string;
  previewUrl: string;
  quality: CanvasQualityResult;
  status: "analyzing" | "done" | "error";
  envelope: OfflineAuditEnvelope | null;
  source: "live" | "mock_fallback";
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

  const values: Record<string, { value: string | null; status: "filled" | "missing" | "conflict" | "needs_human" | "analyzing"; note?: string; thumb?: string }> = {};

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
  if (allHazards.has("ASBESTOS_SUSPICION") || combinedText.includes("eternit")) {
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
  values.customer_signature = params.onSiteSigned
    ? { value: "Signed on tablet", status: "filled", note: "Human verified" }
    : { value: null, status: "needs_human", note: "Human only · AI never auto-signs" };

  const rawValues: Record<string, unknown> = {};
  Object.entries(values).forEach(([k, v]) => {
    rawValues[k] = v.value;
  });

  const sections: Array<{
    blockTitle: string;
    items: Array<{
      id: string;
      label: string;
      type: string;
      value: string | null;
      status: "filled" | "missing" | "conflict" | "needs_human" | "analyzing";
      note?: string;
      thumb?: string;
    }>;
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
        const state = values[spec.id] ?? {
          value: null,
          status: spec.type === "Signature" ? ("needs_human" as const) : ("missing" as const),
        };
        if (state.status === "filled") filled++;
        blockItems.push({
          id: spec.id,
          label: spec.label,
          type: spec.type,
          value: state.value,
          status: state.status,
          note: state.note,
          thumb: state.thumb,
        });
      }
    }
    if (blockItems.length > 0) {
      sections.push({ blockTitle: block.title, items: blockItems });
    }
  }

  return { sections, summary: { filled, total } };
}

export function LiveChecklistPanel({
  sections,
  summary,
  pendingCount,
  onSelectPhotoSlot,
}: {
  sections: ReturnType<typeof computeLiveChecklistValues>["sections"];
  summary: LiveChecklistSummary;
  pendingCount: number;
  onSelectPhotoSlot: (slotId: string) => void;
}) {
  return (
    <section aria-label="Live checklist" className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
        <div>
          <p className="fp-label text-ink">Live Reonic checklist</p>
          <p className="mt-1 text-sm text-ink-muted">
            Updates automatically as photos finish analyzing.
          </p>
        </div>
        <p className="font-mono text-sm tabular-nums text-ink">
          {summary.filled}/{summary.total} filled
          {pendingCount > 0 && <span className="ml-2 text-ink-muted">· {pendingCount} analyzing…</span>}
        </p>
      </div>

      {sections.map((section) => (
        <div key={section.blockTitle} className="space-y-2">
          <p className="fp-micro text-ink-muted">{section.blockTitle}</p>
          <ul className="divide-y divide-border-subtle border-y border-border-subtle">
            {section.items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  {item.thumb ? (
                    <img src={item.thumb} alt={item.label} className="h-9 w-9 shrink-0 object-cover" />
                  ) : (
                    <span
                      aria-hidden="true"
                      className={cn(
                        "w-4 shrink-0 text-center text-sm",
                        item.status === "filled"
                          ? "text-status-filled"
                          : item.status === "conflict"
                            ? "text-status-conflict"
                            : "text-ink-muted"
                      )}
                    >
                      {item.status === "filled" ? "■" : item.status === "analyzing" ? "◐" : "□"}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{item.label}</p>
                    <p className="truncate text-xs text-ink-muted">
                      {item.value ? `${item.value}${item.note ? ` · ${item.note}` : ""}` : item.note ?? "Open"}
                    </p>
                  </div>
                </div>

                {item.type === "Image" && item.status !== "filled" ? (
                  <button
                    type="button"
                    onClick={() => onSelectPhotoSlot(item.id)}
                    className="fp-label min-h-[36px] shrink-0 bg-surface-muted px-2.5 text-ink hover:bg-border-subtle"
                  >
                    Capture →
                  </button>
                ) : (
                  <span
                    className={cn(
                      "fp-micro shrink-0",
                      item.status === "filled"
                        ? "text-status-filled"
                        : item.status === "conflict"
                          ? "text-status-conflict"
                          : "text-ink-muted"
                    )}
                  >
                    {item.status === "filled"
                      ? "Filled"
                      : item.status === "analyzing"
                        ? "Analyzing…"
                        : item.status === "conflict"
                          ? "Conflict"
                          : item.status === "needs_human"
                            ? "Human"
                            : "Open"}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
