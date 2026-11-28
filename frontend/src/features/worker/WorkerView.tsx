import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Volume2 } from "lucide-react";
import { CaptureButton, StatusBadge, SurfaceShell } from "@/design-system";
import { ReonicHqExportBar } from "@/features/shared/ReonicHqExportBar";
import { isLoopbackApiBase, postOfflineAuditPhoto, speakAlert, syncQueuedPhotoToBackend } from "@/lib/api";
import {
  analyzePhotoQualityInBrowser,
  createSyntheticDemoPhoto,
  type CanvasQualityResult,
  type SyntheticSampleKind,
} from "@/lib/canvasQuality";
import {
  dataUrlToFile,
  enqueueCapture,
  flushOfflineQueue,
  listQueuedCaptures,
  type QueuedCapture,
} from "@/lib/offlineQueue";
import { ALL_TRADES, getHazardMeta, TRADE_META } from "@/lib/tradeHazardMeta";
import type { OfflineAuditEnvelope, PhotoAction, TradeType } from "@/lib/types";
import { cn } from "@/lib/utils";

const REQUIRED_SLOTS_BY_TRADE: Record<TradeType, string[]> = {
  PV: [
    "photos_roof_surfaces",
    "photo_roof_tile_closeup",
    "photos_meter_cabinet",
    "photo_house_connection_box",
    "photo_equipotential_bonding",
  ],
  BATTERY: ["photos_meter_cabinet"],
  HEAT_PUMP: ["photo_heating_system", "photo_heat_pump_location"],
  WALLBOX: ["photo_wallbox_location"],
  HEMS: ["photos_meter_cabinet", "wall_penetration_inside"],
  GRID_REGISTRATION: ["photos_meter_cabinet", "photo_house_connection_box"],
};

const SHORTHAND_CHIPS: Array<{ code: string; snippet: string; ruleBadge?: string }> = [
  { code: "HAK", snippet: "HAK verplombt, Hauptanschlusskasten" },
  { code: "SLS", snippet: "kein SLS Schalter vorhanden" },
  { code: "APZ", snippet: "kein APZ Feld im Schrank" },
  { code: "ZSK", snippet: "ZSK alt, Diazed Schraubsicherungen auf Holzplatte" },
  { code: "PAS", snippet: "PAS Potentialausgleichsschiene geprueft" },
  { code: "WP", snippet: "WP Aussengeraet Abstand <5m zum Nachbarn" },
  { code: "Eternit", snippet: "Eternit Wellplatten Baujahr 1984" },
  {
    code: "Leerrohr",
    ruleBadge: "DIN-18015",
    snippet: "Weisse Wanne Keller, kein Leerrohr, Kernbohrung noetig",
  },
  {
    code: "Steuerbox",
    ruleBadge: "ENWG-14A",
    snippet: "Kein LAN / kein WLAN im Keller fuer HEMS & § 14a Steuerbox",
  },
  {
    code: "Bestands-PV",
    ruleBadge: "VDE-AR-N-4105",
    snippet: "Bestands-PV / Balkonkraftwerk / Solarthermie vorhanden",
  },
];

const DEMO_SAMPLES: Array<{ kind: SyntheticSampleKind; label: string }> = [
  { kind: "diazed_sharp", label: "Old Diazed (Sharp)" },
  { kind: "cabinet_blurry", label: "Blurry Cabinet" },
  { kind: "hak_glare", label: "HAK Flash Glare" },
  { kind: "basement_dark", label: "Too Dark" },
  { kind: "eternit_roof", label: "Eternit 1984" },
  { kind: "gas_boiler_tank", label: "160L Tank Conflict" },
];

interface AuditLogEntry {
  id: string;
  filename: string;
  previewUrl: string;
  quality: CanvasQualityResult;
  envelope: OfflineAuditEnvelope;
  source: "live" | "mock_fallback";
}

export interface WorkerViewProps {
  embedded?: boolean;
}

export function WorkerView({ embedded = false }: WorkerViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [trades, setTrades] = useState<TradeType[]>(["PV", "HEAT_PUMP"]);
  const [capturedSlots, setCapturedSlots] = useState<string[]>(["photos_roof_surfaces"]);
  const [fieldNote, setFieldNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [latest, setLatest] = useState<AuditLogEntry | null>(null);
  const [history, setHistory] = useState<AuditLogEntry[]>([]);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [queued, setQueued] = useState<QueuedCapture[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [resolvedConflicts, setResolvedConflicts] = useState<string[]>([]);
  const [onSiteSigned, setOnSiteSigned] = useState(false);

  useEffect(() => {
    void listQueuedCaptures().then(setQueued);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const requiredSlots = useMemo(() => {
    const set = new Set<string>();
    trades.forEach((t) => REQUIRED_SLOTS_BY_TRADE[t].forEach((s) => set.add(s)));
    return Array.from(set);
  }, [trades]);

  const missingSlots = useMemo(
    () => requiredSlots.filter((s) => !capturedSlots.includes(s)),
    [requiredSlots, capturedSlots]
  );

  const exitReady = missingSlots.length === 0;
  const capturedCount = requiredSlots.length - missingSlots.length;

  const activeConflicts = useMemo(
    () =>
      history.filter(
        (h) =>
          h.envelope.audit.source_conflict.has_conflict && !resolvedConflicts.includes(h.id)
      ),
    [history, resolvedConflicts]
  );

  const collectedHazards = useMemo(() => {
    const byCode = new Map<string, OfflineAuditEnvelope["audit"]["hazards"][number]>();
    history.forEach((h) => {
      h.envelope.audit.hazards.forEach((haz) => byCode.set(haz.code, haz));
    });
    return Array.from(byCode.values());
  }, [history]);

  const buildOnSiteReonicPayload = useCallback(() => {
    const entryBySlot = new Map<string, AuditLogEntry>();
    history.forEach((h) => {
      if (h.envelope.audit.photo_action === "ACCEPT" && !entryBySlot.has(h.envelope.audit.assigned_slot)) {
        entryBySlot.set(h.envelope.audit.assigned_slot, h);
      }
    });
    return {
      format: "reonic-h360-site-visit-report-v1",
      source: "on_site_consultant_copilot",
      exported_at: new Date().toISOString(),
      trades_in_scope: trades,
      pre_departure_gate: {
        passed: missingSlots.length === 0 && activeConflicts.length === 0 && onSiteSigned,
        missing_items: missingSlots,
        unresolved_conflicts: activeConflicts.length,
        signatures_pending: onSiteSigned ? 0 : 1,
      },
      checklist_answers: requiredSlots.map((slot) => {
        const entry = entryBySlot.get(slot);
        const done = capturedSlots.includes(slot);
        return {
          item_id: slot,
          type: "Image",
          status: done ? "filled" : "missing",
          value: entry?.filename ?? (done ? "captured_on_site.jpg" : null),
          evidence: entry
            ? [
                {
                  type: "photo",
                  file: entry.filename,
                  quality: {
                    blur_score: entry.quality.blur_score,
                    glare_ratio: entry.quality.glare_ratio,
                    brightness_mean: entry.quality.brightness_mean,
                  },
                  engine_mode: entry.envelope.engine_mode,
                },
              ]
            : [],
        };
      }),
      field_note: fieldNote || null,
      compliance_flags: collectedHazards,
      total_compliance_risk_eur: collectedHazards.reduce((s, h) => s + (h.risk_eur || 0), 0),
      customer_signature: {
        item_id: "customer_signature",
        status: onSiteSigned ? "filled" : "needs_human",
        mode: onSiteSigned ? "on_site_tablet_confirmation" : "pending_human_signature",
      },
    };
  }, [trades, missingSlots, activeConflicts.length, onSiteSigned, requiredSlots, capturedSlots, history, fieldNote, collectedHazards]);

  const toggleTrade = (trade: TradeType) => {
    setTrades((prev) => {
      if (prev.includes(trade)) {
        return prev.length > 1 ? prev.filter((t) => t !== trade) : prev;
      }
      return [...prev, trade];
    });
  };

  const appendChip = (snippet: string) => {
    setFieldNote((prev) => (prev.trim() ? `${prev.trim()}; ${snippet}` : snippet));
  };

  const runPhotoAudit = async (file: File, noteOverride?: string, visualTag?: string) => {
    setBusy(true);
    try {
      const effectiveNote = noteOverride ?? fieldNote;
      const quality = await analyzePhotoQualityInBrowser(file);
      const { data: envelope, source } = await postOfflineAuditPhoto({
        file,
        quality,
        trades,
        capturedSlots,
        availableSlots: requiredSlots,
        fieldNote: effectiveNote,
        visualTag,
      });

      const entry: AuditLogEntry = {
        id: `${Date.now()}-${file.name}`,
        filename: file.name,
        previewUrl: quality.preview_data_url,
        quality,
        envelope,
        source,
      };
      setLatest(entry);
      setHistory((prev) => [entry, ...prev].slice(0, 6));

      if (source === "mock_fallback") {
        await enqueueCapture({
          filename: file.name,
          mime_type: file.type || "image/jpeg",
          data_url: quality.preview_data_url,
          trades,
          captured_slots: capturedSlots,
          available_slots: requiredSlots,
          field_note: effectiveNote,
          visual_tag: visualTag,
          assigned_slot: envelope.audit.assigned_slot,
          photo_action: envelope.audit.photo_action,
        });
        setQueued(await listQueuedCaptures());
        setSyncNotice("Saved locally to IndexedDB queue for sync when back online.");
      }

      if (envelope.audit.photo_action === "ACCEPT" && envelope.audit.assigned_slot !== "unknown") {
        setCapturedSlots((prev) =>
          prev.includes(envelope.audit.assigned_slot)
            ? prev
            : [...prev, envelope.audit.assigned_slot]
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSyncQueue = async () => {
    setSyncing(true);
    setSyncNotice(null);
    try {
      const result = await flushOfflineQueue(async (item) => {
        const file = dataUrlToFile(item.data_url, item.filename, item.mime_type);
        return syncQueuedPhotoToBackend({
          file,
          trades: item.trades,
          capturedSlots: item.captured_slots,
          availableSlots: item.available_slots,
          fieldNote: item.field_note,
          visualTag: item.visual_tag,
        });
      });
      setQueued(await listQueuedCaptures());
      setSyncNotice(
        result.synced > 0
          ? `Synced ${result.synced} queued capture(s) to FastAPI (${result.remaining} remaining).`
          : `Backend unreachable or offline — ${result.remaining} capture(s) safely kept in local queue.`
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await runPhotoAudit(file);
    e.target.value = "";
  };

  const handleDemoSample = async (kind: SyntheticSampleKind) => {
    const { file, suggestedNote, visualTag } = await createSyntheticDemoPhoto(kind);
    setFieldNote(suggestedNote);
    await runPhotoAudit(file, suggestedNote, visualTag);
  };

  const handleSpeak = async (text: string) => {
    setSpeaking(true);
    try {
      await speakAlert(text);
    } finally {
      setSpeaking(false);
    }
  };

  const progressPct = Math.round((capturedCount / Math.max(1, requiredSlots.length)) * 100);
  const firstMissing = missingSlots[0];
  const latestAudit = latest?.envelope.audit;

  const qualityRows = latest
    ? [
        {
          label: "Blur var",
          value: String(latest.quality.blur_score),
          ok: latest.quality.blur_ok,
          fail: "BLUR",
        },
        {
          label: "Glare",
          value: `${(latest.quality.glare_ratio * 100).toFixed(1)}%`,
          ok: latest.quality.glare_ok,
          fail: "GLARE",
        },
        {
          label: "Bright",
          value: String(latest.quality.brightness_mean),
          ok: latest.quality.brightness_ok,
          fail: "DARK",
        },
      ]
    : [];

  const content = (
    <div className="space-y-10">
      {!embedded && (
        <ReonicHqExportBar
          activeStep={1}
          compact
          missingCount={missingSlots.length}
          conflictCount={activeConflicts.length}
          signaturePendingCount={onSiteSigned ? 0 : 1}
          reportFilename="fieldproof-onsite-reonic-report.json"
          buildReportPayload={buildOnSiteReonicPayload}
          optionalFollowUpAction={
            <Link
              to="/verify/demo"
              className="fp-label border border-border px-2.5 py-1 text-ink no-underline transition-colors duration-150 hover:border-ink"
            >
              Customer link →
            </Link>
          }
        />
      )}

      {/* Connectivity + offline sync queue */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-2">
        <StatusBadge
          status={isOnline ? "live" : "offline"}
          label={isOnline ? "Online · ready to sync" : "Offline · local queue"}
        />
        {queued.length > 0 && (
          <button
            type="button"
            disabled={syncing || (!isOnline && !isLoopbackApiBase())}
            onClick={() => void handleSyncQueue()}
            className="fp-label h-10 border border-ink bg-ink px-3 text-surface transition-opacity duration-150 hover:opacity-90 disabled:opacity-50"
          >
            {syncing ? "Syncing…" : `Sync queue · ${queued.length}`}
          </button>
        )}
        {syncNotice && <p className="fp-micro w-full text-ink-muted">{syncNotice}</p>}
      </div>
      {/* 01 — Exit gate */}
      <section aria-labelledby="fp-exit-gate">
        <SectionHeader
          index={1}
          id="fp-exit-gate"
          label="Basement exit gate"
          aside={
            <StatusBadge
              status={exitReady ? "ok" : "missing"}
              label={exitReady ? "Cleared" : `${missingSlots.length} missing`}
            />
          }
        />

        <div className="flex items-end justify-between gap-4 pt-4">
          <p className="fp-display text-[5.5rem] text-ink">
            {capturedCount}
            <span className="text-ink-muted">/{requiredSlots.length}</span>
          </p>
          <p className="fp-label pb-2 text-right text-ink-muted">
            Required
            <br />
            slots · {progressPct}%
          </p>
        </div>

        {/* Segmented readiness bar: ink = captured, orange = next, hairline = open */}
        <div
          className="mt-3 flex gap-1"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={requiredSlots.length}
          aria-valuenow={capturedCount}
          aria-label="Required slots captured"
        >
          {requiredSlots.map((slot) => (
            <span
              key={slot}
              className={cn(
                "h-3 flex-1",
                capturedSlots.includes(slot)
                  ? "bg-ink"
                  : slot === firstMissing
                    ? "bg-accent"
                    : "border border-border-subtle"
              )}
            />
          ))}
        </div>

        {/* Trades */}
        <div className="mt-6 flex flex-wrap gap-2">
          {ALL_TRADES.map((trade) => {
            const active = trades.includes(trade);
            const meta = TRADE_META[trade];
            return (
              <button
                key={trade}
                type="button"
                aria-pressed={active}
                title={`${trade}: ${meta.description}`}
                onClick={() => toggleTrade(trade)}
                className={cn(
                  "fp-label h-10 border px-3 transition-colors duration-150",
                  active
                    ? "border-ink bg-ink text-surface"
                    : "border-border-subtle text-ink-muted hover:border-ink hover:text-ink"
                )}
              >
                {meta.label}
              </button>
            );
          })}
        </div>

        {/* Slot list */}
        <ol className="mt-6 border-t border-border">
          {requiredSlots.map((slot, i) => {
            const done = capturedSlots.includes(slot);
            const next = slot === firstMissing;
            return (
              <li
                key={slot}
                className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-2 border-b border-border-subtle py-3"
              >
                <span className="fp-label tabular-nums text-ink-muted">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span
                  className={cn(
                    "truncate font-mono text-[13px]",
                    done ? "text-ink-muted line-through decoration-1" : "text-ink"
                  )}
                >
                  {slot}
                </span>
                <span
                  className={cn(
                    "fp-label",
                    done ? "text-status-filled" : next ? "text-accent-text" : "text-ink-muted"
                  )}
                >
                  {done ? "■ Filled" : next ? "→ Next" : "□ Open"}
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      {/* 02 — Field note */}
      <section aria-labelledby="fp-field-note">
        <SectionHeader
          index={2}
          id="fp-field-note"
          label="Field note · shorthand"
          aside={
            fieldNote ? (
              <button
                type="button"
                onClick={() => setFieldNote("")}
                className="fp-label text-ink-muted underline-offset-4 hover:text-ink hover:underline"
              >
                Clear ×
              </button>
            ) : null
          }
        />

        <div className="mt-4 flex flex-wrap gap-2">
          {SHORTHAND_CHIPS.map((chip) => (
            <button
              key={chip.code}
              type="button"
              title={chip.snippet}
              onClick={() => appendChip(chip.snippet)}
              className={cn(
                "fp-label inline-flex h-10 items-center gap-2 border px-3 text-ink transition-colors duration-150 hover:border-ink active:bg-ink active:text-surface",
                chip.ruleBadge ? "border-[var(--fp-status-hazard)]" : "border-border-subtle"
              )}
            >
              <span>+{chip.code}</span>
              {chip.ruleBadge && (
                <span className="rounded bg-surface-muted px-1 py-0.5 text-[10px] font-semibold text-status-hazard">
                  {chip.ruleBadge}
                </span>
              )}
            </button>
          ))}
        </div>

        <label htmlFor="fp-note" className="fp-micro mt-4 block text-ink-muted">
          Note
        </label>
        <textarea
          id="fp-note"
          rows={3}
          value={fieldNote}
          onChange={(e) => setFieldNote(e.target.value)}
          placeholder="ZSK alt, kein SLS, HAK verplombt…"
          className="mt-1 w-full resize-none border border-border bg-transparent px-3 py-2 font-mono text-sm text-ink placeholder:text-ink-muted focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-[var(--fp-accent)]"
        />

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />

        <p className="fp-micro mt-6 text-ink-muted">Test photos · runs on-device blur / glare / brightness QA</p>
        <div className="mt-2 grid grid-cols-2 gap-px border border-border-subtle bg-border-subtle">
          {DEMO_SAMPLES.map((sample, i) => (
            <button
              key={sample.kind}
              type="button"
              disabled={busy}
              onClick={() => handleDemoSample(sample.kind)}
              className="flex min-h-[48px] items-center gap-2 bg-surface px-3 py-2 text-left text-sm text-ink transition-colors duration-150 hover:bg-surface-muted disabled:text-ink-muted"
            >
              <span className="fp-micro tabular-nums text-ink-muted">
                {String.fromCharCode(65 + i)}
              </span>
              <span className="truncate">{sample.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* 03 — Audit result */}
      {latest && latestAudit && (
        <section aria-labelledby="fp-result">
          <SectionHeader
            index={3}
            id="fp-result"
            label="Audit result"
            aside={
              <span className="fp-micro text-ink-muted">
                {latest.envelope.engine_mode === "distil_slm" ? "Edge SLM" : "Rule engine"} ·{" "}
                {latest.envelope.latency_ms}ms
              </span>
            }
          />

          <div className="mt-5 grid grid-cols-[7rem_1fr] gap-4">
            <div className="fp-crop" data-tone={latest.quality.usable ? undefined : "alert"}>
              <img
                src={latest.previewUrl}
                alt={latest.filename}
                className="h-28 w-28 object-cover"
              />
            </div>
            <div className="min-w-0 space-y-2">
              <p className="fp-micro text-ink-muted">Slot</p>
              <p className="truncate font-mono text-[13px] text-ink">{latestAudit.assigned_slot}</p>
              <h2 className="text-[1.75rem] font-bold leading-[1.05] tracking-[-0.03em] text-ink">
                {ACTION_COPY[latestAudit.photo_action]}
              </h2>
              <StatusBadge
                status={latestAudit.photo_action === "ACCEPT" ? "ok" : "conflict"}
                label={latestAudit.photo_action.replace(/_/g, " ")}
              />
            </div>
          </div>

          {/* Photo QA — spec-sheet table */}
          <table className="mt-6 w-full border-collapse">
            <thead>
              <tr className="bg-ink text-surface">
                <th className="fp-micro px-2 py-1.5 text-left font-medium">Check</th>
                <th className="fp-micro px-2 py-1.5 text-right font-medium">Value</th>
                <th className="fp-micro px-2 py-1.5 text-right font-medium">Result</th>
              </tr>
            </thead>
            <tbody>
              {qualityRows.map((row) => (
                <tr key={row.label} className="border-b border-border-subtle">
                  <td className="fp-label px-2 py-2 text-ink-muted">{row.label}</td>
                  <td className="px-2 py-2 text-right font-mono text-[13px] tabular-nums text-ink">
                    {row.value}
                  </td>
                  <td
                    className={cn(
                      "fp-label px-2 py-2 text-right",
                      row.ok ? "text-status-ok" : "text-status-conflict"
                    )}
                  >
                    {row.ok ? "✓ OK" : `≠ ${row.fail}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Hazards */}
          {latestAudit.hazards.length > 0 && (
            <div className="mt-6 space-y-3">
              {latestAudit.hazards.map((h) => {
                const meta = getHazardMeta(h.code, h.rule);
                return (
                  <div key={h.code} className="flex border border-border">
                    <span aria-hidden="true" className="fp-hazard-stripes w-3 shrink-0" />
                    <div className="min-w-0 flex-1 space-y-1 p-3">
                      <p className="fp-label text-ink">
                        ▲ {meta.ruleBadge} — {meta.shortTitle}
                      </p>
                      <p className="fp-micro text-ink-muted">
                        {meta.category} · {h.code}
                      </p>
                      <p className="text-sm leading-snug text-ink-muted">{h.reason}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end justify-between border-l border-border-subtle p-3">
                      <span className="fp-micro text-ink-muted">Risk</span>
                      <span className="font-mono text-sm tabular-nums text-ink">
                        €{h.risk_eur.toLocaleString()}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Source conflict — Said vs Shows */}
          {latestAudit.source_conflict.has_conflict && (
            <div className="mt-6 border-2 border-[var(--fp-status-conflict)]">
              <div
                className="fp-label flex items-center justify-between px-3 py-2"
                style={{
                  backgroundColor: "var(--fp-status-conflict)",
                  color: "var(--fp-status-conflict-fg)",
                }}
              >
                <span>Said</span>
                <span aria-hidden="true">≠</span>
                <span>Shows</span>
              </div>
              <p className="p-3 text-sm leading-snug text-ink">
                {latestAudit.source_conflict.detail}
              </p>
              <div className="flex justify-end border-t border-border-subtle p-3">
                {!resolvedConflicts.includes(latest.id) ? (
                  <button
                    type="button"
                    onClick={() => setResolvedConflicts((prev) => [...prev, latest.id])}
                    className="fp-label h-10 border border-ink px-3 text-ink transition-colors duration-150 active:bg-ink active:text-surface"
                  >
                    Confirm photo fact
                  </button>
                ) : (
                  <StatusBadge status="filled" label="Resolved" />
                )}
              </div>
            </div>
          )}

          {/* Spoken prompt */}
          <figure className="mt-6 border-l-2 border-ink pl-4">
            <blockquote className="text-xl font-medium leading-tight tracking-[-0.01em] text-ink">
              “{latestAudit.spoken_prompt}”
            </blockquote>
            <figcaption className="mt-3">
              <button
                type="button"
                disabled={speaking}
                onClick={() => handleSpeak(latestAudit.spoken_prompt)}
                className="fp-label inline-flex h-10 items-center gap-2 border border-border px-3 text-ink transition-colors duration-150 active:bg-ink active:text-surface disabled:text-ink-muted"
              >
                <Volume2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                {speaking ? "Speaking…" : "Speak alert"}
              </button>
            </figcaption>
          </figure>
        </section>
      )}

      {/* 04 — Homeowner sign-off */}
      <section aria-labelledby="fp-signoff">
        <SectionHeader
          index={4}
          id="fp-signoff"
          label="Homeowner sign-off"
          aside={
            <StatusBadge
              status={onSiteSigned ? "filled" : "needs_human"}
              label={onSiteSigned ? "Signed" : "Pending"}
            />
          }
        />
        <label className="mt-4 flex min-h-[48px] cursor-pointer items-center gap-3 border border-border-subtle px-3 py-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={onSiteSigned}
            onChange={(e) => setOnSiteSigned(e.target.checked)}
            className="h-5 w-5 accent-[var(--fp-accent)]"
          />
          <span>Homeowner verified findings and signed before departure</span>
        </label>
        <Link
          to="/planner"
          className="fp-label mt-3 inline-block text-ink underline-offset-4 hover:underline"
        >
          Checklist review & Reonic export →
        </Link>
      </section>

      {/* 05 — Capture queue */}
      {history.length > 1 && (
        <section aria-labelledby="fp-queue">
          <SectionHeader
            index={5}
            id="fp-queue"
            label={`Capture queue · ${history.length}`}
            aside={<span className="fp-micro text-ink-muted">○ Offline-ready</span>}
          />
          <ul className="mt-2">
            {history.slice(1).map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 border-b border-border-subtle py-2.5"
              >
                <span className="truncate font-mono text-[13px] text-ink">{item.filename}</span>
                <StatusBadge
                  status={item.envelope.audit.photo_action === "ACCEPT" ? "ok" : "missing"}
                  label={item.envelope.audit.photo_action === "ACCEPT" ? "Accepted" : "Retake"}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Pinned capture action */}
      <div className="sticky bottom-0 -mx-4 border-t border-border bg-surface px-4 py-3">
        <CaptureButton
          label={busy ? "Auditing" : "Capture photo"}
          busy={busy}
          onClick={() => fileInputRef.current?.click()}
          className="min-h-[64px] w-full text-sm"
        />
      </div>
    </div>
  );

  if (embedded) return content;

  return (
    <SurfaceShell
      mode="worker"
      surfaceOverride="light"
      title="Site capture"
      subtitle="Zero-signal · on-device photo QA · edge audit"
      status={isOnline && latest?.source === "live" ? "live" : "offline"}
      statusLabel={
        !isOnline
          ? `Offline · ${queued.length} queued`
          : latest?.source === "live"
            ? "Live"
            : `Online · ${queued.length} queued`
      }
    >
      {content}
    </SurfaceShell>
  );
}

const ACTION_COPY: Record<PhotoAction, string> = {
  ACCEPT: "Photo accepted",
  RETAKE_PHOTO: "Retake photo",
  OPEN_COVER_AND_RETAKE: "Open cover, retake",
  ASK_MAIN_FUSE_RATING: "Ask main fuse rating",
};

function SectionHeader({
  index,
  id,
  label,
  aside,
}: {
  index: number;
  id: string;
  label: string;
  aside?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border pb-2">
      <h2 id={id} className="fp-label flex items-baseline gap-3 text-ink">
        <span className="tabular-nums text-ink-muted">{String(index).padStart(2, "0")}</span>
        <span>{label}</span>
      </h2>
      {aside}
    </div>
  );
}
