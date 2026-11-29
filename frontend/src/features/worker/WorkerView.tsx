import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Images } from "lucide-react";
import { CaptureButton, SurfaceShell } from "@/design-system";
import { ReonicHqExportBar } from "@/features/shared/ReonicHqExportBar";
import {
  finishVisitAndReconcile,
  isLoopbackApiBase,
  isStandaloneMobileMode,
  postOfflineAuditPhoto,
  syncQueuedPhotoToBackend,
  transcribeVoiceNote,
} from "@/lib/api";
import {
  analyzePhotoQualityInBrowser,
  createSyntheticDemoPhoto,
  type CanvasQualityResult,
  type SyntheticSampleKind,
} from "@/lib/canvasQuality";
import { DEMO_VISITS } from "@/lib/mockData";
import {
  dataUrlToFile,
  enqueueCapture,
  flushOfflineQueue,
  listQueuedCaptures,
  type QueuedCapture,
} from "@/lib/offlineQueue";
import { ALL_TRADES, getHazardMeta, TRADE_META } from "@/lib/tradeHazardMeta";
import type {
  OfflineAuditEnvelope,
  PhotoAction,
  TradeType,
  TranscriptSegment,
  VisitAuditResult,
  VoiceTranscribeResponse,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { DeviceDictation, isDeviceDictationAvailable, type DictationLanguage } from "./deviceDictation";
import { LiveTranscriptionStream } from "./liveTranscription";
import { StartInspection } from "./StartInspection";
import { useVoiceRecorder } from "./useVoiceRecorder";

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
  { kind: "finger_lens", label: "Finger on Lens" },
  { kind: "blurred_plate", label: "Blurred Numbers" },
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
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const standaloneMobile = isStandaloneMobileMode();
  const [visitId, setVisitId] = useState("visit_01");
  const [auditError, setAuditError] = useState<string | null>(null);
  const [keptAnywayIds, setKeptAnywayIds] = useState<string[]>([]);
  const [verifyingVisit, setVerifyingVisit] = useState(false);
  const [verifiedResult, setVerifiedResult] = useState<VisitAuditResult | null>(null);
  const [verifiedSource, setVerifiedSource] = useState<"live" | "mock_fallback" | null>(null);
  const [trades, setTrades] = useState<TradeType[]>(["PV", "HEAT_PUMP"]);
  const [capturedSlots, setCapturedSlots] = useState<string[]>(["photos_roof_surfaces"]);
  const [fieldNote, setFieldNote] = useState("");
  const [busy, setBusy] = useState(false);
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
  const [phase, setPhase] = useState<"start" | "inspecting">("start");
  const [starting, setStarting] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [recordingNotice, setRecordingNotice] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<VoiceTranscribeResponse | null>(null);
  const audioRef = useRef<Blob | null>(null);
  const liveRef = useRef<LiveTranscriptionStream | null>(null);
  const dictationRef = useRef<DeviceDictation | null>(null);
  const partialAudioRef = useRef<Blob | null>(null);
  const deviceSegmentsRef = useRef<TranscriptSegment[]>([]);
  const liveWordsRef = useRef<TranscriptSegment[]>([]);
  const startedAtRef = useRef(0);
  const offlineRef = useRef(false);
  const recActiveRef = useRef(false);
  const [recActive, setRecActive] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [dictationLang, setDictationLang] = useState<DictationLanguage>(() =>
    typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("en") ? "en" : "de"
  );
  const recorder = useVoiceRecorder();

  useEffect(() => {
    if (!recActive) return;
    const id = window.setInterval(() => setElapsedMs(Date.now() - startedAtRef.current), 250);
    return () => window.clearInterval(id);
  }, [recActive]);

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
      if (
        (h.envelope.audit.photo_action === "ACCEPT" || keptAnywayIds.includes(h.id)) &&
        !entryBySlot.has(h.envelope.audit.assigned_slot)
      ) {
        entryBySlot.set(h.envelope.audit.assigned_slot, h);
      }
    });
    const openWarnings: string[] = [];
    if (missingSlots.length > 0) {
      openWarnings.push(`${missingSlots.length} missing item${missingSlots.length === 1 ? "" : "s"}`);
    }
    if (activeConflicts.length > 0) {
      openWarnings.push(
        `${activeConflicts.length} unresolved conflict${activeConflicts.length === 1 ? "" : "s"}`
      );
    }
    if (!onSiteSigned) {
      openWarnings.push("1 signature pending");
    }
    const isComplete = openWarnings.length === 0;
    return {
      format: "reonic-h360-site-visit-report-v1",
      source: "on_site_consultant_copilot",
      exported_at: new Date().toISOString(),
      submission_mode: isComplete ? "complete" : "submitted_with_warnings",
      open_warnings: openWarnings,
      trades_in_scope: trades,
      advisory_readiness: {
        complete: isComplete,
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
                  kept_with_qa_warning: keptAnywayIds.includes(entry.id),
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
      transcript: transcript?.mode === "gradium_live"
        ? { text: transcript.text, segments: transcript.segments ?? [], language: transcript.language }
        : null,
      compliance_flags: collectedHazards,
      total_compliance_risk_eur: collectedHazards.reduce((s, h) => s + (h.risk_eur || 0), 0),
      customer_signature: {
        item_id: "customer_signature",
        status: onSiteSigned ? "filled" : "needs_human",
        mode: onSiteSigned ? "on_site_tablet_confirmation" : "pending_human_signature",
      },
    };
  }, [trades, missingSlots, activeConflicts.length, onSiteSigned, requiredSlots, capturedSlots, history, keptAnywayIds, fieldNote, collectedHazards, transcript]);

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
    setAuditError(null);
    try {
      const spoken = transcript?.text ?? liveWordsRef.current.map((w) => w.text.trim()).join(" ");
      const liveNote = [fieldNote, spoken].filter(Boolean).join("; ");
      const effectiveNote = noteOverride ?? liveNote;
      const quality = await analyzePhotoQualityInBrowser(file);
      const { data: envelope, source } = await postOfflineAuditPhoto({
        file,
        quality,
        trades,
        capturedSlots,
        availableSlots: requiredSlots,
        fieldNote: effectiveNote,
        visualTag,
        visitId,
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
        setSyncNotice(
          standaloneMobile
            ? "Audited on-device (<50ms) and saved to local mobile queue."
            : "Saved locally to IndexedDB queue for sync when back online."
        );
      }

      if (envelope.audit.photo_action === "ACCEPT" && envelope.audit.assigned_slot !== "unknown") {
        setCapturedSlots((prev) =>
          prev.includes(envelope.audit.assigned_slot)
            ? prev
            : [...prev, envelope.audit.assigned_slot]
        );
      }
    } catch (err) {
      setAuditError(
        err instanceof Error
          ? `Could not analyze photo on this device: ${err.message}`
          : "Could not analyze selected photo. Try another photo or one of the test samples."
      );
    } finally {
      setBusy(false);
    }
  };

  const keepPhotoAnyway = (entry: AuditLogEntry) => {
    setKeptAnywayIds((prev) => [...prev, entry.id]);
    const slot = entry.envelope.audit.assigned_slot;
    if (slot && slot !== "unknown") {
      setCapturedSlots((prev) => (prev.includes(slot) ? prev : [...prev, slot]));
    }
  };

  const handleFinishVisitGemini = async () => {
    setVerifyingVisit(true);
    try {
      const notes = [transcript?.text?.trim(), fieldNote.trim()].filter((n): n is string => Boolean(n));
      const res = await finishVisitAndReconcile(visitId, { voiceNotes: notes });
      setVerifiedResult(res.data);
      setVerifiedSource(res.source);
    } finally {
      setVerifyingVisit(false);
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
          visitId,
        });
      });
      setQueued(await listQueuedCaptures());
      setSyncNotice(
        result.synced > 0
          ? `Synced ${result.synced} queued capture(s) to ${visitId} (${result.remaining} remaining).`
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

  const progressPct = Math.round((capturedCount / Math.max(1, requiredSlots.length)) * 100);
  const firstMissing = missingSlots[0];
  const latestAudit = latest?.envelope.audit;
  const qaIssues = latest
    ? [
        !latest.quality.blur_ok && "blurry",
        !latest.quality.glare_ok && "glare",
        !latest.quality.brightness_ok && "too dark",
        latest.quality.obstruction_ok === false && "lens covered",
        latest.quality.text_legible_ok === false && "text not legible",
      ].filter((x): x is string => Boolean(x))
    : [];

  const startOfflineCapture = async (startedAt: number, lang: DictationLanguage) => {
    if (await isDeviceDictationAvailable()) {
      const dictation = new DeviceDictation(lang, startedAt);
      if (await dictation.start()) {
        dictationRef.current = dictation;
        setRecordingNotice("No signal. Using the phone's own dictation.");
        return true;
      }
    }
    return false;
  };

  /** Gradium unreachable (at start or mid-visit): switch to phone dictation, else keep the WAV for later. */
  const goOffline = async () => {
    if (offlineRef.current || !recActiveRef.current) return;
    offlineRef.current = true;
    liveRef.current = null;
    if (await isDeviceDictationAvailable()) {
      // Native recognizers need the mic to themselves: keep the audio captured so far, then hand over.
      const rec = await recorder.stop();
      partialAudioRef.current = rec.audio;
      if (await startOfflineCapture(startedAtRef.current, dictationLang)) return;
    }
    setRecordingNotice("No signal. Recording is kept and transcribed when you're back online.");
  };

  const handleStart = async (withRecording: boolean) => {
    setStarting(true);
    setRecordingNotice(null);
    try {
      if (withRecording) {
        const startedAt = Date.now();
        startedAtRef.current = startedAt;
        liveWordsRef.current = [];
        partialAudioRef.current = null;
        deviceSegmentsRef.current = [];
        const offline = typeof navigator !== "undefined" && !navigator.onLine;
        offlineRef.current = offline;

        let ok = false;
        if (offline) {
          ok = await startOfflineCapture(startedAt, dictationLang);
          if (!ok) {
            ok = await recorder.start();
            if (ok) setRecordingNotice("No signal. Recording is kept and transcribed when you're back online.");
          }
        } else {
          const live = new LiveTranscriptionStream({
            language: dictationLang,
            onSegment: (seg) => {
              liveWordsRef.current.push(seg);
            },
            onError: () => void goOffline(),
          });
          ok = await recorder.start((pcm) => live.send(pcm));
          if (ok) {
            liveRef.current = live;
            live.start();
          }
        }
        if (ok) {
          recActiveRef.current = true;
          setRecActive(true);
          setElapsedMs(0);
        } else {
          setRecordingNotice("Microphone unavailable. Continuing without recording.");
        }
      }
      setPhase("inspecting");
    } finally {
      setStarting(false);
    }
  };

  /** Merge Gradium (from WAV upload or live words) with any phone-dictation lines. */
  const runTranscription = async () => {
    const deviceSegments = deviceSegmentsRef.current;
    const audio = audioRef.current;
    setTranscribing(true);
    try {
      let gradium: VoiceTranscribeResponse | null = null;
      if (audio) {
        const res = await transcribeVoiceNote(audio, { language: dictationLang, visitId });
        if (res.mode === "gradium_live") {
          gradium = res;
          audioRef.current = null;
        } else {
          gradium = res; // carries the error message
        }
      }
      const gradiumOk = gradium?.mode === "gradium_live";
      let gradiumSegments: TranscriptSegment[] = gradiumOk ? (gradium?.segments ?? []) : [];
      if (!gradiumOk && liveWordsRef.current.length) {
        const words = liveWordsRef.current;
        gradiumSegments = [
          {
            text: words.map((w) => w.text.trim()).join(" "),
            start_s: words[0].start_s,
            stop_s: words[words.length - 1].stop_s,
          },
        ];
      }
      const segments = [...gradiumSegments, ...deviceSegments].sort((a, b) => a.start_s - b.start_s);
      if (segments.length === 0) {
        if (gradiumOk) setRecordingNotice(null);
        setTranscript(
          gradium ?? { text: "", segments: [], mode: "offline_fallback", provider: "none", error: "Nothing was transcribed" }
        );
        return;
      }
      if (!audioRef.current) setRecordingNotice(null);
      setTranscript({
        ...(gradiumOk ? gradium : {}),
        text: segments.map((seg) => seg.text).join(" "),
        segments,
        mode: gradiumOk ? "gradium_live" : "device_dictation",
        provider: gradiumOk ? "gradium" : "device",
        // Surface that a Gradium pass is still pending for the recorded part.
        error: audioRef.current ? (gradium?.error ?? "Gradium unreachable") : null,
      });
    } finally {
      setTranscribing(false);
    }
  };

  const handleStopRecording = async () => {
    recActiveRef.current = false;
    setRecActive(false);
    const rec = recorder.status === "recording" ? await recorder.stop() : null;
    const dictation = dictationRef.current;
    dictationRef.current = null;
    const live = liveRef.current;
    liveRef.current = null;

    setTranscribing(true);
    try {
      deviceSegmentsRef.current = dictation ? await dictation.stop() : [];
      const streamed = live ? await live.finish() : null;
      if (streamed && deviceSegmentsRef.current.length === 0) {
        setRecordingNotice(null);
        setTranscript(streamed);
        return;
      }
      if (live?.error) console.warn("Live transcription failed, falling back:", live.error);
    } finally {
      setTranscribing(false);
    }
    // Stream failed or we were offline: upload whatever audio we kept, plus phone-dictation lines.
    audioRef.current = rec?.audio ?? partialAudioRef.current;
    partialAudioRef.current = null;
    await runTranscription();
  };

  const recording = recActive;
  const transcriptFailed = transcript !== null && transcript.mode === "offline_fallback";
  const transcriptPending = transcript !== null && !transcriptFailed && Boolean(transcript.error) && Boolean(audioRef.current);

  if (phase === "start") {
    const start = (
      <StartInspection
        embedded={embedded}
        starting={starting}
        language={dictationLang}
        onLanguageChange={setDictationLang}
        onStart={(r) => void handleStart(r)}
      />
    );
    if (embedded) return start;
    return (
      <SurfaceShell mode="worker" surfaceOverride="light">
        {start}
      </SurfaceShell>
    );
  }

  const content = (
    <div className="flex flex-col gap-10">
      {/* Recording state */}
      <div className="flex items-center justify-between gap-3">
        {recording ? (
          <p className="fp-label flex items-center gap-2 text-ink">
            <span aria-hidden="true" className="h-2.5 w-2.5 animate-pulse rounded-full bg-[var(--fp-danger)]" />
            Recording · {formatElapsed(elapsedMs)}
          </p>
        ) : (
          <p className="fp-label text-ink-muted">
            {transcribing ? "Transcribing…" : "Not recording"}
          </p>
        )}
        {recording && (
          <button
            type="button"
            onClick={() => void handleStopRecording()}
            className="fp-label min-h-[44px] px-2 text-ink underline-offset-4 hover:underline"
          >
            Stop
          </button>
        )}
      </div>
      {recordingNotice && <p className="-mt-8 text-sm text-ink-muted">{recordingNotice}</p>}

      {/* Progress */}
      <section aria-label="Photo progress">
        <p className="fp-display text-[5rem] text-ink">
          {capturedCount}
          <span className="text-ink-muted">/{requiredSlots.length}</span>
        </p>
        <p className="fp-label mt-2 text-ink-muted">Photos taken</p>
        <div
          className="mt-4 h-1.5 w-full bg-surface-muted"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={requiredSlots.length}
          aria-valuenow={capturedCount}
          aria-label="Required photos captured"
        >
          <div
            className="h-full bg-ink transition-[width] duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <p className="mt-5 text-lg leading-snug text-ink">
          {firstMissing ? (
            <>
              <span className="text-ink-muted">Next: </span>
              {humanizeSlot(firstMissing)}
            </>
          ) : (
            "All photos taken."
          )}
        </p>
      </section>

      {/* Latest result */}
      {auditError && <p className="-mt-6 text-sm leading-snug text-status-conflict">{auditError}</p>}
      {latest && latestAudit && (
        <section aria-label="Latest photo result" className="space-y-4">
          <div className="flex items-center gap-4">
            <img
              src={latest.previewUrl}
              alt={latest.filename}
              className="h-16 w-16 shrink-0 object-cover"
            />
            <div className="min-w-0">
              <p
                className={cn(
                  "text-xl font-bold leading-tight tracking-[-0.02em]",
                  latestAudit.photo_action === "ACCEPT" ? "text-ink" : "text-accent-text"
                )}
              >
                {ACTION_COPY[latestAudit.photo_action]}
              </p>
              <p className="mt-1 truncate text-sm text-ink-muted">
                {humanizeSlot(latestAudit.assigned_slot)}
                {qaIssues.length > 0 && <> · {qaIssues.join(", ")}</>}
              </p>
            </div>
          </div>

          {latestAudit.photo_action !== "ACCEPT" &&
            (keptAnywayIds.includes(latest.id) ? (
              <p className="fp-label text-ink-muted">✓ Kept with QA warning</p>
            ) : (
              <button
                type="button"
                onClick={() => keepPhotoAnyway(latest)}
                className="fp-label -mt-2 min-h-[44px] text-ink underline underline-offset-4"
              >
                Keep photo anyway
              </button>
            ))}

          {latestAudit.hazards.map((h) => {
            const meta = getHazardMeta(h.code, h.rule);
            return (
              <div key={h.code} className="flex gap-3">
                <span aria-hidden="true" className="fp-hazard-stripes w-1.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-base font-semibold text-ink">▲ {meta.shortTitle}</p>
                  <p className="mt-0.5 text-sm leading-snug text-ink-muted">
                    {meta.ruleBadge} · {h.reason} · €{h.risk_eur.toLocaleString()}
                  </p>
                </div>
              </div>
            );
          })}

          {latestAudit.source_conflict.has_conflict && !resolvedConflicts.includes(latest.id) && (
            <div className="space-y-2">
              <p className="text-sm leading-snug text-ink">
                <span className="font-semibold text-status-conflict">≠ Said vs. shows: </span>
                {latestAudit.source_conflict.detail}
              </p>
              <button
                type="button"
                onClick={() => setResolvedConflicts((prev) => [...prev, latest.id])}
                className="fp-label min-h-[44px] text-ink underline underline-offset-4"
              >
                Trust the photo
              </button>
            </div>
          )}

          <p className="text-base leading-snug text-ink-muted">{latestAudit.spoken_prompt}</p>
        </section>
      )}

      {/* Transcript (after recording ends) */}
      {transcriptFailed && (
        <div className="space-y-2">
          <p className="text-sm leading-snug text-ink-muted">
            Transcription failed{transcript?.error ? `: ${transcript.error}` : "."} The recording is
            kept on this phone.
          </p>
          {audioRef.current && (
            <button
              type="button"
              disabled={transcribing}
              onClick={() => void runTranscription()}
              className="fp-label min-h-[44px] text-ink underline underline-offset-4 disabled:text-ink-muted"
            >
              {transcribing ? "Transcribing…" : "Try again"}
            </button>
          )}
        </div>
      )}
      {transcript && !transcriptFailed && (
        <details className="group">
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3">
            <span className="fp-label text-ink">Transcript</span>
            <span className="fp-label text-ink-muted">
              {transcript.detected_language && transcript.detected_language.code !== "unknown" && (
                <span
                  className="mr-2"
                  title={`Detected language · ${Math.round(transcript.detected_language.confidence * 100)}%`}
                >
                  {LANGUAGE_NAMES[transcript.detected_language.code] ?? transcript.detected_language.code.toUpperCase()} ·
                </span>
              )}
              {(transcript.segments ?? []).length} lines
              <span className="ml-2 group-open:hidden">+</span>
              <span className="ml-2 hidden group-open:inline">−</span>
            </span>
          </summary>
          <ol className="mt-3 space-y-3">
            {(transcript.segments ?? []).length > 0 ? (
              transcript.segments!.map((seg, i) => (
                <li key={i} className="grid grid-cols-[3rem_1fr] gap-2 text-base leading-snug text-ink">
                  <span className="fp-label pt-0.5 tabular-nums text-ink-muted">
                    {formatElapsed(seg.start_s * 1000)}
                  </span>
                  <span>
                    {seg.text}
                    {seg.source === "device" && (
                      <span className="fp-micro ml-2 align-middle text-ink-muted">Phone</span>
                    )}
                  </span>
                </li>
              ))
            ) : (
              <li className="text-base text-ink-muted">{transcript.text || "No speech detected."}</li>
            )}
          </ol>
        </details>
      )}
      {transcriptPending && (
        <div className="-mt-6 space-y-1">
          <p className="text-sm leading-snug text-ink-muted">
            Part of this visit was transcribed offline. The recording is kept on this phone.
          </p>
          <button
            type="button"
            disabled={transcribing}
            onClick={() => void runTranscription()}
            className="fp-label min-h-[44px] text-ink underline underline-offset-4 disabled:text-ink-muted"
          >
            {transcribing ? "Transcribing…" : "Transcribe with Gradium"}
          </button>
        </div>
      )}

      {/* Everything else, out of the way */}
      <details className="group">
        <summary className="fp-label flex min-h-[44px] cursor-pointer list-none items-center text-ink-muted hover:text-ink">
          <span className="group-open:hidden">More options +</span>
          <span className="hidden group-open:inline">Fewer options −</span>
        </summary>

        <div className="mt-4 space-y-8">
          <label className="block">
            <span className="fp-micro text-ink-muted">Visit</span>
            <select
              value={visitId}
              onChange={(e) => {
                setVisitId(e.target.value);
                setVerifiedResult(null);
              }}
              className="mt-2 block h-11 w-full bg-surface-muted px-3 font-mono text-base text-ink"
            >
              {DEMO_VISITS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.id}
                </option>
              ))}
            </select>
          </label>

          <div>
            <p className="fp-micro text-ink-muted">Trades</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {ALL_TRADES.map((trade) => {
                const active = trades.includes(trade);
                return (
                  <button
                    key={trade}
                    type="button"
                    aria-pressed={active}
                    title={TRADE_META[trade].description}
                    onClick={() => toggleTrade(trade)}
                    className={cn(
                      "fp-label h-10 px-3 transition-colors duration-150",
                      active ? "bg-ink text-surface" : "bg-surface-muted text-ink-muted hover:text-ink"
                    )}
                  >
                    {TRADE_META[trade].label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="fp-micro text-ink-muted">Checklist</p>
            <ul className="mt-2 space-y-2">
              {requiredSlots.map((slot) => {
                const done = capturedSlots.includes(slot);
                return (
                  <li key={slot} className="flex items-center gap-3 text-sm">
                    <span aria-hidden="true" className={done ? "text-status-filled" : "text-ink-muted"}>
                      {done ? "■" : "□"}
                    </span>
                    <span className={done ? "text-ink-muted line-through" : "text-ink"}>
                      {humanizeSlot(slot)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          <div>
            <label htmlFor="fp-note" className="fp-micro block text-ink-muted">
              Field note
            </label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SHORTHAND_CHIPS.map((chip) => (
                <button
                  key={chip.code}
                  type="button"
                  title={chip.snippet}
                  onClick={() => appendChip(chip.snippet)}
                  className="fp-label h-9 bg-surface-muted px-2.5 text-ink transition-colors duration-150 active:bg-ink active:text-surface"
                >
                  +{chip.code}
                </button>
              ))}
            </div>
            <textarea
              id="fp-note"
              rows={3}
              value={fieldNote}
              onChange={(e) => setFieldNote(e.target.value)}
              placeholder="ZSK alt, kein SLS, HAK verplombt…"
              className="mt-2 w-full resize-none bg-surface-muted px-3 py-2 font-mono text-sm text-ink placeholder:text-ink-muted focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-[var(--fp-accent)]"
            />
          </div>

          <div>
            <p className="fp-micro text-ink-muted">Test photos</p>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {DEMO_SAMPLES.map((sample) => (
                <button
                  key={sample.kind}
                  type="button"
                  disabled={busy}
                  onClick={() => handleDemoSample(sample.kind)}
                  className="min-h-[44px] bg-surface-muted px-3 py-2 text-left text-sm text-ink transition-colors duration-150 hover:bg-border-subtle disabled:text-ink-muted"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="fp-micro text-ink-muted">
              {isOnline ? "Online" : "Offline"} · {queued.length} queued
            </p>
            {queued.length > 0 && !standaloneMobile && (
              <button
                type="button"
                disabled={syncing || (!isOnline && !isLoopbackApiBase())}
                onClick={() => void handleSyncQueue()}
                className="fp-label h-10 bg-ink px-3 text-surface disabled:opacity-50"
              >
                {syncing ? "Syncing…" : `Sync ${queued.length} now`}
              </button>
            )}
            {syncNotice && <p className="text-sm text-ink-muted">{syncNotice}</p>}
          </div>

          <label className="flex min-h-[48px] cursor-pointer items-start gap-3 text-base leading-snug text-ink">
            <input
              type="checkbox"
              checked={onSiteSigned}
              onChange={(e) => setOnSiteSigned(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--fp-accent)]"
            />
            <span>Customer checked the findings and signed.</span>
          </label>

          <div className="space-y-3">
            <CaptureButton
              variant="secondary"
              label={verifyingVisit ? "Running Gemini verifier" : "Finish visit & run Gemini verifier"}
              busy={verifyingVisit}
              onClick={() => void handleFinishVisitGemini()}
              className="min-h-[48px] w-full text-xs"
            />
            {verifiedResult && (
              <p className="font-mono text-xs leading-relaxed text-ink">
                Verified {verifiedResult.visit_id}: {verifiedResult.readiness_score}% ready ·{" "}
                {verifiedResult.flags.length} flag(s) · {verifiedResult.conflict_count} conflict(s) (
                {verifiedSource === "live" ? verifiedResult.pipeline_mode : "offline_preview"})
              </p>
            )}
            <Link
              to={`/planner?visit=${encodeURIComponent(visitId)}`}
              className="fp-label inline-block text-ink underline-offset-4 hover:underline"
            >
              Checklist review ({visitId}) →
            </Link>
          </div>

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
                <Link to="/verify/demo" className="fp-label text-ink underline-offset-4 hover:underline">
                  Customer link →
                </Link>
              }
            />
          )}
        </div>
      </details>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Pinned capture action */}
      <div
        className={
          embedded
            ? "flex gap-2 pt-3"
            : "sticky bottom-0 -mx-4 flex gap-2 bg-surface px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
        }
      >
        <CaptureButton
          label={busy ? "Checking photo" : "Take photo"}
          busy={busy}
          onClick={() => fileInputRef.current?.click()}
          className="min-h-[72px] flex-1 text-sm"
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => galleryInputRef.current?.click()}
          aria-label="Choose photo from library"
          className="fp-label inline-flex min-h-[72px] shrink-0 items-center justify-center gap-1.5 bg-surface-muted px-4 text-ink transition-colors duration-150 active:bg-ink active:text-surface disabled:opacity-50"
        >
          <Images className="h-4 w-4" aria-hidden="true" />
          <span>Library</span>
        </button>
      </div>
    </div>
  );

  if (embedded) return content;

  return (
    <SurfaceShell mode="worker" surfaceOverride="light">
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

const LANGUAGE_NAMES: Record<string, string> = {
  de: "German",
  en: "English",
  fr: "French",
  es: "Spanish",
  pt: "Portuguese",
};

function humanizeSlot(slot: string): string {
  const text = slot.replace(/^photos?_/, "").replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function formatElapsed(ms: number): string {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
