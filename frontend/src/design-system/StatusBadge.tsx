import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

export type StatusBadgeStatus =
  | "filled"
  | "missing"
  | "conflict"
  | "needs_human"
  | "hazard"
  | "ok"
  | "offline"
  | "live";

export interface StatusBadgeProps {
  status: StatusBadgeStatus;
  label?: string;
  className?: string;
}

/**
 * DESIGN.md §2: every status = glyph + mono label, never color alone.
 */
const STATUS_META: Record<
  StatusBadgeStatus,
  { defaultLabel: string; tokenKey: string; glyph: string }
> = {
  filled: { defaultLabel: "Filled", tokenKey: "filled", glyph: "■" },
  missing: { defaultLabel: "Missing", tokenKey: "missing", glyph: "□" },
  conflict: { defaultLabel: "Conflict", tokenKey: "conflict", glyph: "≠" },
  needs_human: { defaultLabel: "Needs Human", tokenKey: "human", glyph: "●" },
  hazard: { defaultLabel: "Hazard", tokenKey: "hazard", glyph: "▲" },
  ok: { defaultLabel: "OK", tokenKey: "ok", glyph: "✓" },
  offline: { defaultLabel: "Offline", tokenKey: "offline", glyph: "○" },
  live: { defaultLabel: "Live", tokenKey: "live", glyph: "●" },
};

export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  const { defaultLabel, tokenKey, glyph } = STATUS_META[status];
  const style: CSSProperties = {
    color: `var(--fp-status-${tokenKey}-fg)`,
    backgroundColor: `var(--fp-status-${tokenKey}-bg)`,
    borderColor: `var(--fp-status-${tokenKey}-border)`,
  };

  return (
    <span
      style={style}
      data-status={status}
      className={cn(
        "fp-label inline-flex h-6 items-center gap-1.5 whitespace-nowrap border px-2",
        status === "missing" && "border-dashed",
        className
      )}
    >
      <span aria-hidden="true" className={cn("leading-none", status === "live" && "fp-pulse")}>
        {glyph}
      </span>
      <span>{label ?? defaultLabel}</span>
    </span>
  );
}
