import { Fragment, type ReactNode } from "react";
import {
  Ban,
  Camera,
  Check,
  CircleDashed,
  FileText,
  Lock,
  Mic,
  PenLine,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { StatusBadge, SurfaceShell } from "@/design-system";
import { cn } from "@/lib/utils";
import checklistJson from "../../../../data/reonic-challenge/checklist/checklist.example.en.json";
import type {
  Checklist,
  ChecklistItem,
  ChecklistSegment,
  CheckboxItem,
  ImageItem,
  RadioItem,
} from "../../../../data/reonic-challenge/checklist/checklist.types";
import { MOCK_ANSWERS, MOCK_VISIT, type AnswerSource, type MockAnswer } from "./mockAnswers";
import { mockPhotoSrc, signaturePath } from "./mockMedia";

const checklist = checklistJson as unknown as Checklist;

// ---------------------------------------------------------------- progress

type TaskState = "done" | "na" | "open";
interface Task {
  required: boolean;
  state: TaskState;
}

function tasksFor(item: ChecklistItem): Task[] {
  const answer = MOCK_ANSWERS[item.id];
  const itemState = (): TaskState =>
    !answer || answer.kind === "pending" ? "open" : answer.kind === "na" ? "na" : "done";

  switch (item.type) {
    case "Radio":
    case "Freetext":
    case "Signature":
      return [{ required: item.required, state: itemState() }];
    case "Checkbox": {
      const checked = answer?.kind === "checkbox" ? answer.checked : [];
      return item.parts.map((p) => ({
        required: p.required,
        state: answer?.kind === "na" ? "na" : checked.includes(p.text) ? "done" : "open",
      }));
    }
    case "Image":
      return item.parts.map((p) => {
        if (answer?.kind === "na") return { required: p.required, state: "na" as const };
        const slot = answer?.kind === "images" ? answer.byPart[p.title] : undefined;
        return {
          required: p.required,
          state: slot === "na" ? "na" : slot && slot.length > 0 ? "done" : "open",
        };
      });
    default:
      return [];
  }
}

function segmentProgress(segment: ChecklistSegment) {
  const tasks = segment.items.flatMap(tasksFor);
  const required = tasks.filter((t) => t.required);
  return {
    total: tasks.length,
    resolved: tasks.filter((t) => t.state !== "open").length,
    requiredTotal: required.length,
    requiredOpen: required.filter((t) => t.state === "open").length,
    na: tasks.filter((t) => t.state === "na").length,
  };
}

const segmentId = (b: number, s: number) => `seg-${b}-${s}`;

// ---------------------------------------------------------------- small pieces

const SOURCE_META: Record<AnswerSource, { label: string; Icon: typeof Mic }> = {
  transcript: { label: "Voice transcript", Icon: Mic },
  photo: { label: "From photo", Icon: Camera },
  manual: { label: "Entered manually", Icon: PenLine },
  ai: { label: "AI suggestion, confirmed", Icon: Sparkles },
};

function SourceTag({ source }: { source: AnswerSource }) {
  const { label, Icon } = SOURCE_META[source];
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-[11px] text-ink-muted">
      <Icon className="h-3 w-3" aria-hidden="true" />
      {label}
    </span>
  );
}

/** Tiny renderer for the Markdown subset used in the template (**bold** and <mark>). */
function RichText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|<mark>[\s\S]*?<\/mark>)/g).filter(Boolean);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith("**")) return <strong key={i}><RichText text={part.slice(2, -2)} /></strong>;
        if (part.startsWith("<mark>"))
          return (
            <mark key={i} className="rounded bg-amber-100 px-0.5 text-inherit">
              {part.slice(6, -7)}
            </mark>
          );
        return <Fragment key={i}>{part}</Fragment>;
      })}
    </>
  );
}

function NotApplicable({ reason }: { reason: string }) {
  return (
    <div className="inline-flex items-center gap-1.5 rounded-fp border border-dashed border-border bg-surface-muted px-3 py-1.5 text-sm text-ink-muted">
      <Ban className="h-3.5 w-3.5" aria-hidden="true" />
      Not applicable · {reason}
    </div>
  );
}

function Pending({ reason, human }: { reason: string; human?: boolean }) {
  return <StatusBadge status={human ? "needs_human" : "missing"} label={reason} />;
}

// ---------------------------------------------------------------- item renderers

function RadioAnswer({ item, answer }: { item: RadioItem; answer: Extract<MockAnswer, { kind: "radio" }> }) {
  if (item.isDropdown) {
    return <div className="rounded-fp border border-border bg-surface px-3 py-2 text-sm">{answer.option}</div>;
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {item.parts.map((p) => {
        const selected = p.text === answer.option;
        return (
          <span
            key={p.id}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm",
              selected
                ? "border-accent bg-accent text-accent-foreground"
                : "border-border bg-surface text-ink-muted opacity-60"
            )}
          >
            <span
              className={cn(
                "flex h-3.5 w-3.5 items-center justify-center rounded-full border",
                selected ? "border-accent-foreground" : "border-ink-muted"
              )}
            >
              {selected && <span className="h-1.5 w-1.5 rounded-full bg-accent-foreground" />}
            </span>
            {p.text}
          </span>
        );
      })}
    </div>
  );
}

function CheckboxAnswer({ item, checked }: { item: CheckboxItem; checked: string[] }) {
  return (
    <ul className="space-y-1.5">
      {item.parts.map((p) => {
        const on = checked.includes(p.text);
        return (
          <li key={p.id} className={cn("flex items-center gap-2 text-sm", !on && "text-ink-muted")}>
            <span
              className={cn(
                "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                on ? "border-status-filled bg-status-filled text-white" : "border-border bg-surface"
              )}
            >
              {on && <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />}
            </span>
            {p.text}
            {p.required && !on && <span className="text-xs text-status-missing">required</span>}
          </li>
        );
      })}
    </ul>
  );
}

function ImageAnswer({ item, answer }: { item: ImageItem; answer?: Extract<MockAnswer, { kind: "images" }> }) {
  return (
    <div className="space-y-3">
      {item.parts.map((p, pi) => {
        const slot = answer?.byPart[p.title];
        return (
          <div key={p.id}>
            <div className="mb-1.5 flex items-center gap-2 text-xs font-medium text-ink-muted">
              {p.title}
              {p.required && <span className="text-status-missing">*</span>}
              {Array.isArray(slot) && (
                <span className="font-normal">
                  {slot.length}/{p.maxAttachments}
                </span>
              )}
            </div>
            {slot === "na" ? (
              <NotApplicable reason="not present on site" />
            ) : !slot || slot.length === 0 ? (
              <Pending reason="No upload yet" />
            ) : (
              <div className="flex flex-wrap gap-2">
                {slot.map((photo, i) => (
                  <figure key={i} className="w-36 overflow-hidden rounded-fp border border-border bg-surface">
                    <div className="relative">
                      <img src={mockPhotoSrc(photo.motif)} alt={photo.caption} className="h-24 w-full object-cover" />
                      {photo.motif === "document" && (
                        <span className="absolute right-1 top-1 rounded bg-white/90 p-0.5">
                          <FileText className="h-3 w-3 text-red-600" aria-hidden="true" />
                        </span>
                      )}
                      <span className="absolute bottom-1 right-1 rounded bg-black/60 px-1 text-[10px] text-white">
                        IMG_{4100 + (parseInt(item.id.slice(0, 4), 16) % 800) + pi * 10 + i}
                      </span>
                    </div>
                    <figcaption className="px-2 py-1 text-[11px] leading-tight text-ink-muted">{photo.caption}</figcaption>
                  </figure>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function SignatureAnswer({
  answer,
  role,
}: {
  answer: Extract<MockAnswer, { kind: "signature" }>;
  role: string;
}) {
  const when = new Date(answer.signedAt);
  return (
    <div className="inline-block rounded-fp border border-border bg-surface px-3 pt-1 pb-2">
      <svg viewBox="0 0 240 64" className="h-14 w-60" aria-label={`Signature of ${answer.name}`}>
        <path d={signaturePath(answer.name)} fill="none" stroke="#1e3a8a" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <div className="border-t border-border pt-1 text-xs text-ink-muted">
        <span className="font-medium text-ink">{answer.name}</span> · {role} ·{" "}
        {when.toLocaleDateString("de-DE")} {when.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}
      </div>
    </div>
  );
}

const SIGNER_LABEL = { User: "Consultant", Customer: "Customer", Other: "Other person" } as const;

function ItemAnswer({ item }: { item: ChecklistItem }) {
  const answer = MOCK_ANSWERS[item.id];
  const isSignature = item.type === "Signature";

  if (answer?.kind === "na") return <NotApplicable reason={answer.reason} />;
  if (answer?.kind === "pending") return <Pending reason={answer.reason} human={isSignature} />;

  switch (item.type) {
    case "Radio":
      return answer?.kind === "radio" ? (
        <div className="space-y-2">
          <RadioAnswer item={item} answer={answer} />
          {answer.note && (
            <p className="rounded-fp border-l-2 border-status-hazard bg-[var(--fp-status-hazard-bg)] px-2.5 py-1.5 text-xs text-ink">
              {answer.note}
            </p>
          )}
        </div>
      ) : (
        <EmptyAnswer required={item.required} />
      );
    case "Checkbox":
      return <CheckboxAnswer item={item} checked={answer?.kind === "checkbox" ? answer.checked : []} />;
    case "Freetext":
      return answer?.kind === "text" ? (
        <div
          className={cn(
            "rounded-fp border border-border bg-surface px-3 py-2 text-sm text-ink",
            item.isSingleLine ? "" : "whitespace-pre-wrap"
          )}
        >
          {answer.value}
        </div>
      ) : (
        <EmptyAnswer required={item.required} />
      );
    case "Image":
      return <ImageAnswer item={item} answer={answer?.kind === "images" ? answer : undefined} />;
    case "Signature":
      return answer?.kind === "signature" ? (
        <SignatureAnswer answer={answer} role={SIGNER_LABEL[item.signingPersonType]} />
      ) : (
        <Pending reason="Signature missing" human />
      );
    default:
      return null;
  }
}

function EmptyAnswer({ required }: { required: boolean }) {
  return required ? (
    <Pending reason="Required, not answered" />
  ) : (
    <span className="text-sm italic text-ink-muted">Left empty (optional)</span>
  );
}

function answerSource(item: ChecklistItem): AnswerSource | undefined {
  const a = MOCK_ANSWERS[item.id];
  return a && "source" in a ? a.source : undefined;
}

function ItemRow({ item }: { item: ChecklistItem }) {
  if (item.type === "Title") {
    return <h4 className="pt-3 text-sm font-semibold uppercase tracking-wide text-ink-muted">{item.title}</h4>;
  }
  if (item.type === "Description") {
    return (
      <div className="rounded-fp border border-[var(--fp-status-live-border)] bg-[var(--fp-status-live-bg)] px-3 py-2 text-sm">
        <div className="font-medium text-ink">{item.title}</div>
        <p className="mt-0.5 text-ink-muted">
          <RichText text={item.description} />
        </p>
      </div>
    );
  }
  if (!("description" in item)) return null;

  const required = "required" in item ? item.required : "parts" in item && item.parts.some((p) => "required" in p && p.required);
  const source = answerSource(item);
  const locks = item.type === "Signature" && item.locksSegment;

  return (
    <div className="grid gap-2 border-t border-border py-3 first:border-t-0 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-6">
      <div className="min-w-0">
        <div className="text-sm font-medium text-ink">
          {item.title}
          {required && <span className="ml-0.5 text-status-missing">*</span>}
        </div>
        {item.description && (
          <p className="mt-0.5 text-xs text-ink-muted">
            <RichText text={item.description} />
          </p>
        )}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {source && <SourceTag source={source} />}
          {locks && (
            <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
              <Lock className="h-3 w-3" aria-hidden="true" /> locks segment
            </span>
          )}
        </div>
      </div>
      <div className="min-w-0">
        <ItemAnswer item={item} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- page

function ProgressBar({ value, color }: { value: number; color?: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
      <div
        className="h-full rounded-full bg-status-filled transition-all"
        style={{ width: `${Math.round(value * 100)}%`, backgroundColor: color }}
      />
    </div>
  );
}

function SummaryTile({ label, value, icon }: { label: string; value: ReactNode; icon: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-fp border border-border bg-surface px-3 py-2">
      <span className="text-ink-muted">{icon}</span>
      <div>
        <div className="text-lg font-semibold leading-tight text-ink">{value}</div>
        <div className="text-[11px] text-ink-muted">{label}</div>
      </div>
    </div>
  );
}

export function ChecklistPreview() {
  const allSegments = checklist.blocks.flatMap((b) => b.segments);
  const totals = allSegments.map(segmentProgress).reduce(
    (acc, p) => ({
      total: acc.total + p.total,
      resolved: acc.resolved + p.resolved,
      requiredOpen: acc.requiredOpen + p.requiredOpen,
      na: acc.na + p.na,
    }),
    { total: 0, resolved: 0, requiredOpen: 0, na: 0 }
  );
  const completedSegments = allSegments.filter((s) => segmentProgress(s).requiredOpen === 0).length;

  return (
    <SurfaceShell
      mode="checklist"
      title="Filled checklist preview"
      subtitle={`Reonic ${checklist.type} template · example of a fully filled checklist`}
      status={totals.requiredOpen === 0 ? "filled" : "needs_human"}
      statusLabel={totals.requiredOpen === 0 ? "Ready to submit" : `${totals.requiredOpen} required open`}
    >
      <section className="mb-6 rounded-fp-lg border border-border bg-surface-elevated p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-wide text-ink-muted">{MOCK_VISIT.projectId}</div>
            <h2 className="text-lg font-semibold text-ink">{MOCK_VISIT.customer}</h2>
            <p className="text-sm text-ink-muted">{MOCK_VISIT.address}</p>
            <p className="mt-1 text-xs text-ink-muted">
              Visit {new Date(MOCK_VISIT.visitDate).toLocaleDateString("de-DE")} · Consultant {MOCK_VISIT.consultant}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <SummaryTile label="Tasks resolved" value={`${totals.resolved}/${totals.total}`} icon={<Check className="h-4 w-4" />} />
            <SummaryTile label="Segments complete" value={`${completedSegments}/${allSegments.length}`} icon={<Lock className="h-4 w-4" />} />
            <SummaryTile label="Not applicable" value={totals.na} icon={<Ban className="h-4 w-4" />} />
            <SummaryTile label="Required open" value={totals.requiredOpen} icon={<CircleDashed className="h-4 w-4" />} />
          </div>
        </div>
        <div className="mt-4">
          <ProgressBar value={totals.resolved / totals.total} />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(Object.keys(SOURCE_META) as AnswerSource[]).map((s) => (
            <SourceTag key={s} source={s} />
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav aria-label="Checklist segments" className="hidden lg:block">
          <div className="sticky top-20 space-y-4">
            {checklist.blocks.map((block, bi) => (
              <div key={bi}>
                <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-ink">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: block.backgroundColor }} />
                  {block.name}
                </div>
                <ul className="space-y-0.5">
                  {block.segments.map((seg, si) => {
                    const p = segmentProgress(seg);
                    return (
                      <li key={si}>
                        <a
                          href={`#${segmentId(bi, si)}`}
                          className="flex items-center justify-between gap-2 rounded-md px-2 py-1 text-xs text-ink-muted no-underline hover:bg-surface-muted hover:text-ink"
                        >
                          <span className="truncate">{seg.name}</span>
                          {p.requiredOpen === 0 ? (
                            <Check className="h-3.5 w-3.5 shrink-0 text-status-filled" />
                          ) : (
                            <span className="shrink-0 text-status-missing">{p.requiredOpen}</span>
                          )}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </nav>

        <div className="space-y-8">
          {checklist.blocks.map((block, bi) => (
            <section key={bi} className="space-y-4">
              <h2
                className="rounded-fp px-4 py-2 text-base font-semibold"
                style={{ backgroundColor: block.backgroundColor, color: block.textColor }}
              >
                {block.name}
              </h2>
              {block.segments.map((seg, si) => {
                const p = segmentProgress(seg);
                const done = p.requiredOpen === 0;
                const hasCustomerSigPending = seg.items.some(
                  (it) => it.type === "Signature" && MOCK_ANSWERS[it.id]?.kind === "pending"
                );
                return (
                  <article
                    key={si}
                    id={segmentId(bi, si)}
                    className="scroll-mt-20 overflow-hidden rounded-fp-lg border border-border bg-surface-elevated"
                    style={{ borderLeft: `4px solid ${seg.backgroundColor}` }}
                  >
                    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                      <div>
                        <h3 className="text-sm font-semibold text-ink">{seg.name}</h3>
                        <div className="mt-1 w-40">
                          <ProgressBar value={p.total ? p.resolved / p.total : 1} color={seg.backgroundColor} />
                        </div>
                      </div>
                      {done ? (
                        <StatusBadge status="filled" label="Completed" />
                      ) : hasCustomerSigPending ? (
                        <StatusBadge status="needs_human" label="Customer signature" />
                      ) : (
                        <StatusBadge status="missing" label={`${p.requiredOpen} required open`} />
                      )}
                    </header>
                    <div className="px-4 pb-2">
                      {seg.items.map((item) => (
                        <ItemRow key={item.id} item={item} />
                      ))}
                    </div>
                  </article>
                );
              })}
            </section>
          ))}
          <p className="flex items-center gap-1.5 text-xs text-ink-muted">
            <UserCheck className="h-3.5 w-3.5" /> This page shows an example visit, so you can see a complete Reonic checklist. The real Reonic visits are in the Office Desk.
          </p>
        </div>
      </div>
    </SurfaceShell>
  );
}
