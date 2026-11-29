import { useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Send,
  ShieldCheck,
} from "lucide-react";

export interface ReonicHqExportBarProps {
  /** Kept for callers. The step pills were removed (the app nav already shows the step). */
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
  missingCount,
  conflictCount,
  signaturePendingCount,
  reportFilename,
  buildReportPayload,
  compact = false,
  optionalFollowUpAction,
}: ReonicHqExportBarProps) {
  const [sentAt, setSentAt] = useState<string | null>(null);
  const [sentWithWarnings, setSentWithWarnings] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [copied, setCopied] = useState(false);

  const openWarnings = useMemo(() => {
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

  const warningTotal = missingCount + conflictCount + signaturePendingCount;
  const isComplete = openWarnings.length === 0;
  const warningSummary = openWarnings.join(" · ");

  const buildEnrichedPayload = () => {
    const base = buildReportPayload();
    return {
      ...base,
      submission_mode: isComplete ? "complete" : "submitted_with_warnings",
      open_warnings: openWarnings,
    };
  };

  const jsonText = useMemo(() => {
    if (!showPreview && !sentAt) return "";
    return JSON.stringify(
      {
        ...buildReportPayload(),
        submission_mode: isComplete ? "complete" : "submitted_with_warnings",
        open_warnings: openWarnings,
      },
      null,
      2
    );
  }, [showPreview, sentAt, buildReportPayload, isComplete, openWarnings]);

  const handleSendToHq = () => {
    setSentAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    setSentWithWarnings(!isComplete);
    setShowPreview(true);
  };

  const handleCopy = () => {
    const text = jsonText || JSON.stringify(buildEnrichedPayload(), null, 2);
    void navigator.clipboard?.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const text = jsonText || JSON.stringify(buildEnrichedPayload(), null, 2);
    const blob = new Blob([text], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = reportFilename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sendButtonLabel = sentAt
    ? isComplete
      ? "Re-Send Report to Reonic HQ"
      : `Re-Send to Reonic HQ (${warningTotal} warning${warningTotal === 1 ? "" : "s"})`
    : isComplete
    ? "Send Report to Reonic HQ"
    : `Send Report to Reonic HQ (${warningTotal} warning${warningTotal === 1 ? "" : "s"})`;

  const statusLine = sentAt
    ? sentWithWarnings
      ? `Sent w/ Warnings at ${sentAt}`
      : `Sent to Reonic HQ at ${sentAt}`
    : isComplete
    ? "Ready to send"
    : `${warningTotal} open point${warningTotal === 1 ? "" : "s"}`;

  return (
    <section className="space-y-3">
      <div
        className={
          compact
            ? "space-y-3"
            : "flex flex-col gap-3 border-y border-border-subtle py-3 sm:flex-row sm:items-center sm:justify-between"
        }
      >
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="flex items-center gap-2 text-sm font-medium text-ink">
            {isComplete ? (
              <ShieldCheck className="h-4 w-4 shrink-0 text-status-ok" aria-hidden="true" />
            ) : sentAt ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
            ) : null}
            <span>{statusLine}</span>
          </p>
          <p className="text-xs leading-relaxed text-ink-muted">
            {isComplete
              ? "No missing items, no conflicts, signature captured."
              : `${warningSummary}. You can send now and follow up later.`}
          </p>
        </div>

        <div
          className={`flex flex-wrap items-center gap-x-4 gap-y-1 ${
            compact ? "" : "lg:shrink-0 lg:flex-nowrap"
          }`}
        >
          <button
            type="button"
            onClick={handleSendToHq}
            title={
              isComplete
                ? "Export verified Reonic checklist JSON to Reonic HQ"
                : `Send report now with open points (${warningSummary})`
            }
            className={`inline-flex min-h-[44px] items-center gap-1.5 bg-accent px-4 py-2 text-xs font-semibold text-accent-foreground transition-opacity duration-150 hover:opacity-90 ${
              compact ? "order-first w-full justify-center" : "order-last"
            }`}
          >
            <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{sendButtonLabel}</span>
          </button>
          {optionalFollowUpAction}
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            aria-expanded={showPreview}
            className="inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink"
          >
            <span>{showPreview ? "Hide Reonic JSON" : "Preview Reonic JSON"}</span>
            {showPreview ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {showPreview && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="fp-micro text-ink-muted">
              Reonic HQ payload · {isComplete ? "complete" : "submitted_with_warnings"}
            </span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink"
              >
                {copied ? <Check className="h-3 w-3 text-status-ok" /> : <Copy className="h-3 w-3" />}
                <span>{copied ? "Copied" : "Copy JSON"}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink"
              >
                <Download className="h-3 w-3" />
                <span>Export .json</span>
              </button>
            </div>
          </div>
          <pre className="max-h-64 overflow-auto bg-surface-muted p-3 font-mono text-[11px] leading-relaxed text-ink">
            {jsonText}
          </pre>
        </div>
      )}
    </section>
  );
}
