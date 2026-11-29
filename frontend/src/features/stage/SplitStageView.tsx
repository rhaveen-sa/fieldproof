import { useState } from "react";
import { ClipboardCheck, Columns2, Smartphone } from "lucide-react";
import { StatusBadge, SurfaceShell } from "@/design-system";
import { PlannerView } from "@/features/planner/PlannerView";
import {
  JudgeQrButton,
  JudgeQrModal,
  JudgeQrStageCard,
} from "@/features/shared/JudgeQrCode";
import { WorkerView } from "@/features/worker/WorkerView";

type StageLayout = "split" | "worker" | "planner";

export function SplitStageView() {
  const [layout, setLayout] = useState<StageLayout>("split");
  const [qrCardOpen, setQrCardOpen] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1280 : false
  );
  const [qrModalOpen, setQrModalOpen] = useState(false);

  return (
    <SurfaceShell
      mode="stage"
      title="1-Click Split Stage — Field to Office Sync"
      subtitle="Run basement offline photo capture on the left and reconcile in the 3-pane Office Planner Cockpit on the right."
      status="live"
      statusLabel="Dual Surface"
      headerActions={
        <JudgeQrButton
          compactOnMobile
          label="Try on your phone"
          onClick={() => setQrModalOpen(true)}
        />
      }
    >
      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex flex-wrap rounded-fp border border-border bg-surface-muted p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setLayout("split")}
              className={`inline-flex min-h-[36px] items-center gap-1 rounded-md px-3 py-1 font-medium ${
                layout === "split" ? "bg-surface-elevated text-ink shadow-sm" : "text-ink-muted"
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              <span>Split</span>
            </button>
            <button
              type="button"
              onClick={() => setLayout("worker")}
              className={`inline-flex min-h-[36px] items-center gap-1 rounded-md px-3 py-1 font-medium ${
                layout === "worker" ? "bg-surface-elevated text-ink shadow-sm" : "text-ink-muted"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span>Worker</span>
            </button>
            <button
              type="button"
              onClick={() => setLayout("planner")}
              className={`inline-flex min-h-[36px] items-center gap-1 rounded-md px-3 py-1 font-medium ${
                layout === "planner" ? "bg-surface-elevated text-ink shadow-sm" : "text-ink-muted"
              }`}
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              <span>Planner</span>
            </button>
          </div>

          <JudgeQrButton
            label={qrCardOpen ? "Hide phone QR" : "Try on your phone"}
            ariaExpanded={qrCardOpen}
            onClick={() => setQrCardOpen((prev) => !prev)}
          />
        </div>

        <JudgeQrStageCard
          open={qrCardOpen}
          onClose={() => setQrCardOpen(false)}
          onExpand={() => setQrModalOpen(true)}
        />

        <JudgeQrModal open={qrModalOpen} onClose={() => setQrModalOpen(false)} />

        <div
          className={
            layout === "split" ? "grid min-w-0 gap-5 xl:grid-cols-12 items-start" : "min-w-0 space-y-4"
          }
        >
          {(layout === "split" || layout === "worker") && (
            <div
              data-surface="light"
              className={`${
                layout === "split" ? "xl:col-span-4" : "mx-auto max-w-md"
              } min-w-0 max-w-full overflow-x-hidden rounded-fp-lg border border-border bg-surface p-4 text-ink shadow-sm`}
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                <div className="flex min-w-0 items-center gap-2">
                  <Smartphone className="h-4 w-4 shrink-0 text-ink-muted" />
                  <span className="truncate text-xs font-semibold uppercase tracking-wide">
                    Worker Mobile
                  </span>
                </div>
                <StatusBadge status="offline" label="Works offline" />
              </div>
              <WorkerView embedded />
            </div>
          )}

          {(layout === "split" || layout === "planner") && (
            <div
              data-surface="light"
              className={`${
                layout === "split" ? "xl:col-span-8" : ""
              } min-w-0 max-w-full overflow-x-hidden rounded-fp-lg border border-border bg-surface p-4 text-ink shadow-sm`}
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                <div className="flex min-w-0 items-center gap-2">
                  <ClipboardCheck className="h-4 w-4 shrink-0 text-status-live" />
                  <span className="truncate text-xs font-semibold uppercase tracking-wide">
                    Office Planner Cockpit
                  </span>
                </div>
                <StatusBadge status="live" label="4-Stage Reconcile" />
              </div>
              <PlannerView embedded />
            </div>
          )}
        </div>
      </div>
    </SurfaceShell>
  );
}
