import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { SurfaceShell } from "@/design-system";
import { EvalLabPanel } from "./EvalLabPanel";

/** /analytics: the ClickHouse eval runs and planner corrections, apart from the planner. */
export function AnalyticsView() {
  return (
    <SurfaceShell
      mode="planner"
      headerActions={
        <Link
          to="/planner"
          className="fp-label inline-flex h-8 items-center gap-1.5 border border-border-subtle px-3 text-ink no-underline transition-colors duration-150 hover:border-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Planner</span>
        </Link>
      }
    >
      <div className="space-y-10">
        <header className="space-y-3">
          <h1 className="text-4xl font-bold leading-none tracking-[-0.03em] text-ink lg:text-5xl">
            ClickHouse Eval Lab
          </h1>
          <p className="max-w-[32rem] text-sm text-ink-muted">
            Eval runs and planner corrections, stored in ClickHouse.
          </p>
        </header>
        <EvalLabPanel />
      </div>
    </SurfaceShell>
  );
}
