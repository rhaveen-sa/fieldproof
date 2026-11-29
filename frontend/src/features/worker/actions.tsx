import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The one "go fix" action: a bordered sans button with an arrow.
 * Used wherever a flagged point sends the consultant to the place where it can be fixed.
 */
export function FixAction({
  label,
  onClick,
  quiet = false,
  className,
}: {
  label: string;
  onClick: () => void;
  /** Quiet for points that can follow later. */
  quiet?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "fp-action inline-flex min-h-[44px] items-center gap-2 px-3 transition-colors duration-150",
        quiet
          ? "border border-border-subtle text-ink-muted hover:text-ink active:bg-surface-muted"
          : "border border-ink text-ink active:bg-ink active:text-surface",
        className
      )}
    >
      <span>{label}</span>
      <span aria-hidden="true">→</span>
    </button>
  );
}

/** A plain text action (keep, trust, stop). Underlined sans, never mono caps. */
export function TextAction({
  children,
  onClick,
  disabled = false,
  className,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "fp-action inline-flex min-h-[44px] items-center text-ink underline underline-offset-4 disabled:text-ink-muted disabled:no-underline",
        className
      )}
    >
      {children}
    </button>
  );
}
