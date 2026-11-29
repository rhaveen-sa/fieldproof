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

const NAV_ITEMS: Array<{ mode: SurfaceMode; label: string; to: string }> = [
  { mode: "worker", label: "Worker", to: "/worker" },
  { mode: "planner", label: "Planner", to: "/planner" },
  { mode: "verify", label: "Customer", to: "/verify/demo" },
  { mode: "stage", label: "Stage", to: "/stage" },
  { mode: "checklist", label: "Checklist", to: "/checklist-preview" },
  { mode: "design-preview", label: "Design", to: "/design-preview" },
];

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

        <nav
          aria-label="FieldProof modes"
          className="hidden border-t border-border-subtle md:block"
        >
          <div className={cn("mx-auto flex overflow-x-auto px-4", width)}>
            {NAV_ITEMS.map(({ mode: itemMode, label, to }, i) => {
              const active = mode === itemMode;
              return (
                <Link
                  key={itemMode}
                  to={to}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "fp-micro flex shrink-0 items-center gap-1.5 border-b-2 px-2 py-2 no-underline first:pl-0",
                    active
                      ? "border-accent text-ink"
                      : "border-transparent text-ink-muted hover:text-ink"
                  )}
                >
                  <span className="tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                  <span>{label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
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
