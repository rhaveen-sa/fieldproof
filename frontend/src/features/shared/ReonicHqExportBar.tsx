import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Lock,
  Send,
  ShieldCheck,
} from "lucide-react";
import { StatusBadge } from "@/design-system";

export interface ReonicHqExportBarProps {
  activeStep: 1 | 2;
  missingCount: number;
  conflictCount: number;
  signaturePendingCount: number;
  reportFilename: string;
  buildReportPayload: () => Record<string, unknown>;
  compact?: boolean;
  optionalFollowUpAction?: React.ReactNode;
}

export function ReonicHqExportBar({
  activeStep,
  missingCount,
  conflictCount,
  signaturePendingCount,
  reportFilename,
  buildReportPayload,
  compact = false,
  optionalFollowUpAction,
}: ReonicHqExportBarProps) {
  const [sentAt, setSentAt] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [copied, setCopied] = useState(false);

  const blockers = useMemo(() => {
    const list: string[] = [];
    if (missingCount > 0) {
      list.push(`${missingCount} missing item${missingCount === 1 ? "" : "s"}`);
    }
    if (conflictCount > 0) {
      list.push(`${conflictCount} unresolved conflict${conflictCount === 1 ? "" : "s"}`);
    }
    if (signaturePendingCount > 0) {
      list.push(
        `${signaturePendingCount} signature${signaturePendingCount === 1 ? "" : "s"} pending`
      );
    }
    return list;
  }, [missingCount, conflictCount, signaturePendingCount]);

  const isCleared = blockers.length === 0;
  const blockerSummary = blockers.join(" · ");

  const jsonText = useMemo(() => {
    if (!showPreview && !sentAt) return "";
    return JSON.stringify(buildReportPayload(), null, 2);
  }, [showPreview, sentAt, buildReportPayload]);

  const handleSendToHq = () => {
    if (!isCleared) return;
    setSentAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    setShowPreview(true);
  };

  const handleCopy = () => {
    const text = jsonText || JSON.stringify(buildReportPayload(), null, 2);
    void navigator.clipboard?.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const text = jsonText || JSON.stringify(buildReportPayload(), null, 2);
    const blob = new Blob([text], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = reportFilename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="rounded-fp-lg border border-border bg-surface-elevated p-3.5 space-y-3">
      {/* 3-Step On-Site Consultant Flow */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <Link
          to="/worker"
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-medium no-underline transition-colors ${
            activeStep === 1
              ? "border-accent bg-accent text-accent-foreground"
              : "border-border bg-surface text-ink-muted hover:text-ink"
          }`}
        >
          <span>1. On-Site Capture & Exit Gate</span>
        </Link>
        <span className="text-ink-muted" aria-hidden="true">
          →
        </span>
        <Link
          to="/planner"
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-medium no-underline transition-colors ${
            activeStep === 2
              ? "border-accent bg-accent text-accent-foreground"
              : "border-border bg-surface text-ink-muted hover:text-ink"
          }`}
        >
          <span>2. Checklist Review & Send to Reonic HQ</span>
        </Link>
        <span className="text-ink-muted" aria-hidden="true">
          →
        </span>
        <Link
          to="/verify/demo"
          className="inline-flex items-center gap-1 rounded-full border border-dashed border-border bg-surface px-2.5 py-0.5 text-ink-muted no-underline hover:text-ink"
          title="Only if homeowner confirmation or signature is needed after the visit"
        >
          <span>3. Optional Follow-up Link</span>
        </Link>
      </div>

      {/* Pre-Departure Gate -> Send Complete Report to Reonic HQ */}
      <div
        className={`flex ${
          compact ? "flex-col" : "flex-wrap items-center justify-between"
        } gap-3 rounded-fp border border-border bg-surface p-3`}
      >
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck
              className={`h-4 w-4 shrink-0 ${
                isCleared ? "text-status-ok" : "text-status-missing"
              }`}
            />
            <span className="text-xs font-semibold text-ink">
              Pre-Departure Gate → Reonic HQ Planning
            </span>
            <StatusBadge
              status={sentAt ? "filled" : isCleared ? "ok" : "missing"}
              label={
                sentAt
                  ? `Sent to Reonic HQ (${sentAt})`
                  : isCleared
                  ? "Cleared to Leave Site"
                  : "Departure Blocked"
              }
            />
          </div>
          <p className="text-xs text-ink-muted">
            {isCleared
              ? "Zero missing items, zero conflicts, and signature verified. Ready to export complete Reonic report."
              : `Resolve before leaving site: ${blockerSummary}.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!isCleared}
            onClick={handleSendToHq}
            title={
              isCleared
                ? "Export verified Reonic checklist JSON to Reonic HQ"
                : `Locked until resolved: ${blockerSummary}`
            }
            className="inline-flex items-center gap-1.5 rounded-fp border border-transparent bg-accent px-3.5 py-2 text-xs font-semibold text-accent-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isCleared ? (
              <Send className="h-3.5 w-3.5" />
            ) : (
              <Lock className="h-3.5 w-3.5" />
            )}
            <span>
              {sentAt ? "Re-Send Complete Report to Reonic HQ" : "Send Complete Report to Reonic HQ"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="inline-flex items-center gap-1 rounded-fp border border-border bg-surface-elevated px-2.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
          >
            <span>{showPreview ? "Hide Reonic JSON" : "Preview Reonic JSON"}</span>
            {showPreview ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Optional Follow-up Fallback Strip */}
      {optionalFollowUpAction && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-fp border border-dashed border-border bg-surface px-3 py-2 text-xs">
          <span className="text-ink-muted">
            Optional fallback — only if homeowner confirmation or signature is needed after the visit:
          </span>
          {optionalFollowUpAction}
        </div>
      )}

      {/* Reonic-Formatted Filled Checklist JSON Preview & Export */}
      {showPreview && (
        <div className="rounded-fp border border-border bg-surface p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              {isCleared && <CheckCircle2 className="h-3.5 w-3.5 text-status-ok" />}
              <span>
                Reonic HQ Payload ({isCleared ? "Complete & Verified" : `Draft — ${blockerSummary}`})
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded border border-border bg-surface-elevated px-2 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted"
              >
                {copied ? <Check className="h-3 w-3 text-status-ok" /> : <Copy className="h-3 w-3" />}
                <span>{copied ? "Copied" : "Copy JSON"}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1 rounded border border-border bg-surface-elevated px-2 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted"
              >
                <Download className="h-3 w-3" />
                <span>Export .json</span>
              </button>
            </div>
          </div>
          <pre className="max-h-64 overflow-auto rounded border border-border bg-surface-muted p-2.5 font-mono text-[11px] leading-relaxed text-ink">
            {jsonText}
          </pre>
        </div>
      )}
    </section>
  );
}
