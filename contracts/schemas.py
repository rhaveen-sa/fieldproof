"""Canonical Pydantic v2 contracts shared across backend, distil, evals and OpenAPI."""

from __future__ import annotations

from datetime import UTC, datetime
from enum import Enum
from typing import Any, Literal

from pydantic import BaseModel, Field

# ---------------------------------------------------------------------------
# 1. Offline Edge Audit SLM Contract (Distil Labs Qwen3.5-2B / 0.8B)
# ---------------------------------------------------------------------------


class TradeType(str, Enum):
    PV = "PV"
    BATTERY = "BATTERY"
    HEAT_PUMP = "HEAT_PUMP"
    WALLBOX = "WALLBOX"
    HEMS = "HEMS"
    GRID_REGISTRATION = "GRID_REGISTRATION"


class PhotoAction(str, Enum):
    ACCEPT = "ACCEPT"
    RETAKE_PHOTO = "RETAKE_PHOTO"
    OPEN_COVER_AND_RETAKE = "OPEN_COVER_AND_RETAKE"
    ASK_MAIN_FUSE_RATING = "ASK_MAIN_FUSE_RATING"


class PhotoCheckInput(BaseModel):
    blur_ok: bool = True
    glare_ok: bool = True
    brightness_ok: bool = True
    obstruction_ok: bool = True
    text_legible_ok: bool = True
    visual_tag: str = Field(
        default="unknown",
        description="Compact visual tag from local vision tagger or manual label.",
    )
    is_sealed: bool = Field(
        default=False,
        description="Whether a closed cover on HAK or meter cabinet has a utility seal.",
    )


class OfflineAuditInput(BaseModel):
    """Exact 5-field JSON input consumed by the fine-tuned offline SLM."""

    trades_in_scope: list[TradeType] = Field(default_factory=lambda: [TradeType.PV])
    captured_slots: list[str] = Field(default_factory=list)
    available_slots: list[str] = Field(default_factory=list)
    photo_check: PhotoCheckInput
    field_note: str = ""


class HazardFlag(BaseModel):
    code: str
    rule: str
    risk_eur: int = Field(ge=0)
    reason: str


class SourceConflict(BaseModel):
    has_conflict: bool = False
    detail: str | None = None


class OfflineAuditOutput(BaseModel):
    """Exact 6-key JSON output produced by the offline SLM."""

    assigned_slot: str = "unknown"
    photo_action: PhotoAction = PhotoAction.ACCEPT
    hazards: list[HazardFlag] = Field(default_factory=list)
    source_conflict: SourceConflict = Field(default_factory=SourceConflict)
    missing_slots: list[str] = Field(default_factory=list)
    spoken_prompt: str = Field(..., min_length=1)


class OfflineAuditEnvelope(BaseModel):
    """HTTP response wrapper adding latency, vision confidence and non-blocking auto-refile metadata."""

    audit: OfflineAuditOutput
    engine_mode: Literal["distil_slm", "rule_fallback"]
    vision_mode: Literal["clip", "heuristic", "caller_supplied"] = "caller_supplied"
    latency_ms: float = 0.0
    model_name: str = "deterministic-fallback"
    expected_slot: str | None = None
    slot_mismatch: bool = False
    auto_refiled_to: str | None = None
    unrelated_subject: bool = False
    vision_confidence: float | None = None
    advisory_warning: str | None = None


# ---------------------------------------------------------------------------
# 2. Dynamic Reonic Checklist Schema (Block -> Segment -> Item)
# ---------------------------------------------------------------------------


class ItemType(str, Enum):
    TITLE = "Title"
    DESCRIPTION = "Description"
    RADIO = "Radio"
    CHECKBOX = "Checkbox"
    FREETEXT = "Freetext"
    IMAGE = "Image"
    SIGNATURE = "Signature"


class ShowIfCondition(BaseModel):
    """Flexible visibility rule evaluated against active trades, item answers or Reonic partFilled conditions."""

    trade_in: list[str] | None = None
    item_id: str | None = None
    equals: Any | None = None
    in_values: list[Any] | None = None
    not_equals: Any | None = None
    part_id: str | None = None
    part_label: str | None = None
    filled: bool | None = None
    action: Literal["show", "hide"] = "show"


class ChecklistPart(BaseModel):
    """Sub-part metadata from Reonic Checkbox, Radio or Image items."""

    id: str
    label: str
    required: bool = False
    description: str | None = None
    max_attachments: int | None = None
    allowed_attachment_type: str | None = None


class ChecklistItem(BaseModel):
    id: str
    label: str
    type: ItemType
    description: str | None = None
    options: list[str] = Field(default_factory=list)
    required: bool = False
    show_if: list[ShowIfCondition] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    parts: list[ChecklistPart] = Field(default_factory=list)


class ChecklistSegment(BaseModel):
    id: str
    title: str
    show_if: list[ShowIfCondition] = Field(default_factory=list)
    items: list[ChecklistItem] = Field(default_factory=list)


class ChecklistBlock(BaseModel):
    id: str
    title: str
    trade: str | None = None
    show_if: list[ShowIfCondition] = Field(default_factory=list)
    segments: list[ChecklistSegment] = Field(default_factory=list)


class ChecklistSchema(BaseModel):
    schema_id: str = "reonic-default"
    version: str = "1.0"
    title: str = "Reonic Site Visit Checklist"
    blocks: list[ChecklistBlock] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# 3. Gemini 4-Stage Pipeline & Reconciled Visit Result
# ---------------------------------------------------------------------------


class PhotoQuality(BaseModel):
    usable: bool = True
    issues: list[str] = Field(default_factory=list)


class VisibleFact(BaseModel):
    fact_key: str
    observed_value: str
    confidence: float = Field(default=0.85, ge=0.0, le=1.0)


class PhotoStage1Result(BaseModel):
    filename: str
    quality: PhotoQuality = Field(default_factory=PhotoQuality)
    matched_image_slots: list[str] = Field(default_factory=list)
    visible_facts: list[VisibleFact] = Field(default_factory=list)
    hazard_clues: list[str] = Field(default_factory=list)


class TranscriptSegment(BaseModel):
    segment: int
    speaker: Literal["homeowner", "consultant"]
    timestamp: str | None = None
    text: str


class TranscriptClaim(BaseModel):
    topic: str
    claim_value: str
    speaker: Literal["homeowner", "consultant"]
    segment: int
    quote: str
    certainty: Literal["definite", "homeowner_guess"] = "definite"


class Stage2TranscriptResult(BaseModel):
    claims: list[TranscriptClaim] = Field(default_factory=list)


class EvidenceRef(BaseModel):
    type: Literal["photo", "transcript", "voice_note", "customer_check", "human_edit"]
    file: str | None = None
    segment: int | None = None
    quote: str | None = None
    detail: str | None = None


class ItemStatus(str, Enum):
    FILLED = "filled"
    MISSING = "missing"
    CONFLICT = "conflict"
    NEEDS_HUMAN = "needs_human"
    UNTOUCHED = "untouched"


class FilledChecklistItem(BaseModel):
    item_id: str
    label: str
    type: ItemType
    block_id: str
    segment_id: str
    value: Any = None
    status: ItemStatus = ItemStatus.MISSING
    confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    evidence: list[EvidenceRef] = Field(default_factory=list)
    note: str | None = None
    customer_question: str | None = None
    human_locked: bool = False
    conflict_homeowner_claim: str | None = None
    conflict_photo_fact: str | None = None


class ComplianceCitation(BaseModel):
    rule_code: str
    title: str
    summary: str
    url: str | None = None
    source_mode: Literal["tavily_live", "offline_reference"] = "offline_reference"


class VisitFlag(BaseModel):
    level: Literal["high", "medium", "low"]
    code: str
    rule: str
    risk_eur: int = 0
    text: str
    citations: list[ComplianceCitation] = Field(default_factory=list)


class SiteVisitPhotoInput(BaseModel):
    filename: str
    visual_tag: str | None = None
    image_base64: str | None = None
    mime_type: str = "image/jpeg"
    blur_ok: bool = True
    glare_ok: bool = True
    brightness_ok: bool = True
    obstruction_ok: bool = True
    text_legible_ok: bool = True


class VisitReconcileRequest(BaseModel):
    visit_id: str | None = None
    customer_name: str = "Sample Homeowner"
    address: str = "Musterstrasse 12, Berlin"
    trades_in_scope: list[TradeType] = Field(
        default_factory=lambda: [TradeType.PV, TradeType.HEAT_PUMP]
    )
    checklist_schema: ChecklistSchema | None = None
    photos: list[SiteVisitPhotoInput] = Field(default_factory=list)
    transcript: list[TranscriptSegment] = Field(default_factory=list)
    voice_notes: list[str] = Field(default_factory=list)


class VisitAuditResult(BaseModel):
    visit_id: str
    customer_name: str
    address: str
    trades_in_scope: list[TradeType]
    schema_id: str
    readiness_score: int = Field(ge=0, le=100)
    total_active_items: int
    filled_count: int
    missing_count: int
    conflict_count: int
    needs_human_count: int
    pipeline_mode: Literal["gemini_live", "deterministic_fallback"]
    items: dict[str, FilledChecklistItem]
    flags: list[VisitFlag] = Field(default_factory=list)
    photo_analyses: list[PhotoStage1Result] = Field(default_factory=list)
    transcript_claims: list[TranscriptClaim] = Field(default_factory=list)
    updated_at: str = Field(
        default_factory=lambda: datetime.now(UTC).isoformat()
    )


class ItemPatchRequest(BaseModel):
    value: Any = None
    status: ItemStatus | None = None
    note: str | None = None
    lock_human: bool = True
    editor: str = "planner"


# ---------------------------------------------------------------------------
# 4. Customer Check Link (/verify/[token])
# ---------------------------------------------------------------------------


class CustomerCheckItem(BaseModel):
    item_id: str
    label: str
    type: ItemType
    status: ItemStatus
    question: str
    options: list[str] = Field(default_factory=list)
    current_value: Any = None


class CustomerCheckLinkResponse(BaseModel):
    token: str
    visit_id: str
    verify_url: str
    customer_name: str
    address: str
    pending_items: list[CustomerCheckItem]
    requires_signature: bool = True
    signed: bool = False


class CustomerCheckSubmitRequest(BaseModel):
    answers: dict[str, Any] = Field(default_factory=dict)
    signature_name: str | None = None
    signature_data_url: str | None = None


# ---------------------------------------------------------------------------
# 5. ClickHouse Eval Lab
# ---------------------------------------------------------------------------


class EvalRunRecord(BaseModel):
    run_id: str
    visit_id: str
    model_name: str
    model_variant: Literal["base", "distilled", "rule_fallback", "gemini_live"]
    slot_accuracy: float
    hazard_recall: float
    conflict_recall: float
    json_valid_rate: float
    avg_latency_ms: float
    created_at: str = Field(
        default_factory=lambda: datetime.now(UTC).isoformat()
    )


class OverrideDiffRecord(BaseModel):
    visit_id: str
    item_id: str
    previous_value: str
    new_value: str
    previous_status: str
    new_status: str
    editor: str
    created_at: str = Field(
        default_factory=lambda: datetime.now(UTC).isoformat()
    )
