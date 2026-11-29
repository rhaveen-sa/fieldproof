import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, Copy, ExternalLink, Link2, Upload } from "lucide-react";
import { SurfaceShell } from "@/design-system";
import { ReonicHqExportBar } from "@/features/shared/ReonicHqExportBar";
import {
  createCustomerLink,
  fetchRealReonicSchema,
  fetchSchema,
  loadDemoVisit,
  loadRealReonicVisit,
  patchVisitItem,
  resolveImageUrl,
  uploadVisitPhoto,
} from "@/lib/api";
import { DEMO_VISITS, REAL_REONIC_VISITS } from "@/lib/mockData";
import { MOCK_SCHEMA } from "@/lib/mockSchema";
import { getHazardMeta, getTradeMeta } from "@/lib/tradeHazardMeta";
import type {
  ChecklistSchema,
  CustomerCheckLinkResponse,
  FilledChecklistItem,
  ItemPatchRequest,
  VisitAuditResult,
} from "@/lib/types";
import { ChecklistRenderer, getVisibleBlocks } from "./ChecklistRenderer";
import { EvalLabPanel } from "./EvalLabPanel";
import { StatusMark } from "./StatusMark";

/** Show a clean visit label: saved visits from older runs carry an internal label. */
function displayAddress(address: string): string {
  return /hackathon|fallback|demo|mock/i.test(address) ? "Reonic site visit" : address;
}

export interface PlannerViewProps {
  embedded?: boolean;
}

export function PlannerView({ embedded = false }: PlannerViewProps) {
  const [searchParams] = useSearchParams();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [tab, setTab] = useState<"cockpit" | "evals">("cockpit");
  const [schema, setSchema] = useState<ChecklistSchema>(MOCK_SCHEMA);
  const [visitId, setVisitId] = useState(() => searchParams.get("visit") || "visit_01");

  useEffect(() => {
    const requested = searchParams.get("visit");
    if (requested) {
      setVisitId(requested);
    }
  }, [searchParams]);
  const [visit, setVisit] = useState<VisitAuditResult | null>(null);
  const [source, setSource] = useState<"live" | "mock_fallback">("live");
  const [loading, setLoading] = useState(true);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [uploadSlot, setUploadSlot] = useState<string | undefined>(undefined);
  const [uploadNote, setUploadNote] = useState("");
  const [uploading, setUploading] = useState(false);
  const [customerLink, setCustomerLink] = useState<CustomerCheckLinkResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setCustomerLink(null);
    const isReonic = visitId.startsWith("reonic_");
    const run = async () => {
      const [schemaRes, visitRes] = isReonic
        ? await Promise.all([
            fetchRealReonicSchema(),
            loadRealReonicVisit(Number(visitId.replace("reonic_", "")) || 1),
          ])
        : await Promise.all([fetchSchema(), loadDemoVisit(visitId)]);
      if (!active) return;
      setSchema(schemaRes.data);
      setVisit(visitRes.data);
      setSource(visitRes.source);
      const firstConflict = Object.values(visitRes.data.items).find((i) => i.status === "conflict");
      const firstIssue = Object.values(visitRes.data.items).find((i) => i.status !== "filled");
      setSelectedItemId(firstConflict?.item_id ?? firstIssue?.item_id ?? null);
      setLoading(false);
    };
    void run();
    return () => {
      active = false;
    };
  }, [visitId]);

  const isRealReonic = Boolean(visit?.visit_id.startsWith("reonic_"));

  const visibleBlocks = useMemo(
    () => (visit ? getVisibleBlocks(schema, visit) : []),
    [schema, visit]
  );

  const checklistTotals = useMemo(
    () =>
      visibleBlocks.reduce(
        (acc, b) => ({ answered: acc.answered + b.answered, total: acc.total + b.total }),
        { answered: 0, total: 0 }
      ),
    [visibleBlocks]
  );

  const conflictItems = useMemo(
    () =>
      visit
        ? Object.values(visit.items).filter(
            (i) => i.type !== "Title" && i.type !== "Description" && i.status === "conflict"
          )
        : [],
    [visit]
  );

  const selectedItem: FilledChecklistItem | null =
    visit && selectedItemId ? visit.items[selectedItemId] ?? null : null;

  const totalRiskEur = useMemo(
    () => (visit?.flags ?? []).reduce((sum, f) => sum + (f.risk_eur || 0), 0),
    [visit]
  );

  const signaturePendingCount = useMemo(() => {
    if (!visit) return 0;
    const pendingSigs = Object.values(visit.items).filter(
      (i) => i.type === "Signature" && i.status !== "filled"
    ).length;
    return pendingSigs > 0 ? pendingSigs : visit.needs_human_count;
  }, [visit]);

  const buildReonicHqPayload = useCallback(() => {
    if (!visit) return {};
    const answers = Object.values(visit.items)
      .filter((i) => i.type !== "Title" && i.type !== "Description")
      .map((i) => ({
        item_id: i.item_id,
        block_id: i.block_id,
        segment_id: i.segment_id,
        label: i.label,
        type: i.type,
        value: i.value,
        status: i.status,
        confidence: i.confidence ?? null,
        human_locked: i.human_locked,
        note: i.note ?? null,
        evidence: i.evidence,
      }));
    const openWarnings: string[] = [];
    if (visit.missing_count > 0) {
      openWarnings.push(`${visit.missing_count} missing item${visit.missing_count === 1 ? "" : "s"}`);
    }
    if (visit.conflict_count > 0) {
      openWarnings.push(
        `${visit.conflict_count} unresolved conflict${visit.conflict_count === 1 ? "" : "s"}`
      );
    }
    if (signaturePendingCount > 0) {
      openWarnings.push(
        `${signaturePendingCount} signature${signaturePendingCount === 1 ? "" : "s"} pending`
      );
    }
    const isComplete = openWarnings.length === 0;
    return {
      format: "reonic-h360-site-visit-report-v1",
      destination: "reonic_hq_planning",
      exported_at: new Date().toISOString(),
      submission_mode: isComplete ? "complete" : "submitted_with_warnings",
      open_warnings: openWarnings,
      visit_id: visit.visit_id,
      schema_id: visit.schema_id,
      customer_name: visit.customer_name,
      address: visit.address,
      trades_in_scope: visit.trades_in_scope,
      readiness_score: visit.readiness_score,
      pipeline_mode: visit.pipeline_mode,
      advisory_readiness: {
        complete: isComplete,
        missing_items: visit.missing_count,
        unresolved_conflicts: visit.conflict_count,
        signatures_pending: signaturePendingCount,
      },
      checklist_answers: answers,
      compliance_flags: visit.flags,
      total_compliance_risk_eur: totalRiskEur,
      photo_analyses_count: visit.photo_analyses.length,
    };
  }, [visit, signaturePendingCount, totalRiskEur]);

  const handlePatch = async (itemId: string, patch: ItemPatchRequest) => {
    if (!visit) return;
    setBusyItemId(itemId);
    try {
      const res = await patchVisitItem(visit, itemId, patch);
      setVisit(res.data);
      setSource(res.source);
    } finally {
      setBusyItemId(null);
    }
  };

  const handleResolveUsePhoto = async (item: FilledChecklistItem) => {
    const fact = item.conflict_photo_fact || "Photo verified";
    const value = item.type === "Checkbox" ? [fact] : fact;
    await handlePatch(item.item_id, {
      value,
      status: "filled",
      lock_human: true,
      note: "Planner resolved conflict using site photo evidence.",
      editor: "planner",
    });
  };

  const handleResolveAskOwner = async (item: FilledChecklistItem) => {
    await handlePatch(item.item_id, {
      status: "missing",
      lock_human: false,
      note: "Flagged for homeowner confirmation via Customer Check Link.",
      editor: "planner",
    });
    if (visit) {
      const linkRes = await createCustomerLink(visit);
      setCustomerLink(linkRes.data);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !visit) return;
    setUploading(true);
    try {
      const res = await uploadVisitPhoto(visit, file, uploadNote, uploadSlot);
      setVisit(res.data);
      setSource(res.source);
      setUploadNote("");
      setUploadSlot(undefined);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleGenerateLink = async () => {
    if (!visit) return;
    const res = await createCustomerLink(visit);
    setCustomerLink(res.data);
  };

  const copyVerifyUrl = () => {
    if (!customerLink) return;
    const base = import.meta.env.BASE_URL.replace(/\/$/, "");
    const full = `${window.location.origin}${base}/verify/${customerLink.token}`;
    void navigator.clipboard?.writeText(full);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const scrollToBlock = (blockId: string) => {
    document.getElementById(`block-${blockId}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const tabClass = (active: boolean) =>
    `-mb-px inline-flex min-h-[44px] items-center gap-1.5 border-b-2 px-1 text-sm transition-colors duration-150 ${
      active ? "border-ink font-medium text-ink" : "border-transparent text-ink-muted hover:text-ink"
    }`;

  const visitClass = (active: boolean) =>
    `min-h-[32px] px-2 text-xs transition-colors duration-150 ${
      active ? "bg-ink font-medium text-surface" : "text-ink-muted hover:text-ink"
    }`;

  const filterClass = (active: boolean) =>
    `min-h-[28px] px-2.5 text-xs transition-colors duration-150 ${
      active ? "bg-ink text-surface" : "text-ink-muted hover:text-ink"
    }`;

  const stats = visit
    ? [
        { label: "Readiness", value: `${visit.readiness_score}%`, tone: "text-ink" },
        {
          label: "Conflicts",
          value: String(visit.conflict_count),
          tone: visit.conflict_count > 0 ? "text-status-conflict" : "text-ink",
        },
        { label: "Missing", value: String(visit.missing_count), tone: "text-ink" },
        { label: "Signatures", value: String(signaturePendingCount), tone: "text-ink" },
        {
          label: "Risk",
          value: totalRiskEur > 0 ? `€${totalRiskEur.toLocaleString("en-US")}` : "€0",
          tone: "text-ink",
        },
      ]
    : [];

  const twoCol = !embedded;

  const body = (
    <div className="min-w-0 max-w-full space-y-8 overflow-x-hidden">
      {!embedded && (
        <header className="space-y-2">
          <h1 className="text-3xl font-bold tracking-[-0.03em] text-ink sm:text-4xl">
            Checklist Review
          </h1>
          <p className="max-w-prose text-sm text-ink-muted">
            Check each answer against its photo or quote. Send the report to Reonic HQ at any time.
          </p>
        </header>
      )}

      {/* Tabs left, visit picker right. One hairline. */}
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-border-subtle">
        <div className="flex items-end gap-5" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "cockpit"}
            onClick={() => setTab("cockpit")}
            className={tabClass(tab === "cockpit")}
          >
            Checklist
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "evals"}
            onClick={() => setTab("evals")}
            className={tabClass(tab === "evals")}
          >
            ClickHouse Eval Lab
          </button>
        </div>

        {tab === "cockpit" && (
          <div className="flex flex-wrap items-center gap-1 pb-2">
            <span className="fp-micro mr-1 text-ink-muted">Visit</span>
            {DEMO_VISITS.map((d) => (
              <button
                key={d.id}
                type="button"
                title={d.summary}
                onClick={() => setVisitId(d.id)}
                className={visitClass(visitId === d.id)}
              >
                {d.label.replace("Visit ", "")}
              </button>
            ))}
            <span className="mx-1.5 h-4 w-px bg-border-subtle" aria-hidden="true" />
            {REAL_REONIC_VISITS.map((r) => (
              <button
                key={r.id}
                type="button"
                title={r.summary}
                onClick={() => setVisitId(r.id)}
                className={visitClass(visitId === r.id)}
              >
                {r.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === "evals" ? (
        <EvalLabPanel />
      ) : loading || !visit ? (
        <p className="py-12 text-sm text-ink-muted">Loading visit…</p>
      ) : (
        <>
          {/* Visit summary: who, where, and five numbers */}
          <section className="grid min-w-0 gap-6 lg:grid-cols-12 lg:items-end">
            <div className="min-w-0 space-y-1 lg:col-span-5">
              <h2 className="text-xl font-semibold tracking-[-0.02em] text-ink">{visit.customer_name}</h2>
              <p className="text-sm text-ink-muted">{displayAddress(visit.address)}</p>
              <p className="fp-micro pt-1 text-ink-muted">
                {visit.trades_in_scope.map((t, i) => (
                  <span key={t} title={`${t}: ${getTradeMeta(t).description}`}>
                    {i > 0 && " · "}
                    {getTradeMeta(t).label}
                  </span>
                ))}
              </p>
            </div>
            <dl className="grid grid-cols-3 gap-x-6 gap-y-4 sm:grid-cols-5 lg:col-span-7">
              {stats.map((s) => (
                <div key={s.label}>
                  <dt className="fp-micro text-ink-muted">{s.label}</dt>
                  <dd className={`text-2xl font-semibold tabular-nums tracking-[-0.02em] ${s.tone}`}>
                    {s.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <div
            className={`grid min-w-0 gap-10 ${
              twoCol ? "lg:grid-cols-12 lg:grid-rows-[auto_1fr] lg:gap-x-8 lg:gap-y-10" : ""
            }`}
          >
            {/* Report: right column on desktop, right under the summary on phones */}
            <section
              className={`min-w-0 space-y-3 ${
                twoCol ? "lg:col-span-4 lg:col-start-9 lg:row-start-1" : ""
              }`}
            >
              <div className="fp-micro border-b border-border-subtle pb-2 text-ink-muted">Report</div>
            <ReonicHqExportBar
              activeStep={2}
              missingCount={visit.missing_count}
              conflictCount={visit.conflict_count}
              signaturePendingCount={signaturePendingCount}
              reportFilename={`reonic-hq-${visit.visit_id}.json`}
              buildReportPayload={buildReonicHqPayload}
              compact
              optionalFollowUpAction={
                <button
                  type="button"
                  onClick={() => void handleGenerateLink()}
                  title="Follow-up for the homeowner: confirm open answers or sign after the visit."
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink"
                >
                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Generate Optional Customer Check Link</span>
                </button>
              }
            />

            {customerLink && (
              <div className="space-y-1 text-xs">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                  <Link2 className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
                  <span className="text-ink">Customer Check Link ready</span>
                  <code className="truncate font-mono text-ink-muted">/verify/{customerLink.token}</code>
                  <span className="text-ink-muted">
                    · {customerLink.pending_items.length} open items
                    {customerLink.requires_signature ? " + signature" : ""}
                  </span>
                </div>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={copyVerifyUrl}
                    className="inline-flex min-h-[32px] items-center gap-1 font-medium text-ink-muted hover:text-ink"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-status-ok" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? "Copied" : "Copy Link"}</span>
                  </button>
                  <Link
                    to={`/verify/${customerLink.token}`}
                    className="inline-flex min-h-[32px] items-center gap-1 font-medium text-ink underline underline-offset-4"
                  >
                    <span>Open Pass</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            )}
            </section>

            {/* Pane 1: section index */}
            {twoCol && (
              <nav
                aria-label="Checklist sections"
                className="hidden lg:sticky lg:top-20 lg:col-span-3 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:block lg:self-start"
              >
                <div className="fp-micro pb-2 text-ink-muted">Sections</div>
                <ul className="space-y-0.5">
                  {visibleBlocks.map(({ block, answered, total }) => (
                    <li key={block.id}>
                      <button
                        type="button"
                        onClick={() => scrollToBlock(block.id)}
                        className="group w-full py-1.5 text-left"
                      >
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm text-ink-muted group-hover:text-ink">
                            {block.title}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-muted">
                            {answered}/{total}
                          </span>
                        </span>
                        <span className="mt-1 block h-px w-full bg-border-subtle">
                          <span
                            className="block h-px bg-ink"
                            style={{ width: `${total ? Math.round((answered / total) * 100) : 0}%` }}
                          />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </nav>
            )}

            {/* Pane 2: conflicts, then the checklist */}
            <div
              className={`min-w-0 space-y-10 ${
                twoCol ? "lg:col-span-5 lg:col-start-4 lg:row-span-2 lg:row-start-1" : ""
              }`}
            >
              {conflictItems.length > 0 && (
                <div className="space-y-4">
                  {conflictItems.map((conflict) => {
                    const transcriptEv = conflict.evidence.find((e) => e.type === "transcript");
                    const photoEv = conflict.evidence.find((e) => e.type === "photo");
                    const said = transcriptEv?.quote
                      ? `“${transcriptEv.quote}”`
                      : conflict.conflict_homeowner_claim ?? "Verbal claim";
                    const shows = photoEv?.detail ?? conflict.conflict_photo_fact ?? "Visual observation";
                    return (
                      <section
                        key={conflict.item_id}
                        className="border border-border-subtle"
                        aria-label={`Conflict: ${conflict.label}`}
                      >
                        <header className="flex items-center justify-between gap-3 px-4 pt-4">
                          <h3 className="min-w-0 text-sm font-semibold text-ink">
                            <span className="sr-only">Homeowner Said vs Photo Shows: </span>
                            {conflict.label}
                          </h3>
                          <StatusMark status="conflict" />
                        </header>
                        <div className="grid sm:grid-cols-2 sm:divide-x sm:divide-border-subtle">
                          <div className="space-y-1.5 p-4">
                            <div className="fp-micro text-ink-muted">
                              Homeowner Said
                              {transcriptEv?.segment ? ` · seg ${transcriptEv.segment}` : ""}
                            </div>
                            <p className="line-clamp-6 text-sm leading-relaxed text-ink [overflow-wrap:anywhere]">{said}</p>
                          </div>
                          <div className="space-y-1.5 border-t border-border-subtle p-4 sm:border-t-0">
                            <div className="fp-micro text-ink-muted">
                              Photo Shows
                              {typeof conflict.confidence === "number"
                                ? ` · ${Math.round(conflict.confidence * 100)}% sure`
                                : ""}
                            </div>
                            {photoEv?.file && (
                              <img
                                src={resolveImageUrl(photoEv.file, isRealReonic)}
                                alt={photoEv.file}
                                onError={(e) => {
                                  e.currentTarget.style.display = "none";
                                }}
                                className="aspect-[4/3] w-full bg-surface-muted object-cover"
                              />
                            )}
                            <p className="line-clamp-6 text-sm leading-relaxed text-ink [overflow-wrap:anywhere]">{shows}</p>
                          </div>
                        </div>
                        <footer className="flex flex-wrap items-center gap-2 px-4 pb-4">
                          <button
                            type="button"
                            disabled={busyItemId === conflict.item_id}
                            onClick={() => void handleResolveUsePhoto(conflict)}
                            title={conflict.conflict_photo_fact ?? undefined}
                            className="inline-flex min-h-[36px] items-center bg-ink px-3 text-xs font-semibold text-surface transition-opacity duration-150 hover:opacity-90 disabled:opacity-50"
                          >
                            Use Photo
                          </button>
                          <button
                            type="button"
                            disabled={busyItemId === conflict.item_id}
                            onClick={() => void handleResolveAskOwner(conflict)}
                            className="inline-flex min-h-[36px] items-center border border-border-subtle px-3 text-xs font-medium text-ink transition-colors duration-150 hover:border-ink-muted disabled:opacity-50"
                          >
                            Ask Owner
                          </button>
                        </footer>
                      </section>
                    );
                  })}
                </div>
              )}

              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="fp-micro text-ink-muted">
                    Checklist · {checklistTotals.answered}/{checklistTotals.total} answered
                  </h2>
                  <div className="inline-flex border border-border-subtle" role="group" aria-label="Filter">
                    <button
                      type="button"
                      aria-pressed={!openOnly}
                      onClick={() => setOpenOnly(false)}
                      className={filterClass(!openOnly)}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      aria-pressed={openOnly}
                      onClick={() => setOpenOnly(true)}
                      className={filterClass(openOnly)}
                    >
                      Open only
                    </button>
                  </div>
                </div>
                <ChecklistRenderer
                  blocks={visibleBlocks}
                  isRealReonic={isRealReonic}
                  openOnly={openOnly}
                  selectedItemId={selectedItemId}
                  busyItemId={busyItemId}
                  onSelect={setSelectedItemId}
                  onPatch={handlePatch}
                  onUploadForSlot={(slotId) => {
                    setUploadSlot(slotId);
                    fileRef.current?.click();
                  }}
                />
              </div>
            </div>

            {/* Pane 3: proof for the selected answer, then risks */}
            <aside
              className={`min-w-0 space-y-10 ${
                twoCol
                  ? "lg:sticky lg:top-20 lg:col-span-4 lg:col-start-9 lg:row-start-2 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto lg:pr-1"
                  : ""
              }`}
            >
              <section className="space-y-3">
                <div className="fp-micro border-b border-border-subtle pb-2 text-ink-muted">Proof</div>
                {selectedItem ? (
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-base font-semibold tracking-[-0.01em] text-ink">
                        {selectedItem.label}
                      </h3>
                      <StatusMark status={selectedItem.status} />
                    </div>
                    <p className="text-sm text-ink [overflow-wrap:anywhere]">{formatValue(selectedItem.value)}</p>
                    {selectedItem.note && <p className="text-xs text-ink-muted">{selectedItem.note}</p>}
                    {selectedItem.evidence.length === 0 ? (
                      <p className="text-xs text-ink-muted">No photo or quote for this answer yet.</p>
                    ) : (
                      <ul className="divide-y divide-border-subtle border-y border-border-subtle">
                        {selectedItem.evidence.map((ev, idx) => (
                          <li key={`${selectedItem.item_id}-ev-${idx}`} className="flex gap-3 py-3">
                            {ev.file && (
                              <img
                                src={resolveImageUrl(ev.file, isRealReonic)}
                                alt={ev.file}
                                onError={(e) => {
                                  e.currentTarget.style.display = "none";
                                }}
                                className="h-16 w-20 shrink-0 bg-surface-muted object-cover"
                              />
                            )}
                            <div className="min-w-0 space-y-1">
                              <div className="fp-micro truncate text-ink-muted">
                                {ev.type === "photo" ? "Photo" : "Transcript"}
                                {ev.segment ? ` · seg ${ev.segment}` : ""}
                                {ev.file ? ` · ${ev.file}` : ""}
                              </div>
                              <p className="text-xs leading-relaxed text-ink [overflow-wrap:anywhere]">
                                {ev.quote ? `“${ev.quote}”` : ev.detail ?? "Recorded evidence"}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-ink-muted">Select an answer to see its photo or quote.</p>
                )}
              </section>

              <section className="space-y-1">
                <div className="flex items-baseline justify-between gap-3 border-b border-border-subtle pb-2">
                  <h3 className="fp-micro text-ink-muted">Risks found</h3>
                  {visit.flags.length > 0 && (
                    <span className="font-mono text-[11px] tabular-nums text-ink-muted">
                      {visit.flags.length} · €{totalRiskEur.toLocaleString("en-US")}
                    </span>
                  )}
                </div>
                {visit.flags.length === 0 ? (
                  <p className="py-3 text-xs text-ink-muted">No risks found for this visit.</p>
                ) : (
                  <ul className="divide-y divide-border-subtle">
                    {visit.flags.map((flag) => {
                      const meta = getHazardMeta(flag.code, flag.rule);
                      return (
                        <li key={flag.code} className="space-y-1.5 py-3">
                          <div className="flex items-start justify-between gap-3">
                            <p
                              className="text-sm font-medium text-ink"
                              title={`${meta.ruleBadge} · ${flag.code}`}
                            >
                              <span className="mr-1.5 text-status-hazard" aria-hidden="true">
                                ▲
                              </span>
                              {meta.shortTitle}
                            </p>
                            <span className="shrink-0 font-mono text-xs tabular-nums text-ink">
                              €{flag.risk_eur.toLocaleString("en-US")}
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed text-ink-muted">{meta.meaning}</p>
                          <details className="group text-xs">
                            <summary className="cursor-pointer list-none text-ink-muted hover:text-ink">
                              <span className="group-open:hidden">Show rule and source</span>
                              <span className="hidden group-open:inline">Hide rule and source</span>
                            </summary>
                            <div className="mt-2 space-y-2 border-l border-border-subtle pl-3">
                              <p className="leading-relaxed text-ink-muted">{flag.text}</p>
                              {flag.citations.map((cit, i) => (
                                <div key={`${flag.code}-${i}`} className="space-y-0.5" title={cit.rule_code}>
                                  <p className="leading-relaxed text-ink">{cit.summary}</p>
                                  <p className="fp-micro text-ink-muted">
                                    {cit.source_mode === "tavily_live" ? "Live search" : "Saved copy"}
                                    {cit.url && (
                                      <>
                                        {" · "}
                                        <a
                                          href={cit.url}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="underline underline-offset-2 hover:text-ink"
                                        >
                                          Open source ↗
                                        </a>
                                      </>
                                    )}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </details>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className="space-y-2">
                <div className="fp-micro border-b border-border-subtle pb-2 text-ink-muted">Add site photo</div>
                <input
                  type="text"
                  value={uploadNote}
                  onChange={(e) => setUploadNote(e.target.value)}
                  placeholder="Optional note, e.g. meter close-up"
                  className="min-h-[36px] w-full border border-border-subtle bg-surface px-2.5 text-base text-ink placeholder:text-ink-muted/70 focus:border-ink-muted focus:outline-none sm:text-xs"
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => {
                    setUploadSlot(undefined);
                    fileRef.current?.click();
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{uploading ? "Uploading…" : "Upload Photo to Visit"}</span>
                </button>
              </section>
            </aside>
          </div>
        </>
      )}

      <input ref={fileRef} type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
    </div>
  );

  if (embedded) return body;

  return (
    <SurfaceShell
      mode="planner"
      status={source === "live" ? "live" : "offline"}
      statusLabel={source === "live" ? "Live" : "Offline"}
    >
      {body}
    </SurfaceShell>
  );
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "No answer yet";
  if (Array.isArray(value)) return value.length ? value.map(String).join(", ") : "No answer yet";
  if (typeof value === "object") {
    const sig = value as { signature_name?: string };
    return sig.signature_name ? `Signed by ${sig.signature_name}` : "Recorded";
  }
  return String(value);
}
