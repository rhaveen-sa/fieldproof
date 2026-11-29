"""Local edge photo quality check (blur, glare, brightness, obstruction, text) and offline CLIP/heuristic vision tagger."""

from __future__ import annotations

import io
import logging
import re
from dataclasses import dataclass
from typing import Any, Literal

import numpy as np
from PIL import Image

from backend.app.config import settings
from contracts.schemas import PhotoCheckInput

logger = logging.getLogger(__name__)

UNRELATED_VISUAL_TAG = "unrelated_non_site_photo"
# Large CLIP: 38/40 correct on hand-labelled Reonic photos vs 34/40 for base (docs/FACTS.md).
CLIP_MODEL_ID = "openai/clip-vit-large-patch14"
CLIP_MIN_DOMAIN_CONFIDENCE = 0.22

DOMAIN_VISUAL_LABELS: list[tuple[str, str]] = [
    (
        "meter_cabinet_old_diazed_wood_backing",
        "an old electrical meter cabinet or fuse box with round ceramic screw fuses, wooden backing board, or outdated wiring",
    ),
    (
        "meter_cabinet_modern_sls",
        "a modern white electrical meter cabinet, breaker panel, or distribution board with neat DIN rail circuit breakers and switches",
    ),
    (
        "meter_cabinet_closed_cover",
        "a closed electrical meter cabinet metal door or plastic fuse box cover mounted on a basement wall",
    ),
    (
        "house_connection_box_closed_cover",
        "a closed grey house electrical service connection box HAK cover with utility seal on a basement wall",
    ),
    (
        "house_connection_box_open",
        "an open grey house electrical service connection box HAK showing heavy main fuses and thick power cables",
    ),
    (
        "utility_meter_counter",
        "a close-up photograph of a digital or mechanical utility electricity meter counter display with digits and barcode",
    ),
    (
        "equipotential_bonding_bar",
        "a metal equipotential bonding earthing rail PAS with yellow green grounding cables on a basement wall",
    ),
    (
        "corrugated_fibre_cement_roof",
        "old grey wavy corrugated fibre cement Eternit roof sheets on a pitched building roof",
    ),
    (
        "roof_tiles_frankfurt_pan",
        "a pitched residential house roof covered with red, brown, or dark concrete or clay roof tiles seen outdoors",
    ),
    (
        "gas_boiler_with_tank",
        "a basement heating room with a gas or oil heating boiler, copper pipes, and a standing hot water storage tank cylinder",
    ),
    (
        "instantaneous_water_heater",
        "a compact wall-mounted electric instantaneous water heater box mounted under a sink or in a bathroom",
    ),
    (
        "heat_pump_outdoor_location",
        "an outdoor air-source heat pump compressor fan unit, or a narrow side yard grass lawn and wooden boundary fence beside a ground-level wall",
    ),
    (
        "wallbox_garage_wall",
        "a residential garage interior wall, carport, or electric vehicle wallbox charger with charging cable",
    ),
    (
        UNRELATED_VISUAL_TAG,
        "a person selfie, indoor office desk, keyboard, car dashboard, pet, food, or unrelated non-building object",
    ),
]

_EXTRA_DOMAIN_PROMPTS: tuple[tuple[str, str], ...] = (
    (
        "roof_tiles_frankfurt_pan",
        "a residential house exterior featuring a large pitched tiled roof with solar photovoltaic panels or solar thermal collectors",
    ),
)

_EXTRA_UNRELATED_PROMPTS: tuple[str, ...] = (
    "a selfie photo or portrait of a person's face",
    "an indoor office desk with a laptop computer, monitor, or keyboard",
    "a pet dog, cat, food plate, coffee cup, or meal on a table",
    "a car interior dashboard, steering wheel, or random personal item",
)

_EXPLICIT_DOMAIN_NOTE_KEYWORDS: tuple[str, ...] = (
    "hak",
    "sls",
    "apz",
    "zsk",
    "pas",
    "diazed",
    "neozed",
    "eternit",
    "wellplatten",
    "meter",
    "zaehlerschrank",
    "sicherung",
    "fuse",
    "roof",
    "dach",
    "tile",
    "ziegel",
    "boiler",
    "heating",
    "heizung",
    "speicher",
    "tank",
    "durchlauferhitzer",
    "instantaneous",
    "heat pump",
    "waermepumpe",
    "wallbox",
    "garage",
    "charger",
    "bonding",
    "potentialausgleich",
    "equipotential",
    "hausanschluss",
)

_CLIP_MODEL: Any = None
_CLIP_PROCESSOR: Any = None
_CLIP_DEVICE: str = "cpu"
_CLIP_TEXT_FEATURES: Any = None
_CLIP_PROMPT_TAGS: list[str] = []
_CLIP_UNAVAILABLE: bool = False


@dataclass
class ImageQualityMetrics:
    blur_score: float
    glare_ratio: float
    brightness_mean: float
    obstruction_score: float
    text_acutance: float
    blur_ok: bool
    glare_ok: bool
    brightness_ok: bool
    obstruction_ok: bool
    text_legible_ok: bool
    vision_confidence: float | None = None
    is_unrelated: bool = False


def has_explicit_domain_note(field_note: str) -> bool:
    """Return True when consultant/homeowner note explicitly names residential site equipment."""
    text = field_note.lower().strip()
    if not text:
        return False
    return any(re.search(rf"\b{re.escape(kw)}\b", text) or (len(kw) >= 5 and kw in text) for kw in _EXPLICIT_DOMAIN_NOTE_KEYWORDS)


def analyze_image_quality(image_bytes: bytes) -> ImageQualityMetrics:
    """Measure Laplacian blur, glare, brightness, 4-corner lens obstruction and local text legibility."""
    with Image.open(io.BytesIO(image_bytes)) as img:
        rgb = np.asarray(img.convert("RGB").resize((320, 240)), dtype=np.float32)

    r = rgb[:, :, 0]
    g = rgb[:, :, 1]
    b = rgb[:, :, 2]
    arr = 0.299 * r + 0.587 * g + 0.114 * b

    # 1. Global 3x3 discrete Laplacian sharpness, glare ratio & brightness
    lap = (
        arr[:-2, 1:-1]
        + arr[2:, 1:-1]
        + arr[1:-1, :-2]
        + arr[1:-1, 2:]
        - 4.0 * arr[1:-1, 1:-1]
    )
    blur_score = float(np.var(lap))
    glare_ratio = float(np.mean(arr >= 250.0))
    brightness_mean = float(np.mean(arr))

    # 2. Deterministic 4-corner finger / lens-cover obstruction check (44x56 corners)
    cb = 128.0 - 0.168736 * r - 0.331264 * g + 0.5 * b
    cr = 128.0 + 0.5 * r - 0.418688 * g - 0.081312 * b
    skin_mask = (
        (r > 110.0)
        & (g > 50.0)
        & (b > 30.0)
        & ((r - g) >= 28.0)
        & ((r - b) >= 45.0)
        & (cb >= 80.0)
        & (cb <= 122.0)
        & (cr >= 142.0)
        & (cr <= 175.0)
    )
    ch, cw = 44, 56
    corners = (
        (0, ch, 0, cw),
        (0, ch, 320 - cw, 320),
        (240 - ch, 240, 0, cw),
        (240 - ch, 240, 320 - cw, 320),
    )
    max_obs = 0.0
    obstruction_ok = True
    for y0, y1, x0, x1 in corners:
        cg = arr[y0:y1, x0:x1]
        clap = (
            cg[:-2, 1:-1]
            + cg[2:, 1:-1]
            + cg[1:-1, :-2]
            + cg[1:-1, 2:]
            - 4.0 * cg[1:-1, 1:-1]
        )
        clap_var = float(np.var(clap))
        cmean = float(np.mean(cg))
        skin_ratio = float(np.mean(skin_mask[y0:y1, x0:x1]))
        dark_block = 1.0 if (cmean < 12.0 and clap_var < 5.0 and brightness_mean >= 55.0) else 0.0
        finger_block = skin_ratio if (skin_ratio >= 0.72 and clap_var < 5.5) else 0.0
        max_obs = max(max_obs, dark_block, finger_block)
        if dark_block > 0.0 or finger_block >= 0.72:
            obstruction_ok = False

    # 3. Deterministic nameplate / serial-number text legibility gate (24x24 inner grid)
    min_acutance = 1.0
    smeared_cells = 0
    for gy in range(6):
        y0 = 36 + gy * 24
        for gx in range(9):
            x0 = 44 + gx * 24
            cell = arr[y0 : y0 + 24, x0 : x0 + 24]
            cstd = float(np.std(cell))
            if cstd < 14.0:
                continue
            mean_dx = float(np.mean(np.abs(cell[:, 1:] - cell[:, :-1])))
            mean_dy = float(np.mean(np.abs(cell[1:, :] - cell[:-1, :])))
            if mean_dx < 2.0 or mean_dx <= mean_dy * 1.2:
                continue
            d3 = cell[:, 3:] - cell[:, :-3]
            flips = float(np.mean(((d3[:, :-3] * d3[:, 3:]) < -25.0).sum(axis=1)))
            if flips >= 1.2:
                clap = (
                    cell[:-2, 1:-1]
                    + cell[2:, 1:-1]
                    + cell[1:-1, :-2]
                    + cell[1:-1, 2:]
                    - 4.0 * cell[1:-1, 1:-1]
                )
                lap_rms = float(np.sqrt(np.mean(clap * clap)))
                acutance = lap_rms / (cstd + 1e-5)
                min_acutance = min(min_acutance, acutance)
                if acutance < 0.22:
                    smeared_cells += 1
    text_legible_ok = smeared_cells < 3

    return ImageQualityMetrics(
        blur_score=round(blur_score, 2),
        glare_ratio=round(glare_ratio, 4),
        brightness_mean=round(brightness_mean, 2),
        obstruction_score=round(max_obs, 3),
        text_acutance=round(min_acutance, 3),
        blur_ok=blur_score >= 45.0,
        glare_ok=glare_ratio <= 0.22,
        brightness_ok=30.0 <= brightness_mean <= 230.0,
        obstruction_ok=obstruction_ok,
        text_legible_ok=text_legible_ok,
    )


def _heuristic_visual_tag(filename: str, field_note: str = "") -> tuple[str, bool]:
    """Deterministic zero-download visual tagger using filename hints and domain keywords."""
    text = f"{filename} {field_note}".lower()
    is_sealed = any(tok in text for tok in ("sealed", "verplombt", "plombe"))

    rules: list[tuple[str, tuple[str, ...]]] = [
        ("house_connection_box_closed_cover", ("hak_closed", "hak closed", "house_connection_box_closed", "hak_glare", "hak_closed_cover")),
        ("house_connection_box_open", ("hak_open", "house_connection_box", "hausanschluss")),
        ("meter_cabinet_closed_cover", ("meter_cabinet_closed", "cabinet_closed", "zsk_closed", "closed_cover")),
        ("meter_cabinet_old_diazed_wood_backing", ("old_diazed", "meter_cabinet_old", "diazed", "neozed", "screw_fuse", "holzplatte", "wooden")),
        ("utility_meter_counter", ("meter_1_8_0", "meter_2_8_0", "meter_counter", "utility_meter", "stromzaehler")),
        ("meter_cabinet_modern_sls", ("meter_cabinet_modern", "modern_sls", "meter_cabinet_blurry", "meter_cabinet", "zaehlerschrank")),
        ("equipotential_bonding_bar", ("equipotential", "bonding", "potentialausgleich", "pas_")),
        ("corrugated_fibre_cement_roof", ("eternit", "corrugated", "fibre_cement", "fiber_cement", "asbest", "wellplatten")),
        ("roof_tiles_frankfurt_pan", ("frankfurt", "roof_tile", "roof_surface", "dachziegel", "roof")),
        ("gas_boiler_with_tank", ("gas_boiler", "boiler_with_tank", "hot_water_tank", "speicher", "heating_system")),
        ("instantaneous_water_heater", ("instantaneous", "durchlauferhitzer", "under_sink")),
        ("heat_pump_outdoor_location", ("heat_pump", "outdoor", "waermepumpe", "clearance")),
        ("wallbox_garage_wall", ("wallbox", "garage", "charger")),
        (UNRELATED_VISUAL_TAG, ("selfie", "portrait", "office_desk", "keyboard", "laptop", "cat", "dog", "pet", "food", "coffee", "dashboard", "unrelated")),
    ]
    for tag, keywords in rules:
        if any(re.search(re.escape(kw), text) for kw in keywords):
            return tag, is_sealed
    return "unknown", is_sealed


def _ensure_clip_loaded() -> bool:
    """Load local CLIP model and cache normalized text embeddings (offline-first)."""
    global _CLIP_MODEL, _CLIP_PROCESSOR, _CLIP_DEVICE, _CLIP_TEXT_FEATURES, _CLIP_PROMPT_TAGS, _CLIP_UNAVAILABLE
    if _CLIP_UNAVAILABLE:
        return False
    if _CLIP_MODEL is not None and _CLIP_PROCESSOR is not None and _CLIP_TEXT_FEATURES is not None:
        return True

    try:
        import torch
        from transformers import CLIPModel, CLIPProcessor
    except ImportError:
        _CLIP_UNAVAILABLE = True
        return False

    try:
        try:
            processor = CLIPProcessor.from_pretrained(CLIP_MODEL_ID, local_files_only=True)
            model = CLIPModel.from_pretrained(
                CLIP_MODEL_ID,
                local_files_only=True,
                use_safetensors=True,
            )
        except OSError:
            processor = CLIPProcessor.from_pretrained(CLIP_MODEL_ID)
            model = CLIPModel.from_pretrained(CLIP_MODEL_ID)

        device = "mps" if torch.backends.mps.is_available() else "cpu"
        model = model.to(device).eval()

        prompts = (
            [desc for _, desc in DOMAIN_VISUAL_LABELS]
            + [desc for _, desc in _EXTRA_DOMAIN_PROMPTS]
            + list(_EXTRA_UNRELATED_PROMPTS)
        )
        prompt_tags = (
            [tag for tag, _ in DOMAIN_VISUAL_LABELS]
            + [tag for tag, _ in _EXTRA_DOMAIN_PROMPTS]
            + [UNRELATED_VISUAL_TAG for _ in _EXTRA_UNRELATED_PROMPTS]
        )
        text_inputs = processor(text=prompts, return_tensors="pt", padding=True)
        text_inputs = {k: v.to(device) for k, v in text_inputs.items()}
        with torch.no_grad():
            text_out = model.get_text_features(**text_inputs)
            if not isinstance(text_out, torch.Tensor):
                text_out = text_out.pooler_output
            text_features = text_out / text_out.norm(dim=-1, keepdim=True)

        _CLIP_PROCESSOR = processor
        _CLIP_MODEL = model
        _CLIP_DEVICE = device
        _CLIP_TEXT_FEATURES = text_features
        _CLIP_PROMPT_TAGS = prompt_tags
        return True
    except Exception as exc:  # noqa: BLE001
        logger.warning("Local CLIP unavailable; falling back to heuristic vision tagger: %s", exc)
        _CLIP_UNAVAILABLE = True
        return False


def _clip_visual_tag(image_bytes: bytes) -> tuple[str, float, bool] | None:
    """Run local offline CLIP zero-shot classification returning (visual_tag, confidence, is_unrelated)."""
    if not _ensure_clip_loaded():
        return None

    import torch

    with Image.open(io.BytesIO(image_bytes)) as img:
        rgb = img.convert("RGB")

    image_inputs = _CLIP_PROCESSOR(images=rgb, return_tensors="pt")
    image_inputs = {k: v.to(_CLIP_DEVICE) for k, v in image_inputs.items()}
    with torch.no_grad():
        img_out = _CLIP_MODEL.get_image_features(**image_inputs)
        if not isinstance(img_out, torch.Tensor):
            img_out = img_out.pooler_output
        image_features = img_out / img_out.norm(dim=-1, keepdim=True)
        logit_scale = _CLIP_MODEL.logit_scale.exp()
        logits = (image_features @ _CLIP_TEXT_FEATURES.T) * logit_scale
        probs = logits.softmax(dim=-1)[0].detach().cpu().tolist()

    # Aggregate softmax probability mass across synonymous prompts for each canonical tag.
    tag_probs: dict[str, float] = {}
    for tag, prob in zip(_CLIP_PROMPT_TAGS, probs, strict=True):
        tag_probs[tag] = tag_probs.get(tag, 0.0) + float(prob)

    unrelated_prob = tag_probs.get(UNRELATED_VISUAL_TAG, 0.0)
    domain_items = [(t, p) for t, p in tag_probs.items() if t != UNRELATED_VISUAL_TAG]
    best_domain_tag, best_domain_prob = max(domain_items, key=lambda kv: kv[1])

    if unrelated_prob >= best_domain_prob or best_domain_prob < CLIP_MIN_DOMAIN_CONFIDENCE:
        conf = round(max(unrelated_prob, 1.0 - best_domain_prob), 4)
        return UNRELATED_VISUAL_TAG, conf, True

    return best_domain_tag, round(best_domain_prob, 4), False


def inspect_photo_bytes(
    image_bytes: bytes,
    filename: str = "capture.jpg",
    field_note: str = "",
    visual_tag_override: str | None = None,
) -> tuple[PhotoCheckInput, ImageQualityMetrics, Literal["clip", "heuristic", "caller_supplied"]]:
    """Run local quality metrics and visual tagging on raw photo bytes."""
    metrics = analyze_image_quality(image_bytes)
    heuristic_tag, is_sealed = _heuristic_visual_tag(filename, field_note)

    if visual_tag_override:
        metrics.vision_confidence = 1.0
        metrics.is_unrelated = visual_tag_override == UNRELATED_VISUAL_TAG
        return (
            PhotoCheckInput(
                blur_ok=metrics.blur_ok,
                glare_ok=metrics.glare_ok,
                brightness_ok=metrics.brightness_ok,
                obstruction_ok=metrics.obstruction_ok,
                text_legible_ok=metrics.text_legible_ok,
                visual_tag=visual_tag_override,
                is_sealed=is_sealed,
            ),
            metrics,
            "caller_supplied",
        )

    if settings.vision_backend.lower() == "clip":
        clip_result = _clip_visual_tag(image_bytes)
        if clip_result is not None:
            clip_tag, confidence, is_unrelated = clip_result
            if is_unrelated and has_explicit_domain_note(field_note) and heuristic_tag not in {"unknown", UNRELATED_VISUAL_TAG}:
                clip_tag = heuristic_tag
                is_unrelated = False
            metrics.vision_confidence = confidence
            metrics.is_unrelated = is_unrelated
            return (
                PhotoCheckInput(
                    blur_ok=metrics.blur_ok,
                    glare_ok=metrics.glare_ok,
                    brightness_ok=metrics.brightness_ok,
                    obstruction_ok=metrics.obstruction_ok,
                    text_legible_ok=metrics.text_legible_ok,
                    visual_tag=clip_tag,
                    is_sealed=is_sealed,
                ),
                metrics,
                "clip",
            )

    is_unrelated = heuristic_tag == UNRELATED_VISUAL_TAG and not has_explicit_domain_note(field_note)
    metrics.vision_confidence = 0.75 if heuristic_tag != "unknown" else 0.0
    metrics.is_unrelated = is_unrelated
    return (
        PhotoCheckInput(
            blur_ok=metrics.blur_ok,
            glare_ok=metrics.glare_ok,
            brightness_ok=metrics.brightness_ok,
            obstruction_ok=metrics.obstruction_ok,
            text_legible_ok=metrics.text_legible_ok,
            visual_tag=heuristic_tag,
            is_sealed=is_sealed,
        ),
        metrics,
        "heuristic",
    )
