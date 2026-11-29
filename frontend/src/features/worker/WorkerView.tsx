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
import { ALL_TRADES, getHazardMeta, plainRisk, TRADE_META } from "@/lib/tradeHazardMeta";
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
import { LiveCameraModal } from "./LiveCameraModal";
import {
  computeLiveChecklistValues,
  LiveChecklistPanel,
  type LivePhotoEntry,
} from "./LiveChecklistPanel";
import { LiveTranscriptionStream } from "./liveTranscription";
import { StartInspection } from "./StartInspection";
import { useVoiceRecorder } from "./useVoiceRecorder";
import { VisitReview, type ReviewIssue } from "./VisitReview";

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

const SHORTHAND_CHIPS: Array<{ code: string; label: string; snippet: string; ruleBadge?: string }> = [
  { code: "HAK", label: "Main box sealed", snippet: "HAK verplombt, Hauptanschlusskasten" },
  { code: "SLS", label: "No main switch", snippet: "kein SLS Schalter vorhanden" },
  { code: "APZ", label: "No space for new meter", snippet: "kein APZ Feld im Schrank" },
  { code: "ZSK", label: "Old fuse box", snippet: "ZSK alt, Diazed Schraubsicherungen auf Holzplatte" },
  { code: "PAS", label: "Earthing bar checked", snippet: "PAS Potentialausgleichsschiene geprueft" },
  { code: "WP", label: "Heat pump near neighbour", snippet: "WP Aussengeraet Abstand <5m zum Nachbarn" },
  { code: "Eternit", label: "Old roof sheets (asbestos?)", snippet: "Eternit Wellplatten Baujahr 1984" },
  {
    code: "Leerrohr",
    label: "No cable pipe in wall",
    ruleBadge: "DIN-18015",
    snippet: "Weisse Wanne Keller, kein Leerrohr, Kernbohrung noetig",
  },
  {
    code: "Steuerbox",
    label: "No internet in basement",
    ruleBadge: "ENWG-14A",
    snippet: "Kein LAN / kein WLAN im Keller fuer HEMS & § 14a Steuerbox",
  },
  {
    code: "Bestands-PV",
    label: "Solar already installed",
    ruleBadge: "VDE-AR-N-4105",
    snippet: "Bestands-PV / Balkonkraftwerk / Solarthermie vorhanden",
  },
];

const DEMO_SAMPLES: Array<{ kind: SyntheticSampleKind; label: string }> = [
  { kind: "diazed_sharp", label: "Photo: old fuse box" },
  { kind: "cabinet_blurry", label: "Photo: blurry fuse box" },
  { kind: "hak_glare", label: "Photo: flash glare" },
  { kind: "basement_dark", label: "Photo: too dark" },
  { kind: "finger_lens", label: "Photo: finger on lens" },
  { kind: "blurred_plate", label: "Photo: unreadable label" },
  { kind: "eternit_roof", label: "Photo: old roof (1984)" },
  { kind: "gas_boiler_tank", label: "Photo: gas tank owner forgot" },
];

type AuditLogEntry = LivePhotoEntry;

interface QueuedAuditJob {
  id: string;
  file: File;
  quality: CanvasQualityResult;
  effectiveNote: string;
  visualTag?: string;
  expectedSlot?: string;
}

const MAX_HISTORY_ENTRIES = 40;

export interface WorkerViewProps {
  embedded?: boolean;
}

export function WorkerView({ embedded = false }: WorkerViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const standaloneMobile = isStandaloneMobileMode();
  const [activeTab, setActiveTab] = useState<"capture" | "checklist">("capture");
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [visitId, setVisitId] = useState("visit_01");
  const [expectedSlot, setExpectedSlot] = useState<string>("");
  const [auditError, setAuditError] = useState<string | null>(null);
  const [keptAnywayIds, setKeptAnywayIds] = useState<string[]>([]);
  const [overriddenSlotByEntry, setOverriddenSlotByEntry] = useState<Record<string, string>>({});
  const [verifyingVisit, setVerifyingVisit] = useState(false);
  const [verifiedResult, setVerifiedResult] = useState<VisitAuditResult | null>(null);
  const [verifiedSource, setVerifiedSource] = useState<"live" | "mock_fallback" | null>(null);
  const [trades, setTrades] = useState<TradeType[]>(["PV", "HEAT_PUMP"]);
  const [capturedSlots, setCapturedSlots] = useState<string[]>(["photos_roof_surfaces"]);
  const [fieldNote, setFieldNote] = useState("");
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [history, setHistory] = useState<AuditLogEntry[]>([]);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [queued, setQueued] = useState<QueuedCapture[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [resolvedConflicts, setResolvedConflicts] = useState<string[]>([]);
  const [onSiteSigned, setOnSiteSigned] = useState(false);
  const pendingJobsRef = useRef<QueuedAuditJob[]>([]);
  const queueRunningRef = useRef(false);
  const capturedSlotsRef = useRef<string[]>(capturedSlots);
  capturedSlotsRef.current = capturedSlots;
  const tradesRef = useRef<TradeType[]>(trades);
  tradesRef.current = trades;
  const visitIdRef = useRef(visitId);
  visitIdRef.current = visitId;
  const [phase, setPhase] = useState<"start" | "inspecting" | "review">("start");
  const autoReviewDoneRef = useRef(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [returnToReview, setReturnToReview] = useState(false);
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
  const dictationLang: DictationLanguage = useMemo(
    () =>
      typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("en")
        ? "en"
        : "de",
    []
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
  const requiredSlotsRef = useRef<string[]>(requiredSlots);
  requiredSlotsRef.current = requiredSlots;

  const latest = useMemo(
    () => (selectedEntryId ? history.find((h) => h.id === selectedEntryId) ?? history[0] ?? null : history[0] ?? null),
    [history, selectedEntryId]
  );

  const pendingAnalysisCount = useMemo(
    () => history.filter((h) => h.status === "analyzing").length,
    [history]
  );

  const activeConflicts = useMemo(
    () =>
      history.filter(
        (h) =>
          h.envelope?.audit.source_conflict.has_conflict && !resolvedConflicts.includes(h.id)
      ),
    [history, resolvedConflicts]
  );

  const collectedHazards = useMemo(() => {
    const byCode = new Map<string, OfflineAuditEnvelope["audit"]["hazards"][number]>();
    history.forEach((h) => {
      h.envelope?.audit.hazards.forEach((haz) => byCode.set(haz.code, haz));
    });
    return Array.from(byCode.values());
  }, [history]);

  const liveChecklist = useMemo(
    () =>
      computeLiveChecklistValues({
        trades,
        capturedSlots,
        entries: history,
        overriddenSlotByEntry,
        keptAnywayIds,
        resolvedConflicts,
        fieldNote,
        transcriptText: transcript?.text ?? "",
        onSiteSigned,
      }),
    [
      trades,
      capturedSlots,
      history,
      overriddenSlotByEntry,
      keptAnywayIds,
      resolvedConflicts,
      fieldNote,
      transcript?.text,
      onSiteSigned,
    ]
  );

  const buildOnSiteReonicPayload = useCallback(() => {
    const entryBySlot = new Map<string, AuditLogEntry>();
    history.forEach((h) => {
      const effectiveSlot = overriddenSlotByEntry[h.id] ?? h.envelope?.audit.assigned_slot;
      if (
        effectiveSlot &&
        effectiveSlot !== "unknown" &&
        (h.envelope?.audit.photo_action === "ACCEPT" ||
          keptAnywayIds.includes(h.id) ||
          Boolean(overriddenSlotByEntry[h.id])) &&
        !entryBySlot.has(effectiveSlot)
      ) {
        entryBySlot.set(effectiveSlot, h);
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
      total_photos_captured: history.length,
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
                  engine_mode: entry.envelope?.engine_mode ?? "pending",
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
  }, [
    trades,
    missingSlots,
    activeConflicts.length,
    onSiteSigned,
    requiredSlots,
    capturedSlots,
    history,
    overriddenSlotByEntry,
    keptAnywayIds,
    fieldNote,
    collectedHazards,
    transcript,
  ]);

  /** Once every required photo is in and analysed, jump to the review screen (once per completion). */
  useEffect(() => {
    if (phase !== "inspecting") return;
    if (missingSlots.length > 0) {
      autoReviewDoneRef.current = false;
      return;
    }
    if (history.length === 0 || pendingAnalysisCount > 0 || autoReviewDoneRef.current) return;
    autoReviewDoneRef.current = true;
    setPhase("review");
  }, [phase, missingSlots.length, history.length, pendingAnalysisCount]);

  /** From a review issue back to the capture screen, scrolled to the place where it can be fixed. */
  const goFix = useCallback(
    (target: { entryId?: string; slot?: string; anchor: "fp-latest-result" | "fp-progress" | "fp-signature" }) => {
      setPhase("inspecting");
      setActiveTab("capture");
      setReturnToReview(true);
      if (target.entryId) setSelectedEntryId(target.entryId);
      if (target.slot) setExpectedSlot(target.slot);
      if (target.anchor === "fp-signature") setMoreOpen(true);
      window.setTimeout(() => {
        const el = document.getElementById(target.anchor);
        el?.scrollIntoView({ block: "center" });
        el?.focus({ preventScroll: true });
      }, 60);
    },
    []
  );

  const reviewIssues = useMemo<ReviewIssue[]>(() => {
    const issues: ReviewIssue[] = collectedHazards.map((h) => {
      const meta = getHazardMeta(h.code, h.rule);
      const entry = history.find((e) => e.envelope?.audit.hazards.some((x) => x.code === h.code));
      return {
        id: `hazard-${h.code}`,
        kind: "hazard",
        title: meta.shortTitle,
        detail: meta.meaning,
        riskEur: h.risk_eur || undefined,
        ruleHint: `${meta.ruleBadge} · ${h.code}`,
        action: entry
          ? { label: "Check photo", onSelect: () => goFix({ entryId: entry.id, anchor: "fp-latest-result" }) }
          : undefined,
      };
    });
    activeConflicts.forEach((h) => {
      issues.push({
        id: `conflict-${h.id}`,
        kind: "conflict",
        title: h.envelope?.audit.source_conflict.detail || "Owner said something different from the photo",
        action: { label: "Resolve", onSelect: () => goFix({ entryId: h.id, anchor: "fp-latest-result" }) },
      });
    });
    missingSlots.forEach((slot) => {
      issues.push({
        id: `missing-${slot}`,
        kind: "missing",
        title: `${humanizeSlot(slot)} photo missing`,
        action: { label: "Take photo", onSelect: () => goFix({ slot, anchor: "fp-progress" }) },
      });
    });
    history
      .filter((h) => keptAnywayIds.includes(h.id))
      .forEach((h) => {
        const slot = overriddenSlotByEntry[h.id] ?? h.envelope?.audit.assigned_slot;
        issues.push({
          id: `quality-${h.id}`,
          kind: "quality",
          title: `${slot && slot !== "unknown" ? humanizeSlot(slot) : "Photo"} kept with a quality warning`,
          detail: "Check it in the office or take a new one on the next visit.",
          action: { label: "Retake photo", onSelect: () => goFix({ entryId: h.id, anchor: "fp-latest-result" }) },
        });
      });
    if (!onSiteSigned) {
      issues.push({
        id: "signature",
        kind: "signature",
        title: "Customer has not signed yet",
        detail: "The customer can sign later by link.",
        action: { label: "Sign now", onSelect: () => goFix({ anchor: "fp-signature" }) },
      });
    }
    return issues;
  }, [collectedHazards, activeConflicts, missingSlots, history, keptAnywayIds, overriddenSlotByEntry, onSiteSigned, goFix]);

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

  /** Serial background worker (1 concurrent request) so 16 GB M4 SLM_PARALLEL=1 is never overloaded. */
  const drainAuditQueue = useCallback(async () => {
    if (queueRunningRef.current) return;
    queueRunningRef.current = true;
    try {
      while (pendingJobsRef.current.length > 0) {
        const job = pendingJobsRef.current.shift()!;
        try {
          const { data: envelope, source } = await postOfflineAuditPhoto({
            file: job.file,
            quality: job.quality,
            trades: tradesRef.current,
            capturedSlots: capturedSlotsRef.current,
            availableSlots: requiredSlotsRef.current,
            fieldNote: job.effectiveNote,
            visualTag: job.visualTag,
            visitId: visitIdRef.current,
            expectedSlot: job.expectedSlot,
          });

          setHistory((prev) =>
            prev.map((item) =>
              item.id === job.id ? { ...item, status: "done", envelope, source } : item
            )
          );

          if (source === "mock_fallback") {
            await enqueueCapture({
              filename: job.file.name,
              mime_type: job.file.type || "image/jpeg",
              data_url: job.quality.preview_data_url,
              trades: tradesRef.current,
              captured_slots: capturedSlotsRef.current,
              available_slots: requiredSlotsRef.current,
              field_note: job.effectiveNote,
              visual_tag: job.visualTag,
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
            const slot = envelope.audit.assigned_slot;
            if (!capturedSlotsRef.current.includes(slot)) {
              capturedSlotsRef.current = [...capturedSlotsRef.current, slot];
              setCapturedSlots(capturedSlotsRef.current);
            }
          }
        } catch (err) {
          setHistory((prev) =>
            prev.map((item) => (item.id === job.id ? { ...item, status: "error" } : item))
          );
          setAuditError(
            err instanceof Error
              ? `Could not finish auditing ${job.file.name}: ${err.message}`
              : `Could not finish auditing ${job.file.name}.`
          );
        }
      }
    } finally {
      queueRunningRef.current = false;
    }
  }, [standaloneMobile]);

  const enqueuePhotos = async (files: File[], noteOverride?: string, visualTag?: string) => {
    setAuditError(null);
    const spoken = transcript?.text ?? liveWordsRef.current.map((w) => w.text.trim()).join(" ");
    const liveNote = [fieldNote, spoken].filter(Boolean).join("; ");
    const effectiveNote = noteOverride ?? liveNote;
    const chosenExpected = expectedSlot || undefined;

    for (let idx = 0; idx < files.length; idx++) {
      const file = files[idx];
      try {
        // Instant on-device Canvas QA (<30 ms) — immediately renders card without locking camera/library!
        const quality = await analyzePhotoQualityInBrowser(file);
        const id = `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}-${file.name}`;
        const pendingEntry: AuditLogEntry = {
          id,
          filename: file.name,
          previewUrl: quality.preview_data_url,
          quality,
          status: "analyzing",
          envelope: null,
          source: standaloneMobile ? "mock_fallback" : "live",
        };
        setHistory((prev) => [pendingEntry, ...prev].slice(0, MAX_HISTORY_ENTRIES));
        setSelectedEntryId(id);

        pendingJobsRef.current.push({
          id,
          file,
          quality,
          effectiveNote,
          visualTag,
          expectedSlot: chosenExpected,
        });
      } catch (err) {
        setAuditError(
          err instanceof Error
            ? `Could not read ${file.name}: ${err.message}`
            : `Could not read ${file.name}. Try another photo or one of the test samples.`
        );
      }
    }
    void drainAuditQueue();
  };

  const assignEntryToSlot = (entryId: string, slot: string) => {
    setOverriddenSlotByEntry((prev) => ({ ...prev, [entryId]: slot }));
    if (slot && slot !== "unknown") {
      setCapturedSlots((prev) => (prev.includes(slot) ? prev : [...prev, slot]));
    }
  };

  const keepPhotoAnyway = (entry: AuditLogEntry) => {
    setKeptAnywayIds((prev) => (prev.includes(entry.id) ? prev : [...prev, entry.id]));
    const slot =
      overriddenSlotByEntry[entry.id] ??
      (entry.envelope?.audit.assigned_slot && entry.envelope.audit.assigned_slot !== "unknown"
        ? entry.envelope.audit.assigned_slot
        : entry.envelope?.expected_slot || firstMissing || "photos_meter_cabinet");
    if (slot && slot !== "unknown") {
      setOverriddenSlotByEntry((prev) => ({ ...prev, [entry.id]: slot }));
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
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    await enqueuePhotos(files);
  };

  const handleDemoSample = async (kind: SyntheticSampleKind) => {
    const { file, suggestedNote, visualTag } = await createSyntheticDemoPhoto(kind);
    setFieldNote(suggestedNote);
    await enqueuePhotos([file], suggestedNote, visualTag);
  };

  const progressPct = Math.round((capturedCount / Math.max(1, requiredSlots.length)) * 100);
  const firstMissing = missingSlots[0];
  const latestAudit = latest?.envelope?.audit ?? null;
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
            language: "any",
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
        const res = await transcribeVoiceNote(audio, { language: "any", visitId });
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

  if (phase === "review") {
    const review = (
      <VisitReview
        issues={reviewIssues}
        photoCount={history.length}
        filledCount={liveChecklist.summary.filled}
        totalCount={liveChecklist.summary.total}
        embedded={embedded}
        onBack={() => {
          setReturnToReview(false);
          setPhase("inspecting");
        }}
      />
    );
    if (embedded) return review;
    return (
      <SurfaceShell mode="worker" surfaceOverride="light">
        {review}
      </SurfaceShell>
    );
  }

  const content = (
    <div className={cn("flex flex-col gap-10", !embedded && (returnToReview ? "pb-44" : "pb-28"))}>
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

      {/* 1-Tap Capture | Live Checklist Switcher */}
      <div role="tablist" aria-label="Inspection view" className="-mt-4 grid grid-cols-2 gap-1 bg-surface-muted p-1">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "capture"}
          onClick={() => setActiveTab("capture")}
          className={cn(
            "fp-label min-h-[40px] px-2 transition-colors duration-150",
            activeTab === "capture" ? "bg-ink text-surface" : "text-ink-muted hover:text-ink"
          )}
        >
          Capture{history.length > 0 ? ` (${history.length})` : ""}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "checklist"}
          onClick={() => setActiveTab("checklist")}
          className={cn(
            "fp-label min-h-[40px] px-2 transition-colors duration-150",
            activeTab === "checklist" ? "bg-ink text-surface" : "text-ink-muted hover:text-ink"
          )}
        >
          Live Checklist ({liveChecklist.summary.filled}/{liveChecklist.summary.total})
        </button>
      </div>

      {activeTab === "checklist" ? (
        <LiveChecklistPanel
          sections={liveChecklist.sections}
          summary={liveChecklist.summary}
          pendingCount={pendingAnalysisCount}
          onSelectPhotoSlot={(slotId) => {
            setExpectedSlot(slotId);
            setActiveTab("capture");
          }}
        />
      ) : (
        <>
          {/* Progress */}
          <section id="fp-progress" tabIndex={-1} aria-label="Photo progress" className="outline-none">
            <p className="fp-display text-[5rem] text-ink">
              {capturedCount}
              <span className="text-ink-muted">/{requiredSlots.length}</span>
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="fp-label text-ink-muted">
                Photos taken
                {history.length > 0 && (
                  <span className="ml-2 text-ink">· {history.length} captured</span>
                )}
              </p>
              {pendingAnalysisCount > 0 && (
                <p role="status" className="fp-micro text-ink-muted">
                  Analyzing {pendingAnalysisCount} photo{pendingAnalysisCount === 1 ? "" : "s"} in background…
                </p>
              )}
            </div>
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
                "All required slots covered."
              )}
            </p>
            {!firstMissing && history.length > 0 && (
              <button
                type="button"
                disabled={pendingAnalysisCount > 0}
                onClick={() => setPhase("review")}
                className="fp-label mt-2 min-h-[44px] text-ink underline underline-offset-4 disabled:text-ink-muted"
              >
                {pendingAnalysisCount > 0 ? "Finishing analysis…" : "Review & send →"}
              </button>
            )}

            {/* Optional target photo slot (for CLIP smart auto-file / mismatch advisory) */}
            <label className="mt-3 flex min-w-0 items-center gap-3 text-xs text-ink-muted">
              <span className="fp-micro shrink-0">Target slot</span>
              <select
                aria-label="Target photo slot"
                value={expectedSlot}
                onChange={(e) => setExpectedSlot(e.target.value)}
                className="min-w-0 flex-1 bg-surface-muted px-2.5 py-2 font-mono text-base sm:text-xs text-ink"
              >
                <option value="">Auto-detect slot</option>
                {requiredSlots.map((slot) => (
                  <option key={slot} value={slot}>
                    {humanizeSlot(slot)}
                  </option>
                ))}
              </select>
            </label>
          </section>

          {/* Latest result (renders immediately <50ms with Canvas QA while CLIP/SLM runs in background) */}
          {auditError && <p className="-mt-6 text-sm leading-snug text-status-conflict">{auditError}</p>}
          {latest && (
            <section id="fp-latest-result" tabIndex={-1} aria-label="Latest photo result" className="space-y-4 outline-none">
              <div className="flex items-center gap-4">
                <img
                  src={latest.previewUrl}
                  alt={latest.filename}
                  className="h-16 w-16 shrink-0 object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      "text-xl font-bold leading-tight tracking-[-0.02em]",
                      !latestAudit
                        ? "text-ink-muted"
                        : latestAudit.photo_action === "ACCEPT"
                          ? "text-ink"
                          : "text-accent-text"
                    )}
                  >
                    {latest.status === "analyzing"
                      ? "Analyzing…"
                      : latestAudit
                        ? ACTION_COPY[latestAudit.photo_action]
                        : "Captured"}
                  </p>
                  <p className="mt-1 truncate text-sm text-ink-muted">
                    {latestAudit
                      ? humanizeSlot(overriddenSlotByEntry[latest.id] ?? latestAudit.assigned_slot)
                      : formatPhotoCaption(latest.filename, history.length)}
                    {qaIssues.length > 0 && <> · {qaIssues.join(", ")}</>}
                    {typeof latest.envelope?.vision_confidence === "number" && (
                      <> · photo matches ({Math.round(latest.envelope.vision_confidence * 100)}% sure)</>
                    )}
                  </p>
                </div>
              </div>

              {/* 1-tap manual slot assignment so progress never stalls on opaque filenames */}
              {latestAudit && (
                <label className="flex min-w-0 items-center gap-3 text-xs text-ink-muted">
                  <span className="fp-micro shrink-0">Assign to slot</span>
                  <select
                    aria-label="Assign photo to slot"
                    value={overriddenSlotByEntry[latest.id] ?? latestAudit.assigned_slot}
                    onChange={(e) => assignEntryToSlot(latest.id, e.target.value)}
                    className="min-w-0 flex-1 bg-surface-muted px-2.5 py-1.5 font-mono text-base sm:text-xs text-ink"
                  >
                    <option value="unknown">Unassigned</option>
                    {requiredSlots.map((slot) => (
                      <option key={slot} value={slot}>
                        {humanizeSlot(slot)}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {/* Option A CLIP Non-Blocking Plain-Text Advisory (Auto-Refile / Unrelated Subject) */}
              {latest.envelope &&
                (latest.envelope.slot_mismatch ||
                  latest.envelope.unrelated_subject ||
                  latest.envelope.advisory_warning) && (
                  <div role="status" className="flex gap-3">
                    <span aria-hidden="true" className="w-1 shrink-0 bg-amber-500" />
                    <div className="min-w-0 space-y-1.5">
                      <p className="text-sm font-medium leading-snug text-ink">
                        {latest.envelope.unrelated_subject
                          ? "Unrelated subject detected — retake or keep anyway."
                          : latest.envelope.slot_mismatch &&
                              latest.envelope.auto_refiled_to &&
                              latest.envelope.expected_slot
                            ? `Auto-filed to ${humanizeSlot(latest.envelope.auto_refiled_to)} (looks like ${humanizeSlot(latest.envelope.auto_refiled_to)}, not ${humanizeSlot(latest.envelope.expected_slot)}).`
                            : latest.envelope.advisory_warning}
                      </p>
                      <div className="flex flex-wrap items-center gap-3">
                        {latest.envelope.slot_mismatch &&
                          latest.envelope.expected_slot &&
                          overriddenSlotByEntry[latest.id] !== latest.envelope.expected_slot && (
                            <button
                              type="button"
                              onClick={() => assignEntryToSlot(latest.id, latest.envelope!.expected_slot!)}
                              className="fp-label min-h-[40px] text-ink underline underline-offset-4"
                            >
                              Keep in {humanizeSlot(latest.envelope.expected_slot)} anyway
                            </button>
                          )}
                        {latest.envelope.slot_mismatch &&
                          latest.envelope.expected_slot &&
                          overriddenSlotByEntry[latest.id] === latest.envelope.expected_slot && (
                            <p className="fp-label text-ink-muted">
                              ✓ Kept in {humanizeSlot(latest.envelope.expected_slot)}
                            </p>
                          )}
                        {latest.envelope.unrelated_subject && !keptAnywayIds.includes(latest.id) && (
                          <button
                            type="button"
                            onClick={() => keepPhotoAnyway(latest)}
                            className="fp-label min-h-[40px] text-ink underline underline-offset-4"
                          >
                            Keep photo anyway
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

              {latestAudit &&
                latestAudit.photo_action !== "ACCEPT" &&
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

              {latestAudit?.hazards.map((h) => {
                const meta = getHazardMeta(h.code, h.rule);
                return (
                  <div key={h.code} className="flex gap-3">
                    <span aria-hidden="true" className="fp-hazard-stripes w-1.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-base font-semibold text-ink" title={`${meta.ruleBadge} · ${h.code}`}>▲ {meta.shortTitle}</p>
                      <p className="mt-0.5 text-sm leading-snug text-ink">{meta.meaning}</p>
                      {h.risk_eur > 0 && (
                        <p className="mt-0.5 text-sm font-semibold leading-snug text-status-hazard">{plainRisk(h.risk_eur)}</p>
                      )}
                    </div>
                  </div>
                );
              })}

              {latestAudit?.source_conflict.has_conflict && !resolvedConflicts.includes(latest.id) && (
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

              {latestAudit && (
                <p className="text-base leading-snug text-ink-muted">{latestAudit.spoken_prompt}</p>
              )}
            </section>
          )}

          {/* Captured photos filmstrip (retains up to 40 photos, tap any photo to inspect/reassign) */}
          {history.length > 1 && (
            <section aria-label="Captured photos" className="space-y-2">
              <p className="fp-micro text-ink-muted">Captured photos ({history.length})</p>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {history.map((item, idx) => {
                  const selected = latest?.id === item.id;
                  const slot = overriddenSlotByEntry[item.id] ?? item.envelope?.audit.assigned_slot;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedEntryId(item.id)}
                      className={cn(
                        "flex w-20 shrink-0 flex-col gap-1 text-left",
                        selected ? "opacity-100" : "opacity-75 hover:opacity-100"
                      )}
                    >
                      <div
                        className={cn(
                          "relative h-14 w-20 overflow-hidden bg-surface-muted",
                          selected && "ring-2 ring-ink"
                        )}
                      >
                        <img
                          src={item.previewUrl}
                          alt={slot && slot !== "unknown" ? humanizeSlot(slot) : `Photo ${history.length - idx}`}
                          className="h-full w-full object-cover"
                        />
                        {item.status === "analyzing" && (
                          <span className="absolute inset-x-0 bottom-0 bg-ink/80 px-1 py-0.5 text-center font-mono text-[9px] text-surface">
                            Analyzing…
                          </span>
                        )}
                      </div>
                      <span className="truncate font-mono text-[10px] text-ink-muted">
                        {slot && slot !== "unknown"
                          ? humanizeSlot(slot)
                          : formatPhotoCaption(item.filename, history.length - idx)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </>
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
      <details
        className="group"
        open={moreOpen}
        onToggle={(e) => setMoreOpen(e.currentTarget.open)}
      >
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
                      "fp-label min-h-[44px] px-3 transition-colors duration-150",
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
                  title={`${chip.code}: ${chip.snippet}`}
                  onClick={() => appendChip(chip.snippet)}
                  className="fp-label min-h-[44px] bg-surface-muted px-3 text-ink transition-colors duration-150 active:bg-ink active:text-surface"
                >
                  + {chip.label}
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
                  onClick={() => void handleDemoSample(sample.kind)}
                  className="min-h-[44px] bg-surface-muted px-3 py-2 text-left text-sm text-ink transition-colors duration-150 hover:bg-border-subtle"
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
                className="fp-label min-h-[44px] bg-ink px-4 text-surface disabled:opacity-50"
              >
                {syncing ? "Syncing…" : `Sync ${queued.length} now`}
              </button>
            )}
            {syncNotice && <p className="text-sm text-ink-muted">{syncNotice}</p>}
          </div>

          <label
            id="fp-signature"
            tabIndex={-1}
            className="flex min-h-[48px] cursor-pointer items-start gap-3 text-base leading-snug text-ink outline-none"
          >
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
              label={verifyingVisit ? "Running online review" : "Finish visit & run online review"}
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
        multiple
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Pinned bottom dock — viewport-fixed with backdrop blur + page pb-28 so it NEVER overlaps content */}
      <div
        className={
          embedded
            ? "flex flex-col gap-2 border-t border-border pt-3"
            : "fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur"
        }
      >
        {returnToReview && (
          <div className={embedded ? "w-full" : "mx-auto w-full max-w-md px-4 pt-3"}>
            <button
              type="button"
              onClick={() => {
                setReturnToReview(false);
                setPhase("review");
              }}
              className="fp-label flex min-h-[48px] w-full items-center justify-between border-2 border-ink px-3 text-ink active:bg-ink active:text-surface"
            >
              <span>← Back to review</span>
              <span className="text-ink-muted">Fix, then return</span>
            </button>
          </div>
        )}
        <div
          className={
            embedded
              ? "flex w-full gap-2"
              : "mx-auto flex w-full max-w-md gap-2 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          }
        >
          <CaptureButton
            label="Take photo"
            onClick={() => {
              const isMobileUa =
                typeof navigator !== "undefined" &&
                /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
              if (!isMobileUa && typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia)) {
                setCameraModalOpen(true);
              } else {
                fileInputRef.current?.click();
              }
            }}
            className="min-h-[56px] flex-1 text-sm"
          />
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            aria-label="Choose photos from library"
            title="Choose one or multiple photos from library / files"
            className="fp-label inline-flex min-h-[56px] shrink-0 items-center justify-center gap-1.5 bg-surface-muted px-4 text-ink transition-colors duration-150 active:bg-ink active:text-surface"
          >
            <Images className="h-4 w-4" aria-hidden="true" />
            <span>Library</span>
          </button>
        </div>
      </div>

      {cameraModalOpen && (
        <LiveCameraModal
          onCapture={(file) => void enqueuePhotos([file])}
          onFallbackPicker={() => fileInputRef.current?.click()}
          onClose={() => setCameraModalOpen(false)}
        />
      )}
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

function formatPhotoCaption(filename: string, index: number): string {
  if (/^(gemini_generated_image|img_|pxl_|dsc_|photo[-_]?)/i.test(filename)) {
    return `Photo #${Math.max(1, index)}`;
  }
  return filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
}

function formatElapsed(ms: number): string {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
