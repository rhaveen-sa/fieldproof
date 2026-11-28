import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ClipboardCheck,
  ClipboardList,
  Columns2,
  Palette,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from "lucide-react";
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

const NAV_ITEMS: Array<{
  mode: SurfaceMode;
  label: string;
  to: string;
  Icon: typeof Smartphone;
}> = [
  { mode: "worker", label: "Worker Queue", to: "/worker", Icon: Smartphone },
  { mode: "planner", label: "Planner Cockpit", to: "/planner", Icon: ClipboardCheck },
  { mode: "verify", label: "Customer Pass", to: "/verify/demo", Icon: UserCheck },
  { mode: "stage", label: "Split Stage", to: "/stage", Icon: Columns2 },
  { mode: "checklist", label: "Filled Checklist", to: "/checklist-preview", Icon: ClipboardList },
  { mode: "design-preview", label: "Design Preview", to: "/design-preview", Icon: Palette },
];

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

  return (
    <div
      data-surface={surface}
      className={cn(
        "min-h-screen bg-surface text-ink transition-colors",
        className
      )}
    >
      <header className="sticky top-0 z-30 border-b border-border bg-surface-elevated/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/" className="flex items-center gap-2 text-ink no-underline">
              <span className="flex h-8 w-8 items-center justify-center rounded-fp bg-accent text-accent-foreground">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="leading-tight">
                <div className="text-sm font-semibold tracking-tight">FieldProof AI</div>
                <div className="text-[11px] text-ink-muted">Offline Site-Visit Audit Agent</div>
              </div>
            </Link>
            {status && <StatusBadge status={status} label={statusLabel} />}
          </div>

          <nav
            aria-label="FieldProof modes"
            className="flex flex-wrap items-center gap-1 rounded-fp border border-border bg-surface-muted p-1"
          >
            {NAV_ITEMS.map(({ mode: itemMode, label, to, Icon }) => {
              const active = mode === itemMode;
              return (
                <Link
                  key={itemMode}
                  to={to}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors no-underline",
                    active
                      ? "bg-surface-elevated text-ink shadow-sm"
                      : "text-ink-muted hover:text-ink"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>

          {headerActions && <div className="flex items-center gap-2">{headerActions}</div>}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5">
        {(title || subtitle) && (
          <div className="mb-5 flex flex-wrap items-end justify-between gap-2 border-b border-border pb-3">
            <div>
              {title && <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>}
              {subtitle && <p className="mt-0.5 text-sm text-ink-muted">{subtitle}</p>}
            </div>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
