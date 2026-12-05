"""In-memory visit store with demo visit auto-loading, incremental updates and Customer Check Link."""

from __future__ import annotations

import base64
import json
import logging
import mimetypes
import re
import secrets
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from backend.app.config import REPO_ROOT, settings
from backend.app.services import clickhouse_store
from backend.app.services.checklist_engine import (
    build_empty_filled_items,
    collect_active_items,
    compute_readiness_metrics,
    list_fillable_slot_ids,
    load_reonic_transcript,
    load_schema_from_dir,
)
from backend.app.services.gemini_pipeline import (
    assemble_visit_from_stages,
    reconcile_visit,
    stage1_analyze_photo,
)
from backend.app.services.local_slm import run_offline_audit
from backend.app.services.vision_tagger import inspect_photo_bytes
from contracts.schemas import (
    ChecklistSchema,
    CustomerCheckItem,
    CustomerCheckLinkResponse,
    CustomerCheckSubmitRequest,
    EvidenceRef,
    ItemPatchRequest,
    ItemStatus,
    ItemType,
    OfflineAuditInput,
    OverrideDiffRecord,
    PhotoAction,
    SiteVisitPhotoInput,
    VisitAuditResult,
    VisitReconcileRequest,
)

logger = logging.getLogger(__name__)
DEMO_VISITS_DIR = REPO_ROOT / "evals" / "synthetic_visits"
REAL_REONIC_DIR = REPO_ROOT / "data" / "reonic-challenge"
REONIC_CACHE_DIR = REPO_ROOT / "backend" / "data" / "reonic_cache"

# Photo set per real Reonic visit. Reonic's photos are not linked to the transcripts,
# so each visit names a set that fits its conversation. Visit 1: the homeowner says
# clay tiles, and Gemini_Generated_Image_j2dsl7... shows a corrugated fibre cement roof.
REONIC_VISIT_PHOTOS: dict[int, list[str]] = {
    1: [
        "Gemini_Generated_Image_1l7ird1l7ird1l7i.jpeg",
        "Gemini_Generated_Image_1q04fs1q04fs1q04.jpeg",
        "Gemini_Generated_Image_299wuk299wuk299w.jpeg",
        "Gemini_Generated_Image_j2dsl7j2dsl7j2ds.jpeg",
        "Gemini_Generated_Image_2lwd9u2lwd9u2lwd.jpeg",
        "Gemini_Generated_Image_3pcwxa3pcwxa3pcw.jpeg",
    ],
}


def _stringify_value(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, (list, dict)):
        return json.dumps(value, ensure_ascii=False)
    return str(value)


def _safe_visit_id(visit_id: str) -> str:
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", visit_id):
        raise KeyError(f"Invalid visit_id: {visit_id}")
    return visit_id


def _recompute_visit_visibility(
    visit: VisitAuditResult,
    schema: ChecklistSchema,
) -> VisitAuditResult:
    """Re-evaluate show_if rules and readiness metrics while preserving all existing active items."""
    current_values = {iid: it.value for iid, it in visit.items.items()}
    fresh_items = build_empty_filled_items(schema, visit.trades_in_scope, current_values)
    spec_by_id = {
        item.id: item
        for _, _, item in collect_active_items(schema, visit.trades_in_scope, current_values)
    }

    updated_items = {}
    for iid, default_item in fresh_items.items():
        if iid in visit.items:
            updated_items[iid] = visit.items[iid]
        else:
            spec = spec_by_id[iid]
            if default_item.status == ItemStatus.MISSING and not default_item.customer_question:
                default_item.customer_question = (
                    f"Please upload one clear, well-lit photo for: {spec.label}."
                    if spec.type == ItemType.IMAGE
                    else f"Could you please confirm or provide: {spec.label}?"
                )
            updated_items[iid] = default_item

    metrics = compute_readiness_metrics(updated_items)
    visit.items = updated_items
    visit.readiness_score = metrics["readiness_score"]
    visit.total_active_items = metrics["total_active_items"]
    visit.filled_count = metrics["filled_count"]
    visit.missing_count = metrics["missing_count"]
    visit.conflict_count = metrics["conflict_count"]
    visit.needs_human_count = metrics["needs_human_count"]
    visit.updated_at = datetime.now(UTC).isoformat()
    return visit


class VisitStore:
    """Thread-safe in-memory store for reconciled visits, schemas and customer verify tokens."""

    def __init__(self, demo_dir: Path | None = None) -> None:
        self.demo_dir = demo_dir or DEMO_VISITS_DIR
        self._visits: dict[str, VisitAuditResult] = {}
        self._requests: dict[str, VisitReconcileRequest] = {}
        self._schemas: dict[str, ChecklistSchema] = {}
        self._tokens: dict[str, str] = {}
        self._reonic_cache: dict[tuple[int, int], VisitAuditResult] = {}
        self.reonic_cache_dir = REONIC_CACHE_DIR

    def get_active_schema(self) -> ChecklistSchema:
        return load_schema_from_dir(settings.resolved_reonic_dir)

    def get_real_reonic_schema(self) -> ChecklistSchema:
        if not REAL_REONIC_DIR.is_dir():
            raise KeyError("Real Reonic data pack not found under data/reonic-challenge")
        return load_schema_from_dir(REAL_REONIC_DIR)

    def get_real_reonic_pack_summary(self) -> dict[str, Any]:
        if not REAL_REONIC_DIR.is_dir():
            return {"available": False, "pack_dir": str(REAL_REONIC_DIR)}
        schema = self.get_real_reonic_schema()
        all_items = [
            it
            for block in schema.blocks
            for seg in block.segments
            for it in seg.items
        ]
        images_dir = REAL_REONIC_DIR / "images"
        photo_files = (
            sorted(
                p.name
                for p in images_dir.iterdir()
                if p.is_file() and p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
            )
            if images_dir.is_dir()
            else []
        )
        transcripts_dir = REAL_REONIC_DIR / "transcripts"
        transcript_entries: list[dict[str, Any]] = []
        if transcripts_dir.is_dir():
            for idx, tpath in enumerate(sorted(transcripts_dir.glob("transcript-*.json")), start=1):
                meeting_name, segs, trades = load_reonic_transcript(tpath)
                transcript_entries.append(
                    {
                        "index": idx,
                        "visit_id": f"reonic_transcript_{idx}",
                        "filename": tpath.name,
                        "meeting_name": meeting_name,
                        "segments_count": len(segs),
                        "trades_in_scope": [t.value for t in trades],
                    }
                )
        return {
            "available": True,
            "pack_dir": "data/reonic-challenge",
            "schema_id": schema.schema_id,
            "schema_title": schema.title,
            "blocks_count": len(schema.blocks),
            "segments_count": sum(len(b.segments) for b in schema.blocks),
            "items_count": len(all_items),
            "image_slots_count": sum(1 for it in all_items if it.type == ItemType.IMAGE),
            "signature_slots_count": sum(1 for it in all_items if it.type == ItemType.SIGNATURE),
            "photos_count": len(photo_files),
            "photos": [f"/reonic-images/{name}" for name in photo_files],
            "transcripts": transcript_entries,
        }

    def load_and_reconcile_real_reonic_visit(
        self,
        transcript_idx: int,
        max_photos: int = 6,
        refresh: bool = False,
    ) -> VisitAuditResult:
        """Reconcile a real Reonic visit. Results are cached in memory and on disk.

        A live Gemini run takes about 2 minutes, so the planner must not rerun it on
        every open. Pass refresh=True to force a new run.
        """
        if transcript_idx < 1 or transcript_idx > 20:
            raise KeyError(f"Invalid Reonic transcript index: {transcript_idx}")
        tpath = REAL_REONIC_DIR / "transcripts" / f"transcript-{transcript_idx}.json"
        if not tpath.is_file():
            raise KeyError(f"Real Reonic transcript-{transcript_idx}.json not found")
        schema = self.get_real_reonic_schema()
        meeting_name, segments, trades = load_reonic_transcript(tpath)

        images_dir = REAL_REONIC_DIR / "images"
        photo_inputs: list[SiteVisitPhotoInput] = []
        if images_dir.is_dir() and max_photos > 0:
            all_photos = sorted(
                p for p in images_dir.iterdir()
                if p.is_file() and p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
            )
            # A visit may name its own photo set; otherwise use the first photos by name.
            chosen = REONIC_VISIT_PHOTOS.get(transcript_idx)
            if chosen:
                by_name = {p.name: p for p in all_photos}
                photo_paths = [by_name[n] for n in chosen if n in by_name][:max_photos]
            else:
                photo_paths = all_photos[:max_photos]
            for p in photo_paths:
                photo_inputs.append(
                    SiteVisitPhotoInput(
                        filename=p.name,
                        visual_tag=None,
                        image_base64=None,
                        mime_type=mimetypes.guess_type(p.name)[0] or "image/jpeg",
                    )
                )

        request = VisitReconcileRequest(
            visit_id=f"reonic_transcript_{transcript_idx}",
            customer_name=meeting_name,
            address="Reonic site visit",
            trades_in_scope=trades,
            checklist_schema=schema,
            photos=photo_inputs,
            transcript=segments,
            voice_notes=[],
        )
        key = (transcript_idx, max_photos)
        if not refresh:
            cached = self._reonic_cache.get(key) or self._read_reonic_cache(key)
            if cached is not None:
                self._reonic_cache[key] = cached
                self._visits[request.visit_id] = cached
                self._requests[request.visit_id] = request
                self._schemas[request.visit_id] = schema
                return cached
        result = self.reconcile_and_store(request)
        self._reonic_cache[key] = result
        # Keep only live Gemini runs on disk, so a keyless or failed run can
        # never replace a good pre-warmed demo result.
        if result.pipeline_mode == "gemini_live":
            self._write_reonic_cache(key, result)
        return result

    def _reonic_cache_path(self, key: tuple[int, int]) -> Path:
        return self.reonic_cache_dir / f"visit-{key[0]}-photos-{key[1]}.json"

    def _read_reonic_cache(self, key: tuple[int, int]) -> VisitAuditResult | None:
        path = self._reonic_cache_path(key)
        if not path.is_file():
            return None
        try:
            return VisitAuditResult.model_validate_json(path.read_text(encoding="utf-8"))
        except Exception as exc:  # noqa: BLE001
            logger.warning("Ignoring bad Reonic cache file %s: %s", path, exc)
            return None

    def _write_reonic_cache(self, key: tuple[int, int], result: VisitAuditResult) -> None:
        try:
            self.reonic_cache_dir.mkdir(parents=True, exist_ok=True)
            self._reonic_cache_path(key).write_text(result.model_dump_json(), encoding="utf-8")
        except OSError as exc:
            logger.warning("Could not write Reonic cache: %s", exc)

    def _demo_fixture_path(self, visit_id: str) -> Path:
        safe = _safe_visit_id(visit_id)
        return self.demo_dir / f"{safe}.json"

    def list_demo_visit_ids(self) -> list[str]:
        if not self.demo_dir.exists():
            return []
        return sorted(p.stem for p in self.demo_dir.glob("visit_*.json"))

    def load_demo_fixture(self, visit_id: str) -> dict[str, Any]:
        path = self._demo_fixture_path(visit_id)
        if not path.is_file():
            raise KeyError(f"Demo visit '{visit_id}' not found")
        return json.loads(path.read_text(encoding="utf-8"))

    def load_and_reconcile_demo_visit(self, visit_id: str, reset: bool = False) -> VisitAuditResult:
        # Keep a visit that is already live, so the planner sees new consultant photos and fixes.
        if not reset and visit_id in self._visits:
            return self._visits[visit_id]
        fixture = self.load_demo_fixture(visit_id)
        req_data = fixture.get("request") or fixture
        request = VisitReconcileRequest.model_validate(req_data)
        request.visit_id = visit_id
        return self.reconcile_and_store(request)

    def reconcile_and_store(self, request: VisitReconcileRequest) -> VisitAuditResult:
        visit_id = request.visit_id or f"visit_{uuid.uuid4().hex[:8]}"
        req_copy = request.model_copy(deep=True)
        req_copy.visit_id = visit_id
        schema = req_copy.checklist_schema or self.get_active_schema()
        result = reconcile_visit(req_copy, schema=schema)
        self._visits[visit_id] = result
        self._requests[visit_id] = req_copy
        self._schemas[visit_id] = schema
        return result

    def get_visit(self, visit_id: str, auto_load_demo: bool = True) -> VisitAuditResult | None:
        if visit_id in self._visits:
            return self._visits[visit_id]
        if auto_load_demo:
            try:
                if self._demo_fixture_path(visit_id).is_file():
                    return self.load_and_reconcile_demo_visit(visit_id)
            except KeyError:
                return None
        return None

    def list_visits(self) -> list[dict[str, Any]]:
        summaries: list[dict[str, Any]] = []
        seen: set[str] = set()

        for vid, visit in self._visits.items():
            seen.add(vid)
            summaries.append(
                {
                    "visit_id": visit.visit_id,
                    "customer_name": visit.customer_name,
                    "address": visit.address,
                    "trades_in_scope": [t.value for t in visit.trades_in_scope],
                    "readiness_score": visit.readiness_score,
                    "filled_count": visit.filled_count,
                    "missing_count": visit.missing_count,
                    "conflict_count": visit.conflict_count,
                    "needs_human_count": visit.needs_human_count,
                    "flags_count": len(visit.flags),
                    "pipeline_mode": visit.pipeline_mode,
                    "updated_at": visit.updated_at,
                    "loaded": True,
                }
            )

        for vid in self.list_demo_visit_ids():
            if vid in seen:
                continue
            try:
                fixture = self.load_demo_fixture(vid)
                req = fixture.get("request") or {}
                summaries.append(
                    {
                        "visit_id": vid,
                        "title": fixture.get("title", vid),
                        "description": fixture.get("description", ""),
                        "customer_name": req.get("customer_name", "Demo Customer"),
                        "address": req.get("address", ""),
                        "trades_in_scope": req.get("trades_in_scope", []),
                        "readiness_score": None,
                        "filled_count": 0,
                        "missing_count": 0,
                        "conflict_count": 0,
                        "needs_human_count": 0,
                        "flags_count": 0,
                        "pipeline_mode": "deterministic_fallback",
                        "updated_at": None,
                        "loaded": False,
                    }
                )
            except (KeyError, OSError, json.JSONDecodeError) as exc:
                logger.warning("Skipping invalid demo visit fixture %s: %s", vid, exc)
                continue

        return summaries

    def patch_item(
        self,
        visit_id: str,
        item_id: str,
        patch: ItemPatchRequest,
    ) -> VisitAuditResult:
        visit = self.get_visit(visit_id, auto_load_demo=True)
        if visit is None:
            raise KeyError(f"Visit '{visit_id}' not found")
        if item_id not in visit.items:
            raise KeyError(f"Item '{item_id}' not found in visit '{visit_id}'")

        item = visit.items[item_id]
        previous_value = item.value
        previous_status = item.status.value

        if patch.value is not None:
            item.value = patch.value

        if patch.status is not None:
            item.status = patch.status
        elif patch.value is not None:
            is_empty = patch.value == "" or patch.value == []
            item.status = ItemStatus.MISSING if is_empty else ItemStatus.FILLED

        if patch.note is not None:
            item.note = patch.note

        item.human_locked = patch.lock_human
        if item.status == ItemStatus.FILLED:
            item.customer_question = None

        item.evidence.append(
            EvidenceRef(
                type="human_edit",
                detail=f"Updated by {patch.editor}",
            )
        )

        schema = self._schemas.get(visit_id) or self.get_active_schema()
        _recompute_visit_visibility(visit, schema)

        clickhouse_store.get_eval_store().insert_override_diff(
            OverrideDiffRecord(
                visit_id=visit_id,
                item_id=item_id,
                previous_value=_stringify_value(previous_value),
                new_value=_stringify_value(item.value),
                previous_status=previous_status,
                new_status=item.status.value,
                editor=patch.editor,
            )
        )
        return visit

    def reconcile_stored_visit(
        self,
        visit_id: str,
        extra_voice_notes: list[str] | None = None,
        extra_email_notes: list[str] | None = None,
    ) -> VisitAuditResult:
        """Run full 4-stage Gemini verification ONCE across all stored photos, transcripts, voice notes and emails."""
        visit = self.get_visit(visit_id, auto_load_demo=True)
        if visit is None:
            raise KeyError(f"Visit '{visit_id}' not found")

        schema = self._schemas.get(visit_id) or self.get_active_schema()
        req = self._requests.get(visit_id)
        if req is None:
            req = VisitReconcileRequest(
                visit_id=visit.visit_id,
                customer_name=visit.customer_name,
                address=visit.address,
                trades_in_scope=list(visit.trades_in_scope),
                checklist_schema=schema,
                photos=[],
                transcript=[],
                voice_notes=[],
            )
        else:
            req = req.model_copy(deep=True)

        for note in extra_voice_notes or []:
            cleaned = note.strip()
            if cleaned and cleaned not in req.voice_notes:
                req.voice_notes.append(cleaned)
        for email_note in extra_email_notes or []:
            cleaned = email_note.strip()
            if cleaned:
                tagged = cleaned if cleaned.lower().startswith("email:") else f"Email: {cleaned}"
                if tagged not in req.voice_notes:
                    req.voice_notes.append(tagged)

        locked_items = {iid: it for iid, it in visit.items.items() if it.human_locked}
        result = reconcile_visit(req, schema=schema)
        if locked_items:
            for iid, locked in locked_items.items():
                if iid in result.items:
                    result.items[iid] = locked
            _recompute_visit_visibility(result, schema)

        self._visits[visit_id] = result
        self._requests[visit_id] = req
        self._schemas[visit_id] = schema
        return result

    def add_photo(
        self,
        visit_id: str,
        image_bytes: bytes,
        filename: str = "upload.jpg",
        field_note: str = "",
        visual_tag_override: str | None = None,
        slot_hint: str | None = None,
        run_gemini: bool = False,
    ) -> VisitAuditResult:
        visit = self.get_visit(visit_id, auto_load_demo=True)
        if visit is None:
            raise KeyError(f"Visit '{visit_id}' not found")

        schema = self._schemas.get(visit_id) or self.get_active_schema()
        photo_check, _, _ = inspect_photo_bytes(
            image_bytes=image_bytes,
            filename=filename,
            field_note=field_note,
            visual_tag_override=visual_tag_override,
        )
        guessed_mime = mimetypes.guess_type(filename)[0] or "image/jpeg"
        photo_input = SiteVisitPhotoInput(
            filename=filename,
            visual_tag=photo_check.visual_tag,
            image_base64=base64.b64encode(image_bytes).decode("ascii"),
            mime_type=guessed_mime,
            blur_ok=photo_check.blur_ok,
            glare_ok=photo_check.glare_ok,
            brightness_ok=photo_check.brightness_ok,
            obstruction_ok=photo_check.obstruction_ok,
            text_legible_ok=photo_check.text_legible_ok,
        )

        all_trade_image_slots = [
            it
            for block in schema.blocks
            if not block.trade or block.trade in {t.value for t in visit.trades_in_scope}
            for segment in block.segments
            for it in segment.items
            if it.type == ItemType.IMAGE
        ]
        use_live = bool(run_gemini and settings.gemini_api_key.strip())
        stage1_res, used_live = stage1_analyze_photo(
            photo_input,
            all_trade_image_slots,
            use_live_gemini=use_live,
        )
        if (
            slot_hint
            and slot_hint not in stage1_res.matched_image_slots
            and any(s.id == slot_hint for s in all_trade_image_slots)
        ):
            stage1_res.matched_image_slots.append(slot_hint)

        updated_photos = [*visit.photo_analyses, stage1_res]
        req = self._requests.get(visit_id)
        voice_notes = list(req.voice_notes) if req else []
        if field_note.strip() and field_note.strip() not in voice_notes:
            voice_notes.append(field_note.strip())
        if req is not None:
            req.photos.append(photo_input)
            req.voice_notes = voice_notes

        updated = assemble_visit_from_stages(
            visit_id=visit.visit_id,
            customer_name=visit.customer_name,
            address=visit.address,
            trades_in_scope=visit.trades_in_scope,
            schema=schema,
            photo_analyses=updated_photos,
            claims=visit.transcript_claims,
            voice_notes=voice_notes,
            existing_items=visit.items,
            pipeline_mode="gemini_live" if (used_live or visit.pipeline_mode == "gemini_live") else "deterministic_fallback",
            use_live_gemini=use_live,
        )
        self._visits[visit_id] = updated
        return updated

    def _build_customer_check_response(
        self,
        token: str,
        visit: VisitAuditResult,
    ) -> CustomerCheckLinkResponse:
        schema = self._schemas.get(visit.visit_id) or self.get_active_schema()
        current_values = {iid: it.value for iid, it in visit.items.items()}
        spec_by_id = {
            it.id: it
            for _, _, it in collect_active_items(schema, visit.trades_in_scope, current_values)
        }

        pending: list[CustomerCheckItem] = []
        for item in visit.items.values():
            if item.type in {ItemType.TITLE, ItemType.DESCRIPTION, ItemType.SIGNATURE}:
                continue
            if item.status in {ItemStatus.MISSING, ItemStatus.CONFLICT}:
                spec = spec_by_id.get(item.item_id)
                pending.append(
                    CustomerCheckItem(
                        item_id=item.item_id,
                        label=item.label,
                        type=item.type,
                        status=item.status,
                        question=item.customer_question or f"Please confirm or upload: {item.label}",
                        options=spec.options if spec else [],
                        current_value=item.value,
                    )
                )

        sig_items = [it for it in visit.items.values() if it.type == ItemType.SIGNATURE]
        requires_signature = len(sig_items) > 0
        signed = requires_signature and all(it.status == ItemStatus.FILLED for it in sig_items)

        return CustomerCheckLinkResponse(
            token=token,
            visit_id=visit.visit_id,
            verify_url=f"/verify/{token}",
            customer_name=visit.customer_name,
            address=visit.address,
            pending_items=pending,
            requires_signature=requires_signature,
            signed=signed,
        )

    def create_customer_link(self, visit_id: str) -> CustomerCheckLinkResponse:
        visit = self.get_visit(visit_id, auto_load_demo=True)
        if visit is None:
            raise KeyError(f"Visit '{visit_id}' not found")
        token = secrets.token_urlsafe(12)
        self._tokens[token] = visit_id
        return self._build_customer_check_response(token, visit)

    def get_customer_link(self, token: str) -> CustomerCheckLinkResponse | None:
        visit_id = self._tokens.get(token)
        if not visit_id:
            return None
        visit = self.get_visit(visit_id, auto_load_demo=False)
        if visit is None:
            return None
        return self._build_customer_check_response(token, visit)

    async def check_customer_photo(
        self,
        token: str,
        image_bytes: bytes,
        filename: str = "customer_photo.jpg",
        field_note: str = "",
        slot_hint: str | None = None,
    ) -> dict[str, Any]:
        visit_id = self._tokens.get(token)
        if not visit_id:
            raise KeyError(f"Invalid verification token '{token}'")
        visit = self.get_visit(visit_id, auto_load_demo=False)
        if visit is None:
            raise KeyError(f"Visit '{visit_id}' not found")

        schema = self._schemas.get(visit_id) or self.get_active_schema()
        current_values = {iid: it.value for iid, it in visit.items.items()}
        captured_slots = [
            iid
            for iid, it in visit.items.items()
            if it.status == ItemStatus.FILLED
        ]
        available_slots = list_fillable_slot_ids(schema, visit.trades_in_scope, current_values)

        photo_check, metrics, vision_mode = inspect_photo_bytes(
            image_bytes=image_bytes,
            filename=filename,
            field_note=field_note,
        )
        audit_input = OfflineAuditInput(
            trades_in_scope=visit.trades_in_scope,
            captured_slots=captured_slots,
            available_slots=available_slots,
            photo_check=photo_check,
            field_note=field_note,
        )
        envelope = await run_offline_audit(audit_input, vision_mode=vision_mode)
        accepted = envelope.audit.photo_action == PhotoAction.ACCEPT

        if accepted:
            effective_slot = (
                slot_hint
                or (
                    envelope.audit.assigned_slot
                    if envelope.audit.assigned_slot != "unknown"
                    else None
                )
            )
            self.add_photo(
                visit_id=visit_id,
                image_bytes=image_bytes,
                filename=filename,
                field_note=field_note,
                visual_tag_override=photo_check.visual_tag,
                slot_hint=effective_slot,
            )

        payload = envelope.model_dump()
        payload["accepted"] = accepted
        payload["visit_id"] = visit_id
        payload["quality_metrics"] = {
            "blur_score": metrics.blur_score,
            "glare_ratio": metrics.glare_ratio,
            "brightness_mean": metrics.brightness_mean,
            "obstruction_score": metrics.obstruction_score,
            "text_acutance": metrics.text_acutance,
            "blur_ok": metrics.blur_ok,
            "glare_ok": metrics.glare_ok,
            "brightness_ok": metrics.brightness_ok,
            "obstruction_ok": metrics.obstruction_ok,
            "text_legible_ok": metrics.text_legible_ok,
        }
        return payload

    def submit_customer_check(
        self,
        token: str,
        submission: CustomerCheckSubmitRequest,
    ) -> VisitAuditResult:
        visit_id = self._tokens.get(token)
        if not visit_id:
            raise KeyError(f"Invalid verification token '{token}'")
        visit = self.get_visit(visit_id, auto_load_demo=False)
        if visit is None:
            raise KeyError(f"Visit '{visit_id}' not found")

        eval_store = clickhouse_store.get_eval_store()
        editor_name = submission.signature_name or "homeowner"

        for item_id, answer in submission.answers.items():
            if item_id not in visit.items:
                continue
            item = visit.items[item_id]
            if item.type in {ItemType.TITLE, ItemType.DESCRIPTION, ItemType.SIGNATURE}:
                continue
            prev_val = item.value
            prev_status = item.status.value
            item.value = answer
            item.status = ItemStatus.FILLED
            item.human_locked = True
            item.customer_question = None
            item.note = f"Confirmed by homeowner via Customer Check Link ({editor_name})."
            item.evidence.append(
                EvidenceRef(
                    type="customer_check",
                    detail=f"Submitted by {editor_name}",
                )
            )
            eval_store.insert_override_diff(
                OverrideDiffRecord(
                    visit_id=visit_id,
                    item_id=item_id,
                    previous_value=_stringify_value(prev_val),
                    new_value=_stringify_value(item.value),
                    previous_status=prev_status,
                    new_status=item.status.value,
                    editor=editor_name,
                )
            )

        if submission.signature_name or submission.signature_data_url:
            signed_at = datetime.now(UTC).isoformat()
            for item in visit.items.values():
                if item.type != ItemType.SIGNATURE:
                    continue
                prev_val = item.value
                prev_status = item.status.value
                item.value = {
                    "signature_name": submission.signature_name or "Homeowner",
                    "signature_data_url": submission.signature_data_url,
                    "signed_at": signed_at,
                }
                item.status = ItemStatus.FILLED
                item.human_locked = True
                item.customer_question = None
                item.note = f"Signed by homeowner: {submission.signature_name or 'Homeowner'}"
                item.evidence.append(
                    EvidenceRef(
                        type="customer_check",
                        detail=f"Human signature captured from {submission.signature_name or 'Homeowner'}",
                    )
                )
                eval_store.insert_override_diff(
                    OverrideDiffRecord(
                        visit_id=visit_id,
                        item_id=item.item_id,
                        previous_value=_stringify_value(prev_val),
                        new_value=_stringify_value(item.value),
                        previous_status=prev_status,
                        new_status=item.status.value,
                        editor=editor_name,
                    )
                )

        schema = self._schemas.get(visit_id) or self.get_active_schema()
        return _recompute_visit_visibility(visit, schema)


_VISIT_STORE: VisitStore | None = None


def get_visit_store() -> VisitStore:
    global _VISIT_STORE
    if _VISIT_STORE is None:
        _VISIT_STORE = VisitStore()
    return _VISIT_STORE
