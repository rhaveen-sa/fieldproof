import type { CanvasQualityResult } from "./canvasQuality";
import { getMockCustomerLink, getMockVisit, MOCK_EVAL_SUMMARY, MOCK_OVERRIDES } from "./mockData";
import { MOCK_SCHEMA } from "./mockSchema";
import { isStandaloneDisplayMode, detectRuntimePlatform } from "./platformAdapter";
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

/**
 * Runtime override for field phone tests: open the app with `?api=https://my-laptop.example:8000`.
 * The value is kept in localStorage. Use `?api=reset` to clear it. Only http(s) URLs are accepted.
 */
function resolveApiBase(): string {
  const fallback =
    (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ??
    "http://localhost:8000";
  if (typeof window === "undefined") return fallback;
  try {
    const param = new URLSearchParams(window.location.search).get("api");
    if (param === "reset") window.localStorage.removeItem("fp_api_base");
    else if (param && /^https?:\/\//i.test(param)) {
      window.localStorage.setItem("fp_api_base", new URL(param).origin);
    }
    const saved = window.localStorage.getItem("fp_api_base");
    if (saved && /^https?:\/\//i.test(saved)) return saved.replace(/\/$/, "");
  } catch {
    /* storage blocked: use build default */
  }
  return fallback;
}

export const API_BASE = resolveApiBase();

/** Real Reonic schema exported into the PWA precache, so standalone mode shows real data offline. */
const demoPackCache = new Map<string, Promise<unknown>>();

function fetchDemoPack<T>(file: string): Promise<T | null> {
  const cached = demoPackCache.get(file);
  if (cached) return cached as Promise<T | null>;
  if (typeof window === "undefined") return Promise.resolve(null);
  // Offline without a service worker: a fetch can only fail and log a console error.
  const swActive = typeof navigator !== "undefined" && !!navigator.serviceWorker?.controller;
  if (typeof navigator !== "undefined" && navigator.onLine === false && !swActive) {
    return Promise.resolve(null);
  }
  const p = fetch(`${import.meta.env.BASE_URL}demo-pack/${file}`)
    .then((res) => (res.ok ? (res.json() as Promise<T>) : null))
    .catch(() => null);
  demoPackCache.set(file, p);
  return p;
}

// Warm the pack while online, so it is in memory before the basement.
if (typeof window !== "undefined" && typeof navigator !== "undefined" && navigator.onLine !== false) {
  void fetchDemoPack("schema.json");
  void fetchDemoPack("real-pack-schema.json");
  void fetchDemoPack("sample-visit.json");
  for (const idx of [1, 2, 3]) void fetchDemoPack(`reonic-${idx}.json`);
}

export function isLoopbackApiBase(base = API_BASE): boolean {
  try {
    const { hostname } = new URL(base);
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
  } catch {
    return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?/i.test(base);
  }
}

/**
 * True when running on HTTPS GitHub Pages or a remote mobile browser whose default
 * API_BASE points to unreachable http://localhost:8000 (prevents Mixed Content & 10s hangs on iOS Safari).
 */
export function isStandaloneMobileMode(base = API_BASE): boolean {
  if (typeof window === "undefined") return false;
  if (!isLoopbackApiBase(base)) return false;
  // Native iOS/Android app (Capacitor): localhost is the phone itself, not the laptop backend.
  const platform = detectRuntimePlatform();
  if ((platform === "capacitor-ios" || platform === "capacitor-android") && isStandaloneDisplayMode()) {
    return true;
  }
  const host = window.location.hostname;
  const pageIsLocal =
    host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
  return window.location.protocol === "https:" || !pageIsLocal;
}

function buildInlineDemoThumb(label: string, accent = "#ff5500"): string {
  const safe = label.replace(/[<>&"']/g, "").slice(0, 26);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120" viewBox="0 0 160 120"><rect width="160" height="120" fill="#141414"/><rect x="10" y="10" width="140" height="100" fill="none" stroke="#e5e5e5" stroke-width="2"/><rect x="10" y="10" width="140" height="14" fill="${accent}"/><text x="80" y="66" fill="#ffffff" font-size="11" font-family="monospace" text-anchor="middle">${safe}</text><text x="80" y="88" fill="#a3a3a3" font-size="9" font-family="monospace" text-anchor="middle">OFFLINE EVIDENCE</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/** Compressed copies of the real Reonic photos used by the saved visits in demo-pack/. */
const DEMO_PACK_IMAGES = new Set([
  "Gemini_Generated_Image_1l7ird1l7ird1l7i.jpeg",
  "Gemini_Generated_Image_1q04fs1q04fs1q04.jpeg",
  "Gemini_Generated_Image_299wuk299wuk299w.jpeg",
  "Gemini_Generated_Image_2ev91n2ev91n2ev9.jpeg",
  "Gemini_Generated_Image_2lwd9u2lwd9u2lwd.jpeg",
  "Gemini_Generated_Image_3pcwxa3pcwxa3pcw.jpeg",
]);

/** Site photos bundled with the app (frontend/public/demo-pack/gallery). */
export const SITE_PHOTO_FILES = [
  "Gemini_Generated_Image_z587n9z587n9z587.jpeg",
  "Gemini_Generated_Image_y6e1xey6e1xey6e1.jpeg",
  "Gemini_Generated_Image_xue694xue694xue6.jpeg",
  "Gemini_Generated_Image_x5hsetx5hsetx5hs.jpeg",
  "Gemini_Generated_Image_vytndzvytndzvytn.jpeg",
  "Gemini_Generated_Image_ud0zlwud0zlwud0z.jpeg",
  "Gemini_Generated_Image_ts3bdcts3bdcts3b.jpeg",
  "Gemini_Generated_Image_sevd9xsevd9xsevd.jpeg",
  "Gemini_Generated_Image_rmd9u5rmd9u5rmd9.jpeg",
  "Gemini_Generated_Image_r6syotr6syotr6sy.jpeg",
];
const SITE_PHOTO_SET = new Set(SITE_PHOTO_FILES);

export function resolveImageUrl(filename: string, isRealReonic = false): string {
  if (filename.startsWith("http") || filename.startsWith("data:")) return filename;
  if (SITE_PHOTO_SET.has(filename)) {
    // Offline without a service worker the request can only fail: show a drawn placeholder instead.
    const swActive = typeof navigator !== "undefined" && !!navigator.serviceWorker?.controller;
    if (typeof navigator !== "undefined" && navigator.onLine === false && !swActive) {
      return buildInlineDemoThumb("SITE PHOTO");
    }
    return `${import.meta.env.BASE_URL}demo-pack/gallery/${encodeURIComponent(filename)}`;
  }
  if (isStandaloneMobileMode(API_BASE)) {
    if (DEMO_PACK_IMAGES.has(filename)) {
      return `${import.meta.env.BASE_URL}demo-pack/images/${encodeURIComponent(filename)}`;
    }
    const low = filename.toLowerCase();
    if (low.includes("diazed") || low.includes("meter")) return buildInlineDemoThumb("ZSK DIAZED 1978");
    if (low.includes("boiler") || low.includes("tank")) return buildInlineDemoThumb("GAS BOILER + 160L", "#0f766e");
    if (low.includes("eternit") || low.includes("roof")) return buildInlineDemoThumb("ETERNIT ROOF 1984", "#b45309");
    return buildInlineDemoThumb(filename.replace(/\.[^.]+$/, ""));
  }
  const prefix = isRealReonic ? "/reonic-images" : "/images";
  return `${API_BASE}${prefix}/${encodeURIComponent(filename)}`;
}

async function fetchJson<T>(path: string, init?: RequestInit, timeoutMs = 4500): Promise<T> {
  if (isStandaloneMobileMode(API_BASE)) {
    throw new Error("standalone_mobile_mode");
  }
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
    const pack = await fetchDemoPack<ChecklistSchema>("schema.json");
    return { data: pack ?? MOCK_SCHEMA, source: "mock_fallback" };
  }
}

function buildOfflineFallbackAudit(
  quality: CanvasQualityResult,
  note: string,
  captured: string[],
  available: string[],
  visualTag?: string,
  expectedSlot?: string,
  filename?: string
): OfflineAuditEnvelope {
  const lower = `${note} ${visualTag ?? ""} ${filename ?? ""}`.toLowerCase();
  const hazards: HazardFlag[] = [];
  const dependentMissing = new Set<string>();

  if (
    lower.includes("diazed") ||
    lower.includes("zsk") ||
    lower.includes("kein sls") ||
    lower.includes("wood_backing") ||
    lower.includes("holzplatte")
  ) {
    hazards.push({
      code: "METER_CABINET_REPLACEMENT",
      rule: "VDE-AR-N-4100",
      risk_eur: 2500,
      reason: "Legacy meter cabinet without SLS/APZ requires full VDE-AR-N-4100 replacement.",
    });
    dependentMissing.add("photo_house_connection_box");
    dependentMissing.add("photo_equipotential_bonding");
  }
  if (
    lower.includes("eternit") ||
    lower.includes("asbest") ||
    lower.includes("corrugated_fibre_cement") ||
    lower.includes("wellplatten")
  ) {
    hazards.push({
      code: "ASBESTOS_SUSPICION",
      rule: "TRGS-519",
      risk_eur: 3500,
      reason: "Pre-1993 corrugated fibre cement roof triggers TRGS-519 asbestos check.",
    });
    dependentMissing.add("photo_roof_tile_closeup");
    dependentMissing.add("roof_build_year");
  }
  if (
    (lower.includes("wp") && (lower.includes("<5") || lower.includes("nachbar"))) ||
    lower.includes("2.2m") ||
    lower.includes("keinen platz") ||
    lower.includes("no tank space")
  ) {
    hazards.push({
      code: "HEAT_PUMP_CLEARANCE_OR_TANK",
      rule: "TA-LAERM",
      risk_eur: 1800,
      reason: "Heat pump boundary clearance or tank space constraint risks TA-LAERM issue.",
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
      reason: "Missing empty conduit or waterproof basement wall requires sealed core drill.",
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
      reason: "Missing basement LAN blocks inverter, HEMS and § 14a EnWG control box.",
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
      reason: "Existing PV, balcony solar or solar thermal requires grid registration check.",
    });
  }

  const hasConflict =
    (lower.includes("durchlauferhitzer") || lower.includes("under-sink") || lower.includes("no tank")) &&
    (lower.includes("tank") || lower.includes("speicher") || lower.includes("160l"));

  let photo_action: PhotoAction = "ACCEPT";
  let spoken_prompt = "Photo accepted. Capture remaining required slots before leaving site.";
  if (!quality.obstruction_ok) {
    photo_action = "RETAKE_PHOTO";
    spoken_prompt = "Finger or cover blocks lens corner; clear lens and retake now.";
  } else if (!quality.text_legible_ok) {
    photo_action = "RETAKE_PHOTO";
    spoken_prompt = "Numbers or label look blurry; move closer and retake crisp photo.";
  } else if (!quality.usable) {
    photo_action = "RETAKE_PHOTO";
    spoken_prompt = `Photo failed ${quality.issues.join(" and ")} check; hold steady, add light, retake.`;
  } else if (lower.includes("verplombt") || lower.includes("sealed") || lower.includes("plombe")) {
    photo_action = "ASK_MAIN_FUSE_RATING";
    spoken_prompt = "Main box is sealed. Do not open it. Ask the owner for the main fuse rating.";
  } else if (lower.includes("deckel zu") || lower.includes("closed_cover")) {
    photo_action = "OPEN_COVER_AND_RETAKE";
    spoken_prompt = "Cover is closed; open cabinet safely and retake clear interior photo.";
  } else if (hasConflict) {
    spoken_prompt = "Conflict flagged: photo shows 160L tank; verify hot water supply with homeowner.";
  } else if (hazards.some((h) => h.code === "METER_CABINET_REPLACEMENT")) {
    spoken_prompt = "Old fuse box must be replaced. Photograph the main connection box and the earthing bar.";
  } else if (hazards.some((h) => h.code === "ASBESTOS_SUSPICION")) {
    spoken_prompt = "Possible asbestos roof. Take a close-up of the roof sheets and confirm the build year.";
  }

  const detectedSlot =
    lower.includes("wall_penetration_outside") || lower.includes("penetration_outside")
      ? "wall_penetration_outside"
      : lower.includes("wall_penetration") || lower.includes("kernbohrung") || lower.includes("leerrohr")
      ? "wall_penetration_inside"
      : lower.includes("hak") || lower.includes("house_connection")
      ? "photo_house_connection_box"
      : lower.includes("pas") || lower.includes("bonding")
      ? "photo_equipotential_bonding"
      : lower.includes("tile_closeup") || lower.includes("closeup") || lower.includes("nahaufnahme")
      ? "photo_roof_tile_closeup"
      : lower.includes("eternit") || lower.includes("roof") || lower.includes("dach")
      ? "photos_roof_surfaces"
      : lower.includes("heat_pump_location") || lower.includes("outdoor") || lower.includes("aussengeraet")
      ? "photo_heat_pump_location"
      : lower.includes("boiler") || lower.includes("tank") || lower.includes("heating") || lower.includes("wp")
      ? "photo_heating_system"
      : lower.includes("wallbox") || lower.includes("garage") || lower.includes("carport")
      ? "photo_wallbox_location"
      : lower.includes("meter") || lower.includes("cabinet") || lower.includes("diazed") || lower.includes("zsk") || lower.includes("sls")
      ? "photos_meter_cabinet"
      : null;

  const unrelatedClue =
    !detectedSlot &&
    (lower.includes("unrelated") ||
      lower.includes("selfie") ||
      lower.includes("desk") ||
      lower.includes("keyboard") ||
      lower.includes("pet") ||
      lower.includes("food") ||
      lower.includes("non_site"));

  const cleanExpected = expectedSlot?.trim() || null;
  const nextOpenSlot = available.find((s) => !captured.includes(s)) ?? null;

  // For opaque filenames (e.g. IMG_1234.jpg, Gemini_Generated_Image_*.jpeg) with no keyword clue:
  // honor consultant's chosen expectedSlot, else file into the next open required slot so progress never stalls!
  const assigned_slot = unrelatedClue
    ? "unknown"
    : detectedSlot ?? cleanExpected ?? nextOpenSlot ?? "photos_meter_cabinet";

  const slotMismatch = Boolean(
    !unrelatedClue &&
      cleanExpected &&
      detectedSlot &&
      detectedSlot !== cleanExpected
  );
  const autoRefiledTo = slotMismatch ? detectedSlot : null;
  const advisoryWarning = unrelatedClue
    ? "Unrelated subject detected — does not match solar/electrical/heating site equipment. Retake or keep anyway."
    : slotMismatch
    ? `Looks like ${detectedSlot} instead of ${cleanExpected}. Auto-filed to ${detectedSlot} (you can override).`
    : null;

  const nextCaptured =
    photo_action === "ACCEPT" && assigned_slot !== "unknown"
      ? new Set([...captured, assigned_slot])
      : new Set(captured);
  const availSet = new Set(available);
  const missing_slots = Array.from(dependentMissing).filter(
    (s) => !nextCaptured.has(s) && (availSet.size === 0 || availSet.has(s) || s === "roof_build_year")
  );

  return {
    audit: {
      assigned_slot,
      photo_action,
      hazards,
      source_conflict: {
        has_conflict: hasConflict,
        detail: hasConflict
          ? "Homeowner claimed under-sink instantaneous heater, photo shows 160L hot water tank."
          : null,
      },
      missing_slots,
      spoken_prompt,
    },
    engine_mode: "rule_fallback",
    vision_mode: "heuristic",
    latency_ms: Math.max(4, Math.round(quality.duration_ms)),
    model_name: "on-device-edge-engine",
    expected_slot: cleanExpected,
    slot_mismatch: slotMismatch,
    auto_refiled_to: autoRefiledTo,
    unrelated_subject: unrelatedClue,
    vision_confidence: null,
    advisory_warning: advisoryWarning,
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
  expectedSlot?: string;
}): Promise<ApiResult<OfflineAuditEnvelope>> {
  const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
  if (isStandaloneMobileMode(API_BASE) || (isOffline && !isLoopbackApiBase(API_BASE))) {
    return {
      data: buildOfflineFallbackAudit(
        params.quality,
        params.fieldNote,
        params.capturedSlots,
        params.availableSlots,
        params.visualTag,
        params.expectedSlot,
        params.file.name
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
  if (params.expectedSlot) form.append("expected_slot", params.expectedSlot);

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
        params.visualTag,
        params.expectedSlot,
        params.file.name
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
    const pack = await fetchDemoPack<ChecklistSchema>("real-pack-schema.json");
    return { data: pack ?? MOCK_SCHEMA, source: "mock_fallback" };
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
    // Offline or on GitHub Pages: use the saved live Gemini run of the same real visit.
    if (transcriptIdx >= 1 && transcriptIdx <= 3) {
      const snapshot = await fetchDemoPack<VisitAuditResult>(`reonic-${transcriptIdx}.json`);
      if (snapshot) return { data: snapshot, source: "mock_fallback" };
    }
    const fallback = getMockVisit(`visit_0${Math.min(5, Math.max(1, transcriptIdx))}`);
    fallback.visit_id = `reonic_transcript_${transcriptIdx}`;
    fallback.customer_name = `Reonic site visit ${transcriptIdx}`;
    fallback.address = "Reonic site visit";
    return { data: fallback, source: "mock_fallback" };
  }
}

/** Sample visit: the real Reonic checklist filled by hand with the bundled site photos. Sample data only. */
export async function loadSampleVisit(): Promise<ApiResult<VisitAuditResult>> {
  const snapshot = await fetchDemoPack<VisitAuditResult>("sample-visit.json");
  if (snapshot) return { data: structuredClone(snapshot), source: "mock_fallback" };
  return { data: getMockVisit("visit_01"), source: "mock_fallback" };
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

/** Upload the recorded site-visit WAV for Gradium STT (backend chunks it under the 300 s cap). */
export async function transcribeVoiceNote(
  audio: Blob | null,
  options: { language?: string; visitId?: string } = {}
): Promise<VoiceTranscribeResponse> {
  const form = new FormData();
  if (audio && audio.size > 0) form.append("file", audio, "site-visit.wav");
  form.append("language", options.language ?? "any");
  if (options.visitId) form.append("visit_id", options.visitId);
  try {
    // Long visits upload tens of MB and Gradium processes each 4-min chunk; allow up to 5 min.
    return await fetchJson<VoiceTranscribeResponse>(
      "/api/voice/transcribe",
      { method: "POST", body: form },
      300000
    );
  } catch (err) {
    return {
      text: "",
      segments: [],
      mode: "offline_fallback",
      provider: "unreachable",
      error:
        typeof navigator !== "undefined" && !navigator.onLine
          ? "no connection"
          : err instanceof Error && err.name !== "TypeError"
            ? err.message
            : "server unreachable",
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

function speakWithBrowserSynthesis(text: string): VoiceSpeakResponse {
  try {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "en-US";
      window.speechSynthesis.speak(utter);
    }
  } catch {
    // Ignore restricted speech synthesis contexts
  }
  return {
    text,
    audio_base64: null,
    mime_type: null,
    mode: "browser_speech_fallback",
    provider: "window.speechSynthesis",
  };
}

export async function speakAlert(text: string): Promise<VoiceSpeakResponse> {
  // On iOS Safari standalone HTTPS, invoke SpeechSynthesis synchronously inside the tap gesture!
  const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
  if (isStandaloneMobileMode(API_BASE) || (isOffline && !isLoopbackApiBase(API_BASE))) {
    return speakWithBrowserSynthesis(text);
  }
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
  return speakWithBrowserSynthesis(text);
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
