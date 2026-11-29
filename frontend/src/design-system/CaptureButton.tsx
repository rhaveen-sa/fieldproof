import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export type CaptureButtonVariant = "primary" | "danger" | "secondary";

export interface CaptureButtonProps {
  label: string;
  disabled?: boolean;
  busy?: boolean;
  variant?: CaptureButtonVariant;
  onClick?: () => void;
  type?: "button" | "submit" | "reset";
  className?: string;
}

/**
 * DESIGN.md §6: square, 56px min height. Sans action label, so it never reads as a mono tag.
 * primary = orange fill + ink label; pressed inverts to ink fill + orange label.
 */
const VARIANT_CLASSES: Record<CaptureButtonVariant, string> = {
  primary:
    "bg-accent text-accent-foreground border-[#0a0a0a] active:bg-[#0a0a0a] active:text-accent",
  danger:
    "bg-[#0a0a0a] text-[#f5f4f0] border-[#0a0a0a] pl-6 active:bg-[var(--fp-danger)]",
  secondary:
    "bg-surface text-ink border-border active:bg-ink active:text-surface",
};

/** Stepped mechanical progress: ▮▮▯▯▯ */
function BusyBar() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setStep((s) => (s + 1) % 6), 180);
    return () => window.clearInterval(id);
  }, []);
  return (
    <span aria-hidden="true" className="tracking-[0.15em]">
      {"▮".repeat(step)}
      {"▯".repeat(5 - Math.min(step, 5))}
    </span>
  );
}

export function CaptureButton({
  label,
  disabled = false,
  busy = false,
  variant = "primary",
  onClick,
  type = "button",
  className,
}: CaptureButtonProps) {
  const isDisabled = disabled || busy;

  return (
    <button
      type={type}
      disabled={isDisabled}
      onClick={onClick}
      aria-busy={busy}
      className={cn(
        "fp-action relative inline-flex min-h-[56px] items-center justify-center gap-3 overflow-hidden border px-5 py-3 transition-colors duration-150",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fp-accent)]",
        "disabled:cursor-not-allowed",
        !busy && "disabled:border-border-subtle disabled:bg-transparent disabled:text-ink-muted",
        VARIANT_CLASSES[variant],
        className
      )}
    >
      {variant === "danger" && (
        <span aria-hidden="true" className="fp-hazard-stripes absolute inset-y-0 left-0 w-2" />
      )}
      <span>{label}</span>
      {busy && <BusyBar />}
    </button>
  );
}
