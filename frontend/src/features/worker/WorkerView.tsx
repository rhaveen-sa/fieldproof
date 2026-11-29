import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera } from "lucide-react";
import { SurfaceShell } from "@/design-system";
import { isStandaloneMobileMode, postOfflineAuditPhoto, transcribeVoiceNote } from "@/lib/api";
import { analyzePhotoQualityInBrowser, type CanvasQualityResult } from "@/lib/canvasQuality";
import { MOCK_SCHEMA } from "@/lib/mockSchema";
import { enqueueCapture } from "@/lib/offlineQueue";
import { getHazardMeta, plainRisk } from "@/lib/tradeHazardMeta";
import type {
  OfflineAuditEnvelope,
  PhotoAction,
  TradeType,
  TranscriptSegment,
  VoiceTranscribeResponse,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { DeviceDictation, isDeviceDictationAvailable, type DictationLanguage } from "./deviceDictation";
import { LiveCameraModal } from "./LiveCameraModal";
import { computeLiveChecklistValues, type ChecklistAnswer, type LivePhotoEntry } from "./liveChecklist";
import { LiveTranscriptionStream } from "./liveTranscription";
import { TextAction } from "./actions";
import { SiteVisitForm } from "./SiteVisitForm";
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

/** Every photo item in the schema. A required slot outside this set still gets its own form row. */
const SCHEMA_IMAGE_IDS = new Set(
  MOCK_SCHEMA.blocks.flatMap((b) => b.segments.flatMap((seg) => seg.items.filter((i) => i.type === "Image").map((i) => i.id)))
);

/** Where the submitted checklist waits for the planner page. */
const SUBMISSION_STORAGE_KEY = "fieldproof_last_submission_v1";

export interface WorkerViewProps {
  embedded?: boolean;
}

export function WorkerView({ embedded = false }: WorkerViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const standaloneMobile = isStandaloneMobileMode();
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const visitId = "visit_01";
  /** The form row whose photo button was tapped last. The next photo is filed there. */
  const photoTargetRef = useRef<string | undefined>(undefined);
  const [answers, setAnswers] = useState<Record<string, ChecklistAnswer>>({});
  const [auditError, setAuditError] = useState<string | null>(null);
  const [keptAnywayIds, setKeptAnywayIds] = useState<string[]>([]);
  const [overriddenSlotByEntry, setOverriddenSlotByEntry] = useState<Record<string, string>>({});
  const [trades] = useState<TradeType[]>(["PV", "HEAT_PUMP"]);
  const [capturedSlots, setCapturedSlots] = useState<string[]>([]);
  const [fieldNote, setFieldNote] = useState("");
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [history, setHistory] = useState<AuditLogEntry[]>([]);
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
  const [starting, setStarting] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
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
        answers,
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
      answers,
    ]
  );

  const visibleItemIds = useMemo(
    () => new Set(liveChecklist.sections.flatMap((sec) => sec.items.map((i) => i.id))),
    [liveChecklist.sections]
  );

  /** Photos the trades need. A photo hidden by a form answer (show_if) is not required. */
  const requiredSlots = useMemo(() => {
    const set = new Set<string>();
    trades.forEach((t) => REQUIRED_SLOTS_BY_TRADE[t].forEach((s) => set.add(s)));
    return Array.from(set).filter((slot) => visibleItemIds.has(slot) || !SCHEMA_IMAGE_IDS.has(slot));
  }, [trades, visibleItemIds]);

  /** Form sections, plus a row for each required photo that is not in the schema. */
  const formSections = useMemo(() => {
    const extra = requiredSlots
      .filter((slot) => !SCHEMA_IMAGE_IDS.has(slot))
      .map((slot) => {
        const entry = history.find((h) => (overriddenSlotByEntry[h.id] ?? h.envelope?.audit.assigned_slot) === slot);
        const done = capturedSlots.includes(slot);
        return {
          id: slot,
          label: humanizeSlot(slot),
          type: "Image",
          description: null,
          options: [],
          required: true,
          value: done ? "Photo added" : null,
          status: entry?.status === "analyzing" ? ("analyzing" as const) : done ? ("filled" as const) : ("missing" as const),
          thumb: entry?.previewUrl,
          fromAnswer: false,
        };
      });
    return extra.length > 0
      ? [...liveChecklist.sections, { blockTitle: "More photos", items: extra }]
      : liveChecklist.sections;
  }, [liveChecklist.sections, requiredSlots, history, overriddenSlotByEntry, capturedSlots]);

  /** One count for the whole form: questions and photos done, out of all shown. */
  const formSummary = useMemo(() => {
    const items = formSections.flatMap((sec) => sec.items);
    return { filled: items.filter((i) => i.status === "filled").length, total: items.length };
  }, [formSections]);

  /** The first open photo, then the first open question. The signature waits for the review. */
  const nextItem = useMemo(() => {
    const open = formSections
      .flatMap((sec) => sec.items)
      .filter((i) => i.type !== "Signature" && i.status !== "filled" && i.status !== "analyzing");
    return open.find((i) => i.type === "Image") ?? open[0] ?? null;
  }, [formSections]);

  /** Questions (not photos, not the signature) that still have no value. */
  const openQuestions = useMemo(
    () =>
      liveChecklist.sections.flatMap((sec) =>
        sec.items.filter((i) => i.type !== "Image" && i.type !== "Signature" && i.status !== "filled")
      ),
    [liveChecklist.sections]
  );

  const missingSlots = useMemo(
    () => requiredSlots.filter((s) => !capturedSlots.includes(s)),
    [requiredSlots, capturedSlots]
  );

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
      question_answers: liveChecklist.sections.flatMap((sec) =>
        sec.items
          .filter((i) => i.type !== "Image" && i.type !== "Signature")
          .map((i) => ({
            item_id: i.id,
            type: i.type,
            status: i.status,
            value: i.value,
            source: i.value ? (i.fromAnswer ? "consultant" : "photo_or_note") : null,
          }))
      ),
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
    liveChecklist.sections,
  ]);

  /** From a review issue back to the form, scrolled to the place where it can be fixed. */
  const goFix = useCallback(
    (target: { entryId?: string; anchor: string }) => {
      setPhase("inspecting");
      if (target.entryId) setSelectedEntryId(target.entryId);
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
        action: { label: "Take photo", onSelect: () => goFix({ anchor: `fp-item-${slot}` }) },
      });
    });
    openQuestions.forEach((q) => {
      issues.push({
        id: `question-${q.id}`,
        kind: q.status === "conflict" ? "conflict" : q.required ? "missing" : "unanswered",
        title: q.status === "conflict" ? `${q.label}: photo and notes disagree` : `${q.label} not answered`,
        action: { label: "Answer", onSelect: () => goFix({ anchor: `fp-item-${q.id}` }) },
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
        action: { label: "Sign now", onSelect: () => goFix({ anchor: "fp-item-customer_signature" }) },
      });
    }
    return issues;
  }, [
    collectedHazards,
    activeConflicts,
    missingSlots,
    openQuestions,
    history,
    keptAnywayIds,
    overriddenSlotByEntry,
    onSiteSigned,
    goFix,
  ]);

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
  }, []);

  const enqueuePhotos = async (files: File[], noteOverride?: string, visualTag?: string, targetSlot?: string) => {
    setAuditError(null);
    const spoken = transcript?.text ?? liveWordsRef.current.map((w) => w.text.trim()).join(" ");
    const liveNote = [fieldNote, spoken].filter(Boolean).join("; ");
    const effectiveNote = noteOverride ?? liveNote;
    const chosenExpected = targetSlot || undefined;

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

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    await enqueuePhotos(files, undefined, undefined, photoTargetRef.current);
  };

  /** Photo button on a form row: remember the row, then open the camera or the library. */
  const openPhotoFor = (itemId: string, source: "camera" | "library") => {
    photoTargetRef.current = itemId;
    if (source === "library") {
      galleryInputRef.current?.click();
      return;
    }
    const isMobileUa = typeof navigator !== "undefined" && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    if (!isMobileUa && typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia)) {
      setCameraModalOpen(true);
    } else {
      fileInputRef.current?.click();
    }
  };

  /** The "Next" control: a photo opens the camera for that row, a question scrolls to it. */
  const goNext = () => {
    if (!nextItem) return;
    if (nextItem.type === "Image") {
      openPhotoFor(nextItem.id, "camera");
      return;
    }
    const el = document.getElementById(`fp-item-${nextItem.id}`);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    el?.focus({ preventScroll: true });
  };

  const setAnswer = (itemId: string, value: ChecklistAnswer) => {
    setAnswers((prev) => ({ ...prev, [itemId]: value }));
  };

  const progressPct = Math.round((formSummary.filled / Math.max(1, formSummary.total)) * 100);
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
  };

  const handleStart = async (withRecording: boolean) => {
    setStarting(true);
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
        setTranscript(
          gradium ?? { text: "", segments: [], mode: "offline_fallback", provider: "none", error: "Nothing was transcribed" }
        );
        return;
      }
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
        onBack={() => setPhase("inspecting")}
        onSent={() => {
          try {
            window.localStorage.setItem(
              SUBMISSION_STORAGE_KEY,
              JSON.stringify({ visit_id: visitId, ...buildOnSiteReonicPayload() })
            );
          } catch {
            // Storage can be full or blocked. The send screen still shows.
          }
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
    <div className={cn("flex flex-col gap-8", !embedded && "pb-28")}>
      {/* Recording state */}
      <div className="flex items-center justify-between gap-3">
        {recording ? (
          <p className="fp-label flex items-center gap-2 text-ink">
            <span aria-hidden="true" className="h-2.5 w-2.5 animate-pulse rounded-full bg-[var(--fp-danger)]" />
            Recording · {formatElapsed(elapsedMs)}
          </p>
        ) : (
          <p className="fp-label text-ink-muted">{transcribing ? "Transcribing…" : "Not recording"}</p>
        )}
        {recording && <TextAction onClick={() => void handleStopRecording()}>Stop</TextAction>}
      </div>

      {/* Step 1: one control for what comes next, with the only count */}
      <section id="fp-progress" tabIndex={-1} aria-label="Visit progress" className="-mt-4 space-y-3 outline-none">
        <div className="flex items-baseline justify-between gap-3">
          <p className="fp-label text-ink-muted">Step 1 of 2 · Site details</p>
          {pendingAnalysisCount > 0 && (
            <p role="status" className="fp-micro text-ink-muted">
              Checking {pendingAnalysisCount} photo{pendingAnalysisCount === 1 ? "" : "s"}…
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={goNext}
          disabled={!nextItem}
          data-testid="next-item"
          className={cn(
            "flex min-h-[72px] w-full items-center justify-between gap-4 border-2 px-4 py-3 text-left transition-colors duration-150",
            nextItem?.type === "Image"
              ? "border-[#0a0a0a] bg-accent text-accent-foreground active:bg-[#0a0a0a] active:text-accent"
              : "border-ink bg-surface text-ink active:bg-ink active:text-surface",
            !nextItem && "border-border-subtle"
          )}
        >
          <span className="min-w-0">
            <span className="fp-micro block opacity-70">
              {nextItem ? (nextItem.type === "Image" ? "Next photo" : "Next question") : "Site details"}
            </span>
            <span className="mt-0.5 block truncate text-xl font-bold leading-tight tracking-[-0.02em]">
              {nextItem ? `Next: ${shortItemLabel(nextItem.label)}` : "All items done"}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <span className="font-mono text-lg font-semibold tabular-nums">
              {formSummary.filled}/{formSummary.total}
            </span>
            {nextItem?.type === "Image" ? (
              <Camera className="h-5 w-5" aria-hidden="true" />
            ) : nextItem ? (
              <span aria-hidden="true">→</span>
            ) : null}
          </span>
        </button>
        <div
          className="h-1 w-full bg-surface-muted"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={formSummary.total}
          aria-valuenow={formSummary.filled}
          aria-label="Checklist items done"
        >
          <div className="h-full bg-ink transition-[width] duration-300" style={{ width: `${progressPct}%` }} />
        </div>
      </section>

      {/* Latest photo: a found risk leads, above the photo verdict */}
      {auditError && <p className="-mt-4 text-sm leading-snug text-status-conflict">{auditError}</p>}
      {latest && (
        <section id="fp-latest-result" tabIndex={-1} aria-label="Latest photo result" className="space-y-4 outline-none">
          {latestAudit?.hazards.map((h) => {
            const meta = getHazardMeta(h.code, h.rule);
            return (
              <div
                key={h.code}
                data-testid="hazard-alert"
                className="flex gap-3 border-2 border-status-hazard p-3"
                title={`${meta.ruleBadge} · ${h.code}`}
              >
                <span aria-hidden="true" className="fp-hazard-stripes w-2 shrink-0" />
                <div className="min-w-0">
                  <p className="fp-micro text-status-hazard">▲ Risk found</p>
                  <p className="mt-1 text-xl font-bold leading-tight tracking-[-0.02em] text-ink">{meta.shortTitle}</p>
                  <p className="mt-1 text-sm leading-snug text-ink">{meta.meaning}</p>
                  {h.risk_eur > 0 && (
                    <p className="mt-1 text-sm font-semibold leading-snug text-status-hazard">{plainRisk(h.risk_eur)}</p>
                  )}
                </div>
              </div>
            );
          })}

          {latestAudit?.source_conflict.has_conflict && !resolvedConflicts.includes(latest.id) && (
            <div className="space-y-1 border-l-4 border-status-conflict pl-3">
              <p className="text-base leading-snug text-ink">
                <span className="font-semibold text-status-conflict">Said vs. photo: </span>
                {latestAudit.source_conflict.detail}
              </p>
              <TextAction onClick={() => setResolvedConflicts((prev) => [...prev, latest.id])}>
                Trust the photo
              </TextAction>
            </div>
          )}

          <div className="flex items-center gap-4">
            <img src={latest.previewUrl} alt={latest.filename} className="h-14 w-14 shrink-0 object-cover" />
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  "text-base font-semibold leading-tight",
                  !latestAudit || latestAudit.photo_action !== "ACCEPT" ? "text-ink" : "text-ink-muted"
                )}
              >
                {latest.status === "analyzing"
                  ? "Checking photo…"
                  : latestAudit
                    ? ACTION_COPY[latestAudit.photo_action]
                    : "Captured"}
              </p>
              <p className="mt-0.5 truncate text-sm text-ink-muted">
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

          {/* Manual slot assignment so progress never stalls on opaque filenames */}
          {latestAudit && (
            <label className="flex min-w-0 items-center gap-3 text-xs text-ink-muted">
              <span className="fp-micro shrink-0">Filed under</span>
              <select
                aria-label="Assign photo to slot"
                value={overriddenSlotByEntry[latest.id] ?? latestAudit.assigned_slot}
                onChange={(e) => assignEntryToSlot(latest.id, e.target.value)}
                className="min-w-0 flex-1 bg-surface-muted px-2.5 py-1.5 text-base text-ink sm:text-sm"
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

          {/* Non-blocking advisory (auto-refile or unrelated subject) */}
          {latest.envelope &&
            (latest.envelope.slot_mismatch || latest.envelope.unrelated_subject || latest.envelope.advisory_warning) && (
              <div role="status" className="flex gap-3">
                <span aria-hidden="true" className="w-1 shrink-0 bg-ink-muted" />
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-medium leading-snug text-ink">
                    {latest.envelope.unrelated_subject
                      ? "This photo does not look like a checklist item. Retake it or keep it anyway."
                      : latest.envelope.slot_mismatch && latest.envelope.auto_refiled_to && latest.envelope.expected_slot
                        ? `Auto-filed to ${humanizeSlot(latest.envelope.auto_refiled_to)} (looks like ${humanizeSlot(latest.envelope.auto_refiled_to)}, not ${humanizeSlot(latest.envelope.expected_slot)}).`
                        : latest.envelope.advisory_warning}
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    {latest.envelope.slot_mismatch &&
                      latest.envelope.expected_slot &&
                      overriddenSlotByEntry[latest.id] !== latest.envelope.expected_slot && (
                        <TextAction onClick={() => assignEntryToSlot(latest.id, latest.envelope!.expected_slot!)}>
                          Keep in {humanizeSlot(latest.envelope.expected_slot)} anyway
                        </TextAction>
                      )}
                    {latest.envelope.slot_mismatch &&
                      latest.envelope.expected_slot &&
                      overriddenSlotByEntry[latest.id] === latest.envelope.expected_slot && (
                        <p className="text-sm text-ink-muted">✓ Kept in {humanizeSlot(latest.envelope.expected_slot)}</p>
                      )}
                    {latest.envelope.unrelated_subject && !keptAnywayIds.includes(latest.id) && (
                      <TextAction onClick={() => keepPhotoAnyway(latest)}>Keep photo anyway</TextAction>
                    )}
                  </div>
                </div>
              </div>
            )}

          {latestAudit &&
            latestAudit.photo_action !== "ACCEPT" &&
            (keptAnywayIds.includes(latest.id) ? (
              <p className="text-sm text-ink-muted">✓ Kept with QA warning</p>
            ) : (
              <TextAction onClick={() => keepPhotoAnyway(latest)} className="-mt-2">
                Keep photo anyway
              </TextAction>
            ))}

          {/* The spoken hint can carry rule codes, so it only shows when no risk card leads */}
          {latestAudit && latestAudit.hazards.length === 0 && (
            <p className="text-base leading-snug text-ink-muted">{latestAudit.spoken_prompt}</p>
          )}
        </section>
      )}

      <SiteVisitForm
        sections={formSections}
        answers={answers}
        onAnswer={setAnswer}
        onTakePhoto={(id) => openPhotoFor(id, "camera")}
        onPickPhoto={(id) => openPhotoFor(id, "library")}
        signed={onSiteSigned}
        onSignedChange={setOnSiteSigned}
      />

      <section aria-label="Field notes" className="space-y-2">
        <label htmlFor="fp-note" className="fp-label block border-b-2 border-ink pb-2 text-ink">
          Field notes
        </label>
        <p className="text-sm leading-snug text-ink-muted">Anything the office should know that the form does not ask.</p>
        <textarea
          id="fp-note"
          rows={4}
          value={fieldNote}
          onChange={(e) => setFieldNote(e.target.value)}
          placeholder="For example: owner wants the battery in the garage"
          className="w-full resize-y bg-surface-muted px-3 py-2 text-base text-ink placeholder:text-ink-muted focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-[var(--fp-accent)]"
        />
      </section>

      {/* Transcript (after recording ends) */}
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
        <div
          className={
            embedded
              ? "flex w-full flex-col gap-1"
              : "mx-auto flex w-full max-w-md flex-col gap-1 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          }
        >
          {/* Ink, not orange: orange is for capture only */}
          <button
            type="button"
            disabled={pendingAnalysisCount > 0}
            onClick={() => setPhase("review")}
            className="fp-action inline-flex min-h-[56px] w-full items-center justify-center gap-2 border border-ink bg-ink px-5 text-surface transition-colors duration-150 active:bg-surface active:text-ink disabled:border-border-subtle disabled:bg-surface-muted disabled:text-ink-muted"
          >
            {pendingAnalysisCount > 0 ? "Checking photos…" : "Check flagged points"}
            {pendingAnalysisCount === 0 && <span aria-hidden="true">→</span>}
          </button>
        </div>
      </div>

      {cameraModalOpen && (
        <LiveCameraModal
          onCapture={(file) => void enqueuePhotos([file], undefined, undefined, photoTargetRef.current)}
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

/** "Photo of Roof Tile Close-up" -> "Roof tile close-up" for the Next control. */
function shortItemLabel(label: string): string {
  const text = label.replace(/^Photos? of (the )?/i, "").replace(/\s*\([^)]*\)$/, "");
  return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
}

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
