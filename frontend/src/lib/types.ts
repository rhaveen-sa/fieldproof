/**
 * TypeScript contracts mirroring contracts/schemas.py and FastAPI routes in backend/app/main.py.
 */

export type TradeType =
  | "PV"
  | "BATTERY"
  | "HEAT_PUMP"
  | "WALLBOX"
  | "HEMS"
  | "GRID_REGISTRATION";

export type PhotoAction =
  | "ACCEPT"
  | "RETAKE_PHOTO"
  | "OPEN_COVER_AND_RETAKE"
  | "ASK_MAIN_FUSE_RATING";

export interface PhotoCheckInput {
  blur_ok: boolean;
  glare_ok: boolean;
  brightness_ok: boolean;
  obstruction_ok?: boolean;
  text_legible_ok?: boolean;
  visual_tag: string;
  is_sealed?: boolean;
}

export interface OfflineAuditInput {
  trades_in_scope: TradeType[];
  captured_slots: string[];
  available_slots: string[];
  photo_check: PhotoCheckInput;
  field_note: string;
}

export interface HazardFlag {
  code: string;
  rule: string;
  risk_eur: number;
  reason: string;
}

export interface SourceConflict {
  has_conflict: boolean;
  detail: string | null;
}

export interface OfflineAuditOutput {
  assigned_slot: string;
  photo_action: PhotoAction;
  hazards: HazardFlag[];
  source_conflict: SourceConflict;
  missing_slots: string[];
  spoken_prompt: string;
}

export interface OfflineAuditEnvelope {
  audit: OfflineAuditOutput;
  engine_mode: "distil_slm" | "rule_fallback";
  vision_mode: "clip" | "heuristic" | "caller_supplied";
  latency_ms: number;
  model_name: string;
  expected_slot?: string | null;
  slot_mismatch?: boolean;
  auto_refiled_to?: string | null;
  unrelated_subject?: boolean;
  vision_confidence?: number | null;
  advisory_warning?: string | null;
}

export type ItemType =
  | "Title"
  | "Description"
  | "Radio"
  | "Checkbox"
  | "Freetext"
  | "Image"
  | "Signature";

export interface ShowIfCondition {
  trade_in?: string[] | null;
  item_id?: string | null;
  equals?: unknown;
  in_values?: unknown[] | null;
  not_equals?: unknown;
}

export interface ChecklistItem {
  id: string;
  label: string;
  type: ItemType;
  description?: string | null;
  options: string[];
  required: boolean;
  show_if: ShowIfCondition[];
  tags: string[];
}

export interface ChecklistSegment {
  id: string;
  title: string;
  show_if: ShowIfCondition[];
  items: ChecklistItem[];
}

export interface ChecklistBlock {
  id: string;
  title: string;
  trade?: string | null;
  show_if: ShowIfCondition[];
  segments: ChecklistSegment[];
}

export interface ChecklistSchema {
  schema_id: string;
  version: string;
  title: string;
  blocks: ChecklistBlock[];
}

export interface PhotoQuality {
  usable: boolean;
  issues: string[];
}

export interface VisibleFact {
  fact_key: string;
  observed_value: string;
  confidence: number;
}

export interface PhotoStage1Result {
  filename: string;
  quality: PhotoQuality;
  matched_image_slots: string[];
  visible_facts: VisibleFact[];
  hazard_clues: string[];
}

export interface TranscriptClaim {
  topic: string;
  claim_value: string;
  speaker: "homeowner" | "consultant";
  segment: number;
  quote: string;
  certainty: "definite" | "homeowner_guess";
}

export interface EvidenceRef {
  type: "photo" | "transcript" | "voice_note" | "customer_check" | "human_edit";
  file?: string | null;
  segment?: number | null;
  quote?: string | null;
  detail?: string | null;
}

export type ItemStatus = "filled" | "missing" | "conflict" | "needs_human" | "untouched";

export interface FilledChecklistItem {
  item_id: string;
  label: string;
  type: ItemType;
  block_id: string;
  segment_id: string;
  value: unknown;
  status: ItemStatus;
  confidence?: number | null;
  evidence: EvidenceRef[];
  note?: string | null;
  customer_question?: string | null;
  human_locked: boolean;
  conflict_homeowner_claim?: string | null;
  conflict_photo_fact?: string | null;
}

export interface ComplianceCitation {
  rule_code: string;
  title: string;
  summary: string;
  url?: string | null;
  source_mode: "tavily_live" | "offline_reference";
}

export interface VisitFlag {
  level: "high" | "medium" | "low";
  code: string;
  rule: string;
  risk_eur: number;
  text: string;
  citations: ComplianceCitation[];
}

export interface VisitAuditResult {
  visit_id: string;
  customer_name: string;
  address: string;
  trades_in_scope: TradeType[];
  schema_id: string;
  readiness_score: number;
  total_active_items: number;
  filled_count: number;
  missing_count: number;
  conflict_count: number;
  needs_human_count: number;
  pipeline_mode: "gemini_live" | "deterministic_fallback";
  items: Record<string, FilledChecklistItem>;
  flags: VisitFlag[];
  photo_analyses: PhotoStage1Result[];
  transcript_claims: TranscriptClaim[];
  updated_at: string;
}

export interface ItemPatchRequest {
  value?: unknown;
  status?: ItemStatus | null;
  note?: string | null;
  lock_human?: boolean;
  editor?: string;
}

export interface CustomerCheckItem {
  item_id: string;
  label: string;
  type: ItemType;
  status: ItemStatus;
  question: string;
  options: string[];
  current_value?: unknown;
}

export interface CustomerCheckLinkResponse {
  token: string;
  visit_id: string;
  verify_url: string;
  customer_name: string;
  address: string;
  pending_items: CustomerCheckItem[];
  requires_signature: boolean;
  signed: boolean;
}

export interface CustomerPhotoCheckResponse extends OfflineAuditEnvelope {
  accepted: boolean;
  visit_id: string;
  quality_metrics?: {
    blur_score: number;
    glare_ratio: number;
    brightness_mean: number;
    obstruction_score?: number;
    text_acutance?: number;
    blur_ok: boolean;
    glare_ok: boolean;
    brightness_ok: boolean;
    obstruction_ok?: boolean;
    text_legible_ok?: boolean;
  };
}

export interface CustomerCheckSubmitRequest {
  answers: Record<string, unknown>;
  signature_name?: string | null;
  signature_data_url?: string | null;
}

export interface VoiceSpeakResponse {
  text: string;
  audio_base64: string | null;
  mime_type: string | null;
  mode: "gradium_live" | "browser_speech_fallback";
  provider: string;
}

export interface TranscriptSegment {
  text: string;
  start_s: number;
  stop_s: number | null;
  /** "device" = phone-native offline dictation fallback; default/absent = Gradium. */
  source?: "gradium" | "device";
}

export interface VoiceTranscribeResponse {
  text: string;
  segments?: TranscriptSegment[];
  words?: TranscriptSegment[];
  language?: string;
  detected_language?: { code: string; confidence: number; scores: Record<string, number> };
  mode: "gradium_live" | "offline_fallback" | "device_dictation";
  provider: string;
  log_path?: string | null;
  error?: string | null;
}

export interface EvalModelSummary {
  model_name: string;
  model_variant: string;
  runs: number;
  avg_slot_accuracy: number;
  avg_hazard_recall: number;
  avg_conflict_recall: number;
  avg_json_valid_rate: number;
  avg_latency_ms: number;
}

export interface EvalRunRecord {
  run_id: string;
  visit_id: string;
  model_name: string;
  model_variant: "base" | "distilled" | "rule_fallback" | "gemini_live";
  slot_accuracy: number;
  hazard_recall: number;
  conflict_recall: number;
  json_valid_rate: number;
  avg_latency_ms: number;
  created_at: string;
}

export interface EvalSummaryResponse {
  engine: string;
  by_model: EvalModelSummary[];
  recent_runs: EvalRunRecord[];
  total_override_diffs: number;
}

export interface OverrideDiffRecord {
  visit_id: string;
  item_id: string;
  previous_value: string;
  new_value: string;
  previous_status: string;
  new_status: string;
  editor: string;
  created_at: string;
}

export interface HealthResponse {
  status: string;
  service?: string;
  gemini_mode?: string;
  gemini_model?: string;
  vision_backend?: string;
  reonic_data_dir?: string;
}

export interface ApiResult<T> {
  data: T;
  source: "live" | "mock_fallback";
}
