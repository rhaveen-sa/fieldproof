"""4-stage online reconciliation pipeline powered by Gemini Interactions API with deterministic fallback."""

from __future__ import annotations

import base64
import json
import logging
import re
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from backend.app.config import REPO_ROOT, settings
from backend.app.services.checklist_engine import (
    build_empty_filled_items,
    collect_active_items,
    compute_readiness_metrics,
    load_schema_from_dir,
)
from backend.app.services.tavily_rules import lookup_rule_citations
from backend.app.services.vision_tagger import _heuristic_visual_tag, analyze_image_quality
from contracts.schemas import (
    ChecklistItem,
    ChecklistSchema,
    EvidenceRef,
    FilledChecklistItem,
    ItemStatus,
    ItemType,
    PhotoQuality,
    PhotoStage1Result,
    SiteVisitPhotoInput,
    Stage2TranscriptResult,
    TradeType,
    TranscriptClaim,
    TranscriptSegment,
    VisibleFact,
    VisitAuditResult,
    VisitFlag,
    VisitReconcileRequest,
)

logger = logging.getLogger(__name__)

STAGE1_SYSTEM_PROMPT = (
    "You are a technical photo analyst for German residential site visits covering all 6 trades: "
    "PV, BATTERY, HEAT_PUMP, WALLBOX, HEMS, and GRID_REGISTRATION.\n"
    "You receive one site photo (filename and image bytes) plus the list of Image slot IDs and "
    "descriptions from the active Reonic checklist schema.\n"
    "Inspect the photo carefully and output strict JSON matching PhotoStage1Result.\n"
    "Quality & cover rules:\n"
    "- Flag issues accurately: blur, glare, too_dark, finger_in_frame/lens_obstruction, blurry_text, "
    "closed_cover (for closed HAK or meter cabinet doors; note if utility seal/Plombe is visible), or wrong_subject.\n"
    "- Assign each photo ONLY to its single best-matching Image slot. Do NOT assign a general roof "
    "overview photo to photo_roof_tile_closeup; reserve photo_roof_tile_closeup strictly for "
    "close-up single-tile or tile-edge photographs.\n"
    "Use canonical visible_facts keys: meter_cabinet_age, fuse_type, roof_tile_type, "
    "asbestos_risk, hot_water_setup, heat_pump_clearance, wall_access, equipotential_bonding, "
    "house_connection_box, wall_penetration, control_box_network, existing_pv.\n"
    "Emit concise hazard_clues for any of the 6 compliance hazards: "
    "(1) VDE-AR-N-4100 old Diazed/Neozed screw fuses, wooden backing, missing SLS/APZ/zRFZ; "
    "(2) TRGS-519 corrugated fibre cement / Eternit panels; "
    "(3) TA-LAERM / DIN EN 378 <3m neighbor boundary or R290 1m Schutzbereich window/light-well conflict; "
    "(4) DIN-18015 / DIN 18533 Weisse Wanne missing conduit or core-drill penetration; "
    "(5) ENWG-14A missing LAN/Steuerbox connectivity for HEMS; "
    "(6) VDE-AR-N-4105 existing PV, Balkonkraftwerk or Solarthermie.\n"
    "Never invent text, meter readings or fuse ratings that are not clearly readable in the image."
)

STAGE2_SYSTEM_PROMPT = (
    "You extract factual statements from a German/English site-visit transcript and voice notes "
    "across all 6 trades (PV, BATTERY, HEAT_PUMP, WALLBOX, HEMS, GRID_REGISTRATION).\n"
    "Each transcript line has a segment index and speaker label.\n"
    "Extract every claim relevant to the active checklist items as strict JSON matching Stage2TranscriptResult.\n"
    "Use canonical topics: roof_tile_type, roof_age, electrical_history, hot_water_supply, "
    "hot_water_space, indoor_access_width, neighbor_distance, ownership, timeline, "
    "listed_building, scaffolding, battery_location, wallbox_location, cable_routing, "
    "enwg_14a_control, existing_system.\n"
    "Rules:\n"
    "- For electrical_history use 'replacement_needed' (Diazed/Neozed screw fuses, wooden backing, "
    "missing SLS/APZ/zRFZ) or 'modern_compliant' (modern cabinet with SLS/APZ, no replacement needed).\n"
    "- For hot_water_space emit claim_value 'no_tank_space' whenever there is no space/room for a "
    "hot water storage tank (e.g. 'keinen Platz fuer einen Speicher', 'ohne Speicherplatz', 'no tank space').\n"
    "- Capture German shorthand accurately: HAK (verplombt/sealed vs unsealed), SLS, APZ, zRFZ, PAS, "
    "WP/R290 Schutzbereich, BWWP, Eternit/Wellplatten, Leerrohr, Weisse Wanne, Kernbohrung, "
    "Mehrspartenhauseinfuehrung, Funkloch, Steuerbox/iMSys/EEBUS/Relais, Balkonkraftwerk, Bestands-PV, Solarthermie.\n"
    "- Mark verbal estimates such as 'I think', 'maybe', 'probably', 'vielleicht', 'eigentlich' or 'ich glaube' as "
    "certainty: homeowner_guess. Never fabricate segment numbers or quotes."
)

STAGE34_SYSTEM_PROMPT = (
    "You reconcile photo facts (Stage 1) and transcript claims (Stage 2) against a dynamic Reonic "
    "checklist schema across all 6 trades (PV, BATTERY, HEAT_PUMP, WALLBOX, HEMS, GRID_REGISTRATION) "
    "and all 6 compliance hazards.\n"
    "Rules:\n"
    "1. Respect every item type (Title/Description untouched, Radio exact option, Checkbox option list, "
    "Freetext concise factual line, Image filenames from usable Stage 1 photos, Signature ALWAYS null "
    "and status needs_human).\n"
    "2. Photo facts beat homeowner guesses when they disagree, and MUST set status to conflict with "
    "conflict_homeowner_claim and conflict_photo_fact populated. Never flag a conflict based solely on "
    "metadata or numbers in a photo filename (such as a year in a filename); conflicts must come strictly "
    "from visible equipment or roof-material facts in the image.\n"
    "3. Missing required photos (including failed blur/glare/dark/finger/blurred-text/closed-cover photos) "
    "or unanswered fields MUST stay missing instead of guessing. Never instruct a user to break a sealed (verplombt) HAK utility seal.\n"
    "4. Flag all applicable hazards accurately: METER_CABINET_REPLACEMENT (VDE-AR-N-4100), "
    "ASBESTOS_SUSPICION (TRGS-519), HEAT_PUMP_CLEARANCE_OR_TANK (TA-LAERM / R290 Schutzbereich), "
    "CABLE_ROUTING_PENETRATION (DIN-18015 / Weisse Wanne), INTERNET_CONTROL_BOX (ENWG-14A Steuerbox/EEBUS), "
    "and EXISTING_SYSTEM_CONFLICT (VDE-AR-N-4105 Balkonkraftwerk/Bestands-PV/Solarthermie).\n"
    "5. Output concise plain-English customer_question for every missing or conflict item."
)


class _GeminiItemDecision(BaseModel):
    item_id: str
    value: Any = None
    status: Literal["filled", "missing", "conflict", "needs_human", "untouched"] = "missing"
    confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    note: str | None = None
    customer_question: str | None = None
    conflict_homeowner_claim: str | None = None
    conflict_photo_fact: str | None = None


class _GeminiStage34Output(BaseModel):
    items: list[_GeminiItemDecision] = Field(default_factory=list)
    hazard_codes: list[str] = Field(default_factory=list)


def _strip_code_fences(raw: str) -> str:
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _call_gemini_interaction(
    system_instruction: str,
    input_payload: Any,
    response_schema: dict[str, Any],
) -> str:
    """Invoke official google-genai Interactions API with structured JSON output."""
    from google import genai

    client = genai.Client(api_key=settings.gemini_api_key)
    interaction = client.interactions.create(
        model=settings.gemini_model,
        system_instruction=system_instruction,
        input=input_payload,
        response_format={
            "type": "text",
            "mime_type": "application/json",
            "schema": response_schema,
        },
    )
    output_text = getattr(interaction, "output_text", None)
    if not output_text:
        raise RuntimeError("Gemini interaction returned empty output_text")
    return _strip_code_fences(str(output_text))


# ---------------------------------------------------------------------------
# Stage 1: Photo slot sorting, quality check and visible fact extraction
# ---------------------------------------------------------------------------


def _resolve_photo_base64(photo: SiteVisitPhotoInput) -> str | None:
    if photo.image_base64:
        return photo.image_base64
    for base in (settings.resolved_reonic_dir / "images", REPO_ROOT / "data" / "reonic-challenge" / "images"):
        candidate = base / photo.filename
        if candidate.is_file():
            return base64.b64encode(candidate.read_bytes()).decode("ascii")
    return None


def _match_image_slots(tag_text: str, image_slots: list[ChecklistItem]) -> list[str]:
    text = tag_text.lower()
    if not image_slots:
        return []
    slot_rules: list[tuple[tuple[str, ...], tuple[str, ...]]] = [
        (("meter_cabinet", "diazed", "neozed", "zsk", "zaehlerschrank", "fuse"), ("photos_meter_cabinet", "meter_cabinet", "meter cabinet")),
        (("house_connection", "hak", "hausanschluss"), ("photo_house_connection_box", "house_connection", "service connection")),
        (("equipotential", "bonding", "pas", "potentialausgleich"), ("photo_equipotential_bonding", "equipotential")),
        (("tile_closeup", "closeup", "nahaufnahme"), ("photo_roof_tile_closeup", "closeup", "roof tile")),
        (("roof", "eternit", "corrugated", "fibre_cement", "fiber_cement", "frankfurt", "tile", "dach"), ("photos_roof_surfaces", "roof_surface", "roof surfaces", "roof")),
        (("gas_boiler", "boiler", "heating", "instantaneous", "heater", "speicher", "tank"), ("photo_heating_system", "heating system", "heating")),
        (("heat_pump", "outdoor", "waermepumpe", "clearance"), ("photo_heat_pump_location", "heat_pump", "heat pump location outdoors")),
        (("wallbox", "garage", "charger"), ("photo_wallbox_location", "wallbox")),
    ]
    matched: list[str] = []
    for keywords, slot_keys in slot_rules:
        if any(kw in text for kw in keywords):
            for sk in slot_keys:
                for slot in image_slots:
                    if slot.id == sk or sk in slot.id.lower() or sk in slot.label.lower():
                        if slot.id not in matched:
                            matched.append(slot.id)
                        break
                if matched:
                    break
            if matched:
                break
    return matched


def _deterministic_stage1_photo(
    photo: SiteVisitPhotoInput,
    image_slots: list[ChecklistItem],
) -> PhotoStage1Result:
    blur_ok = photo.blur_ok
    glare_ok = photo.glare_ok
    brightness_ok = photo.brightness_ok
    obstruction_ok = photo.obstruction_ok
    text_legible_ok = photo.text_legible_ok

    if photo.image_base64:
        try:
            raw_bytes = base64.b64decode(photo.image_base64)
            metrics = analyze_image_quality(raw_bytes)
            blur_ok = blur_ok and metrics.blur_ok
            glare_ok = glare_ok and metrics.glare_ok
            brightness_ok = brightness_ok and metrics.brightness_ok
            obstruction_ok = obstruction_ok and metrics.obstruction_ok
            text_legible_ok = text_legible_ok and metrics.text_legible_ok
        except (ValueError, OSError) as exc:
            logger.debug("Skipping base64 quality decode for %s: %s", photo.filename, exc)

    tag = (photo.visual_tag or "").strip()
    if not tag or tag.lower() == "unknown":
        tag, _ = _heuristic_visual_tag(photo.filename, "")
    combined = f"{photo.filename} {tag}".lower()

    issues: list[str] = []
    if not blur_ok:
        issues.append("blur")
    if not glare_ok:
        issues.append("glare")
    if not brightness_ok:
        issues.append("too_dark")
    if not obstruction_ok:
        issues.append("lens_obstruction")
    if not text_legible_ok:
        issues.append("blurry_text")
    if "closed_cover" in combined or "closed cover" in combined:
        issues.append("closed_cover")

    usable = len(issues) == 0
    matched_slots = _match_image_slots(combined, image_slots)
    visible_facts: list[VisibleFact] = []
    hazard_clues: list[str] = []

    if usable:
        if any(k in combined for k in ("old_diazed", "meter_cabinet_old", "diazed", "neozed", "wood_backing", "screw_fuse")):
            visible_facts.extend([
                VisibleFact(fact_key="fuse_type", observed_value="Old Diazed screw fuses on wooden backing without SLS or APZ", confidence=0.95),
                VisibleFact(fact_key="meter_cabinet_age", observed_value="Old non-compliant meter cabinet requiring replacement", confidence=0.94),
            ])
            hazard_clues.append("Old Diazed screw fuses / wooden backing board violate VDE-AR-N-4100.")
        elif any(k in combined for k in ("meter_cabinet_modern", "modern_sls")):
            visible_facts.extend([
                VisibleFact(fact_key="fuse_type", observed_value="Modern circuit breakers with SLS switch and APZ space", confidence=0.94),
                VisibleFact(fact_key="meter_cabinet_age", observed_value="Modern compliant meter cabinet", confidence=0.94),
            ])

        if any(k in combined for k in ("eternit", "corrugated", "fibre_cement", "fiber_cement", "wellplatten")):
            visible_facts.extend([
                VisibleFact(fact_key="roof_tile_type", observed_value="Corrugated fibre cement", confidence=0.95),
                VisibleFact(fact_key="asbestos_risk", observed_value="Corrugated fibre cement (Eternit) roof panels suspected pre-1993", confidence=0.93),
            ])
            hazard_clues.append("Corrugated fibre cement (Eternit) roof panels carry TRGS-519 asbestos risk.")
        elif any(k in combined for k in ("frankfurt", "frankfurter")):
            visible_facts.append(VisibleFact(fact_key="roof_tile_type", observed_value="Frankfurt pan tile", confidence=0.94))
        elif "beaver" in combined or "biberschwanz" in combined:
            visible_facts.append(VisibleFact(fact_key="roof_tile_type", observed_value="Beaver tail", confidence=0.90))
        elif "flat_tile" in combined or "flachziegel" in combined:
            visible_facts.append(VisibleFact(fact_key="roof_tile_type", observed_value="Flat tile", confidence=0.90))
        elif "hollow" in combined or "hohlpfanne" in combined:
            visible_facts.append(VisibleFact(fact_key="roof_tile_type", observed_value="Hollow pan tile", confidence=0.90))

        if any(k in combined for k in ("gas_boiler_with_tank", "boiler_with_tank", "hot_water_tank")):
            visible_facts.append(VisibleFact(fact_key="hot_water_setup", observed_value="Gas boiler with standing hot water tank", confidence=0.95))
        elif any(k in combined for k in ("instantaneous_water_heater", "durchlauferhitzer")):
            visible_facts.append(VisibleFact(fact_key="hot_water_setup", observed_value="Electric instantaneous water heater", confidence=0.92))

        if any(k in combined for k in ("heat_pump_outdoor", "tight_clearance")):
            obs = "Tight outdoor heat pump clearance to neighbor boundary" if "tight" in combined else "Outdoor wall position for heat pump unit"
            visible_facts.append(VisibleFact(fact_key="heat_pump_clearance", observed_value=obs, confidence=0.90))
            if "tight" in combined:
                hazard_clues.append("Tight outdoor heat pump boundary clearance requires TA-LAERM check.")

        if any(k in combined for k in ("wallbox", "garage_wall")):
            visible_facts.append(VisibleFact(fact_key="wall_access", observed_value="Stable garage wall suitable for EV wallbox", confidence=0.92))
        if any(k in combined for k in ("equipotential", "bonding", "pas_")):
            visible_facts.append(VisibleFact(fact_key="equipotential_bonding", observed_value="Main equipotential bonding bar (PAS) visible", confidence=0.92))
        if any(k in combined for k in ("house_connection_box_open", "hak_open")):
            visible_facts.append(VisibleFact(fact_key="house_connection_box", observed_value="Open house connection box (HAK) with main fuses visible", confidence=0.92))

    return PhotoStage1Result(
        filename=photo.filename,
        quality=PhotoQuality(usable=usable, issues=issues),
        matched_image_slots=matched_slots,
        visible_facts=visible_facts,
        hazard_clues=hazard_clues,
    )


def stage1_analyze_photo(
    photo: SiteVisitPhotoInput,
    image_slots: list[ChecklistItem],
    use_live_gemini: bool = True,
) -> tuple[PhotoStage1Result, bool]:
    """Run Stage 1 per photo via Gemini Interactions API when key is set, else deterministic fallback."""
    if use_live_gemini and settings.gemini_api_key.strip():
        try:
            prompt_payload = {
                "filename": photo.filename,
                "visual_tag_hint": photo.visual_tag,
                "local_quality_checks": {
                    "blur_ok": photo.blur_ok,
                    "glare_ok": photo.glare_ok,
                    "brightness_ok": photo.brightness_ok,
                    "obstruction_ok": photo.obstruction_ok,
                    "text_legible_ok": photo.text_legible_ok,
                },
                "available_image_slots": [
                    {"id": s.id, "label": s.label, "description": s.description}
                    for s in image_slots
                ],
            }
            b64_data = _resolve_photo_base64(photo)
            input_content: Any
            if b64_data:
                input_content = [
                    {"type": "text", "text": json.dumps(prompt_payload)},
                    {"type": "image", "data": b64_data, "mime_type": photo.mime_type or "image/jpeg"},
                ]
            else:
                input_content = json.dumps(prompt_payload)

            raw = _call_gemini_interaction(
                system_instruction=STAGE1_SYSTEM_PROMPT,
                input_payload=input_content,
                response_schema=PhotoStage1Result.model_json_schema(),
            )
            parsed = PhotoStage1Result.model_validate_json(raw)
            parsed.filename = photo.filename
            # Enforce local image quality checks so blurry/glare/dark/obstructed photos never slip through.
            for ok_flag, issue_name in (
                (photo.blur_ok, "blur"),
                (photo.glare_ok, "glare"),
                (photo.brightness_ok, "too_dark"),
                (photo.obstruction_ok, "lens_obstruction"),
                (photo.text_legible_ok, "blurry_text"),
            ):
                if not ok_flag:
                    parsed.quality.usable = False
                    if issue_name not in parsed.quality.issues:
                        parsed.quality.issues.append(issue_name)
            combined_hint = f"{photo.filename} {photo.visual_tag or ''}".lower()
            if "closed_cover" in combined_hint or "closed cover" in combined_hint:
                parsed.quality.usable = False
                if "closed_cover" not in parsed.quality.issues:
                    parsed.quality.issues.append("closed_cover")
            # Guard against roof overview photos falsely filling photo_roof_tile_closeup.
            is_closeup_hint = any(
                tok in combined_hint for tok in ("closeup", "close_up", "close-up", "nahaufnahme", "single_tile")
            )
            if "photo_roof_tile_closeup" in parsed.matched_image_slots and not is_closeup_hint:
                parsed.matched_image_slots = [
                    sid for sid in parsed.matched_image_slots if sid != "photo_roof_tile_closeup"
                ]
                if (
                    "photos_roof_surfaces" not in parsed.matched_image_slots
                    and any(s.id == "photos_roof_surfaces" for s in image_slots)
                ):
                    parsed.matched_image_slots.append("photos_roof_surfaces")
            return parsed, True
        except Exception as exc:  # noqa: BLE001
            logger.warning("Gemini Stage 1 failed for %s; using fallback: %s", photo.filename, exc)
    return _deterministic_stage1_photo(photo, image_slots), False


# ---------------------------------------------------------------------------
# Stage 2: Transcript and voice note claim extraction
# ---------------------------------------------------------------------------

_HEDGE_MARKERS = (
    "i think",
    "maybe",
    "probably",
    "not sure",
    "guess",
    "roughly",
    "around",
    "ich glaube",
    "glaube",
    "vielleicht",
    "vermutlich",
    "wahrscheinlich",
    "eigentlich",
    "nicht sicher",
    "weiss ich es nicht",
    "ca.",
    "circa",
    "ungefaehr",
)


def _infer_certainty(speaker: Literal["homeowner", "consultant"], text: str) -> Literal["definite", "homeowner_guess"]:
    if speaker == "homeowner":
        lower = text.lower()
        if any(marker in lower for marker in _HEDGE_MARKERS):
            return "homeowner_guess"
    return "definite"


def _extract_year_claim(text: str) -> str | None:
    """Extract roof construction year while ignoring rule thresholds like 'vor 1993' or 'pre-1990'."""
    cleaned = re.sub(r"(?:vor|pre[-\s]?|before)\s+(?:1993|1990)\b", "", text, flags=re.IGNORECASE)
    for match in re.finditer(r"\b(19\d{2}|20[0-2]\d)\b", cleaned):
        return match.group(1)
    return None


def _extract_access_width_m(text: str) -> float | None:
    lower = text.lower()
    m_match = re.search(
        r"(?:kellertuer|durchgangsbreite|durchgang|tuer|door|access|width|corridor|zugang)[^0-9]{0,45}(\d+(?:[.,]\d+)?)\s*m\b",
        lower,
    )
    if m_match:
        return float(m_match.group(1).replace(",", "."))
    cm_match = re.search(
        r"(?:kellertuer|durchgangsbreite|durchgang|tuer|door|access|width|corridor|zugang)[^0-9]{0,45}(\d{2,3})\s*cm\b",
        lower,
    )
    if cm_match:
        return float(cm_match.group(1)) / 100.0
    return None


def _extract_neighbor_distance_m(text: str) -> float | None:
    lower = text.lower()
    # Ignore threshold statements like "weniger als 5 Meter" when an exact value follows (e.g. "genau 2.2 m")
    exact_match = re.search(r"(?:genau|nur|exactly|only)\s*(\d+(?:[.,]\d+)?)\s*(?:m|meter|metern)\b", lower)
    if exact_match and any(k in lower for k in ("nachbar", "neighbor", "neighbour", "grenze", "boundary", "zaun", "fence", "abstand")):
        return float(exact_match.group(1).replace(",", "."))
    patterns = (
        r"(?:abstand|distance|nachbar|neighbor|neighbour|grenze|boundary|zaun|fence)[^0-9]{0,45}(\d+(?:[.,]\d+)?)\s*(?:m|meter|metern)\b",
        r"(\d+(?:[.,]\d+)?)\s*(?:m|meter|metern)\s*(?:to|from|zum|zur|bis)\s*(?:the\s+)?(?:nachbar|neighbor|neighbour|grenze|boundary|zaun|fence)",
    )
    for pat in patterns:
        match = re.search(pat, lower)
        if match:
            return float(match.group(1).replace(",", "."))
    return None


def _has_tank_without_negation(text: str) -> bool:
    lower = text.lower()
    if any(neg in lower for neg in ("keinen platz", "kein platz", "ohne speicher", "no tank", "no space", "without tank", "speicherplatz")):
        return False
    return any(k in lower for k in ("warmwasserspeicher", "hot water tank", "storage tank", "liter speicher", "speicher"))


def _has_no_tank_space(text: str) -> bool:
    lower = text.lower()
    return (
        any(k in lower for k in ("speicher", "tank", "cylinder"))
        and any(k in lower for k in ("keinen platz", "kein platz", "ohne speicherplatz", "no tank", "no space", "without tank", "no storage"))
    )


def _deterministic_stage2_claims(transcript: list[TranscriptSegment]) -> Stage2TranscriptResult:
    claims: list[TranscriptClaim] = []
    prev_text = ""

    for seg in transcript:
        text = seg.text
        lower = text.lower()
        certainty = _infer_certainty(seg.speaker, text)

        def add(
            topic: str,
            value: str,
            _seg: TranscriptSegment = seg,
            _text: str = text,
            _certainty: Literal["definite", "homeowner_guess"] = certainty,
        ) -> None:
            claims.append(
                TranscriptClaim(
                    topic=topic,
                    claim_value=value,
                    speaker=_seg.speaker,
                    segment=_seg.segment,
                    quote=_text,
                    certainty=_certainty,
                )
            )

        # Roof tile material
        if any(k in lower for k in ("frankfurter pfanne", "frankfurt pan", "frankfurt tile")):
            add("roof_tile_type", "Frankfurt pan tile")
        elif any(k in lower for k in ("eternit", "faserzement", "wellplatten", "corrugated fibre cement", "corrugated fiber cement")):
            add("roof_tile_type", "Corrugated fibre cement")
        elif any(k in lower for k in ("biberschwanz", "beaver tail")):
            add("roof_tile_type", "Beaver tail")
        elif any(k in lower for k in ("flachziegel", "flat tile")):
            add("roof_tile_type", "Flat tile")
        elif any(k in lower for k in ("hohlpfanne", "hollow pan")):
            add("roof_tile_type", "Hollow pan tile")
        elif any(k in lower for k in ("tonziegel", "clay tiles", "normal tiles")):
            add("roof_tile_type", "Frankfurt pan tile")

        # Roof build year
        if any(k in lower for k in ("dach", "roof", "baujahr", "platten", "eternit", "eingedeckt", "neu gemacht")):
            year = _extract_year_claim(text)
            if year:
                add("roof_age", year)

        # Electrical / meter cabinet history
        old_elec = (
            "diazed", "neozed", "schraubsicherung", "schraubpatronen", "screw fuse",
            "holztafel", "holzplatte", "wooden backing", "ohne sls", "kein sls",
            "missing sls", "ohne apz", "kein apz", "missing apz",
            "schrankneubau", "nicht konform",
        )
        has_negated_replacement = any(
            k in lower for k in ("kein austausch noetig", "no replacement", "kein austausch")
        )
        has_positive_replacement = (
            any(k in lower for k in old_elec)
            or ("austausch noetig" in lower and not has_negated_replacement)
        )
        modern_elec = (
            "kein austausch noetig", "no replacement", "modern", "neuwertig",
            "already modernized", "brand new", "neu gemacht",
        )
        if has_positive_replacement:
            add("electrical_history", "replacement_needed")
        elif any(k in lower for k in ("zaehlerschrank", "meter cabinet", "zsk", "elektrik")) and any(k in lower for k in modern_elec):
            add("electrical_history", "modern_compliant")

        # Hot water supply
        if any(k in lower for k in ("durchlauferhitzer", "instantaneous", "unter der spuele", "under-sink", "under sink")):
            add("hot_water_supply", "Instantaneous water heater")
        if _has_tank_without_negation(text) and "batteriespeicher" not in lower:
            add("hot_water_supply", "Hot water tank")
        if any(k in lower for k in ("kombitherme", "combi boiler")):
            add("hot_water_supply", "Combi boiler")
        if _has_no_tank_space(text):
            add("hot_water_space", "no_tank_space")

        # Indoor access width
        access_w = _extract_access_width_m(text)
        if access_w is not None:
            add("indoor_access_width", f"{access_w:g} m")

        # Neighbor distance
        neighbor_d = _extract_neighbor_distance_m(text)
        if neighbor_d is not None:
            add("neighbor_distance", f"{neighbor_d:g} m")

        # Ownership
        if any(k in lower for k in ("miteigentuemer", "co-owner")):
            add("ownership", "Co-owner")
        elif any(k in lower for k in ("alleineigentuemer", "eigentuemer", "sole owner", "i own the house", "homeowner")):
            add("ownership", "Owner")
        elif any(k in lower for k in ("mieter", "tenant", "renting")):
            add("ownership", "Tenant")

        # Project timeline
        if any(k in lower for k in ("asap", "so schnell wie moeglich", "sofort", "immediately")):
            add("timeline", "ASAP")
        elif any(k in lower for k in ("2-3 months", "2 bis 3 monate", "zwei bis drei monate")):
            add("timeline", "In 2-3 months")
        elif any(k in lower for k in ("3-6 months", "3 bis 6 monate", "drei bis sechs monate")):
            add("timeline", "In 3-6 months")
        elif any(k in lower for k in ("spaeter", "later", "naechstes jahr", "next year")):
            add("timeline", "Later")

        # Listed building
        if any(k in lower for k in ("kein denkmalschutz", "not listed", "no heritage")):
            add("listed_building", "No")
        elif any(k in lower for k in ("denkmalschutz", "listed building")):
            add("listed_building", "Yes")

        # Scaffolding
        if any(k in lower for k in ("geruest", "scaffolding")):
            if any(k in lower for k in ("nicht moeglich", "kein platz", "cannot", "no space")):
                add("scaffolding", "No")
            elif any(k in lower for k in ("problemlos", "possible", "kein problem", "gestellt werden", "yes")):
                add("scaffolding", "Yes")

        # Battery location
        if (
            any(k in prev_text.lower() for k in ("batteriespeicher", "battery storage", "battery"))
            or any(k in lower for k in ("batteriespeicher", "battery location"))
        ) and any(k in lower for k in ("keller", "basement", "garage", "wand", "wall", "raum", "room")):
            add("battery_location", text.strip())

        prev_text = text

    return Stage2TranscriptResult(claims=claims)


def stage2_extract_claims(
    transcript: list[TranscriptSegment],
    voice_notes: list[str],
    use_live_gemini: bool = True,
) -> tuple[Stage2TranscriptResult, bool]:
    """Run Stage 2 via Gemini Interactions API when key is set, else deterministic fallback."""
    if use_live_gemini and settings.gemini_api_key.strip() and (transcript or voice_notes):
        try:
            payload = {
                "transcript": [seg.model_dump() for seg in transcript],
                "voice_notes": voice_notes,
            }
            raw = _call_gemini_interaction(
                system_instruction=STAGE2_SYSTEM_PROMPT,
                input_payload=json.dumps(payload),
                response_schema=Stage2TranscriptResult.model_json_schema(),
            )
            parsed = Stage2TranscriptResult.model_validate_json(raw)
            return parsed, True
        except Exception as exc:  # noqa: BLE001
            logger.warning("Gemini Stage 2 failed; using deterministic fallback: %s", exc)
    return _deterministic_stage2_claims(transcript), False


# ---------------------------------------------------------------------------
# Stage 3: Photo-vs-speech contradiction detection
# ---------------------------------------------------------------------------


_OPTION_SYNONYMS: dict[str, tuple[str, ...]] = {
    "asap": ("as soon as possible",),
    "owner": ("owner and primary residence", "owner only"),
    "tenant": ("not the owner",),
    "hot water tank": ("hot water storage tank",),
    "<5 m": ("< 5 m",),
    ">50 m": ("detached (> 50 m)",),
    "in 3-6 months": ("in 4-6 months",),
    "later": ("in 6-12 months",),
    "corrugated fibre cement": ("other",),
}

_SEMANTIC_LABEL_RULES: dict[str, tuple[str, ...]] = {
    "roof_tile_type": ("tile type", "roof tile"),
    "roof_build_year": ("roof build year", "roof age"),
    "meter_cabinet_replacement_needed": ("meter cabinet replacement",),
    "hot_water_supply": ("hot water supplied", "hot water supply"),
    "indoor_access_width": ("narrowest", "indoor access width"),
    "distance_to_neighbors": ("neighbouring buildings", "neighboring buildings", "distance to neighbors"),
    "property_ownership": ("ownership",),
    "project_timeline": ("project be carried out", "project timeline"),
    "listed_building_status": ("building listed", "listed building", "heritage protection"),
    "can_scaffolding_be_set_up": ("scaffolding be put up", "scaffolding be set up"),
    "battery_location_notes": ("battery location",),
}


def _resolve_semantic_item_id(
    canonical_id: str,
    spec_by_id: dict[str, ChecklistItem],
) -> str | None:
    if canonical_id in spec_by_id:
        return canonical_id
    keywords = _SEMANTIC_LABEL_RULES.get(canonical_id, ())
    for item_id, spec in spec_by_id.items():
        if spec.type in {ItemType.TITLE, ItemType.DESCRIPTION, ItemType.SIGNATURE}:
            continue
        label_low = spec.label.lower()
        if any(kw in label_low for kw in keywords):
            return item_id
    return None


def _match_option(candidate: str, options: list[str]) -> str | None:
    if not options:
        return candidate
    if candidate in options:
        return candidate
    low = candidate.lower().strip()
    for opt in options:
        if opt.lower().strip() == low:
            return opt
    for synonym in _OPTION_SYNONYMS.get(low, ()):
        for opt in options:
            if opt.lower().strip() == synonym:
                return opt
    return None


def _distance_to_bucket(distance_m: float, options: list[str]) -> str | None:
    if distance_m < 5.0:
        bucket = "<5 m"
    elif distance_m < 10.0:
        bucket = "5-10 m"
    elif distance_m < 20.0:
        bucket = "10-20 m"
    elif distance_m <= 50.0:
        bucket = "20-50 m"
    else:
        bucket = ">50 m"
    return _match_option(bucket, options)


def stage3_detect_conflicts(
    photo_analyses: list[PhotoStage1Result],
    claims: list[TranscriptClaim],
) -> dict[str, dict[str, Any]]:
    """Compare usable Stage 1 photo facts against Stage 2 homeowner speech claims."""
    conflicts: dict[str, dict[str, Any]] = {}

    usable_photos = [p for p in photo_analyses if p.quality.usable]
    homeowner_claims = [c for c in claims if c.speaker == "homeowner"]

    # 1. Hot water setup conflict (gas boiler with tank vs instantaneous heater)
    for photo in usable_photos:
        for fact in photo.visible_facts:
            fkey = fact.fact_key.lower()
            if fkey in {"hot_water_setup", "hot_water", "heating_system"}:
                hw_photo_vals = _normalize_hot_water(fact.observed_value)
                photo_val = hw_photo_vals[0] if hw_photo_vals else None
                if not photo_val:
                    continue
                for hc in homeowner_claims:
                    if hc.topic.lower() in {"hot_water_supply", "hot_water"}:
                        hc_vals = _normalize_hot_water(hc.claim_value) or _normalize_hot_water(hc.quote) or [hc.claim_value]
                        if any(v != photo_val for v in hc_vals):
                            conflicts["hot_water_supply"] = {
                                "winning_value": [photo_val],
                                "homeowner_claim": f"Homeowner claimed {hc.claim_value} (segment {hc.segment}): \"{hc.quote}\"",
                                "photo_fact": f"Photo {photo.filename} shows: {fact.observed_value}.",
                                "photo_file": photo.filename,
                                "claim": hc,
                                "question": (
                                    f"Our photo ({photo.filename}) shows {fact.observed_value.lower()}, "
                                    f"whereas you mentioned {hc.claim_value.lower()}. Could you confirm your hot water setup?"
                                ),
                            }
                            break

            # 2. Meter cabinet conflict (old Diazed photo vs homeowner claiming modernized)
            if fkey in {"meter_cabinet_age", "fuse_type", "meter_cabinet"} and _classify_meter_cabinet(fact.observed_value) == "Yes":
                for hc in homeowner_claims:
                    if hc.topic.lower() in {"electrical_history", "meter_cabinet"} and (
                        _classify_meter_cabinet(hc.claim_value) == "No"
                        or _classify_meter_cabinet(hc.quote) == "No"
                    ):
                        conflicts["meter_cabinet_replacement_needed"] = {
                            "winning_value": "Yes",
                            "homeowner_claim": f"Homeowner claimed modernized meter cabinet (segment {hc.segment}): \"{hc.quote}\"",
                            "photo_fact": f"Photo {photo.filename} shows: {fact.observed_value}.",
                            "photo_file": photo.filename,
                            "claim": hc,
                            "question": (
                                f"Our photo ({photo.filename}) shows an older screw-fuse meter cabinet, "
                                "while you mentioned it was modernized. Can you confirm if it was upgraded?"
                            ),
                        }
                        break

            # 3. Roof tile conflict (corrugated fibre cement photo vs homeowner claiming standard tiles)
            if fkey in {"roof_tile_type", "asbestos_risk"} and _normalize_roof_tile(fact.observed_value) == "Corrugated fibre cement":
                for hc in homeowner_claims:
                    if hc.topic.lower() in {"roof_tile_type", "roof_material"}:
                        hc_tile = _normalize_roof_tile(hc.claim_value) or _normalize_roof_tile(hc.quote) or hc.claim_value
                        if hc_tile != "Corrugated fibre cement":
                            conflicts["roof_tile_type"] = {
                                "winning_value": "Corrugated fibre cement",
                                "homeowner_claim": f"Homeowner described {hc.claim_value} (segment {hc.segment}): \"{hc.quote}\"",
                                "photo_fact": f"Photo {photo.filename} shows corrugated fibre cement roof panels.",
                                "photo_file": photo.filename,
                                "claim": hc,
                                "question": (
                                    f"Our photo ({photo.filename}) shows corrugated fibre cement panels, "
                                    f"while you described {hc.claim_value.lower()}. Please confirm the roof material and build year."
                                ),
                            }
                            break

    return conflicts


# ---------------------------------------------------------------------------
# Stage 4: Dynamic checklist assembly, hazards, citations and questions
# ---------------------------------------------------------------------------


def _default_customer_question(
    item: ChecklistItem,
    failed_photo_notes: list[str] | None = None,
) -> str:
    if item.type == ItemType.IMAGE:
        if failed_photo_notes:
            return (
                f"Our previous photo for {item.label} could not be used ({'; '.join(failed_photo_notes)}). "
                f"Please upload one clear, well-lit photo of {item.label.lower()}."
            )
        return f"Please upload one clear, well-lit photo for: {item.label}."
    if item.type == ItemType.SIGNATURE:
        return "Please review the checklist summary and sign below."
    return f"Could you please confirm or provide: {item.label}?"


def _normalize_roof_tile(text: str) -> str | None:
    lower = text.lower()
    if any(k in lower for k in ("eternit", "corrugated", "fibre cement", "fiber cement", "faserzement", "wellplatten")):
        return "Corrugated fibre cement"
    if any(k in lower for k in ("frankfurt", "frankfurter")):
        return "Frankfurt pan tile"
    if any(k in lower for k in ("beaver", "biberschwanz")):
        return "Beaver tail"
    if any(k in lower for k in ("flat tile", "flachziegel")):
        return "Flat tile"
    if any(k in lower for k in ("hollow", "hohlpfanne")):
        return "Hollow pan tile"
    return None


def _normalize_hot_water(text: str) -> list[str]:
    lower = text.lower()
    found: list[str] = []
    if any(k in lower for k in ("instantaneous", "durchlauferhitzer", "under-sink", "under sink", "unter der spuele")):
        found.append("Instantaneous water heater")
    if (
        _has_tank_without_negation(text)
        or ("tank" in lower and not _has_no_tank_space(text) and "no tank" not in lower)
    ) and "Hot water tank" not in found:
        found.append("Hot water tank")
    if any(k in lower for k in ("combi", "kombitherme")):
        found.append("Combi boiler")
    return found


def _classify_meter_cabinet(text: str) -> Literal["Yes", "No"] | None:
    lower = text.lower()
    has_negated_replace = any(k in lower for k in ("kein austausch", "no replacement", "not needed"))
    old_clues = (
        "replacement_needed",
        "diazed",
        "neozed",
        "screw fuse",
        "screw_fuse",
        "schraubsicherung",
        "schraubpatronen",
        "wooden",
        "wood_backing",
        "holztafel",
        "holzplatte",
        "missing sls",
        "no sls",
        "ohne sls",
        "kein sls",
        "missing apz",
        "no apz",
        "ohne apz",
        "kein apz",
        "non-compliant",
        "nicht konform",
        "schrankneubau",
        "old ",
        "old meter",
    )
    if any(k in lower for k in old_clues) or ("austausch noetig" in lower and not has_negated_replace):
        return "Yes"
    modern_clues = (
        "modern_compliant",
        "modern",
        "neuwertig",
        "kein austausch",
        "no replacement",
        "compliant",
        "with sls",
        "mit sls",
        "sls switch",
        "sls schalter",
        "circuit breakers",
    )
    if any(k in lower for k in modern_clues):
        return "No"
    return None


def _extract_candidate_facts(
    photo_analyses: list[PhotoStage1Result],
    claims: list[TranscriptClaim],
    voice_notes: list[str],
) -> dict[str, Any]:
    """Consolidate Stage 1 photos, Stage 2 transcript claims and voice notes into typed signals."""
    usable_photos = [p for p in photo_analyses if p.quality.usable]
    voice_text = " ".join(voice_notes)
    voice_lower = voice_text.lower()

    signals: dict[str, Any] = {
        "roof_tile_type": None,
        "roof_tile_evidence": [],
        "roof_build_year": None,
        "roof_build_year_evidence": [],
        "roof_build_year_guess": False,
        "meter_cabinet_replacement_needed": None,
        "meter_cabinet_evidence": [],
        "hot_water_supply": [],
        "hot_water_evidence": [],
        "no_tank_space": _has_no_tank_space(voice_text),
        "indoor_access_width": None,
        "indoor_access_width_m": None,
        "indoor_access_evidence": [],
        "neighbor_distance_m": None,
        "neighbor_distance_evidence": [],
        "property_ownership": None,
        "ownership_evidence": [],
        "project_timeline": None,
        "timeline_evidence": [],
        "listed_building_status": None,
        "listed_evidence": [],
        "can_scaffolding_be_set_up": None,
        "scaffolding_evidence": [],
        "battery_location_notes": None,
        "battery_evidence": [],
        "asbestos_flagged": False,
        "meter_hazard_flagged": False,
        "cable_routing_flagged": False,
        "internet_control_box_flagged": False,
        "existing_system_flagged": False,
        "r290_schutzbereich_flagged": False,
    }

    # Usable photo facts (highest trust)
    for photo in usable_photos:
        for fact in photo.visible_facts:
            ref = EvidenceRef(type="photo", file=photo.filename, detail=fact.observed_value)
            fkey = fact.fact_key.lower()
            if fkey == "roof_tile_type":
                norm_tile = _normalize_roof_tile(fact.observed_value) or fact.observed_value
                signals["roof_tile_type"] = norm_tile
                signals["roof_tile_evidence"].append(ref)
                if norm_tile == "Corrugated fibre cement":
                    signals["asbestos_flagged"] = True
            elif fkey == "asbestos_risk":
                signals["asbestos_flagged"] = True
            elif fkey in {"meter_cabinet_age", "fuse_type", "meter_cabinet", "electrical"}:
                cls = _classify_meter_cabinet(fact.observed_value)
                if cls == "Yes":
                    signals["meter_cabinet_replacement_needed"] = "Yes"
                    signals["meter_hazard_flagged"] = True
                    signals["meter_cabinet_evidence"].append(ref)
                elif cls == "No" and signals["meter_cabinet_replacement_needed"] != "Yes":
                    signals["meter_cabinet_replacement_needed"] = "No"
                    signals["meter_cabinet_evidence"].append(ref)
            elif fkey == "hot_water_setup":
                for hw in _normalize_hot_water(fact.observed_value):
                    if hw not in signals["hot_water_supply"]:
                        signals["hot_water_supply"].append(hw)
                    signals["hot_water_evidence"].append(ref)

    # Transcript claims (handles both canonical deterministic claims and natural-language live Gemini claims)
    for claim in claims:
        ref = EvidenceRef(type="transcript", segment=claim.segment, quote=claim.quote, detail=claim.claim_value)
        topic = claim.topic.lower()
        if _has_no_tank_space(claim.quote) or _has_no_tank_space(claim.claim_value):
            signals["no_tank_space"] = True

        if topic in {"roof_tile_type", "roof_material"}:
            norm_tile = _normalize_roof_tile(claim.claim_value) or _normalize_roof_tile(claim.quote) or claim.claim_value
            if signals["roof_tile_type"] is None:
                signals["roof_tile_type"] = norm_tile
            signals["roof_tile_evidence"].append(ref)
            if norm_tile == "Corrugated fibre cement":
                signals["asbestos_flagged"] = True
        elif topic in {"roof_age", "roof_build_year"}:
            yr = _extract_year_claim(claim.claim_value) or _extract_year_claim(claim.quote) or claim.claim_value
            if signals["roof_build_year"] is None:
                signals["roof_build_year"] = yr
                signals["roof_build_year_guess"] = claim.certainty == "homeowner_guess"
            signals["roof_build_year_evidence"].append(ref)
        elif topic in {"electrical_history", "meter_cabinet", "meter_cabinet_replacement_needed"}:
            cls = _classify_meter_cabinet(claim.claim_value) or _classify_meter_cabinet(claim.quote)
            if cls == "Yes":
                signals["meter_cabinet_replacement_needed"] = "Yes"
                signals["meter_hazard_flagged"] = True
                signals["meter_cabinet_evidence"].append(ref)
            elif cls == "No" and signals["meter_cabinet_replacement_needed"] != "Yes":
                signals["meter_cabinet_replacement_needed"] = "No"
                signals["meter_cabinet_evidence"].append(ref)
        elif topic in {"hot_water_supply", "hot_water"}:
            hw_vals = _normalize_hot_water(claim.claim_value) or _normalize_hot_water(claim.quote)
            for hw in hw_vals or [claim.claim_value]:
                if hw not in signals["hot_water_supply"]:
                    signals["hot_water_supply"].append(hw)
            signals["hot_water_evidence"].append(ref)
        elif topic == "hot_water_space" and ("no_tank" in claim.claim_value.lower() or "no space" in claim.claim_value.lower() or "kein" in claim.claim_value.lower()):
            signals["no_tank_space"] = True
        elif topic in {"indoor_access_width", "access_width", "cellar_door"}:
            if signals["indoor_access_width"] is None:
                w = _extract_access_width_m(claim.claim_value) or _extract_access_width_m(claim.quote)
                if w is not None:
                    signals["indoor_access_width"] = f"{w:g} m"
                    signals["indoor_access_width_m"] = w
                else:
                    signals["indoor_access_width"] = claim.claim_value
                    num = re.search(r"(\d+(?:\.\d+)?)", claim.claim_value)
                    if num:
                        signals["indoor_access_width_m"] = float(num.group(1))
            signals["indoor_access_evidence"].append(ref)
        elif topic in {"neighbor_distance", "distance_to_neighbors"}:
            d = _extract_neighbor_distance_m(claim.claim_value) or _extract_neighbor_distance_m(claim.quote)
            if d is None:
                num = re.search(r"(\d+(?:\.\d+)?)", claim.claim_value)
                if num:
                    d = float(num.group(1))
            if d is not None and signals["neighbor_distance_m"] is None:
                signals["neighbor_distance_m"] = d
            signals["neighbor_distance_evidence"].append(ref)
        elif topic in {"ownership", "property_ownership"}:
            signals["property_ownership"] = claim.claim_value
            signals["ownership_evidence"].append(ref)
        elif topic in {"timeline", "project_timeline"}:
            signals["project_timeline"] = claim.claim_value
            signals["timeline_evidence"].append(ref)
        elif topic in {"listed_building", "listed_building_status"}:
            signals["listed_building_status"] = claim.claim_value
            signals["listed_evidence"].append(ref)
        elif topic in {"scaffolding", "can_scaffolding_be_set_up"}:
            signals["can_scaffolding_be_set_up"] = claim.claim_value
            signals["scaffolding_evidence"].append(ref)
        elif topic in {"battery_location", "battery_location_notes"}:
            signals["battery_location_notes"] = claim.claim_value
            signals["battery_evidence"].append(ref)

    # Voice note fallbacks for missing values
    if voice_text.strip():
        vref = EvidenceRef(type="voice_note", quote=voice_text[:240])
        if signals["roof_build_year"] is None:
            yr = _extract_year_claim(voice_text)
            if yr and any(k in voice_lower for k in ("dach", "roof", "eternit", "baujahr")):
                signals["roof_build_year"] = yr
                signals["roof_build_year_evidence"].append(vref)
        if signals["indoor_access_width_m"] is None:
            w = _extract_access_width_m(voice_text)
            if w is not None:
                signals["indoor_access_width_m"] = w
                signals["indoor_access_width"] = f"{w:g} m"
                signals["indoor_access_evidence"].append(vref)
        if signals["neighbor_distance_m"] is None:
            d = _extract_neighbor_distance_m(voice_text)
            if d is not None:
                signals["neighbor_distance_m"] = d
                signals["neighbor_distance_evidence"].append(vref)
        has_voice_neg_replace = any(k in voice_lower for k in ("kein austausch", "no replacement"))
        if any(k in voice_lower for k in ("diazed", "neozed", "holztafel", "schrankneubau", "nicht konform")) or (
            "austausch noetig" in voice_lower and not has_voice_neg_replace
        ):
            signals["meter_cabinet_replacement_needed"] = "Yes"
            signals["meter_hazard_flagged"] = True
            signals["meter_cabinet_evidence"].append(vref)
        if any(k in voice_lower for k in ("eternit", "asbest", "wellplatten", "corrugated fibre cement")):
            signals["asbestos_flagged"] = True
            if signals["roof_tile_type"] is None:
                signals["roof_tile_type"] = "Corrugated fibre cement"
                signals["roof_tile_evidence"].append(vref)
        for hw in _normalize_hot_water(voice_text):
            if hw not in signals["hot_water_supply"]:
                signals["hot_water_supply"].append(hw)
                signals["hot_water_evidence"].append(vref)

    all_text_lower = " ".join(
        [voice_lower]
        + [c.quote.lower() for c in claims]
        + [" ".join(p.hazard_clues).lower() for p in usable_photos]
    )
    if any(
        k in all_text_lower
        for k in (
            "no conduit",
            "no empty conduit",
            "kein leerrohr",
            "weisse wanne",
            "weiße wanne",
            "kernbohrung",
            "core drill",
            "core-drill",
            "ringraumdichtung",
            "blocked cable path",
        )
    ):
        signals["cable_routing_flagged"] = True
    if any(
        k in all_text_lower
        for k in (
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
            "deadzone",
            "keine steuerbox",
        )
    ):
        signals["internet_control_box_flagged"] = True
    if any(
        k in all_text_lower
        for k in (
            "balcony solar",
            "balkonkraftwerk",
            "existing pv",
            "bestands-pv",
            "bestandsanlage",
            "solar thermal",
            "solarthermie",
        )
    ):
        signals["existing_system_flagged"] = True

    if any(
        k in all_text_lower
        for k in ("schutzbereich", "r290", "lichtschacht", "kellerfenster", "propane clearance")
    ) and any(
        k in all_text_lower
        for k in ("1 m", "1.0 m", "0.6 m", "0.7 m", "0.8 m", "lichtschacht", "fenster im schutzbereich", "zu nah", "within 1 m", "under 1 m")
    ):
        signals["r290_schutzbereich_flagged"] = True

    return signals


def _build_flags(
    trades_in_scope: list[TradeType],
    signals: dict[str, Any],
    conflicts: dict[str, dict[str, Any]],
    items: dict[str, FilledChecklistItem],
) -> list[VisitFlag]:
    flags: list[VisitFlag] = []

    meter_val = items.get("meter_cabinet_replacement_needed")
    if signals["meter_hazard_flagged"] or (meter_val and meter_val.value == "Yes"):
        flags.append(
            VisitFlag(
                level="high",
                code="METER_CABINET_REPLACEMENT",
                rule="VDE-AR-N-4100",
                risk_eur=2500,
                text="Old screw-fuse meter cabinet (Diazed/wooden backing or missing SLS/APZ) requires replacement under VDE-AR-N-4100.",
                citations=lookup_rule_citations("VDE-AR-N-4100"),
            )
        )

    roof_val = items.get("roof_tile_type")
    if signals["asbestos_flagged"] or (roof_val and roof_val.value == "Corrugated fibre cement"):
        year_note = f" (reported build year {signals['roof_build_year']})" if signals["roof_build_year"] else ""
        flags.append(
            VisitFlag(
                level="high",
                code="ASBESTOS_SUSPICION",
                rule="TRGS-519",
                risk_eur=3500,
                text=f"Corrugated fibre cement / Eternit roof panels{year_note} trigger pre-1993 TRGS-519 asbestos suspicion.",
                citations=lookup_rule_citations("TRGS-519"),
            )
        )

    if TradeType.HEAT_PUMP in trades_in_scope:
        hp_reasons: list[str] = []
        nd = signals["neighbor_distance_m"]
        aw = signals["indoor_access_width_m"]
        if aw is None:
            aw_item = items.get("indoor_access_width")
            if aw_item and isinstance(aw_item.value, str):
                num = re.search(r"(\d+(?:[.,]\d+)?)", aw_item.value)
                if num:
                    aw = float(num.group(1).replace(",", "."))
        if nd is not None and nd < 3.0:
            hp_reasons.append(f"Outdoor neighbor distance is {nd:g} m (<3 m TA-LAERM acoustic limit).")
        if aw is not None and aw < 0.8:
            hp_reasons.append(f"Indoor cellar access width is {aw:g} m (<0.8 m minimum for tank transport).")
        if signals.get("r290_schutzbereich_flagged"):
            hp_reasons.append("R290 propane 1.0 m safety zone (DIN EN 378 Schutzbereich) overlaps window, light well or boundary.")
        hw_item = items.get("hot_water_supply")
        hw_item_vals = hw_item.value if (hw_item and isinstance(hw_item.value, list)) else []
        has_instantaneous = (
            "Instantaneous water heater" in signals["hot_water_supply"]
            or any("instantaneous" in str(v).lower() for v in hw_item_vals)
        )
        if signals["no_tank_space"] and has_instantaneous:
            hp_reasons.append("Instantaneous water heater setup reports no space for a hot water storage tank.")
        if hp_reasons:
            flags.append(
                VisitFlag(
                    level="high",
                    code="HEAT_PUMP_CLEARANCE_OR_TANK",
                    rule="TA-LAERM",
                    risk_eur=1800,
                    text=" ".join(hp_reasons),
                    citations=lookup_rule_citations("TA-LAERM"),
                )
            )

    if signals.get("cable_routing_flagged"):
        flags.append(
            VisitFlag(
                level="medium",
                code="CABLE_ROUTING_PENETRATION",
                rule="DIN-18015",
                risk_eur=1200,
                text="Missing empty conduit or waterproof basement wall requires core-drilled sealed wall penetration.",
                citations=lookup_rule_citations("DIN-18015"),
            )
        )

    if signals.get("internet_control_box_flagged"):
        flags.append(
            VisitFlag(
                level="medium",
                code="INTERNET_CONTROL_BOX",
                rule="ENWG-14A",
                risk_eur=450,
                text="Missing basement LAN or signal blocks inverter, HEMS and § 14a EnWG control box communication.",
                citations=lookup_rule_citations("ENWG-14A"),
            )
        )

    if signals.get("existing_system_flagged"):
        flags.append(
            VisitFlag(
                level="medium",
                code="EXISTING_SYSTEM_CONFLICT",
                rule="VDE-AR-N-4105",
                risk_eur=900,
                text="Existing PV, balcony solar or solar thermal system requires grid registration and roof layout check.",
                citations=lookup_rule_citations("VDE-AR-N-4105"),
            )
        )

    conflict_items = [it for it in items.values() if it.status == ItemStatus.CONFLICT]
    if conflicts or conflict_items:
        summaries: list[str] = []
        seen_ids: set[str] = set()
        for item_id, info in conflicts.items():
            seen_ids.add(item_id)
            summaries.append(f"{item_id}: {info['homeowner_claim']} vs {info['photo_fact']}")
        for it in conflict_items:
            if it.item_id not in seen_ids:
                hc = it.conflict_homeowner_claim or "Homeowner statement"
                pf = it.conflict_photo_fact or "Photo observation"
                summaries.append(f"{it.item_id}: {hc} vs {pf}")
        flags.append(
            VisitFlag(
                level="medium",
                code="SOURCE_CONFLICT",
                rule="SOURCE_CONFLICT",
                risk_eur=0,
                text="Photo evidence disagrees with homeowner statement: " + " | ".join(summaries),
                citations=[],
            )
        )

    return flags


def _apply_live_stage34_overlay(
    schema: ChecklistSchema,
    trades_in_scope: list[TradeType],
    photo_analyses: list[PhotoStage1Result],
    claims: list[TranscriptClaim],
    voice_notes: list[str],
    items: dict[str, FilledChecklistItem],
) -> bool:
    """Optionally enrich unlocked items with Gemini Interactions API Stage 3/4 output."""
    if not settings.gemini_api_key.strip():
        return False
    try:
        active_tree = [
            {
                "block_id": b.id,
                "segment_id": s.id,
                "id": it.id,
                "label": it.label,
                "type": it.type.value,
                "options": it.options,
                "required": it.required,
            }
            for b, s, it in collect_active_items(
                schema,
                trades_in_scope,
                {iid: val.value for iid, val in items.items()},
            )
        ]
        locked = {
            iid: {"value": it.value, "status": it.status.value}
            for iid, it in items.items()
            if it.human_locked
        }
        payload = {
            "active_schema_tree": active_tree,
            "photo_facts": [p.model_dump() for p in photo_analyses],
            "transcript_claims": [c.model_dump() for c in claims],
            "voice_notes": voice_notes,
            "existing_human_overrides": locked,
        }
        raw = _call_gemini_interaction(
            system_instruction=STAGE34_SYSTEM_PROMPT,
            input_payload=json.dumps(payload),
            response_schema=_GeminiStage34Output.model_json_schema(),
        )
        parsed = _GeminiStage34Output.model_validate_json(raw)
        schema_lookup = {
            it.id: it
            for _, _, it in collect_active_items(
                schema,
                trades_in_scope,
                {iid: val.value for iid, val in items.items()},
            )
        }
        for dec in parsed.items:
            existing = items.get(dec.item_id)
            spec = schema_lookup.get(dec.item_id)
            if not existing or not spec or existing.human_locked:
                continue
            if spec.type in {ItemType.TITLE, ItemType.DESCRIPTION, ItemType.SIGNATURE}:
                continue
            if spec.type == ItemType.RADIO and dec.value is not None:
                matched = _match_option(str(dec.value), spec.options)
                if matched is None:
                    continue
                existing.value = matched
            elif spec.type == ItemType.CHECKBOX and isinstance(dec.value, list):
                valid_vals = [m for v in dec.value if (m := _match_option(str(v), spec.options))]
                if valid_vals:
                    existing.value = valid_vals
            elif spec.type == ItemType.FREETEXT and isinstance(dec.value, str) and dec.value.strip():
                existing.value = dec.value.strip()
            elif spec.type == ItemType.IMAGE:
                continue
            if dec.status == "conflict":
                existing.status = ItemStatus.CONFLICT
            elif dec.status == "filled" and existing.value not in (None, "", []):
                existing.status = ItemStatus.FILLED
            elif dec.status == "missing" and existing.status not in {ItemStatus.FILLED, ItemStatus.CONFLICT}:
                existing.status = ItemStatus.MISSING
            if dec.confidence is not None:
                existing.confidence = dec.confidence
            if dec.note:
                existing.note = dec.note
            if dec.customer_question:
                existing.customer_question = dec.customer_question
            if dec.conflict_homeowner_claim:
                existing.conflict_homeowner_claim = dec.conflict_homeowner_claim
            if dec.conflict_photo_fact:
                existing.conflict_photo_fact = dec.conflict_photo_fact
        return True
    except Exception as exc:  # noqa: BLE001
        logger.warning("Gemini Stage 3/4 overlay failed; using deterministic checklist: %s", exc)
        return False


def stage4_assemble_checklist(
    schema: ChecklistSchema,
    trades_in_scope: list[TradeType],
    photo_analyses: list[PhotoStage1Result],
    claims: list[TranscriptClaim],
    voice_notes: list[str],
    conflicts: dict[str, dict[str, Any]],
    existing_items: dict[str, FilledChecklistItem] | None = None,
    use_live_gemini: bool = True,
) -> tuple[dict[str, FilledChecklistItem], list[VisitFlag], bool]:
    """Assemble dynamic checklist with fixed-point show_if evaluation, citations and customer questions."""
    signals = _extract_candidate_facts(photo_analyses, claims, voice_notes)
    preserved = {
        iid: it.model_copy(deep=True)
        for iid, it in (existing_items or {}).items()
        if it.human_locked
    }

    current_values: dict[str, Any] = {iid: it.value for iid, it in preserved.items()}
    items: dict[str, FilledChecklistItem] = {}

    # Fixed-point loop so answers (e.g. meter_cabinet_replacement_needed="Yes") dynamically unlock show_if items.
    for _ in range(4):
        active_triples = collect_active_items(schema, trades_in_scope, current_values)
        spec_by_id = {it.id: it for _, _, it in active_triples}
        items = build_empty_filled_items(schema, trades_in_scope, current_values)

        # Preserve human-locked items untouched
        for iid, locked_item in preserved.items():
            if iid in items:
                items[iid] = locked_item.model_copy(deep=True)

        # Populate Image slots from usable Stage 1 photos and capture retake notes from unusable photos
        failed_notes_by_slot: dict[str, list[str]] = {}
        for photo in photo_analyses:
            if photo.quality.usable:
                for slot_id in photo.matched_image_slots:
                    if slot_id in items and not items[slot_id].human_locked and items[slot_id].type == ItemType.IMAGE:
                        files: list[str] = list(items[slot_id].value or [])
                        if photo.filename not in files:
                            files.append(photo.filename)
                        items[slot_id].value = files
                        items[slot_id].status = ItemStatus.FILLED
                        items[slot_id].confidence = 0.93
                        items[slot_id].evidence.append(
                            EvidenceRef(
                                type="photo",
                                file=photo.filename,
                                detail=f"Matched to {slot_id} with usable quality.",
                            )
                        )
            else:
                issue_str = ", ".join(photo.quality.issues) or "quality check failed"
                for slot_id in photo.matched_image_slots:
                    failed_notes_by_slot.setdefault(slot_id, []).append(
                        f"{photo.filename}: {issue_str}"
                    )

        # Helper to set non-image items safely by ItemType
        def assign_item(
            item_id: str,
            val: Any,
            evidence: list[EvidenceRef],
            confidence: float = 0.9,
            note: str | None = None,
            _items: dict[str, FilledChecklistItem] = items,
            _spec_by_id: dict[str, ChecklistItem] = spec_by_id,
        ) -> None:
            resolved_id = _resolve_semantic_item_id(item_id, _spec_by_id)
            if not resolved_id or resolved_id not in _items:
                return
            target = _items[resolved_id]
            spec = _spec_by_id[resolved_id]
            if target.human_locked or spec.type in {ItemType.TITLE, ItemType.DESCRIPTION, ItemType.SIGNATURE}:
                return
            if val is None or val == [] or val == "":
                return
            if spec.type == ItemType.RADIO:
                matched = _match_option(str(val), spec.options)
                if matched is None:
                    return
                target.value = matched
            elif spec.type == ItemType.CHECKBOX:
                raw_list = val if isinstance(val, list) else [val]
                matched_list = [m for v in raw_list if (m := _match_option(str(v), spec.options))]
                if not matched_list:
                    return
                target.value = list(dict.fromkeys(matched_list))
            elif spec.type == ItemType.FREETEXT:
                target.value = str(val).strip()
            else:
                return
            target.status = ItemStatus.FILLED
            target.confidence = confidence
            target.evidence = list(evidence)
            if note:
                target.note = note

        assign_item("roof_tile_type", signals["roof_tile_type"], signals["roof_tile_evidence"], 0.94)
        year_note = "Homeowner estimate; verify on site." if signals["roof_build_year_guess"] else None
        assign_item(
            "roof_build_year",
            signals["roof_build_year"],
            signals["roof_build_year_evidence"],
            0.72 if signals["roof_build_year_guess"] else 0.92,
            note=year_note,
        )
        assign_item(
            "meter_cabinet_replacement_needed",
            signals["meter_cabinet_replacement_needed"],
            signals["meter_cabinet_evidence"],
            0.94,
        )
        assign_item("hot_water_supply", signals["hot_water_supply"], signals["hot_water_evidence"], 0.90)
        assign_item("indoor_access_width", signals["indoor_access_width"], signals["indoor_access_evidence"], 0.92)
        dist_item_id = _resolve_semantic_item_id("distance_to_neighbors", spec_by_id)
        if signals["neighbor_distance_m"] is not None and dist_item_id:
            bucket = _distance_to_bucket(signals["neighbor_distance_m"], spec_by_id[dist_item_id].options)
            assign_item(
                dist_item_id,
                bucket,
                signals["neighbor_distance_evidence"],
                0.93,
                note=f"Measured distance: {signals['neighbor_distance_m']:g} m",
            )
        assign_item("property_ownership", signals["property_ownership"], signals["ownership_evidence"], 0.93)
        assign_item("project_timeline", signals["project_timeline"], signals["timeline_evidence"], 0.92)
        assign_item("listed_building_status", signals["listed_building_status"], signals["listed_evidence"], 0.90)
        assign_item("can_scaffolding_be_set_up", signals["can_scaffolding_be_set_up"], signals["scaffolding_evidence"], 0.92)
        assign_item("battery_location_notes", signals["battery_location_notes"], signals["battery_evidence"], 0.88)

        # Photo quality summary item
        if photo_analyses and "photo_quality_check_ok" in items and not items["photo_quality_check_ok"].human_locked:
            all_ok = all(p.quality.usable for p in photo_analyses)
            failed_files = [
                f"{p.filename} ({', '.join(p.quality.issues)})"
                for p in photo_analyses
                if not p.quality.usable
            ]
            assign_item(
                "photo_quality_check_ok",
                "Yes" if all_ok else "No",
                [EvidenceRef(type="photo", file=p.filename, detail="usable" if p.quality.usable else ", ".join(p.quality.issues)) for p in photo_analyses],
                0.98,
                note=None if all_ok else f"Failed quality checks: {'; '.join(failed_files)}",
            )

        # Apply Stage 3 photo-vs-speech conflicts (photo fact beats homeowner guess, status="conflict")
        for conflict_item_id, info in conflicts.items():
            resolved_conflict_id = _resolve_semantic_item_id(conflict_item_id, spec_by_id)
            if resolved_conflict_id and resolved_conflict_id in items and not items[resolved_conflict_id].human_locked:
                target = items[resolved_conflict_id]
                spec = spec_by_id[resolved_conflict_id]
                win_val = info["winning_value"]
                if spec.type == ItemType.CHECKBOX:
                    target.value = [m for v in win_val if (m := _match_option(str(v), spec.options))]
                elif spec.type == ItemType.RADIO:
                    target.value = _match_option(str(win_val), spec.options) or win_val
                else:
                    target.value = win_val
                target.status = ItemStatus.CONFLICT
                target.confidence = 0.85
                target.conflict_homeowner_claim = info["homeowner_claim"]
                target.conflict_photo_fact = info["photo_fact"]
                target.customer_question = info["question"]
                target.note = "Photo fact disagrees with homeowner statement; human planner confirmation required."
                hc: TranscriptClaim = info["claim"]
                target.evidence = [
                    EvidenceRef(type="photo", file=info["photo_file"], detail=info["photo_fact"]),
                    EvidenceRef(type="transcript", segment=hc.segment, quote=hc.quote, detail=hc.claim_value),
                ]

        # Attach retake notes & customer_question for missing items; enforce Signature invariant
        for iid, filled_item in items.items():
            spec = spec_by_id[iid]
            if spec.type == ItemType.SIGNATURE and not filled_item.human_locked:
                filled_item.value = None
                filled_item.status = ItemStatus.NEEDS_HUMAN
                filled_item.note = "Human signature required. Never auto-filled by AI."
                filled_item.customer_question = _default_customer_question(spec)
            elif filled_item.status == ItemStatus.MISSING:
                failed_notes = failed_notes_by_slot.get(iid)
                if failed_notes:
                    filled_item.note = f"Retake required: {'; '.join(failed_notes)}"
                if not filled_item.customer_question:
                    filled_item.customer_question = _default_customer_question(spec, failed_notes)
            elif filled_item.status == ItemStatus.CONFLICT and not filled_item.customer_question:
                filled_item.customer_question = _default_customer_question(spec)

        next_values = {iid: it.value for iid, it in items.items()}
        next_active_ids = {it.id for _, _, it in collect_active_items(schema, trades_in_scope, next_values)}
        if next_active_ids == set(items.keys()):
            break
        current_values = next_values

    live_stage34_used = False
    if use_live_gemini:
        live_stage34_used = _apply_live_stage34_overlay(
            schema, trades_in_scope, photo_analyses, claims, voice_notes, items
        )
        # Re-sync show_if visibility & invariants after any live overlay
        overlay_values = {iid: it.value for iid, it in items.items()}
        active_after = collect_active_items(schema, trades_in_scope, overlay_values)
        fresh_after = build_empty_filled_items(schema, trades_in_scope, overlay_values)
        synced_items: dict[str, FilledChecklistItem] = {}
        for _, _, spec in active_after:
            if spec.id in items:
                synced_items[spec.id] = items[spec.id]
            else:
                fresh = fresh_after[spec.id]
                if fresh.status == ItemStatus.MISSING and not fresh.customer_question:
                    fresh.customer_question = _default_customer_question(spec)
                synced_items[spec.id] = fresh
            if synced_items[spec.id].type == ItemType.SIGNATURE and not synced_items[spec.id].human_locked:
                synced_items[spec.id].value = None
                synced_items[spec.id].status = ItemStatus.NEEDS_HUMAN
            elif synced_items[spec.id].status in {ItemStatus.MISSING, ItemStatus.CONFLICT} and not synced_items[spec.id].customer_question:
                synced_items[spec.id].customer_question = _default_customer_question(spec)
        items = synced_items

    flags = _build_flags(trades_in_scope, signals, conflicts, items)
    return items, flags, live_stage34_used


def assemble_visit_from_stages(
    visit_id: str,
    customer_name: str,
    address: str,
    trades_in_scope: list[TradeType],
    schema: ChecklistSchema,
    photo_analyses: list[PhotoStage1Result],
    claims: list[TranscriptClaim],
    voice_notes: list[str],
    existing_items: dict[str, FilledChecklistItem] | None = None,
    pipeline_mode: Literal["gemini_live", "deterministic_fallback"] = "deterministic_fallback",
    use_live_gemini: bool = False,
) -> VisitAuditResult:
    """Run Stage 3 + Stage 4 from already-extracted Stage 1 & Stage 2 results."""
    conflicts = stage3_detect_conflicts(photo_analyses, claims)
    items, flags, live_s34 = stage4_assemble_checklist(
        schema=schema,
        trades_in_scope=trades_in_scope,
        photo_analyses=photo_analyses,
        claims=claims,
        voice_notes=voice_notes,
        conflicts=conflicts,
        existing_items=existing_items,
        use_live_gemini=use_live_gemini,
    )
    metrics = compute_readiness_metrics(items)
    effective_mode: Literal["gemini_live", "deterministic_fallback"] = (
        "gemini_live" if (pipeline_mode == "gemini_live" or live_s34) else "deterministic_fallback"
    )
    return VisitAuditResult(
        visit_id=visit_id,
        customer_name=customer_name,
        address=address,
        trades_in_scope=trades_in_scope,
        schema_id=schema.schema_id,
        readiness_score=metrics["readiness_score"],
        total_active_items=metrics["total_active_items"],
        filled_count=metrics["filled_count"],
        missing_count=metrics["missing_count"],
        conflict_count=metrics["conflict_count"],
        needs_human_count=metrics["needs_human_count"],
        pipeline_mode=effective_mode,
        items=items,
        flags=flags,
        photo_analyses=photo_analyses,
        transcript_claims=claims,
        updated_at=datetime.now(UTC).isoformat(),
    )


def reconcile_visit(
    request: VisitReconcileRequest,
    schema: ChecklistSchema | None = None,
    existing_items: dict[str, FilledChecklistItem] | None = None,
    use_live_gemini: bool = True,
) -> VisitAuditResult:
    """Execute the full 4-stage site-visit reconciliation pipeline."""
    active_schema = schema or request.checklist_schema or load_schema_from_dir(settings.resolved_reonic_dir)
    visit_id = request.visit_id or f"visit_{uuid.uuid4().hex[:8]}"

    # Collect all Image items across the active trades (including conditional slots like PAS!)
    all_trade_image_slots = [
        item
        for block in active_schema.blocks
        if not block.trade or block.trade in {t.value for t in request.trades_in_scope}
        for segment in block.segments
        for item in segment.items
        if item.type == ItemType.IMAGE
    ]

    photo_analyses: list[PhotoStage1Result] = []
    any_live = False
    should_parallelize = (
        use_live_gemini
        and bool(settings.gemini_api_key.strip())
        and (len(request.photos) > 1 or (bool(request.photos) and bool(request.transcript or request.voice_notes)))
    )
    if should_parallelize:
        max_workers = min(6, len(request.photos) + 1)
        with ThreadPoolExecutor(max_workers=max_workers) as pool:
            photo_futs = [
                pool.submit(stage1_analyze_photo, photo, all_trade_image_slots, True)
                for photo in request.photos
            ]
            stage2_fut = pool.submit(stage2_extract_claims, request.transcript, request.voice_notes, True)
            for fut in photo_futs:
                analysis, used_live = fut.result()
                photo_analyses.append(analysis)
                any_live = any_live or used_live
            stage2_res, used_live_s2 = stage2_fut.result()
            any_live = any_live or used_live_s2
    else:
        for photo in request.photos:
            analysis, used_live = stage1_analyze_photo(
                photo, all_trade_image_slots, use_live_gemini=use_live_gemini
            )
            photo_analyses.append(analysis)
            any_live = any_live or used_live

        stage2_res, used_live_s2 = stage2_extract_claims(
            request.transcript, request.voice_notes, use_live_gemini=use_live_gemini
        )
        any_live = any_live or used_live_s2

    return assemble_visit_from_stages(
        visit_id=visit_id,
        customer_name=request.customer_name,
        address=request.address,
        trades_in_scope=request.trades_in_scope,
        schema=active_schema,
        photo_analyses=photo_analyses,
        claims=stage2_res.claims,
        voice_notes=request.voice_notes,
        existing_items=existing_items,
        pipeline_mode="gemini_live" if any_live else "deterministic_fallback",
        use_live_gemini=use_live_gemini,
    )
