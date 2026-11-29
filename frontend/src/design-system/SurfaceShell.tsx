import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { StatusBadge, type StatusBadgeStatus } from "./StatusBadge";

export type SurfaceMode = "worker" | "planner" | "verify" | "stage" | "checklist" | "design-preview";

export interface SurfaceShellProps {
  mode: SurfaceMode;
  title?: string;
  subtitle?: string;
  status?: StatusBadgeStatus;
  statusLabel?: string;
  headerActions?: ReactNode;
  surfaceOverride?: "light" | "dark";
  children: ReactNode;
  className?: string;
}

/**
 * DESIGN.md §6 SurfaceShell: wordmark left, mono status right, 1px ink rule below.
 * Worker = dark basement surface, mobile-first column. Others = light paper, wide grid.
 */
export function SurfaceShell({
  mode,
  title,
  subtitle,
  status,
  statusLabel,
  headerActions,
  surfaceOverride,
  children,
  className,
}: SurfaceShellProps) {
  const surface = surfaceOverride ?? (mode === "worker" ? "dark" : "light");
  const isWorker = mode === "worker";
  const width = isWorker ? "max-w-md" : "max-w-7xl";

  return (
    <div
      data-surface={surface}
      className={cn("min-h-screen bg-surface font-sans text-ink", className)}
    >
      <header className="sticky top-0 z-30 border-b border-border bg-surface">
        <div className={cn("mx-auto flex items-center justify-between gap-3 px-4 py-3", width)}>
          <Link to="/" className="flex items-baseline gap-2 text-ink no-underline">
            <span className="text-lg font-bold uppercase leading-none tracking-[-0.03em]">
              FieldProof
            </span>
            <span className="fp-micro text-ink-muted">[FP-01]</span>
          </Link>
          <div className="flex items-center gap-2">
            {headerActions}
            {status && <StatusBadge status={status} label={statusLabel} />}
          </div>
        </div>

      </header>

      <main className={cn("mx-auto px-4 pb-8 pt-6", width)}>
        {(title || subtitle) && (
          <div className="mb-6 border-b border-border pb-4">
            {title && (
              <h1 className="fp-display text-[2.5rem] text-ink">{title}</h1>
            )}
            {subtitle && <p className="fp-label mt-3 text-ink-muted">{subtitle}</p>}
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
