import { Loader2 } from "lucide-react";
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

const VARIANT_CLASSES: Record<CaptureButtonVariant, string> = {
  primary:
    "bg-accent text-accent-foreground border-transparent hover:opacity-90",
  danger:
    "bg-[var(--fp-danger)] text-[var(--fp-danger-fg)] border-transparent hover:opacity-90",
  secondary:
    "bg-surface-elevated text-ink border-border hover:bg-surface-muted",
};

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
        "inline-flex min-h-[42px] items-center justify-center gap-2 rounded-fp border px-4 py-2 text-sm font-medium transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50",
        VARIANT_CLASSES[variant],
        className
      )}
    >
      {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      <span>{label}</span>
    </button>
  );
}
