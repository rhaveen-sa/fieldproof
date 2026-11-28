import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  CloudUpload,
  PenTool,
  RotateCcw,
  ShieldAlert,
  Volume2,
  Wifi,
  WifiOff,
} from "lucide-react";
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
import type { OfflineAuditEnvelope, TradeType } from "@/lib/types";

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

  const content = (
    <div className="mx-auto max-w-md space-y-4">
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
              className="rounded border border-border bg-surface-elevated px-2.5 py-1 font-medium text-ink no-underline hover:bg-surface-muted"
            >
              Optional Customer Link →
            </Link>
          }
        />
      )}

      {/* Live Offline / Online Pill + Queued Sync Bar */}
      <section className="rounded-fp-lg border border-border bg-surface-elevated p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            {isOnline ? (
              <Wifi className="h-4 w-4 text-status-live" />
            ) : (
              <WifiOff className="h-4 w-4 text-status-missing" />
            )}
            <StatusBadge
              status={isOnline ? "live" : "offline"}
              label={isOnline ? "Online • Ready to Sync" : "Offline • Basement PWA Queue"}
            />
          </div>
          {queued.length > 0 && (
            <button
              type="button"
              disabled={syncing || (!isOnline && !isLoopbackApiBase())}
              onClick={() => void handleSyncQueue()}
              className="inline-flex items-center gap-1.5 rounded-fp border border-border bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground hover:opacity-90 disabled:opacity-50"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              <span>
                {syncing ? "Syncing..." : `Sync Queued Captures (${queued.length})`}
              </span>
            </button>
          )}
        </div>
        {syncNotice && <p className="text-[11px] text-ink-muted">{syncNotice}</p>}
      </section>

      {/* Exit Gate Counter */}
      <section className="rounded-fp-lg border border-border bg-surface-elevated p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              Basement Exit Gate
            </p>
            <h2 className="text-lg font-semibold text-ink">
              {capturedCount} / {requiredSlots.length} Required Slots
            </h2>
          </div>
          <StatusBadge
            status={exitReady ? "ok" : "missing"}
            label={exitReady ? "Cleared to Leave" : `${missingSlots.length} Missing`}
          />
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
          <div
            className="h-full rounded-full bg-status-ok transition-all"
            style={{
              width: `${Math.round((capturedCount / Math.max(1, requiredSlots.length)) * 100)}%`,
            }}
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {ALL_TRADES.map((trade) => {
            const active = trades.includes(trade);
            const meta = TRADE_META[trade];
            return (
              <button
                key={trade}
                type="button"
                title={`${trade}: ${meta.description}`}
                onClick={() => toggleTrade(trade)}
                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors ${
                  active
                    ? "border-accent bg-accent text-accent-foreground"
                    : "border-border bg-surface text-ink-muted hover:text-ink"
                }`}
              >
                {meta.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {requiredSlots.map((slot) => {
            const done = capturedSlots.includes(slot);
            return (
              <span
                key={slot}
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] ${
                  done
                    ? "border-status-filled/40 bg-surface text-status-filled"
                    : "border-border bg-surface-muted text-ink-muted"
                }`}
              >
                {done && <CheckCircle2 className="h-3 w-3" />}
                {slot}
              </span>
            );
          })}
        </div>
      </section>

      {/* Field Note + German Shorthand Quick Chips */}
      <section className="rounded-fp-lg border border-border bg-surface-elevated p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-ink">Field Note & German Shorthand</h3>
          {fieldNote && (
            <button
              type="button"
              onClick={() => setFieldNote("")}
              className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"
            >
              <RotateCcw className="h-3 w-3" />
              Clear
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SHORTHAND_CHIPS.map((chip) => (
            <button
              key={chip.code}
              type="button"
              title={chip.snippet}
              onClick={() => appendChip(chip.snippet)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-xs font-medium transition-colors ${
                chip.ruleBadge
                  ? "border-status-hazard/40 bg-surface text-ink hover:bg-surface-muted"
                  : "border-border bg-surface text-ink hover:bg-surface-muted"
              }`}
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

        <textarea
          rows={2}
          value={fieldNote}
          onChange={(e) => setFieldNote(e.target.value)}
          placeholder="Tap chips above or type basement note (e.g. ZSK alt, kein SLS, HAK verplombt)..."
          className="w-full rounded-fp border border-border bg-surface px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent"
        />

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />

        <CaptureButton
          label={busy ? "Checking Canvas + Auditing..." : "Capture / Upload Site Photo"}
          busy={busy}
          onClick={() => fileInputRef.current?.click()}
          className="w-full"
        />

        <div className="space-y-1.5 pt-1">
          <p className="text-[11px] font-medium text-ink-muted">
            Instant synthetic site test photos (runs real HTML5 Canvas blur/glare/brightness check):
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {DEMO_SAMPLES.map((sample) => (
              <button
                key={sample.kind}
                type="button"
                disabled={busy}
                onClick={() => handleDemoSample(sample.kind)}
                className="flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1.5 text-left text-xs text-ink hover:bg-surface-muted disabled:opacity-50"
              >
                <Camera className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                <span className="truncate">{sample.label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Latest Live Canvas + Offline Audit Result */}
      {latest && (
        <section className="rounded-fp-lg border border-border bg-surface-elevated p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={latest.previewUrl}
                alt={latest.filename}
                className="h-14 w-16 shrink-0 rounded-md border border-border object-cover"
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-ink">{latest.filename}</p>
                <p className="font-mono text-[11px] text-ink-muted">
                  Slot: {latest.envelope.audit.assigned_slot}
                </p>
                <p className="text-[11px] text-ink-muted">
                  {latest.envelope.engine_mode} • {latest.envelope.latency_ms}ms (canvas{" "}
                  {latest.quality.duration_ms}ms)
                </p>
              </div>
            </div>
            <StatusBadge
              status={latest.envelope.audit.photo_action === "ACCEPT" ? "ok" : "conflict"}
              label={latest.envelope.audit.photo_action}
            />
          </div>

          {/* Canvas Quality Telemetry */}
          <div className="grid grid-cols-3 gap-2 font-mono text-xs">
            <div className="rounded border border-border bg-surface p-2">
              <div className="text-[10px] text-ink-muted">Blur Var</div>
              <div className={latest.quality.blur_ok ? "text-status-ok" : "text-status-conflict"}>
                {latest.quality.blur_score} ({latest.quality.blur_ok ? "OK" : "BLUR"})
              </div>
            </div>
            <div className="rounded border border-border bg-surface p-2">
              <div className="text-[10px] text-ink-muted">Glare %</div>
              <div className={latest.quality.glare_ok ? "text-status-ok" : "text-status-conflict"}>
                {(latest.quality.glare_ratio * 100).toFixed(1)}% ({latest.quality.glare_ok ? "OK" : "GLARE"})
              </div>
            </div>
            <div className="rounded border border-border bg-surface p-2">
              <div className="text-[10px] text-ink-muted">Brightness</div>
              <div
                className={latest.quality.brightness_ok ? "text-status-ok" : "text-status-conflict"}
              >
                {latest.quality.brightness_mean} ({latest.quality.brightness_ok ? "OK" : "BAD"})
              </div>
            </div>
          </div>

          {/* Hazards */}
          {latest.envelope.audit.hazards.length > 0 && (
            <div className="space-y-2">
              {latest.envelope.audit.hazards.map((h) => {
                const meta = getHazardMeta(h.code, h.rule);
                return (
                  <div
                    key={h.code}
                    className="flex items-start justify-between gap-2 rounded-fp border border-border bg-surface p-2.5"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-status-hazard" />
                      <div className="min-w-0 space-y-1 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded border border-status-hazard/40 bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-status-hazard">
                            {meta.ruleBadge}
                          </span>
                          <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                            {meta.category}
                          </span>
                          <span className="font-semibold text-ink">{meta.shortTitle}</span>
                        </div>
                        <p className="text-ink-muted">{h.reason}</p>
                        <p className="font-mono text-[10px] text-ink-muted">{h.code}</p>
                      </div>
                    </div>
                    <StatusBadge status="hazard" label={`EUR ${h.risk_eur.toLocaleString()}`} />
                  </div>
                );
              })}
            </div>
          )}

          {/* Source Conflict */}
          {latest.envelope.audit.source_conflict.has_conflict && (
            <div className="flex items-start justify-between gap-2 rounded-fp border border-border bg-surface p-2.5 text-xs">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-status-conflict" />
                <div>
                  <div className="font-semibold text-status-conflict">Source Conflict Flagged</div>
                  <p className="text-ink-muted">{latest.envelope.audit.source_conflict.detail}</p>
                </div>
              </div>
              {!resolvedConflicts.includes(latest.id) ? (
                <button
                  type="button"
                  onClick={() => setResolvedConflicts((prev) => [...prev, latest.id])}
                  className="shrink-0 rounded border border-border bg-surface-elevated px-2 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted"
                >
                  Confirm Photo Fact
                </button>
              ) : (
                <StatusBadge status="filled" label="Resolved" />
              )}
            </div>
          )}

          {/* Spoken Alert */}
          <div className="flex items-center justify-between gap-2 rounded-fp border border-border bg-surface p-3">
            <p className="text-xs leading-relaxed text-ink">
              &ldquo;{latest.envelope.audit.spoken_prompt}&rdquo;
            </p>
            <button
              type="button"
              disabled={speaking}
              onClick={() => handleSpeak(latest.envelope.audit.spoken_prompt)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-fp border border-border bg-surface-elevated px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>{speaking ? "Speaking..." : "Speak Alert"}</span>
            </button>
          </div>
        </section>
      )}

      {/* On-Site Customer Sign-Off & Pre-Departure Footer */}
      <section className="rounded-fp-lg border border-border bg-surface-elevated p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-ink">
            <PenTool className="h-3.5 w-3.5 text-status-human" />
            <span>On-Site Homeowner Confirmation</span>
          </div>
          <StatusBadge
            status={onSiteSigned ? "filled" : "needs_human"}
            label={onSiteSigned ? "Signed On Site" : "Signature Pending"}
          />
        </div>
        <label className="flex cursor-pointer items-center gap-2 rounded-fp border border-border bg-surface px-3 py-2 text-xs text-ink">
          <input
            type="checkbox"
            checked={onSiteSigned}
            onChange={(e) => setOnSiteSigned(e.target.checked)}
            className="h-4 w-4 accent-current"
          />
          <span>Homeowner verified findings & signed on tablet before departure</span>
        </label>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
          <span>Ready for full Reonic checklist reconciliation?</span>
          <Link
            to="/planner"
            className="font-medium text-ink underline hover:opacity-80"
          >
            Open Checklist Review & Reonic HQ Export →
          </Link>
        </div>
      </section>

      {/* Recent Captures */}
      {history.length > 1 && (
        <section className="rounded-fp-lg border border-border bg-surface-elevated p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span className="font-medium">Capture Queue History ({history.length})</span>
            <span className="inline-flex items-center gap-1">
              <WifiOff className="h-3 w-3" /> Offline-ready
            </span>
          </div>
          <div className="space-y-1.5">
            {history.slice(1).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded border border-border bg-surface px-2.5 py-1.5 text-xs"
              >
                <span className="truncate text-ink">{item.filename}</span>
                <StatusBadge
                  status={item.envelope.audit.photo_action === "ACCEPT" ? "ok" : "missing"}
                  label={item.envelope.audit.photo_action}
                />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );

  if (embedded) return content;

  return (
    <SurfaceShell
      mode="worker"
      title="On-Site Consultant Checklist Copilot"
      subtitle="Auto-fill Reonic's checklist on site, catch blurry photos & compliance hazards offline, and pass the Pre-Departure Gate before leaving."
      status={isOnline && latest?.source === "live" ? "live" : "offline"}
      statusLabel={
        !isOnline
          ? `Offline PWA (${queued.length} queued)`
          : latest?.source === "live"
          ? "Edge API Live"
          : `Online • ${queued.length} Queued`
      }
    >
      {content}
    </SurfaceShell>
  );
}
