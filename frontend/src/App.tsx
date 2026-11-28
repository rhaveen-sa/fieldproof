import { BrowserRouter, Navigate, Route, Routes, useParams } from "react-router-dom";
import { StatusBadge, SurfaceShell, type SurfaceMode } from "@/design-system";
import { WorkerView } from "@/features/worker/WorkerView";
import { DesignPreview } from "@/routes/DesignPreview";

function PhaseAStub({
  mode,
  title,
  subtitle,
}: {
  mode: SurfaceMode;
  title: string;
  subtitle: string;
}) {
  return (
    <SurfaceShell mode={mode} title={title} subtitle={subtitle} status="offline" statusLabel="Phase B Loading">
      <div className="rounded-fp-lg border border-border bg-surface-elevated p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-ink">{title}</h2>
          <StatusBadge status="offline" label="Ready for Feature Wiring" />
        </div>
        <p className="text-sm text-ink-muted">
          This route is mounted on the shared neutral design system. Full feature interactions land in
          Phase B while <code>/design-preview</code> is live for immediate UI styling.
        </p>
      </div>
    </SurfaceShell>
  );
}

function VerifyStubRoute() {
  const { token = "demo" } = useParams();
  return (
    <PhaseAStub
      mode="verify"
      title={`Customer Check Pass (${token})`}
      subtitle="Mobile homeowner verification questions, live photo QA, and human signature capture."
    />
  );
}

export function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes>
        <Route path="/" element={<DesignPreview />} />
        <Route path="/design-preview" element={<DesignPreview />} />
        <Route path="/worker" element={<WorkerView />} />
        <Route
          path="/planner"
          element={
            <PhaseAStub
              mode="planner"
              title="Office Planner Cockpit"
              subtitle="3-pane conflict resolution, dynamic Reonic checklist, Tavily rules, and ClickHouse Eval Lab."
            />
          }
        />
        <Route path="/verify/:token" element={<VerifyStubRoute />} />
        <Route
          path="/stage"
          element={
            <PhaseAStub
              mode="stage"
              title="1-Click Split Stage"
              subtitle="Side-by-side Worker mobile basement queue and Office Planner cockpit."
            />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
