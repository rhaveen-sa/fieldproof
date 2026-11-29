"""Offline edge audit engine backed by Distil Labs SLM (llama-server) with deterministic fallback."""

from __future__ import annotations

import asyncio
import json
import logging
import re
import time
from typing import Literal

import httpx
from pydantic import ValidationError

from backend.app.config import REPO_ROOT, settings
from backend.app.services.vision_tagger import UNRELATED_VISUAL_TAG, has_explicit_domain_note

# Below this photo-model confidence, the slot that the worker picked wins over the model guess.
LOW_VISION_CONFIDENCE = 0.5
from contracts.schemas import (
    HazardFlag,
    OfflineAuditEnvelope,
    OfflineAuditInput,
    OfflineAuditOutput,
    PhotoAction,
    PhotoCheckInput,
    SourceConflict,
    TradeType,
)

JOB_DESC_PATH = REPO_ROOT / "distil" / "dataset-uploads" / "v1" / "job_description.json"

_SLM_CLIENT: httpx.AsyncClient | None = None
_SLM_CLIENT_LOOP: asyncio.AbstractEventLoop | None = None
_SYSTEM_PROMPT_CACHE: str | None = None


def _get_slm_client() -> httpx.AsyncClient:
    """Return a persistent HTTP keep-alive AsyncClient bound to the active event loop."""
    global _SLM_CLIENT, _SLM_CLIENT_LOOP
    loop = asyncio.get_running_loop()
    if (
        _SLM_CLIENT is None
        or _SLM_CLIENT.is_closed
        or _SLM_CLIENT_LOOP is not loop
        or _SLM_CLIENT_LOOP.is_closed()
    ):
        _SLM_CLIENT = httpx.AsyncClient(
            timeout=8.0,
            limits=httpx.Limits(
                max_keepalive_connections=4,
                max_connections=8,
                keepalive_expiry=60.0,
            ),
        )
        _SLM_CLIENT_LOOP = loop
    return _SLM_CLIENT


async def close_slm_client() -> None:
    """Close the persistent local SLM AsyncClient cleanly on shutdown."""
    global _SLM_CLIENT, _SLM_CLIENT_LOOP
    if _SLM_CLIENT is not None and not _SLM_CLIENT.is_closed:
        await _SLM_CLIENT.aclose()
    _SLM_CLIENT = None
    _SLM_CLIENT_LOOP = None


def _load_system_prompt() -> str:
    global _SYSTEM_PROMPT_CACHE
    if _SYSTEM_PROMPT_CACHE is not None:
        return _SYSTEM_PROMPT_CACHE
    if JOB_DESC_PATH.exists():
        data = json.loads(JOB_DESC_PATH.read_text(encoding="utf-8"))
        if data.get("task_description"):
            _SYSTEM_PROMPT_CACHE = str(data["task_description"])
            return _SYSTEM_PROMPT_CACHE
    _SYSTEM_PROMPT_CACHE = (
        "You are an offline site-visit audit engine for solar PV, battery, heat pump and wallbox installations. "
        "Output only valid JSON with keys assigned_slot, photo_action, hazards, source_conflict, missing_slots, spoken_prompt."
    )
    return _SYSTEM_PROMPT_CACHE


def _pick_slot(visual_tag: str, available_slots: list[str]) -> str:
    tag = visual_tag.lower()
    if not available_slots or tag == UNRELATED_VISUAL_TAG:
        return "unknown"

    slot_candidates: list[tuple[tuple[str, ...], tuple[str, ...]]] = [
        (("meter_cabinet", "utility_meter", "diazed", "neozed", "zsk", "fuse"), ("photos_meter_cabinet", "meter_cabinet")),
        (("house_connection", "hak"), ("photo_house_connection_box", "house_connection")),
        (("equipotential", "bonding", "pas"), ("photo_equipotential_bonding", "equipotential")),
        (("roof_tile_closeup", "closeup"), ("photo_roof_tile_closeup", "tile_closeup")),
        (("roof", "eternit", "corrugated", "frankfurt", "tile"), ("photos_roof_surfaces", "photo_roof_tile_closeup", "roof")),
        (("boiler", "tank", "heating", "instantaneous", "heater"), ("photo_heating_system", "heating")),
        (("heat_pump", "outdoor"), ("photo_heat_pump_location", "heat_pump")),
        (("wallbox", "garage", "charger"), ("photo_wallbox_location", "wallbox")),
        (("wall_penetration_inside", "penetration_inside", "core_drill_inside"), ("wall_penetration_inside", "penetration_inside")),
        (("wall_penetration_outside", "penetration_outside", "conduit", "leerrohr"), ("wall_penetration_outside", "penetration_outside", "wall_penetration")),
        (("solar_thermal", "solarthermie"), ("solar_thermal", "solarthermie")),
    ]
    for tag_keys, slot_keys in slot_candidates:
        if any(k in tag for k in tag_keys):
            for sk in slot_keys:
                for avail in available_slots:
                    if sk == avail or sk in avail.lower():
                        return avail
    return "unknown"


def _extract_float_before(pattern: str, text: str) -> float | None:
    match = re.search(pattern, text, flags=re.IGNORECASE)
    if not match:
        return None
    raw = match.group(1).replace(",", ".")
    try:
        return float(raw)
    except ValueError:
        return None


def deterministic_offline_audit(payload: OfflineAuditInput) -> OfflineAuditOutput:
    """Exact rule engine mirroring the Distil Labs task_description for offline fallback and tests."""
    pc = payload.photo_check
    tag = pc.visual_tag.lower()
    note = payload.field_note.lower()
    combined = f"{tag} {note}"
    captured = set(payload.captured_slots)

    # 1. Photo quality & cover action rules (100% deterministic edge gate)
    photo_action = PhotoAction.ACCEPT
    if (
        not pc.blur_ok
        or not pc.glare_ok
        or not pc.brightness_ok
        or not pc.obstruction_ok
        or not pc.text_legible_ok
    ):
        photo_action = PhotoAction.RETAKE_PHOTO
    elif ("closed_cover" in tag or "closed cover" in combined) and any(
        k in combined for k in ("house_connection", "hak", "meter_cabinet", "zsk")
    ):
        is_sealed = pc.is_sealed or any(
            k in combined for k in ("sealed", "verplombt", "plombe")
        )
        photo_action = (
            PhotoAction.ASK_MAIN_FUSE_RATING
            if is_sealed
            else PhotoAction.OPEN_COVER_AND_RETAKE
        )

    # 2. Slot assignment from available_slots
    assigned_slot = _pick_slot(pc.visual_tag, payload.available_slots)

    hazards: list[HazardFlag] = []
    missing_slots: list[str] = []

    def require_slot(slot_id: str) -> None:
        if slot_id not in captured and slot_id not in missing_slots:
            missing_slots.append(slot_id)

    # 3. METER_CABINET_REPLACEMENT (VDE-AR-N-4100, 2500 EUR)
    meter_triggers = (
        "diazed",
        "neozed",
        "screw fuse",
        "screw_fuse",
        "schraubsicherung",
        "wooden backing",
        "wood_backing",
        "holzplatte",
        "missing sls",
        "no sls",
        "kein sls",
        "missing apz",
        "no apz",
        "kein apz",
    )
    if any(t in combined for t in meter_triggers):
        hazards.append(
            HazardFlag(
                code="METER_CABINET_REPLACEMENT",
                rule="VDE-AR-N-4100",
                risk_eur=2500,
                reason="Old meter cabinet shows screw fuses, wooden backing or missing SLS and APZ space.",
            )
        )
        require_slot("photo_house_connection_box")
        require_slot("photo_equipotential_bonding")

    # 4. ASBESTOS_SUSPICION (TRGS-519, 3500 EUR)
    asbestos_triggers = (
        "eternit",
        "corrugated fibre cement",
        "corrugated_fibre_cement",
        "corrugated fiber cement",
        "wellplatten",
        "asbest",
    )
    if any(t in combined for t in asbestos_triggers):
        hazards.append(
            HazardFlag(
                code="ASBESTOS_SUSPICION",
                rule="TRGS-519",
                risk_eur=3500,
                reason="Corrugated fibre cement or Eternit roof panels require pre-1993 asbestos check.",
            )
        )
        require_slot("photo_roof_tile_closeup")
        require_slot("roof_build_year")

    # 5. HEAT_PUMP_CLEARANCE_OR_TANK (TA-LAERM, 1800 EUR)
    if TradeType.HEAT_PUMP in payload.trades_in_scope:
        neighbor_dist = _extract_float_before(
            r"(?:neighbor|neighbour|nachbar|boundary|grenze|abstand|fence)[^0-9]{0,25}(\d+(?:[.,]\d+)?)\s*m",
            note,
        )
        if neighbor_dist is None:
            neighbor_dist = _extract_float_before(
                r"(\d+(?:[.,]\d+)?)\s*m\s*(?:to|from|zum)\s*(?:neighbor|neighbour|nachbar|boundary|fence)",
                note,
            )
        access_width = _extract_float_before(
            r"(?:door|access|width|tuer|durchgang|cellar)[^0-9]{0,20}(\d+(?:[.,]\d+)?)\s*m",
            note,
        )
        if access_width is None:
            access_cm = _extract_float_before(
                r"(?:door|access|width|tuer|durchgang|cellar)[^0-9]{0,20}(\d{2})\s*cm",
                note,
            )
            if access_cm is not None:
                access_width = access_cm / 100.0

        no_tank_space = (
            ("instantaneous" in combined or "durchlauferhitzer" in combined)
            and any(k in note for k in ("no tank", "kein platz", "no space", "without tank"))
        )
        hp_reasons: list[str] = []
        if neighbor_dist is not None and neighbor_dist < 3.0:
            hp_reasons.append(f"Neighbor distance is {neighbor_dist:.1f}m, under the 3m limit.")
        if access_width is not None and access_width < 0.8:
            hp_reasons.append(f"Access width is {access_width:.2f}m, under the 0.8m minimum.")
        if no_tank_space:
            hp_reasons.append("Instantaneous heater setup has no space for a heat pump tank.")

        if hp_reasons:
            hazards.append(
                HazardFlag(
                    code="HEAT_PUMP_CLEARANCE_OR_TANK",
                    rule="TA-LAERM",
                    risk_eur=1800,
                    reason=" ".join(hp_reasons),
                )
            )

    # 5b. CABLE_ROUTING_PENETRATION (DIN-18015, 1200 EUR)
    cable_triggers = (
        "no conduit",
        "no empty conduit",
        "kein leerrohr",
        "weisse wanne",
        "weiße wanne",
        "waterproof basement",
        "kernbohrung",
        "core drill",
        "blocked cable path",
        "no cable path",
    )
    if any(t in combined for t in cable_triggers):
        hazards.append(
            HazardFlag(
                code="CABLE_ROUTING_PENETRATION",
                rule="DIN-18015",
                risk_eur=1200,
                reason="Missing empty conduit or waterproof basement wall requires core-drilled sealed penetration.",
            )
        )
        for slot in payload.available_slots:
            if "penetration" in slot.lower():
                require_slot(slot)

    # 5c. INTERNET_CONTROL_BOX (ENWG-14A, 450 EUR)
    internet_triggers = (
        "no lan",
        "no ethernet",
        "no wifi",
        "no wi-fi",
        "no internet",
        "kein wlan",
        "kein lan",
        "kein internet",
        "funkloch",
        "dead zone",
        "no control box",
        "keine steuerbox",
    )
    if any(t in combined for t in internet_triggers):
        hazards.append(
            HazardFlag(
                code="INTERNET_CONTROL_BOX",
                rule="ENWG-14A",
                risk_eur=450,
                reason="Missing basement LAN or signal blocks inverter, HEMS and § 14a EnWG control box setup.",
            )
        )

    # 5d. EXISTING_SYSTEM_CONFLICT (VDE-AR-N-4105, 900 EUR)
    existing_triggers = (
        "balcony solar",
        "balkonkraftwerk",
        "existing pv",
        "bestands-pv",
        "bestandsanlage",
        "solar thermal",
        "solarthermie",
    )
    if any(t in combined for t in existing_triggers):
        hazards.append(
            HazardFlag(
                code="EXISTING_SYSTEM_CONFLICT",
                rule="VDE-AR-N-4105",
                risk_eur=900,
                reason="Existing PV, balcony solar or solar thermal system requires grid registration and roof check.",
            )
        )

    # 6. SOURCE_CONFLICT detection (homeowner speech disagrees with visual_tag)
    source_conflict = SourceConflict(has_conflict=False, detail=None)
    if (
        "gas_boiler_with_tank" in tag
        and any(k in note for k in ("instantaneous", "under-sink", "under sink", "durchlauferhitzer"))
    ):
        source_conflict = SourceConflict(
            has_conflict=True,
            detail="Homeowner claims an instantaneous under-sink heater, but photo shows a gas boiler with a tank.",
        )
    elif (
        "meter_cabinet_old" in tag
        and any(k in note for k in ("brand new", "already modernized", "updated last year", "neu gemacht"))
    ):
        source_conflict = SourceConflict(
            has_conflict=True,
            detail="Homeowner claims a modernized meter cabinet, but photo shows old screw fuses.",
        )
    elif (
        "corrugated_fibre_cement" in tag
        and any(k in note for k in ("clay tiles", "normal tiles", "frankfurt", "tonziegel"))
    ):
        source_conflict = SourceConflict(
            has_conflict=True,
            detail="Homeowner describes standard roof tiles, but photo shows corrugated fibre cement panels.",
        )

    # 7. Concise spoken prompt strictly under 18 words
    spoken_prompt = _build_spoken_prompt(photo_action, hazards, source_conflict, missing_slots, pc)

    return OfflineAuditOutput(
        assigned_slot=assigned_slot,
        photo_action=photo_action,
        hazards=hazards,
        source_conflict=source_conflict,
        missing_slots=missing_slots,
        spoken_prompt=spoken_prompt,
    )


def _build_spoken_prompt(
    action: PhotoAction,
    hazards: list[HazardFlag],
    conflict: SourceConflict,
    missing_slots: list[str],
    photo_check: PhotoCheckInput | None = None,
) -> str:
    if action == PhotoAction.RETAKE_PHOTO:
        if photo_check is not None and not getattr(photo_check, "obstruction_ok", True):
            return "Finger or cover blocks lens corner; clear lens and retake photo."
        if photo_check is not None and not getattr(photo_check, "text_legible_ok", True):
            return "Numbers or label look blurry; move closer and retake crisp photo."
        if hazards:
            return f"Retake a sharp photo now; {hazards[0].code.lower().replace('_', ' ')} flagged."
        return "Photo failed quality check; hold steady, improve light and retake now."
    if action == PhotoAction.OPEN_COVER_AND_RETAKE:
        return "Cover is closed and unsealed; open the cover and retake the photo."
    if action == PhotoAction.ASK_MAIN_FUSE_RATING:
        return "Box cover is sealed; ask the homeowner for the main fuse rating."
    if conflict.has_conflict:
        return "Photo disagrees with homeowner claim; confirm equipment in person and note proof."
    if hazards and missing_slots:
        next_slots = " and ".join(s.replace("photo_", "").replace("_", " ") for s in missing_slots[:2])
        return f"Hazard flagged; capture {next_slots} before leaving the basement."
    if hazards:
        return f"Hazard flagged under {hazards[0].rule}; document clearances before you leave."
    return "Photo accepted with no hazards; move to the next checklist item."


def _strip_code_fences(raw: str) -> str:
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _serialize_slm_payload(payload: OfflineAuditInput) -> str:
    """Serialize OfflineAuditInput to Distil Labs' exact 4-key photo_check training format."""
    data = payload.model_dump(mode="json")
    photo_check = data["photo_check"]
    visual_tag = str(photo_check.get("visual_tag") or "").lower()
    is_closed_cover = "closed_cover" in visual_tag or "closed cover" in visual_tag
    is_sealed = bool(photo_check.pop("is_sealed", False))
    # Keep deterministic edge gates out of Qwen3.5 GGUF prompt so schema matches training 4-key contract.
    photo_check.pop("obstruction_ok", None)
    photo_check.pop("text_legible_ok", None)
    if is_closed_cover and is_sealed:
        note = str(data.get("field_note") or "")
        if not any(tok in note.lower() for tok in ("sealed", "verplombt", "plombe")):
            data["field_note"] = f"{note}; utility cover sealed".lstrip("; ").strip()
    return json.dumps(data, ensure_ascii=False)


async def run_offline_audit(
    payload: OfflineAuditInput,
    vision_mode: Literal["clip", "heuristic", "caller_supplied"] = "caller_supplied",
) -> OfflineAuditEnvelope:
    """Short-circuit failed photos deterministically; otherwise call Distil SLM or rule fallback."""
    t0 = time.perf_counter()
    pc = payload.photo_check
    if (
        not pc.blur_ok
        or not pc.glare_ok
        or not pc.brightness_ok
        or not pc.obstruction_ok
        or not pc.text_legible_ok
    ):
        fallback = deterministic_offline_audit(payload)
        elapsed = round((time.perf_counter() - t0) * 1000.0, 2)
        return OfflineAuditEnvelope(
            audit=fallback,
            engine_mode="rule_fallback",
            vision_mode=vision_mode,
            latency_ms=elapsed,
            model_name="fieldproof-deterministic-gate",
        )

    system_prompt = _load_system_prompt()
    user_json = _serialize_slm_payload(payload)

    try:
        client = _get_slm_client()
        resp = await client.post(
            settings.local_slm_url,
            json={
                "model": settings.local_slm_model,
                "temperature": 0.0,
                "max_tokens": 256,
                "cache_prompt": True,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_json},
                ],
            },
        )
        if resp.status_code == 200:
            body = resp.json()
            content = body["choices"][0]["message"]["content"]
            parsed = OfflineAuditOutput.model_validate_json(_strip_code_fences(content))
            elapsed = round((time.perf_counter() - t0) * 1000.0, 2)
            return OfflineAuditEnvelope(
                audit=parsed,
                engine_mode="distil_slm",
                vision_mode=vision_mode,
                latency_ms=elapsed,
                model_name=settings.local_slm_model,
            )
    except (httpx.HTTPError, KeyError, IndexError, ValueError, ValidationError, RuntimeError) as exc:
        logging.getLogger(__name__).debug("Local SLM unavailable; using rule fallback: %s", exc)

    fallback = deterministic_offline_audit(payload)
    elapsed = round((time.perf_counter() - t0) * 1000.0, 2)
    return OfflineAuditEnvelope(
        audit=fallback,
        engine_mode="rule_fallback",
        vision_mode=vision_mode,
        latency_ms=elapsed,
        model_name="fieldproof-deterministic-v1",
    )


def apply_slot_advisory(
    envelope: OfflineAuditEnvelope,
    *,
    visual_tag: str,
    field_note: str = "",
    expected_slot: str | None = None,
    vision_confidence: float | None = None,
    is_unrelated: bool = False,
) -> OfflineAuditEnvelope:
    """Attach strictly non-blocking wrong-photo warning and smart auto-refile metadata."""
    cleaned_expected = (expected_slot or "").strip() or None
    envelope.expected_slot = cleaned_expected
    envelope.vision_confidence = vision_confidence

    if (visual_tag == UNRELATED_VISUAL_TAG or is_unrelated) and not has_explicit_domain_note(field_note):
        envelope.unrelated_subject = True
        envelope.audit.assigned_slot = "unknown"
        envelope.slot_mismatch = False
        envelope.auto_refiled_to = None
        envelope.advisory_warning = (
            "Unrelated subject detected — does not match solar/electrical/heating site equipment. "
            "Retake or keep anyway."
        )
        return envelope

    assigned = envelope.audit.assigned_slot
    low_confidence = vision_confidence is not None and vision_confidence < LOW_VISION_CONFIDENCE
    if cleaned_expected and low_confidence:
        # The photo model is unsure. The worker chose the slot, so trust the worker.
        envelope.audit.assigned_slot = cleaned_expected
        envelope.slot_mismatch = False
        envelope.auto_refiled_to = None
        return envelope
    if cleaned_expected and assigned != "unknown" and assigned != cleaned_expected:
        envelope.slot_mismatch = True
        envelope.auto_refiled_to = assigned
        envelope.advisory_warning = (
            f"Looks like {assigned} instead of {cleaned_expected}. "
            f"Auto-filed to {assigned} (you can override)."
        )
    return envelope
