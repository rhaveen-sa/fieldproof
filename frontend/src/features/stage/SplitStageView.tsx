import { useState } from "react";
import { Columns2, ClipboardCheck, Smartphone } from "lucide-react";
import { StatusBadge, SurfaceShell } from "@/design-system";
import { PlannerView } from "@/features/planner/PlannerView";
import { WorkerView } from "@/features/worker/WorkerView";

type StageLayout = "split" | "worker" | "planner";

export function SplitStageView() {
  const [layout, setLayout] = useState<StageLayout>("split");

  return (
    <SurfaceShell
      mode="stage"
      title="1-Click Split Stage — Field to Office Sync"
      subtitle="Run basement offline photo capture on the left and reconcile in the 3-pane Office Planner Cockpit on the right."
      status="live"
      statusLabel="Dual Surface Live"
      headerActions={
        <div className="inline-flex rounded-fp border border-border bg-surface-muted p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setLayout("split")}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium ${
              layout === "split" ? "bg-surface-elevated text-ink shadow-sm" : "text-ink-muted"
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            <span>Split</span>
          </button>
          <button
            type="button"
            onClick={() => setLayout("worker")}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium ${
              layout === "worker" ? "bg-surface-elevated text-ink shadow-sm" : "text-ink-muted"
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>Worker</span>
          </button>
          <button
            type="button"
            onClick={() => setLayout("planner")}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium ${
              layout === "planner" ? "bg-surface-elevated text-ink shadow-sm" : "text-ink-muted"
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            <span>Planner</span>
          </button>
        </div>
      }
    >
      <div
        className={
          layout === "split" ? "grid gap-5 xl:grid-cols-12 items-start" : "space-y-4"
        }
      >
        {(layout === "split" || layout === "worker") && (
          <div
            data-surface="dark"
            className={`${
              layout === "split" ? "xl:col-span-4" : "mx-auto max-w-md"
            } rounded-fp-lg border border-border bg-surface p-4 text-ink shadow-sm`}
          >
            <div className="mb-3 flex items-center justify-between border-b border-border pb-2">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-status-offline" />
                <span className="text-xs font-semibold uppercase tracking-wide">
                  Worker Phone (Basement Dark)
                </span>
              </div>
              <StatusBadge status="offline" label="Edge SLM" />
            </div>
            <WorkerView embedded />
          </div>
        )}

        {(layout === "split" || layout === "planner") && (
          <div
            data-surface="light"
            className={`${
              layout === "split" ? "xl:col-span-8" : ""
            } rounded-fp-lg border border-border bg-surface p-4 text-ink shadow-sm`}
          >
            <div className="mb-3 flex items-center justify-between border-b border-border pb-2">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-status-live" />
                <span className="text-xs font-semibold uppercase tracking-wide">
                  Office Planner Cockpit (Daylight)
                </span>
              </div>
              <StatusBadge status="live" label="4-Stage Reconcile" />
            </div>
            <PlannerView embedded />
          </div>
        )}
      </div>
    </SurfaceShell>
  );
}
