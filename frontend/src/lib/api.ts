import type { CanvasQualityResult } from "./canvasQuality";
import { getMockCustomerLink, getMockVisit, MOCK_EVAL_SUMMARY, MOCK_OVERRIDES } from "./mockData";
import { MOCK_SCHEMA } from "./mockSchema";
import type {
  ApiResult,
  ChecklistSchema,
  CustomerCheckLinkResponse,
  CustomerCheckSubmitRequest,
  CustomerPhotoCheckResponse,
  EvalSummaryResponse,
  HazardFlag,
  ItemPatchRequest,
  OfflineAuditEnvelope,
  OverrideDiffRecord,
  PhotoAction,
  TradeType,
  VisitAuditResult,
  VoiceSpeakResponse,
  VoiceTranscribeResponse,
} from "./types";

export const API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ??
  "http://localhost:8000";

export function isLoopbackApiBase(base = API_BASE): boolean {
  try {
    const { hostname } = new URL(base);
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
  } catch {
    return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?/i.test(base);
  }
}

export function resolveImageUrl(filename: string, isRealReonic = false): string {
  if (filename.startsWith("http") || filename.startsWith("data:")) return filename;
  const prefix = isRealReonic ? "/reonic-images" : "/images";
  return `${API_BASE}${prefix}/${encodeURIComponent(filename)}`;
}

async function fetchJson<T>(path: string, init?: RequestInit, timeoutMs = 4500): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, { ...init, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchSchema(): Promise<ApiResult<ChecklistSchema>> {
  try {
    return { data: await fetchJson<ChecklistSchema>("/api/schema"), source: "live" };
  } catch {
    return { data: MOCK_SCHEMA, source: "mock_fallback" };
  }
}

function buildOfflineFallbackAudit(
  quality: CanvasQualityResult,
  note: string,
  captured: string[],
  available: string[],
  visualTag?: string
): OfflineAuditEnvelope {
  const lower = `${note} ${visualTag ?? ""}`.toLowerCase();
  const hazards: HazardFlag[] = [];
  if (lower.includes("diazed") || lower.includes("zsk") || lower.includes("kein sls")) {
    hazards.push({
      code: "METER_CABINET_REPLACEMENT",
      rule: "VDE-AR-N-4100",
      risk_eur: 2500,
      reason: "Legacy meter cabinet without SLS/APZ requires VDE-AR-N 4100 upgrade.",
    });
  }
  if (lower.includes("eternit") || lower.includes("asbest")) {
    hazards.push({
      code: "ASBESTOS_ROOF_RISK",
      rule: "TRGS 519",
      risk_eur: 4500,
      reason: "Corrugated fibre cement roof may contain asbestos under TRGS 519.",
    });
  }
  if (lower.includes("wp") && lower.includes("<5")) {
    hazards.push({
      code: "HEAT_PUMP_NOISE_CLEARANCE",
      rule: "TA-LAERM",
      risk_eur: 1800,
      reason: "Outdoor heat pump unit under 5m to neighbor boundary risks TA Laerm breach.",
    });
  }
  if (
    lower.includes("no conduit") ||
    lower.includes("no empty conduit") ||
    lower.includes("kein leerrohr") ||
    lower.includes("weisse wanne") ||
    lower.includes("weiße wanne") ||
    lower.includes("waterproof basement") ||
    lower.includes("kernbohrung") ||
    lower.includes("core drill") ||
    lower.includes("blocked cable path") ||
    lower.includes("no cable path")
  ) {
    hazards.push({
      code: "CABLE_ROUTING_PENETRATION",
      rule: "DIN-18015",
      risk_eur: 1200,
      reason: "Missing empty conduit or waterproof basement wall requires core-drilled sealed penetration.",
    });
  }
  if (
    lower.includes("no lan") ||
    lower.includes("no ethernet") ||
    lower.includes("no wifi") ||
    lower.includes("no wi-fi") ||
    lower.includes("no internet") ||
    lower.includes("kein wlan") ||
    lower.includes("kein lan") ||
    lower.includes("kein internet") ||
    lower.includes("funkloch") ||
    lower.includes("dead zone") ||
    lower.includes("no control box") ||
    lower.includes("keine steuerbox") ||
    lower.includes("steuerbox")
  ) {
    hazards.push({
      code: "INTERNET_CONTROL_BOX",
      rule: "ENWG-14A",
      risk_eur: 450,
      reason: "Missing basement LAN or signal blocks inverter, HEMS and § 14a EnWG control box setup.",
    });
  }
  if (
    lower.includes("balcony solar") ||
    lower.includes("balkonkraftwerk") ||
    lower.includes("existing pv") ||
    lower.includes("bestands-pv") ||
    lower.includes("bestandsanlage") ||
    lower.includes("solar thermal") ||
    lower.includes("solarthermie")
  ) {
    hazards.push({
      code: "EXISTING_SYSTEM_CONFLICT",
      rule: "VDE-AR-N-4105",
      risk_eur: 900,
      reason: "Existing PV, balcony solar or solar thermal system requires grid registration and roof check.",
    });
  }

  let photo_action: PhotoAction = "ACCEPT";
  let spoken_prompt = "Photo accepted. Move to the next missing slot before leaving site.";
  if (!quality.obstruction_ok) {
    photo_action = "RETAKE_PHOTO";
    spoken_prompt = "Finger or cover blocks lens corner; clear lens and retake photo.";
  } else if (!quality.text_legible_ok) {
    photo_action = "RETAKE_PHOTO";
    spoken_prompt = "Numbers or label look blurry; move closer and retake crisp photo.";
  } else if (!quality.usable) {
    photo_action = "RETAKE_PHOTO";
    spoken_prompt = `Photo failed ${quality.issues.join(" and ")} check. Hold steady, add light, and retake now.`;
  } else if (lower.includes("verplombt") || lower.includes("sealed")) {
    photo_action = "ASK_MAIN_FUSE_RATING";
    spoken_prompt = "HAK box is sealed. Do not open; ask homeowner for main fuse rating.";
  } else if (lower.includes("deckel zu") || lower.includes("closed_cover")) {
    photo_action = "OPEN_COVER_AND_RETAKE";
    spoken_prompt = "Cover is closed. Open cabinet cover safely and retake photo.";
  }

  const assigned_slot = lower.includes("wall_penetration_outside") || lower.includes("penetration_outside")
    ? "wall_penetration_outside"
    : lower.includes("wall_penetration") || lower.includes("kernbohrung") || lower.includes("leerrohr")
    ? "wall_penetration_inside"
    : lower.includes("hak")
    ? "photo_house_connection_box"
    : lower.includes("pas")
    ? "photo_equipotential_bonding"
    : lower.includes("eternit") || lower.includes("roof")
    ? "photo_roof_tile_closeup"
    : lower.includes("boiler") || lower.includes("tank") || lower.includes("wp")
    ? "photo_heating_system"
    : "photos_meter_cabinet";

  const hasConflict = lower.includes("durchlauferhitzer") && lower.includes("tank");
  const nextCaptured = photo_action === "ACCEPT" ? new Set([...captured, assigned_slot]) : new Set(captured);
  const missing_slots = available.filter((s) => !nextCaptured.has(s));

  return {
    audit: {
      assigned_slot,
      photo_action,
      hazards,
      source_conflict: {
        has_conflict: hasConflict,
        detail: hasConflict ? "Homeowner mentioned instantaneous heater, photo shows 160L hot water tank." : null,
      },
      missing_slots,
      spoken_prompt,
    },
    engine_mode: "rule_fallback",
    vision_mode: "heuristic",
    latency_ms: Math.max(8, Math.round(quality.duration_ms)),
    model_name: "browser-edge-fallback",
  };
}

export async function postOfflineAuditPhoto(params: {
  file: File;
  quality: CanvasQualityResult;
  trades: TradeType[];
  capturedSlots: string[];
  availableSlots: string[];
  fieldNote: string;
  visualTag?: string;
  visitId?: string;
}): Promise<ApiResult<OfflineAuditEnvelope>> {
  const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
  if (isOffline && !isLoopbackApiBase(API_BASE)) {
    return {
      data: buildOfflineFallbackAudit(
        params.quality,
        params.fieldNote,
        params.capturedSlots,
        params.availableSlots,
        params.visualTag
      ),
      source: "mock_fallback",
    };
  }

  const form = new FormData();
  form.append("file", params.file);
  form.append("trades_in_scope", params.trades.join(","));
  form.append("captured_slots", params.capturedSlots.join(","));
  form.append("available_slots", params.availableSlots.join(","));
  form.append("field_note", params.fieldNote);
  if (params.visualTag) form.append("visual_tag", params.visualTag);

  try {
    const data = await fetchJson<OfflineAuditEnvelope>(
      "/api/offline/audit-photo",
      {
        method: "POST",
        body: form,
      },
      10000
    );

    // Hybrid sync bridge: store photo + note on active visit (default visit_01) without burning Gemini tokens.
    const activeVisitId = params.visitId ?? "visit_01";
    const syncForm = new FormData();
    syncForm.append("file", params.file);
    syncForm.append("field_note", params.fieldNote);
    if (params.visualTag) syncForm.append("visual_tag", params.visualTag);
    if (data.audit.assigned_slot && data.audit.assigned_slot !== "unknown") {
      syncForm.append("slot_id", data.audit.assigned_slot);
    }
    void fetchJson<VisitAuditResult>(
      `/api/visits/${encodeURIComponent(activeVisitId)}/photos?run_gemini=false`,
      { method: "POST", body: syncForm },
      8000
    ).catch(() => undefined);

    return { data, source: "live" };
  } catch {
    return {
      data: buildOfflineFallbackAudit(
        params.quality,
        params.fieldNote,
        params.capturedSlots,
        params.availableSlots,
        params.visualTag
      ),
      source: "mock_fallback",
    };
  }
}

export async function syncQueuedPhotoToBackend(params: {
  file: File;
  trades: TradeType[];
  capturedSlots: string[];
  availableSlots: string[];
  fieldNote: string;
  visualTag?: string;
  visitId?: string;
}): Promise<boolean> {
  if (typeof navigator !== "undefined" && !navigator.onLine && !isLoopbackApiBase(API_BASE)) {
    return false;
  }
  const form = new FormData();
  form.append("file", params.file);
  form.append("trades_in_scope", params.trades.join(","));
  form.append("captured_slots", params.capturedSlots.join(","));
  form.append("available_slots", params.availableSlots.join(","));
  form.append("field_note", params.fieldNote);
  if (params.visualTag) form.append("visual_tag", params.visualTag);
  try {
    const env = await fetchJson<OfflineAuditEnvelope>(
      "/api/offline/audit-photo",
      {
        method: "POST",
        body: form,
      },
      10000
    );
    const activeVisitId = params.visitId ?? "visit_01";
    const syncForm = new FormData();
    syncForm.append("file", params.file);
    syncForm.append("field_note", params.fieldNote);
    if (params.visualTag) syncForm.append("visual_tag", params.visualTag);
    if (env.audit.assigned_slot && env.audit.assigned_slot !== "unknown") {
      syncForm.append("slot_id", env.audit.assigned_slot);
    }
    await fetchJson<VisitAuditResult>(
      `/api/visits/${encodeURIComponent(activeVisitId)}/photos?run_gemini=false`,
      { method: "POST", body: syncForm },
      8000
    ).catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}

export async function fetchRealReonicSchema(): Promise<ApiResult<ChecklistSchema>> {
  try {
    return {
      data: await fetchJson<ChecklistSchema>("/api/reonic/real-pack/schema"),
      source: "live",
    };
  } catch {
    return { data: MOCK_SCHEMA, source: "mock_fallback" };
  }
}

export async function loadRealReonicVisit(
  transcriptIdx: number
): Promise<ApiResult<VisitAuditResult>> {
  try {
    const data = await fetchJson<VisitAuditResult>(
      `/api/visits/reonic/${transcriptIdx}`,
      { method: "POST" },
      12000
    );
    return { data, source: "live" };
  } catch {
    const fallback = getMockVisit(`visit_0${Math.min(5, Math.max(1, transcriptIdx))}`);
    fallback.visit_id = `reonic_transcript_${transcriptIdx}`;
    fallback.customer_name = `Reonic Real Visit #${transcriptIdx} (Offline Fallback)`;
    fallback.address = "Reonic Hackathon Real Pack (connect FastAPI backend for 76-item + 48-photo live reconcile)";
    return { data: fallback, source: "mock_fallback" };
  }
}

export async function loadDemoVisit(visitId: string): Promise<ApiResult<VisitAuditResult>> {
  try {
    const data = await fetchJson<VisitAuditResult>(`/api/visits/demo/${encodeURIComponent(visitId)}`, {
      method: "POST",
    });
    return { data, source: "live" };
  } catch {
    return { data: getMockVisit(visitId), source: "mock_fallback" };
  }
}

export async function patchVisitItem(
  visit: VisitAuditResult,
  itemId: string,
  patch: ItemPatchRequest
): Promise<ApiResult<VisitAuditResult>> {
  try {
    const data = await fetchJson<VisitAuditResult>(
      `/api/visits/${encodeURIComponent(visit.visit_id)}/items/${encodeURIComponent(itemId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      }
    );
    return { data, source: "live" };
  } catch {
    const next = structuredClone(visit);
    const item = next.items[itemId];
    if (item) {
      if (patch.value !== undefined) item.value = patch.value;
      if (patch.status) item.status = patch.status;
      else if (patch.value !== undefined) item.status = "filled";
      if (patch.note !== undefined) item.note = patch.note;
      item.human_locked = patch.lock_human ?? true;
      if (item.status === "filled") item.customer_question = null;
      item.evidence.push({ type: "human_edit", detail: `Updated by ${patch.editor ?? "planner"}` });
      const vals = Object.values(next.items).filter((x) => x.type !== "Title" && x.type !== "Description");
      next.filled_count = vals.filter((x) => x.status === "filled").length;
      next.missing_count = vals.filter((x) => x.status === "missing").length;
      next.conflict_count = vals.filter((x) => x.status === "conflict").length;
      next.needs_human_count = vals.filter((x) => x.status === "needs_human").length;
      next.readiness_score = Math.round((next.filled_count / Math.max(1, vals.length)) * 100);
    }
    return { data: next, source: "mock_fallback" };
  }
}

export async function uploadVisitPhoto(
  visit: VisitAuditResult,
  file: File,
  fieldNote: string,
  slotId?: string
): Promise<ApiResult<VisitAuditResult>> {
  const form = new FormData();
  form.append("file", file);
  form.append("field_note", fieldNote);
  if (slotId) form.append("slot_id", slotId);
  try {
    const data = await fetchJson<VisitAuditResult>(
      `/api/visits/${encodeURIComponent(visit.visit_id)}/photos`,
      { method: "POST", body: form }
    );
    return { data, source: "live" };
  } catch {
    const next = structuredClone(visit);
    const targetSlot = slotId || "photo_house_connection_box";
    if (next.items[targetSlot]) {
      next.items[targetSlot].value = file.name;
      next.items[targetSlot].status = "filled";
      next.items[targetSlot].evidence.push({ type: "photo", file: file.name, detail: fieldNote || "Uploaded photo" });
    }
    return { data: next, source: "mock_fallback" };
  }
}

export async function createCustomerLink(
  visit: VisitAuditResult
): Promise<ApiResult<CustomerCheckLinkResponse>> {
  try {
    const data = await fetchJson<CustomerCheckLinkResponse>(
      `/api/visits/${encodeURIComponent(visit.visit_id)}/customer-link`,
      { method: "POST" }
    );
    return { data, source: "live" };
  } catch {
    return { data: getMockCustomerLink(visit, `demo-${visit.visit_id}`), source: "mock_fallback" };
  }
}

export async function fetchCustomerCheck(token: string): Promise<ApiResult<CustomerCheckLinkResponse>> {
  try {
    const data = await fetchJson<CustomerCheckLinkResponse>(`/api/verify/${encodeURIComponent(token)}`);
    return { data, source: "live" };
  } catch {
    const visitId = token.startsWith("demo-") ? token.replace("demo-", "") : "visit_01";
    return { data: getMockCustomerLink(getMockVisit(visitId), token), source: "mock_fallback" };
  }
}

export async function postCustomerPhotoCheck(
  token: string,
  file: File,
  quality: CanvasQualityResult,
  slotId?: string
): Promise<ApiResult<CustomerPhotoCheckResponse>> {
  const form = new FormData();
  form.append("file", file);
  if (slotId) form.append("slot_id", slotId);
  try {
    const data = await fetchJson<CustomerPhotoCheckResponse>(
      `/api/verify/${encodeURIComponent(token)}/photo-check`,
      { method: "POST", body: form }
    );
    return { data, source: "live" };
  } catch {
    const env = buildOfflineFallbackAudit(quality, slotId ?? "", [], slotId ? [slotId] : []);
    return {
      data: {
        ...env,
        accepted: env.audit.photo_action === "ACCEPT",
        visit_id: "visit_01",
        quality_metrics: {
          blur_score: quality.blur_score,
          glare_ratio: quality.glare_ratio,
          brightness_mean: quality.brightness_mean,
          blur_ok: quality.blur_ok,
          glare_ok: quality.glare_ok,
          brightness_ok: quality.brightness_ok,
        },
      },
      source: "mock_fallback",
    };
  }
}

export async function submitCustomerCheck(
  token: string,
  payload: CustomerCheckSubmitRequest
): Promise<ApiResult<VisitAuditResult>> {
  try {
    const data = await fetchJson<VisitAuditResult>(`/api/verify/${encodeURIComponent(token)}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return { data, source: "live" };
  } catch {
    const visit = getMockVisit("visit_01");
    visit.readiness_score = 100;
    visit.missing_count = 0;
    visit.conflict_count = 0;
    visit.needs_human_count = 0;
    return { data: visit, source: "mock_fallback" };
  }
}

export async function transcribeVoiceNoteAudio(
  audio: Blob,
  filename: string,
  fallbackText = ""
): Promise<VoiceTranscribeResponse> {
  const form = new FormData();
  form.append("file", audio, filename);
  form.append("fallback_text", fallbackText);
  try {
    return await fetchJson<VoiceTranscribeResponse>(
      "/api/voice/transcribe",
      { method: "POST", body: form },
      15000
    );
  } catch {
    return {
      text:
        fallbackText ||
        "ZSK alt, Diazed Schraubsicherungen, kein SLS, HAK noch nicht fotografiert.",
      mode: "offline_fallback",
      provider: "browser-offline-fallback",
    };
  }
}

export async function finishVisitAndReconcile(
  visitId: string,
  params?: { voiceNotes?: string[]; emailNotes?: string[] }
): Promise<ApiResult<VisitAuditResult>> {
  try {
    const data = await fetchJson<VisitAuditResult>(
      `/api/visits/${encodeURIComponent(visitId)}/reconcile`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voice_notes: params?.voiceNotes ?? [],
          email_notes: params?.emailNotes ?? [],
        }),
      },
      30000
    );
    return { data, source: "live" };
  } catch {
    return { data: getMockVisit(visitId), source: "mock_fallback" };
  }
}

export async function speakAlert(text: string): Promise<VoiceSpeakResponse> {
  try {
    const res = await fetchJson<VoiceSpeakResponse>("/api/voice/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (res.mode === "gradium_live" && res.audio_base64 && res.mime_type) {
      const audio = new Audio(`data:${res.mime_type};base64,${res.audio_base64}`);
      await audio.play();
      return res;
    }
  } catch {
    // Fallback to browser SpeechSynthesis below
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "en-US";
    window.speechSynthesis.speak(utter);
  }
  return {
    text,
    audio_base64: null,
    mime_type: null,
    mode: "browser_speech_fallback",
    provider: "window.speechSynthesis",
  };
}

export async function fetchEvalSummary(): Promise<ApiResult<EvalSummaryResponse>> {
  try {
    return { data: await fetchJson<EvalSummaryResponse>("/api/evals/summary"), source: "live" };
  } catch {
    return { data: MOCK_EVAL_SUMMARY, source: "mock_fallback" };
  }
}

export async function fetchEvalOverrides(limit = 50): Promise<ApiResult<OverrideDiffRecord[]>> {
  try {
    return {
      data: await fetchJson<OverrideDiffRecord[]>(`/api/evals/overrides?limit=${limit}`),
      source: "live",
    };
  } catch {
    return { data: MOCK_OVERRIDES, source: "mock_fallback" };
  }
}
