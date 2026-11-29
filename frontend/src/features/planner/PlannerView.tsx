import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  BarChart3,
  Check,
  ClipboardCheck,
  Copy,
  ExternalLink,
  Link2,
  ShieldAlert,
  Upload,
} from "lucide-react";
import { CaptureButton, EvidenceCard, StatusBadge, SurfaceShell } from "@/design-system";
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
import { ChecklistRenderer } from "./ChecklistRenderer";
import { EvalLabPanel } from "./EvalLabPanel";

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

  const attentionItems = useMemo(() => {
    if (!visit) return [];
    const order = { conflict: 0, missing: 1, needs_human: 2, untouched: 3, filled: 4 };
    return Object.values(visit.items)
      .filter((i) => i.type !== "Title" && i.type !== "Description" && i.status !== "filled")
      .sort((a, b) => order[a.status] - order[b.status]);
  }, [visit]);

  const conflictItems = useMemo(
    () => attentionItems.filter((i) => i.status === "conflict"),
    [attentionItems]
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

  const body = (
    <div className="min-w-0 max-w-full overflow-x-hidden space-y-4">
      {/* Top Toolbar: Tabs + Demo Visit Switcher + Customer Link */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-fp-lg border border-border bg-surface-elevated p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-fp border border-border bg-surface-muted p-0.5">
            <button
              type="button"
              onClick={() => setTab("cockpit")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
                tab === "cockpit" ? "bg-surface-elevated text-ink shadow-sm" : "text-ink-muted"
              }`}
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              <span>Planner Cockpit</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("evals")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
                tab === "evals" ? "bg-surface-elevated text-ink shadow-sm" : "text-ink-muted"
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>ClickHouse Eval Lab</span>
            </button>
          </div>

          {tab === "cockpit" && (
            <div className="flex flex-wrap items-center gap-1">
              {DEMO_VISITS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  title={d.summary}
                  onClick={() => setVisitId(d.id)}
                  className={`min-h-[40px] rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    visitId === d.id
                      ? "border-accent bg-accent text-accent-foreground"
                      : "border-border bg-surface text-ink-muted hover:text-ink"
                  }`}
                >
                  {d.label}
                </button>
              ))}
              <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />
              {REAL_REONIC_VISITS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  title={r.summary}
                  onClick={() => setVisitId(r.id)}
                  className={`min-h-[40px] rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    visitId === r.id
                      ? "border-status-live bg-status-live text-white"
                      : "border-border bg-surface text-status-live hover:bg-surface-muted"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {tab === "cockpit" && visit && (
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              status={visit.readiness_score >= 85 ? "ok" : "missing"}
              label={`Readiness ${visit.readiness_score}%`}
            />
            {totalRiskEur > 0 && (
              <StatusBadge status="hazard" label={`EUR ${totalRiskEur.toLocaleString()} Risk`} />
            )}
          </div>
        )}
      </div>

      {/* Non-Blocking Advisory Bar -> Send Report to Reonic HQ */}
      {tab === "cockpit" && visit && (
        <ReonicHqExportBar
          activeStep={2}
          missingCount={visit.missing_count}
          conflictCount={visit.conflict_count}
          signaturePendingCount={signaturePendingCount}
          reportFilename={`reonic-hq-${visit.visit_id}.json`}
          buildReportPayload={buildReonicHqPayload}
          optionalFollowUpAction={
            <button
              type="button"
              onClick={() => void handleGenerateLink()}
              className="inline-flex items-center gap-1.5 rounded-fp border border-border bg-surface-elevated px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface-muted"
            >
              <Link2 className="h-3.5 w-3.5 text-status-live" />
              <span>Generate Optional Customer Check Link</span>
            </button>
          }
        />
      )}

      {/* Customer Link Banner */}
      {tab === "cockpit" && customerLink && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-fp border border-border bg-surface-elevated px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Link2 className="h-4 w-4 shrink-0 text-status-live" />
            <span className="font-medium text-ink">Customer Check Link ready:</span>
            <code className="truncate rounded bg-surface-muted px-2 py-0.5 font-mono text-ink">
              /verify/{customerLink.token}
            </code>
            <span className="text-ink-muted">
              ({customerLink.pending_items.length} open items
              {customerLink.requires_signature ? " + human signature" : ""})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={copyVerifyUrl}
              className="inline-flex items-center gap-1 rounded border border-border bg-surface px-2.5 py-1 font-medium text-ink hover:bg-surface-muted"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-status-ok" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? "Copied" : "Copy Link"}</span>
            </button>
            <Link
              to={`/verify/${customerLink.token}`}
              className="inline-flex items-center gap-1 rounded bg-accent px-2.5 py-1 font-medium text-accent-foreground no-underline hover:opacity-90"
            >
              <span>Open Pass</span>
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>
      )}

      {tab === "evals" ? (
        <EvalLabPanel />
      ) : loading || !visit ? (
        <div className="rounded-fp-lg border border-border bg-surface-elevated p-8 text-center text-sm text-ink-muted">
          Reconciling {visitId}...
        </div>
      ) : (
        <div className="grid min-w-0 gap-4 lg:grid-cols-12">
          {/* Pane 1: Needs Attention Queue + Photo Uploader */}
          <aside className="min-w-0 space-y-4 lg:col-span-3">
            <section className="rounded-fp-lg border border-border bg-surface-elevated p-3.5 space-y-2.5">
              <div>
                <h2 className="text-sm font-semibold text-ink">{visit.customer_name}</h2>
                <p className="text-xs text-ink-muted">{visit.address}</p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {visit.trades_in_scope.map((t) => {
                    const meta = getTradeMeta(t);
                    return (
                      <span
                        key={t}
                        title={`${t}: ${meta.description}`}
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                          meta.accent
                            ? "border-accent/40 bg-accent/10 text-ink"
                            : "border-transparent bg-surface-muted text-ink"
                        }`}
                      >
                        {meta.label}
                      </span>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-center font-mono text-[11px]">
                <div className="rounded border border-border bg-surface p-1.5">
                  <div className="text-status-conflict font-semibold">{visit.conflict_count}</div>
                  <div className="text-ink-muted">Conflicts</div>
                </div>
                <div className="rounded border border-border bg-surface p-1.5">
                  <div className="text-status-missing font-semibold">{visit.missing_count}</div>
                  <div className="text-ink-muted">Missing</div>
                </div>
                <div className="rounded border border-border bg-surface p-1.5">
                  <div className="text-status-human font-semibold">{visit.needs_human_count}</div>
                  <div className="text-ink-muted">Human</div>
                </div>
              </div>
            </section>

            <section className="rounded-fp-lg border border-border bg-surface-elevated p-3.5 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Needs Attention ({attentionItems.length})
              </h3>
              <div className="space-y-1.5">
                {attentionItems.map((item) => (
                  <button
                    key={item.item_id}
                    type="button"
                    onClick={() => setSelectedItemId(item.item_id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-fp border px-2.5 py-2 text-left text-xs transition-colors ${
                      selectedItemId === item.item_id
                        ? "border-accent bg-surface-muted"
                        : "border-border bg-surface hover:bg-surface-muted/50"
                    }`}
                  >
                    <span className="truncate font-medium text-ink">{item.label}</span>
                    <StatusBadge status={item.status === "untouched" ? "offline" : item.status} />
                  </button>
                ))}
                {attentionItems.length === 0 && (
                  <p className="text-xs text-status-ok">All checklist items resolved!</p>
                )}
              </div>
            </section>

            <section className="rounded-fp-lg border border-border bg-surface-elevated p-3.5 space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Add Site Photo
              </h3>
              <input
                type="text"
                value={uploadNote}
                onChange={(e) => setUploadNote(e.target.value)}
                placeholder="Optional note (e.g. HAK close-up)"
                className="w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-base sm:text-xs text-ink"
              />
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => {
                  setUploadSlot(undefined);
                  fileRef.current?.click();
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-fp border border-border bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{uploading ? "Uploading..." : "Upload Photo to Visit"}</span>
              </button>
            </section>
          </aside>

          {/* Pane 2: Conflict Resolution + Dynamic Reonic Checklist */}
          <div className="min-w-0 space-y-4 lg:col-span-5">
            {conflictItems.map((conflict) => {
              const transcriptEv = conflict.evidence.find((e) => e.type === "transcript");
              const photoEv = conflict.evidence.find((e) => e.type === "photo");
              return (
                <section
                  key={conflict.item_id}
                  className="rounded-fp-lg border border-status-conflict/50 bg-surface-elevated p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-status-conflict" />
                      <h3 className="text-sm font-semibold text-ink">
                        Homeowner Said vs Photo Shows — {conflict.label}
                      </h3>
                    </div>
                    <StatusBadge status="conflict" />
                  </div>

                  <div className="grid min-w-0 gap-2.5 sm:grid-cols-2">
                    <EvidenceCard
                      sourceType="transcript"
                      title={`Homeowner Said${transcriptEv?.segment ? ` (Seg #${transcriptEv.segment})` : ""}`}
                      detail={
                        transcriptEv?.quote
                          ? `"${transcriptEv.quote}" (${conflict.conflict_homeowner_claim ?? "claim"})`
                          : conflict.conflict_homeowner_claim ?? "Verbal claim"
                      }
                    />
                    <EvidenceCard
                      sourceType="photo"
                      title={`Photo Shows${photoEv?.file ? ` (${photoEv.file})` : ""}`}
                      detail={photoEv?.detail ?? conflict.conflict_photo_fact ?? "Visual observation"}
                      confidence={conflict.confidence ?? undefined}
                      thumbnailUrl={photoEv?.file ? resolveImageUrl(photoEv.file, isRealReonic) : undefined}
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <CaptureButton
                      label={`Use Photo (${conflict.conflict_photo_fact ?? "Photo Fact"})`}
                      variant="primary"
                      busy={busyItemId === conflict.item_id}
                      onClick={() => void handleResolveUsePhoto(conflict)}
                      className="min-h-[36px] px-3 py-1.5 text-xs"
                    />
                    <CaptureButton
                      label="Ask Owner"
                      variant="secondary"
                      busy={busyItemId === conflict.item_id}
                      onClick={() => void handleResolveAskOwner(conflict)}
                      className="min-h-[36px] px-3 py-1.5 text-xs"
                    />
                  </div>
                </section>
              );
            })}

            <ChecklistRenderer
              schema={schema}
              visit={visit}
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

          {/* Pane 3: Selected Evidence + Tavily Compliance Citations */}
          <aside className="min-w-0 space-y-4 lg:col-span-4">
            <section className="rounded-fp-lg border border-border bg-surface-elevated p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 text-status-hazard" />
                  <h3 className="text-sm font-semibold text-ink">
                    Compliance Flags & Tavily Citations
                  </h3>
                </div>
                <span className="font-mono text-xs text-ink-muted">{visit.flags.length} flags</span>
              </div>

              {visit.flags.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  No VDE / TRGS / TA Laerm / DIN-18015 / EnWG §14a hazards flagged.
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {visit.flags.map((flag) => {
                      const meta = getHazardMeta(flag.code, flag.rule);
                      return (
                        <span
                          key={`chip-${flag.code}`}
                          title={`${meta.shortTitle} (${flag.code})`}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                            meta.isInfrastructure
                              ? "border-status-hazard/50 bg-surface text-status-hazard"
                              : "border-border bg-surface-muted text-ink"
                          }`}
                        >
                          <span>{meta.ruleBadge}</span>
                          <span className="font-sans font-normal text-ink-muted">
                            {meta.category}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                  {visit.flags.map((flag) => {
                    const meta = getHazardMeta(flag.code, flag.rule);
                    return (
                      <div
                        key={flag.code}
                        className="space-y-2 rounded-fp border border-border bg-surface p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded border border-status-hazard/40 bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-status-hazard">
                                {meta.ruleBadge}
                              </span>
                              <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                                {meta.category}
                              </span>
                            </div>
                            <div className="text-xs font-semibold text-ink">
                              {meta.shortTitle}
                            </div>
                            <div className="font-mono text-[10px] text-ink-muted">{flag.code}</div>
                          </div>
                          <StatusBadge status="hazard" label={`EUR ${flag.risk_eur.toLocaleString()}`} />
                        </div>
                        <p className="text-xs text-ink-muted">{flag.text}</p>
                        {flag.citations.map((cit, i) => (
                          <EvidenceCard
                            key={`${flag.code}-${i}`}
                            sourceType="rule"
                            title={`${cit.rule_code} (${cit.source_mode === "tavily_live" ? "Tavily Live" : "Offline Ref"})`}
                            detail={cit.summary}
                            citationUrl={cit.url ?? undefined}
                          />
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {selectedItem && (
              <section className="rounded-fp-lg border border-border bg-surface-elevated p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-ink">Evidence: {selectedItem.label}</h3>
                  <StatusBadge
                    status={selectedItem.status === "untouched" ? "offline" : selectedItem.status}
                  />
                </div>
                {selectedItem.note && <p className="text-xs text-ink-muted">{selectedItem.note}</p>}
                {selectedItem.evidence.length === 0 ? (
                  <p className="text-xs text-ink-muted">No evidence captured for this field yet.</p>
                ) : (
                  <div className="space-y-2">
                    {selectedItem.evidence.map((ev, idx) => (
                      <EvidenceCard
                        key={`${selectedItem.item_id}-ev-${idx}`}
                        sourceType={ev.type === "photo" ? "photo" : "transcript"}
                        title={ev.file ?? (ev.segment ? `Transcript Seg #${ev.segment}` : ev.type)}
                        detail={ev.quote ?? ev.detail ?? "Recorded evidence"}
                        confidence={selectedItem.confidence ?? undefined}
                        thumbnailUrl={ev.file ? resolveImageUrl(ev.file, isRealReonic) : undefined}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}
          </aside>
        </div>
      )}
    </div>
  );

  if (embedded) return body;

  return (
    <SurfaceShell
      mode="planner"
      title="Checklist Review & Send to Reonic HQ"
      subtitle="Verify auto-filled Reonic checklist answers with per-item photo/transcript evidence, review open advisories, and export to Reonic HQ anytime."
      status={source === "live" ? "live" : "offline"}
      statusLabel={source === "live" ? "Live" : "Offline"}
    >
      {body}
    </SurfaceShell>
  );
}
