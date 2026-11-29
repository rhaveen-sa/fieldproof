import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { FixAction } from "./actions";

export type ReviewIssueKind = "hazard" | "conflict" | "quality" | "signature" | "missing" | "unanswered";

export interface ReviewIssue {
  id: string;
  kind: ReviewIssueKind;
  title: string;
  detail?: string;
  /** Extra cost if missed, in EUR. Used for sorting and display. */
  riskEur?: number;
  /** Rule code for the tooltip only. Never shown as the title. */
  ruleHint?: string;
  /** Jumps to the screen where the worker can fix this point. */
  action?: { label: string; onSelect: () => void };
}

/** Critical points can change the price or the install. The rest can follow after sending. */
export function isCritical(kind: ReviewIssueKind): boolean {
  return kind === "hazard" || kind === "conflict" || kind === "missing";
}

export interface VisitReviewProps {
  issues: ReviewIssue[];
  photoCount: number;
  filledCount: number;
  totalCount: number;
  embedded?: boolean;
  onBack: () => void;
  /** Called once the send animation finishes (the report is final at this point). */
  onSent?: () => void;
}

const SEND_DURATION_MS = 1000;
const SEND_SEGMENTS = 10;

/** Most costly first, then conflicts, quality, signature, missing. */
const KIND_ORDER: Record<ReviewIssueKind, number> = {
  hazard: 0,
  conflict: 1,
  missing: 2,
  quality: 3,
  signature: 4,
  unanswered: 5,
};

const KIND_GLYPH: Record<ReviewIssueKind, string> = {
  hazard: "▲",
  conflict: "≠",
  quality: "◐",
  signature: "",
  missing: "□",
  unanswered: "?",
};

const KIND_LABEL: Record<ReviewIssueKind, string> = {
  hazard: "Risk",
  conflict: "Said vs. shows",
  quality: "Photo quality",
  signature: "Signature",
  missing: "Missing",
  unanswered: "Not answered",
};

export function sortReviewIssues(issues: ReviewIssue[]): ReviewIssue[] {
  return [...issues].sort(
    (a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || (b.riskEur ?? 0) - (a.riskEur ?? 0)
  );
}

/** Review after all photos are in: top issues first, one confirm button, 1 s send, success. */
export function VisitReview({
  issues,
  photoCount,
  filledCount,
  totalCount,
  embedded = false,
  onBack,
  onSent,
}: VisitReviewProps) {
  const [stage, setStage] = useState<"review" | "sending" | "sent">("review");
  const [sentAt, setSentAt] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const sorted = sortReviewIssues(issues);
  const totalRisk = sorted.reduce((s, i) => s + (i.riskEur ?? 0), 0);

  useEffect(() => {
    headingRef.current?.focus();
  }, [stage]);

  useEffect(() => {
    if (stage !== "sending") return;
    const id = window.setTimeout(() => {
      setSentAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      setStage("sent");
      onSent?.();
    }, SEND_DURATION_MS);
    return () => window.clearTimeout(id);
  }, [stage, onSent]);

  const shell = cn("flex flex-col", embedded ? "min-h-[32rem]" : "min-h-[calc(100dvh-9rem)]");

  if (stage === "sending") {
    return (
      <div className={shell} data-testid="visit-review-sending">
        <div className="flex flex-1 flex-col justify-center" role="status" aria-live="polite">
          <p className="fp-label text-ink-muted">Uploading</p>
          <h1 ref={headingRef} tabIndex={-1} className="fp-display mt-3 text-[3.5rem] text-ink outline-none">
            Sending
            <br />
            checklist
          </h1>
          <div className="fp-send-bar mt-8 grid grid-cols-10 gap-1" aria-hidden="true">
            {Array.from({ length: SEND_SEGMENTS }).map((_, i) => (
              <span
                key={i}
                className="fp-send-seg h-3 bg-surface-muted"
                style={{ animationDelay: `${(i * SEND_DURATION_MS) / SEND_SEGMENTS}ms` }}
              />
            ))}
          </div>
          <p className="fp-micro mt-3 text-ink-muted">
            {filledCount}/{totalCount} items · {photoCount} photo{photoCount === 1 ? "" : "s"}
          </p>
        </div>
        <style>{SEND_KEYFRAMES}</style>
      </div>
    );
  }

  if (stage === "sent") {
    return (
      <div className={shell} data-testid="visit-review-sent">
        <div className="flex flex-1 flex-col justify-center">
          <p className="fp-label flex items-center gap-2 text-status-filled">
            <span aria-hidden="true" className="inline-block h-3 w-3 bg-status-filled" />
            Sent {sentAt ? `· ${sentAt}` : ""}
          </p>
          <h1 ref={headingRef} tabIndex={-1} className="fp-display mt-3 text-[3.5rem] text-ink outline-none">
            Checklist
            <br />
            sent to
            <br />
            the office
          </h1>
          <p className="mt-5 max-w-[22rem] text-base leading-snug text-ink-muted">
            The office now sees every answer with its photo.
            {sorted.length > 0
              ? ` ${sorted.length} open point${sorted.length === 1 ? " goes" : "s go"} with it.`
              : " Nothing is open."}
          </p>
          <dl className="mt-8 grid grid-cols-3 border-t border-border">
            <Stat label="Items" value={`${filledCount}/${totalCount}`} />
            <Stat label="Photos" value={String(photoCount)} />
            <Stat label="Open" value={String(sorted.length)} />
          </dl>
        </div>
        <div className="pb-2">
          <button
            type="button"
            onClick={onBack}
            className="fp-action block min-h-[48px] w-full py-2 text-left text-ink underline underline-offset-4"
          >
            ← Back to visit
          </button>
        </div>
      </div>
    );
  }

  const critical = sorted.filter((i) => isCritical(i.kind));
  const followUp = sorted.filter((i) => !isCritical(i.kind));

  return (
    <div className={cn(shell, !embedded && "pb-28")} data-testid="visit-review">
      <p className="fp-label text-ink-muted">Step 2 of 2 · Check flagged points</p>
      <h1 ref={headingRef} tabIndex={-1} className="fp-display mt-3 text-[3.5rem] text-ink outline-none">
        {critical.length > 0 ? (
          <>
            {critical.length} critical
            <br />
            to check
          </>
        ) : (
          <>
            Ready
            <br />
            to send
          </>
        )}
      </h1>
      {totalRisk > 0 && (
        <p className="fp-label mt-4 inline-flex w-fit items-center gap-2 bg-[var(--fp-danger)] px-2 py-1 text-[var(--fp-danger-fg)]">
          ▲ About €{totalRisk.toLocaleString("en-US")} at risk
        </p>
      )}

      {critical.length > 0 && (
        <section aria-label="Critical: check before sending" className="mt-8" data-testid="review-critical">
          <h2 className="fp-label flex items-center justify-between border-b-2 border-ink pb-2 text-ink">
            <span>▲ Critical · check before sending</span>
            <span className="tabular-nums">{String(critical.length).padStart(2, "0")}</span>
          </h2>
          <ol>
            {critical.map((issue, idx) => (
              <IssueRow key={issue.id} issue={issue} index={idx + 1} tier="critical" />
            ))}
          </ol>
        </section>
      )}

      {followUp.length > 0 && (
        <section aria-label="Can follow later" className="mt-8" data-testid="review-followup">
          <h2 className="fp-label flex items-center justify-between border-b border-border-subtle pb-2 text-ink-muted">
            <span>○ Can follow later</span>
            <span className="tabular-nums">{String(followUp.length).padStart(2, "0")}</span>
          </h2>
          <ol>
            {followUp.map((issue, idx) => (
              <IssueRow key={issue.id} issue={issue} index={idx + 1} tier="followup" />
            ))}
          </ol>
        </section>
      )}

      {sorted.length === 0 && (
        <p className="mt-8 border-y border-border-subtle py-4 text-base text-ink-muted">
          <span className="mr-2 text-status-ok">✓</span>No risks, conflicts or open points found.
        </p>
      )}

      <p className="fp-micro mt-4 text-ink-muted">
        {filledCount}/{totalCount} items · {photoCount} photo{photoCount === 1 ? "" : "s"} · open points travel with the report
      </p>

      <div
        className={
          embedded
            ? "mt-6 flex flex-col gap-2"
            : "fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur"
        }
      >
        <div
          className={
            embedded
              ? "flex w-full flex-col gap-2"
              : "mx-auto flex w-full max-w-md gap-2 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          }
        >
          <button
            type="button"
            onClick={onBack}
            className="fp-action inline-flex min-h-[56px] shrink-0 items-center justify-center bg-surface-muted px-4 text-ink transition-colors duration-150 active:bg-ink active:text-surface"
          >
            Back
          </button>
          {/* Muted while critical points are open. Still allowed: open points travel with the report. */}
          <button
            type="button"
            onClick={() => setStage("sending")}
            data-muted={critical.length > 0}
            className={cn(
              "fp-action inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 border px-4 transition-colors duration-150",
              critical.length > 0
                ? "border-border bg-surface text-ink-muted active:bg-surface-muted"
                : "border-ink bg-ink text-surface active:bg-surface active:text-ink"
            )}
          >
            {critical.length > 0 ? `Send anyway (${critical.length} critical open)` : "Confirm & send"}
          </button>
        </div>
      </div>
    </div>
  );
}

function IssueRow({
  issue,
  index,
  tier,
}: {
  issue: ReviewIssue;
  index: number;
  tier: "critical" | "followup";
}) {
  const strong = tier === "critical";
  return (
    <li className="border-b border-border-subtle" title={issue.ruleHint}>
      <div className="grid grid-cols-[2.5rem_1fr] gap-3 py-4">
        <span className={cn("fp-label pt-1 tabular-nums", strong ? "text-ink" : "text-ink-muted")}>
          {String(index).padStart(2, "0")}
        </span>
        <div className="flex min-w-0 gap-3">
          {issue.kind === "hazard" && <span aria-hidden="true" className="fp-hazard-stripes w-1.5 shrink-0" />}
          {issue.kind === "conflict" && <span aria-hidden="true" className="w-1.5 shrink-0 bg-status-conflict" />}
          {issue.kind === "missing" && (
            <span aria-hidden="true" className="w-1.5 shrink-0 border border-dashed border-ink" />
          )}
          <div className="min-w-0 flex-1">
            <p className="fp-micro text-ink-muted">
              {KIND_GLYPH[issue.kind] && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "mr-1",
                    issue.kind === "hazard" && "text-status-hazard",
                    issue.kind === "conflict" && "text-status-conflict"
                  )}
                >
                  {KIND_GLYPH[issue.kind]}
                </span>
              )}
              {KIND_LABEL[issue.kind]}
            </p>
            <p
              className={cn(
                "mt-1 leading-snug",
                strong ? "text-base font-semibold text-ink" : "text-sm font-medium text-ink-muted"
              )}
            >
              {issue.title}
            </p>
            {issue.detail && <p className="mt-0.5 text-sm leading-snug text-ink-muted">{issue.detail}</p>}
            {issue.riskEur ? (
              <p className="mt-0.5 text-sm font-semibold text-status-hazard">
                Extra cost if missed: about €{issue.riskEur.toLocaleString("en-US")}
              </p>
            ) : null}
            {issue.action && (
              <FixAction
                label={issue.action.label}
                onClick={issue.action.onSelect}
                quiet={!strong}
                className="mt-3"
              />
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-r border-border-subtle py-3 pr-3 last:border-r-0">
      <dt className="fp-micro text-ink-muted">{label}</dt>
      <dd className="fp-display mt-1 text-[2rem] text-ink">{value}</dd>
    </div>
  );
}

/** Mechanical, stepped fill (DESIGN.md §8). Reduced motion: fill at once. */
const SEND_KEYFRAMES = `
@keyframes fp-send-fill { to { background-color: var(--fp-ink); } }
.fp-send-seg { animation: fp-send-fill 1ms steps(1, end) forwards; }
.fp-send-seg:last-child { animation-name: fp-send-last; }
@keyframes fp-send-last { to { background-color: var(--fp-accent); } }
@media (prefers-reduced-motion: reduce) {
  .fp-send-seg { animation: none; background-color: var(--fp-ink); }
}
`;
