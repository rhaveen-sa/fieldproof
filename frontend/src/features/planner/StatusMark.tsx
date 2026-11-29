import type { ItemStatus } from "@/lib/types";

/**
 * Quiet status for dense lists: coloured glyph + muted mono label.
 * Keeps DESIGN.md §2 (glyph + text, never colour alone) without a boxed chip on every row.
 */
const MARK: Record<ItemStatus, { glyph: string; label: string; tone: string }> = {
  filled: { glyph: "■", label: "Filled", tone: "text-status-filled" },
  missing: { glyph: "□", label: "Missing", tone: "text-ink-muted" },
  conflict: { glyph: "≠", label: "Conflict", tone: "text-status-conflict" },
  needs_human: { glyph: "●", label: "Needs human", tone: "text-ink" },
  untouched: { glyph: "○", label: "Not checked", tone: "text-ink-muted" },
};

export function StatusMark({ status }: { status: ItemStatus }) {
  const { glyph, label, tone } = MARK[status];
  return (
    <span data-status={status} className="fp-micro inline-flex shrink-0 items-center gap-1.5 text-ink-muted">
      <span aria-hidden="true" className={`text-[11px] leading-none ${tone}`}>
        {glyph}
      </span>
      <span className={status === "conflict" ? "text-status-conflict" : undefined}>{label}</span>
    </span>
  );
}
