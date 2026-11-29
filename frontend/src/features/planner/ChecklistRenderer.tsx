import { useState } from "react";
import { Lock, Upload } from "lucide-react";
import { resolveImageUrl } from "@/lib/api";
import { evaluateShowIf } from "@/lib/mockSchema";
import { getTradeMeta } from "@/lib/tradeHazardMeta";
import type {
  ChecklistBlock,
  ChecklistItem,
  ChecklistSchema,
  ChecklistSegment,
  FilledChecklistItem,
  ItemPatchRequest,
  VisitAuditResult,
} from "@/lib/types";
import { StatusMark } from "./StatusMark";

/* ─────────────────────────────────────────────────────────
 * Visible checklist model (schema + show_if + visit answers)
 * Shared by the checklist and the section index in PlannerView.
 * ───────────────────────────────────────────────────────── */

export interface VisibleSegment {
  segment: ChecklistSegment;
  items: Array<{ spec: ChecklistItem; filled: FilledChecklistItem | null }>;
}

export interface VisibleBlock {
  block: ChecklistBlock;
  segments: VisibleSegment[];
  answered: number;
  total: number;
  open: number;
}

const isInput = (spec: ChecklistItem) => spec.type !== "Title" && spec.type !== "Description";

export function fallbackItem(
  spec: ChecklistItem,
  blockId: string,
  segmentId: string
): FilledChecklistItem {
  return {
    item_id: spec.id,
    label: spec.label,
    type: spec.type,
    block_id: blockId,
    segment_id: segmentId,
    value: null,
    status: spec.type === "Signature" ? "needs_human" : "missing",
    evidence: [],
    human_locked: false,
  };
}

export function getVisibleBlocks(schema: ChecklistSchema, visit: VisitAuditResult): VisibleBlock[] {
  const valueMap: Record<string, unknown> = {};
  Object.values(visit.items).forEach((it) => {
    valueMap[it.item_id] = it.value;
  });
  const show = (cond: Parameters<typeof evaluateShowIf>[0]) =>
    evaluateShowIf(cond, visit.trades_in_scope, valueMap);

  return schema.blocks.filter((b) => show(b.show_if)).map((block) => {
    let answered = 0;
    let total = 0;
    const segments = block.segments
      .filter((seg) => show(seg.show_if))
      .map((segment) => ({
        segment,
        items: segment.items
          .filter((spec) => show(spec.show_if))
          .map((spec) => {
            if (!isInput(spec)) return { spec, filled: null };
            const filled = visit.items[spec.id] ?? fallbackItem(spec, block.id, segment.id);
            total += 1;
            if (filled.status === "filled") answered += 1;
            return { spec, filled };
          }),
      }));
    return { block, segments, answered, total, open: total - answered };
  });
}

/* ─────────────────────────────────────────────────────────
 * Controls
 * ───────────────────────────────────────────────────────── */

const OPTION_BASE =
  "min-h-[32px] border px-2.5 py-1 text-xs transition-colors duration-150 disabled:opacity-50";
const OPTION_ON = "border-ink bg-ink text-surface";
const OPTION_OFF = "border-border-subtle bg-surface text-ink hover:border-ink-muted";

function FreetextField({
  item,
  disabled,
  onSave,
}: {
  item: FilledChecklistItem;
  disabled: boolean;
  onSave: (val: string) => void;
}) {
  const initial = typeof item.value === "string" ? item.value : "";
  const [draft, setDraft] = useState(initial);
  const dirty = draft !== initial;
  return (
    <div className="flex gap-2">
      <input
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="Enter value"
        className="min-h-[32px] flex-1 border border-border-subtle bg-surface px-2.5 py-1 text-base text-ink placeholder:text-ink-muted/70 focus:border-ink-muted focus:outline-none sm:text-xs"
      />
      {dirty && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => onSave(draft)}
          className={`${OPTION_BASE} ${OPTION_ON} font-medium`}
        >
          Save
        </button>
      )}
    </div>
  );
}

interface ChecklistRendererProps {
  blocks: VisibleBlock[];
  isRealReonic: boolean;
  openOnly: boolean;
  selectedItemId: string | null;
  busyItemId: string | null;
  onSelect: (itemId: string) => void;
  onPatch: (itemId: string, patch: ItemPatchRequest) => Promise<void>;
  onUploadForSlot: (slotId: string) => void;
}

export function ChecklistRenderer({
  blocks,
  isRealReonic,
  openOnly,
  selectedItemId,
  busyItemId,
  onSelect,
  onPatch,
  onUploadForSlot,
}: ChecklistRendererProps) {
  const renderControl = (spec: ChecklistItem, filled: FilledChecklistItem) => {
    const busy = busyItemId === spec.id;

    if (spec.type === "Radio") {
      return (
        <div className="flex flex-wrap gap-1.5">
          {spec.options.map((opt) => (
            <button
              key={opt}
              type="button"
              disabled={busy}
              onClick={() => void onPatch(spec.id, { value: opt, status: "filled", lock_human: true })}
              className={`${OPTION_BASE} ${filled.value === opt ? OPTION_ON : OPTION_OFF}`}
            >
              {opt}
            </button>
          ))}
        </div>
      );
    }

    if (spec.type === "Checkbox") {
      const current = Array.isArray(filled.value)
        ? filled.value.map(String)
        : typeof filled.value === "string" && filled.value
        ? [filled.value]
        : [];
      return (
        <div className="flex flex-wrap gap-1.5">
          {spec.options.map((opt) => {
            const checked = current.includes(opt);
            const next = checked ? current.filter((v) => v !== opt) : [...current, opt];
            return (
              <button
                key={opt}
                type="button"
                disabled={busy}
                aria-pressed={checked}
                onClick={() =>
                  void onPatch(spec.id, {
                    value: next,
                    status: next.length ? "filled" : "missing",
                    lock_human: true,
                  })
                }
                className={`${OPTION_BASE} ${checked ? OPTION_ON : OPTION_OFF}`}
              >
                {checked ? "✓ " : ""}
                {opt}
              </button>
            );
          })}
        </div>
      );
    }

    if (spec.type === "Freetext") {
      return (
        <FreetextField
          key={`${spec.id}-${String(filled.value ?? "")}`}
          item={filled}
          disabled={busy}
          onSave={(val) =>
            void onPatch(spec.id, {
              value: val,
              status: val.trim() ? "filled" : "missing",
              lock_human: true,
            })
          }
        />
      );
    }

    if (spec.type === "Image") {
      const photoFile =
        typeof filled.value === "string" && filled.value
          ? filled.value
          : filled.evidence.find((e) => e.type === "photo" && e.file)?.file ?? null;
      return (
        <div className="flex items-center justify-between gap-3">
          {photoFile ? (
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                src={resolveImageUrl(photoFile, isRealReonic)}
                alt={spec.label}
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
                className="h-10 w-12 shrink-0 bg-surface-muted object-cover"
              />
              <span className="truncate font-mono text-[11px] text-ink-muted">{photoFile}</span>
            </div>
          ) : (
            <span className="text-xs text-ink-muted">No photo yet</span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUploadForSlot(spec.id);
            }}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-ink-muted underline-offset-4 hover:text-ink hover:underline"
          >
            <Upload className="h-3 w-3" aria-hidden="true" />
            <span>Upload Photo</span>
          </button>
        </div>
      );
    }

    if (spec.type === "Signature") {
      const sigObj =
        filled.value && typeof filled.value === "object"
          ? (filled.value as { signature_name?: string; signed_at?: string })
          : null;
      return (
        <p className="text-xs text-ink-muted">
          {filled.status === "filled" && sigObj?.signature_name
            ? `Signed by ${sigObj.signature_name}${sigObj.signed_at ? ` (${sigObj.signed_at})` : ""}`
            : "Only the customer can sign. The AI never signs. Send the customer link to get a signature."}
        </p>
      );
    }

    return null;
  };

  const shown = blocks
    .map((vb) => ({
      ...vb,
      segments: vb.segments
        .map((vs) => ({
          ...vs,
          items: openOnly
            ? vs.items.filter((it) => it.filled && it.filled.status !== "filled")
            : vs.items,
        }))
        .filter((vs) => vs.items.some((it) => it.filled)),
    }))
    .filter((vb) => vb.segments.length > 0);

  if (shown.length === 0) {
    return (
      <p className="border-t border-border-subtle py-8 text-sm text-ink-muted">
        Every checklist item has an answer.
      </p>
    );
  }

  return (
    <div className="space-y-10">
      {shown.map(({ block, segments, answered, total }) => (
        <section key={block.id} id={`block-${block.id}`} className="scroll-mt-24">
          <header className="flex items-baseline justify-between gap-3 border-b border-border-subtle pb-2">
            <h3 className="text-base font-semibold tracking-[-0.01em] text-ink">{block.title}</h3>
            <span className="fp-micro shrink-0 tabular-nums text-ink-muted">
              {block.trade && (
                <span title={`${block.trade}: ${getTradeMeta(block.trade).description}`}>
                  {getTradeMeta(block.trade).label} ·{" "}
                </span>
              )}
              {answered}/{total} answered
            </span>
          </header>

          {segments.map(({ segment, items }) => (
            <div key={segment.id} className="mt-5">
              <div className="fp-micro pb-1 text-ink-muted">{segment.title}</div>
              <ul className="divide-y divide-border-subtle">
                {items.map(({ spec, filled }) => {
                  if (!filled) {
                    if (spec.type === "Title") {
                      return (
                        <li key={spec.id} className="pb-1 pt-4 text-sm font-semibold text-ink">
                          {spec.label}
                        </li>
                      );
                    }
                    return (
                      <li key={spec.id} className="max-w-prose py-3 text-xs leading-relaxed text-ink-muted">
                        {spec.description || spec.label}
                      </li>
                    );
                  }

                  const selected = selectedItemId === spec.id;
                  return (
                    <li
                      key={spec.id}
                      data-item-id={spec.id}
                      onClick={() => onSelect(spec.id)}
                      className={`-mx-3 cursor-pointer space-y-2 border-l-2 px-3 py-3 transition-colors duration-150 ${
                        selected
                          ? "border-l-accent bg-surface-muted/60"
                          : "border-l-transparent hover:bg-surface-muted/40"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span className="flex min-w-0 items-center gap-1.5 text-sm text-ink">
                          <span className="min-w-0">{spec.label}</span>
                          {filled.human_locked && (
                            <Lock
                              className="h-3 w-3 shrink-0 text-ink-muted"
                              aria-label="Set by a person"
                            />
                          )}
                        </span>
                        <StatusMark status={filled.status} />
                      </div>
                      {renderControl(spec, filled)}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
