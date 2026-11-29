import { useState } from "react";
import { Lock, Upload } from "lucide-react";
import { StatusBadge, type StatusBadgeStatus } from "@/design-system";
import { resolveImageUrl } from "@/lib/api";
import { evaluateShowIf } from "@/lib/mockSchema";
import { getTradeMeta } from "@/lib/tradeHazardMeta";
import type {
  ChecklistItem,
  ChecklistSchema,
  FilledChecklistItem,
  ItemPatchRequest,
  ItemStatus,
  VisitAuditResult,
} from "@/lib/types";

interface ChecklistRendererProps {
  schema: ChecklistSchema;
  visit: VisitAuditResult;
  selectedItemId: string | null;
  busyItemId: string | null;
  onSelect: (itemId: string) => void;
  onPatch: (itemId: string, patch: ItemPatchRequest) => Promise<void>;
  onUploadForSlot: (slotId: string) => void;
}

const toBadge = (s: ItemStatus): StatusBadgeStatus =>
  s === "untouched" ? "offline" : s;

function FreetextField({
  item,
  disabled,
  onSave,
}: {
  item: FilledChecklistItem;
  disabled: boolean;
  onSave: (val: string) => void;
}) {
  const [draft, setDraft] = useState(typeof item.value === "string" ? item.value : "");
  return (
    <div className="flex gap-2">
      <input
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="Enter value..."
        className="flex-1 rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => onSave(draft)}
        className="rounded-md border border-border bg-surface-elevated px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
      >
        Save
      </button>
    </div>
  );
}

export function ChecklistRenderer({
  schema,
  visit,
  selectedItemId,
  busyItemId,
  onSelect,
  onPatch,
  onUploadForSlot,
}: ChecklistRendererProps) {
  const isRealReonic = visit.visit_id.startsWith("reonic_");
  const valueMap: Record<string, unknown> = {};
  Object.values(visit.items).forEach((it) => {
    valueMap[it.item_id] = it.value;
  });

  const renderControl = (spec: ChecklistItem, filled: FilledChecklistItem) => {
    const busy = busyItemId === spec.id;

    if (spec.type === "Radio") {
      return (
        <div className="flex flex-wrap gap-1.5">
          {spec.options.map((opt) => {
            const active = filled.value === opt;
            return (
              <button
                key={opt}
                type="button"
                disabled={busy}
                onClick={() => void onPatch(spec.id, { value: opt, status: "filled", lock_human: true })}
                className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                  active
                    ? "border-accent bg-accent text-accent-foreground"
                    : "border-border bg-surface text-ink hover:bg-surface-muted"
                }`}
              >
                {opt}
              </button>
            );
          })}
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
                onClick={() =>
                  void onPatch(spec.id, {
                    value: next,
                    status: next.length ? "filled" : "missing",
                    lock_human: true,
                  })
                }
                className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                  checked
                    ? "border-accent bg-accent text-accent-foreground"
                    : "border-border bg-surface text-ink hover:bg-surface-muted"
                }`}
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          {photoFile ? (
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={resolveImageUrl(photoFile, isRealReonic)}
                alt={spec.label}
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
                className="h-10 w-12 rounded border border-border object-cover bg-surface-muted"
              />
              <span className="truncate font-mono text-xs text-ink">{photoFile}</span>
            </div>
          ) : (
            <span className="text-xs text-ink-muted">No photo linked yet</span>
          )}
          <button
            type="button"
            onClick={() => onUploadForSlot(spec.id)}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface-muted"
          >
            <Upload className="h-3 w-3" />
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

  return (
    <div className="space-y-4">
      {schema.blocks
        .filter((b) => evaluateShowIf(b.show_if, visit.trades_in_scope, valueMap))
        .map((block) => (
          <section
            key={block.id}
            className="rounded-fp-lg border border-border bg-surface-elevated p-4 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-border pb-2">
              <h3 className="text-sm font-semibold text-ink">{block.title}</h3>
              {block.trade && (
                <span
                  title={`${block.trade}: ${getTradeMeta(block.trade).description}`}
                  className="rounded bg-surface-muted px-2 py-0.5 font-mono text-[11px] text-ink-muted"
                >
                  {getTradeMeta(block.trade).label}
                </span>
              )}
            </div>

            {block.segments
              .filter((seg) => evaluateShowIf(seg.show_if, visit.trades_in_scope, valueMap))
              .map((seg) => (
                <div key={seg.id} className="space-y-2.5">
                  <div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    {seg.title}
                  </div>
                  {seg.items
                    .filter((spec) => evaluateShowIf(spec.show_if, visit.trades_in_scope, valueMap))
                    .map((spec) => {
                      if (spec.type === "Title") {
                        return (
                          <h4 key={spec.id} className="pt-1 text-sm font-semibold text-ink">
                            {spec.label}
                          </h4>
                        );
                      }
                      if (spec.type === "Description") {
                        return (
                          <p
                            key={spec.id}
                            className="rounded-fp border border-border bg-surface p-2.5 text-xs text-ink-muted"
                          >
                            {spec.description || spec.label}
                          </p>
                        );
                      }

                      const filled: FilledChecklistItem = visit.items[spec.id] ?? {
                        item_id: spec.id,
                        label: spec.label,
                        type: spec.type,
                        block_id: block.id,
                        segment_id: seg.id,
                        value: null,
                        status: spec.type === "Signature" ? "needs_human" : "missing",
                        evidence: [],
                        human_locked: false,
                      };

                      const selected = selectedItemId === spec.id;
                      return (
                        <div
                          key={spec.id}
                          onClick={() => onSelect(spec.id)}
                          className={`cursor-pointer rounded-fp border p-3 space-y-2 transition-colors ${
                            selected
                              ? "border-accent bg-surface-muted/60"
                              : "border-border bg-surface hover:bg-surface-muted/30"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-ink">{spec.label}</span>
                              <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                                {spec.type}
                              </span>
                              {filled.human_locked && (
                                <Lock className="h-3 w-3 text-status-human" aria-label="Human locked" />
                              )}
                            </div>
                            <StatusBadge status={toBadge(filled.status)} />
                          </div>
                          {renderControl(spec, filled)}
                        </div>
                      );
                    })}
                </div>
              ))}
          </section>
        ))}
    </div>
  );
}
