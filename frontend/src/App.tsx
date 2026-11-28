import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { PlannerView } from "@/features/planner/PlannerView";
import { SplitStageView } from "@/features/stage/SplitStageView";
import { VerifyView } from "@/features/verify/VerifyView";
import { WorkerView } from "@/features/worker/WorkerView";
import { DesignPreview } from "@/routes/DesignPreview";
import { ChecklistPreview } from "@/features/checklist/ChecklistPreview";

export function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes>
        <Route path="/" element={<WorkerView />} />
        <Route path="/worker" element={<WorkerView />} />
        <Route path="/planner" element={<PlannerView />} />
        <Route path="/verify/:token" element={<VerifyView />} />
        <Route path="/stage" element={<SplitStageView />} />
        <Route path="/checklist-preview" element={<ChecklistPreview />} />
        <Route path="/design-preview" element={<DesignPreview />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
