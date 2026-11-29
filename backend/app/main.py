"""FieldProof AI FastAPI application exposing offline edge audit, 4-stage reconciliation and Customer Check Link."""

from __future__ import annotations

import contextlib
import json
from typing import Annotated, Any

from fastapi import (
    FastAPI,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.app.config import REPO_ROOT, settings
from backend.app.services import clickhouse_store
from backend.app.services.checklist_engine import list_fillable_slot_ids
from backend.app.services.gradium_stream import LiveTranscriber
from backend.app.services.gradium_voice import (
    save_transcript,
    synthesize_spoken_prompt,
    transcribe_voice_note,
)
from backend.app.services.local_slm import apply_slot_advisory, run_offline_audit
from backend.app.services.vision_tagger import inspect_photo_bytes
from backend.app.services.visit_store import get_visit_store
from contracts.schemas import (
    ChecklistSchema,
    CustomerCheckLinkResponse,
    CustomerCheckSubmitRequest,
    ItemPatchRequest,
    OfflineAuditEnvelope,
    OfflineAuditInput,
    TradeType,
    VisitAuditResult,
    VisitReconcileRequest,
)

app = FastAPI(
    title="FieldProof AI API",
    version="0.1.0",
    description="Offline-first site-visit audit agent for solar PV, battery, heat pump and wallbox installations.",
)

app.add_middleware(
    CORSMiddleware,
    # Any local dev port (Vite picks 5174/5175… when 5173 is taken) plus the Capacitor WebView origins.
    allow_origin_regex=r"^(https?://(localhost|127\.0\.0\.1)(:\d+)?|capacitor://localhost)$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_images_dir = settings.resolved_reonic_dir / "images"
if not _images_dir.exists():
    _images_dir = REPO_ROOT / "data" / "sample-reonic-challenge" / "images"
if _images_dir.exists():
    app.mount("/images", StaticFiles(directory=str(_images_dir)), name="images")

_real_reonic_images_dir = REPO_ROOT / "data" / "reonic-challenge" / "images"
if _real_reonic_images_dir.exists():
    app.mount(
        "/reonic-images",
        StaticFiles(directory=str(_real_reonic_images_dir)),
        name="reonic-images",
    )


class VoiceSpeakRequest(BaseModel):
    text: str


class VisitReconcileTriggerRequest(BaseModel):
    voice_notes: list[str] = Field(default_factory=list)
    email_notes: list[str] = Field(default_factory=list)


def _parse_str_list(raw: str) -> list[str]:
    cleaned = raw.strip()
    if not cleaned:
        return []
    if cleaned.startswith("["):
        try:
            loaded = json.loads(cleaned)
            if isinstance(loaded, list):
                return [str(x).strip() for x in loaded if str(x).strip()]
        except json.JSONDecodeError:
            pass
    return [part.strip() for part in cleaned.split(",") if part.strip()]


def _parse_trades(raw: str) -> list[TradeType]:
    tokens = _parse_str_list(raw)
    trades: list[TradeType] = []
    for tok in tokens:
        try:
            trades.append(TradeType(tok.upper()))
        except ValueError:
            continue
    return trades or [TradeType.PV]


# ---------------------------------------------------------------------------
# Health & Schema
# ---------------------------------------------------------------------------


@app.get("/health")
def health_check() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "fieldproof-ai",
        "gemini_mode": "gemini_live" if settings.gemini_api_key.strip() else "deterministic_fallback",
        "gemini_model": settings.gemini_model,
        "vision_backend": settings.vision_backend,
        "reonic_data_dir": str(settings.resolved_reonic_dir),
    }


@app.get("/api/schema")
def get_active_schema() -> ChecklistSchema:
    return get_visit_store().get_active_schema()


@app.get("/api/reonic/real-pack")
def get_real_reonic_pack() -> dict[str, Any]:
    return get_visit_store().get_real_reonic_pack_summary()


@app.get("/api/reonic/real-pack/schema")
def get_real_reonic_pack_schema() -> ChecklistSchema:
    try:
        return get_visit_store().get_real_reonic_schema()
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/visits/reonic/{transcript_idx}")
def load_real_reonic_visit(
    transcript_idx: int,
    max_photos: Annotated[int, Query(ge=0, le=48)] = 6,
    refresh: Annotated[bool, Query()] = False,
) -> VisitAuditResult:
    try:
        return get_visit_store().load_and_reconcile_real_reonic_visit(
            transcript_idx=transcript_idx,
            max_photos=max_photos,
            refresh=refresh,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


# ---------------------------------------------------------------------------
# Offline Edge Audit (Worker Phone Mode)
# ---------------------------------------------------------------------------


@app.post("/api/offline/audit")
async def offline_audit(payload: OfflineAuditInput) -> OfflineAuditEnvelope:
    return await run_offline_audit(payload, vision_mode="caller_supplied")


_CANONICAL_SLOTS_BY_TRADE: dict[TradeType, tuple[str, ...]] = {
    TradeType.PV: (
        "photos_roof_surfaces",
        "photo_roof_tile_closeup",
        "roof_build_year",
        "photos_meter_cabinet",
        "photo_house_connection_box",
        "photo_equipotential_bonding",
    ),
    TradeType.BATTERY: (
        "photos_meter_cabinet",
        "photo_house_connection_box",
        "battery_location_notes",
    ),
    TradeType.HEAT_PUMP: (
        "photo_heating_system",
        "photo_heat_pump_location",
        "photos_meter_cabinet",
    ),
    TradeType.WALLBOX: (
        "photo_wallbox_location",
        "photos_meter_cabinet",
    ),
    TradeType.HEMS: (
        "photos_meter_cabinet",
        "wall_penetration_inside",
        "wall_penetration_outside",
    ),
    TradeType.GRID_REGISTRATION: (
        "photos_meter_cabinet",
        "photo_house_connection_box",
    ),
}


def _default_offline_slots(schema: ChecklistSchema, trades: list[TradeType]) -> list[str]:
    """Return canonical Reonic slot IDs for offline SLM + Smart Auto-File (even under UUID schemas)."""
    schema_slots = list_fillable_slot_ids(schema, trades)
    if any(s.startswith("photo") for s in schema_slots):
        return schema_slots
    canonical: list[str] = []
    for trade in trades:
        for slot in _CANONICAL_SLOTS_BY_TRADE.get(trade, ()):
            if slot not in canonical:
                canonical.append(slot)
    return canonical or schema_slots


@app.post("/api/offline/audit-photo")
async def offline_audit_photo(
    file: Annotated[UploadFile, File()],
    trades_in_scope: Annotated[str, Form()] = "PV,HEAT_PUMP",
    captured_slots: Annotated[str, Form()] = "",
    available_slots: Annotated[str, Form()] = "",
    field_note: Annotated[str, Form()] = "",
    visual_tag: Annotated[str | None, Form()] = None,
    expected_slot: Annotated[str | None, Form()] = None,
) -> OfflineAuditEnvelope:
    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded image file is empty.")

    trades = _parse_trades(trades_in_scope)
    captured = _parse_str_list(captured_slots)
    avail = _parse_str_list(available_slots)
    if not avail:
        schema = get_visit_store().get_active_schema()
        avail = _default_offline_slots(schema, trades)

    photo_check, metrics, vision_mode = inspect_photo_bytes(
        image_bytes=image_bytes,
        filename=file.filename or "capture.jpg",
        field_note=field_note,
        visual_tag_override=visual_tag,
    )
    audit_input = OfflineAuditInput(
        trades_in_scope=trades,
        captured_slots=captured,
        available_slots=avail,
        photo_check=photo_check,
        field_note=field_note,
    )
    envelope = await run_offline_audit(audit_input, vision_mode=vision_mode)
    return apply_slot_advisory(
        envelope,
        visual_tag=photo_check.visual_tag,
        field_note=field_note,
        expected_slot=expected_slot,
        vision_confidence=metrics.vision_confidence,
        is_unrelated=metrics.is_unrelated,
    )


# ---------------------------------------------------------------------------
# Online Reconciliation & Planner Cockpit
# ---------------------------------------------------------------------------


@app.get("/api/visits")
def list_visits() -> list[dict[str, Any]]:
    return get_visit_store().list_visits()


@app.post("/api/visits/reconcile")
def reconcile_visit_endpoint(payload: VisitReconcileRequest) -> VisitAuditResult:
    return get_visit_store().reconcile_and_store(payload)


@app.post("/api/visits/demo/{visit_id}")
def load_demo_visit(
    visit_id: str,
    reset: Annotated[bool, Query()] = False,
) -> VisitAuditResult:
    try:
        return get_visit_store().load_and_reconcile_demo_visit(visit_id, reset=reset)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/visits/{visit_id}")
def get_visit(visit_id: str) -> VisitAuditResult:
    visit = get_visit_store().get_visit(visit_id, auto_load_demo=True)
    if visit is None:
        raise HTTPException(status_code=404, detail=f"Visit '{visit_id}' not found")
    return visit


@app.patch("/api/visits/{visit_id}/items/{item_id}")
def patch_visit_item(
    visit_id: str,
    item_id: str,
    patch: ItemPatchRequest,
) -> VisitAuditResult:
    try:
        return get_visit_store().patch_item(visit_id, item_id, patch)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/visits/{visit_id}/reconcile")
def reconcile_stored_visit_endpoint(
    visit_id: str,
    payload: VisitReconcileTriggerRequest | None = None,
) -> VisitAuditResult:
    try:
        return get_visit_store().reconcile_stored_visit(
            visit_id=visit_id,
            extra_voice_notes=payload.voice_notes if payload else None,
            extra_email_notes=payload.email_notes if payload else None,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/visits/{visit_id}/photos")
async def upload_visit_photo(
    visit_id: str,
    file: Annotated[UploadFile, File()],
    field_note: Annotated[str, Form()] = "",
    visual_tag: Annotated[str | None, Form()] = None,
    slot_id: Annotated[str | None, Form()] = None,
    run_gemini: Annotated[bool, Query()] = False,
) -> VisitAuditResult:
    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded image file is empty.")
    try:
        return get_visit_store().add_photo(
            visit_id=visit_id,
            image_bytes=image_bytes,
            filename=file.filename or "upload.jpg",
            field_note=field_note,
            visual_tag_override=visual_tag,
            slot_hint=slot_id,
            run_gemini=run_gemini,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


# ---------------------------------------------------------------------------
# Customer Check Link (/verify/{token})
# ---------------------------------------------------------------------------


@app.post("/api/visits/{visit_id}/customer-link")
def create_customer_link(visit_id: str) -> CustomerCheckLinkResponse:
    try:
        return get_visit_store().create_customer_link(visit_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/verify/{token}")
def get_customer_verification(token: str) -> CustomerCheckLinkResponse:
    link = get_visit_store().get_customer_link(token)
    if link is None:
        raise HTTPException(status_code=404, detail=f"Verification token '{token}' not found")
    return link


@app.post("/api/verify/{token}/photo-check")
async def customer_photo_check(
    token: str,
    file: Annotated[UploadFile, File()],
    field_note: Annotated[str, Form()] = "",
    slot_id: Annotated[str | None, Form()] = None,
) -> dict[str, Any]:
    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded image file is empty.")
    try:
        return await get_visit_store().check_customer_photo(
            token=token,
            image_bytes=image_bytes,
            filename=file.filename or "customer_photo.jpg",
            field_note=field_note,
            slot_hint=slot_id,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/verify/{token}/submit")
def submit_customer_verification(
    token: str,
    payload: CustomerCheckSubmitRequest,
) -> VisitAuditResult:
    try:
        return get_visit_store().submit_customer_check(token, payload)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


# ---------------------------------------------------------------------------
# Gradium Voice Adapters
# ---------------------------------------------------------------------------


@app.post("/api/voice/transcribe")
async def voice_transcribe(
    file: Annotated[UploadFile | None, File()] = None,
    fallback_text: Annotated[str, Form()] = "",
    language: Annotated[str, Form()] = "any",
    visit_id: Annotated[str, Form()] = "",
) -> dict[str, Any]:
    audio_bytes = await file.read() if file is not None else b""
    filename = (file.filename or "note.wav") if file is not None else "note.wav"
    return await transcribe_voice_note(
        audio_bytes=audio_bytes,
        filename=filename,
        fallback_text=fallback_text,
        language=language,
        visit_id=visit_id or None,
    )


@app.websocket("/api/voice/stream")
async def voice_stream(websocket: WebSocket, language: str = "any", visit_id: str = "") -> None:
    """Live site-visit STT.

    Client sends binary frames of 24 kHz mono s16le PCM, then a text frame {"type": "stop"}.
    Server sends {"type": "segment", ...} as Gradium transcribes, and finally
    {"type": "final", ...transcript}. On any Gradium failure it sends {"type": "error"} and the
    client falls back to uploading its locally kept WAV to /api/voice/transcribe.
    """
    await websocket.accept()
    if not settings.gradium_api_key:
        await websocket.send_json({"type": "error", "message": "GRADIUM_API_KEY not set"})
        await websocket.close()
        return

    async def push_segment(seg: dict[str, Any]) -> None:
        with contextlib.suppress(Exception):
            await websocket.send_json({"type": "segment", **seg})

    live = LiveTranscriber(language=language, on_segment=push_segment)
    try:
        await live.start()
    except Exception as exc:  # noqa: BLE001
        await websocket.send_json({"type": "error", "message": f"Could not reach Gradium: {exc}"})
        await websocket.close()
        return
    await websocket.send_json({"type": "ready"})

    error_sent = False
    client_gone = False
    try:
        while True:
            msg = await websocket.receive()
            if msg["type"] == "websocket.disconnect":
                client_gone = True
                break
            if msg.get("bytes"):
                await live.send_audio(msg["bytes"])
                if live.failed and not error_sent:
                    await websocket.send_json({"type": "error", "message": live.error})
                    error_sent = True
            elif msg.get("text") and json.loads(msg["text"]).get("type") == "stop":
                break
    except WebSocketDisconnect:
        client_gone = True

    result = await live.finish()
    if result["segments"]:
        result["log_path"] = save_transcript({**result, "visit_id": visit_id or None})
    if not client_gone:
        with contextlib.suppress(Exception):
            await websocket.send_json({"type": "final", **result})
            await websocket.close()


@app.post("/api/voice/speak")
async def voice_speak(payload: VoiceSpeakRequest) -> dict[str, Any]:
    return await synthesize_spoken_prompt(payload.text)


# ---------------------------------------------------------------------------
# ClickHouse Eval Lab
# ---------------------------------------------------------------------------


@app.get("/api/evals/summary")
def get_eval_summary() -> dict[str, Any]:
    return clickhouse_store.get_eval_store().get_eval_summary()


@app.get("/api/evals/overrides")
def list_eval_overrides(
    limit: Annotated[int, Query(ge=1, le=500)] = 50,
) -> list[dict[str, Any]]:
    return clickhouse_store.get_eval_store().list_override_diffs(limit=limit)
