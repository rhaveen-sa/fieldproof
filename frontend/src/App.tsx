import { Component, useEffect, type ErrorInfo, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ChecklistPreview } from "@/features/checklist/ChecklistPreview";
import { AnalyticsView } from "@/features/analytics/AnalyticsView";
import { PlannerView } from "@/features/planner/PlannerView";
import { SplitStageView } from "@/features/stage/SplitStageView";
import { VerifyView } from "@/features/verify/VerifyView";
import { WorkerView } from "@/features/worker/WorkerView";
import { DesignPreview } from "@/routes/DesignPreview";

function PitchRedirect() {
  useEffect(() => {
    const base = import.meta.env.BASE_URL.endsWith("/")
      ? import.meta.env.BASE_URL
      : `${import.meta.env.BASE_URL}/`;
    window.location.replace(`${base}pitch.html${window.location.hash}`);
  }, []);
  return null;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: "" };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : "Unexpected runtime error",
    };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error("FieldProof AI runtime error:", error, info.componentStack);
  }

  private handleReset = () => {
    try {
      window.localStorage.removeItem("fieldproof_offline_queue_v1");
    } catch {
      // Ignore storage access failures on restricted browsers
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-surface p-6 text-ink">
          <div className="w-full max-w-md space-y-4 border border-border bg-surface-elevated p-5">
            <h1 className="text-lg font-bold uppercase tracking-tight">FieldProof Recovery</h1>
            <p className="text-sm text-ink-muted">
              A browser runtime error occurred on this device. Your checklist can be recovered immediately.
            </p>
            <p className="border border-border bg-surface p-2 font-mono text-xs text-ink-muted">
              {this.state.message}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[44px] border border-ink bg-ink px-4 py-2 text-xs font-semibold uppercase text-surface"
              >
                Reload App
              </button>
              <button
                type="button"
                onClick={this.handleReset}
                className="min-h-[44px] border border-border bg-surface px-4 py-2 text-xs font-semibold uppercase text-ink"
              >
                Clear Local Cache & Reload
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  return (
    <AppErrorBoundary>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <Routes>
          <Route path="/" element={<WorkerView />} />
          <Route path="/worker" element={<WorkerView />} />
          <Route path="/planner" element={<PlannerView />} />
          <Route path="/analytics" element={<AnalyticsView />} />
          <Route path="/verify/:token" element={<VerifyView />} />
          <Route path="/stage" element={<SplitStageView />} />
          <Route path="/checklist-preview" element={<ChecklistPreview />} />
          <Route path="/pitch" element={<PitchRedirect />} />
          <Route path="/design-preview" element={<DesignPreview />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppErrorBoundary>
  );
}
