"""Local edge photo quality check (blur, glare, brightness) and 12-label equipment vision tagger."""

from __future__ import annotations

import io
import re
from dataclasses import dataclass
from typing import Literal

import numpy as np
from PIL import Image

from backend.app.config import settings
from contracts.schemas import PhotoCheckInput

DOMAIN_VISUAL_LABELS: list[tuple[str, str]] = [
    ("meter_cabinet_old_diazed_wood_backing", "old electrical meter cabinet with round screw fuses or wooden board"),
    ("meter_cabinet_modern_sls", "modern electrical meter cabinet with neat circuit breakers and SLS switch"),
    ("meter_cabinet_closed_cover", "closed electrical meter cabinet door hiding fuses"),
    ("house_connection_box_closed_cover", "closed house connection box HAK cover on basement wall"),
    ("house_connection_box_open", "open house connection box showing main fuses"),
    ("equipotential_bonding_bar", "metal equipotential bonding earthing rail PAS with yellow green cables"),
    ("corrugated_fibre_cement_roof", "old grey corrugated fibre cement Eternit roof panels"),
    ("roof_tiles_frankfurt_pan", "pitched residential roof covered with concrete Frankfurt pan tiles"),
    ("gas_boiler_with_tank", "basement gas heating boiler next to a standing hot water storage tank"),
    ("instantaneous_water_heater", "small wall-mounted electric instantaneous water heater under sink"),
    ("heat_pump_outdoor_location", "exterior house wall next to yard or neighbor boundary for heat pump"),
    ("wallbox_garage_wall", "garage interior wall suitable for an electric vehicle wallbox charger"),
]

_CLIP_MODEL = None
_CLIP_PROCESSOR = None


@dataclass
class ImageQualityMetrics:
    blur_score: float
    glare_ratio: float
    brightness_mean: float
    blur_ok: bool
    glare_ok: bool
    brightness_ok: bool


def analyze_image_quality(image_bytes: bytes) -> ImageQualityMetrics:
    """Measure Laplacian sharpness variance, blown-highlight glare ratio and mean brightness."""
    with Image.open(io.BytesIO(image_bytes)) as img:
        gray = img.convert("L").resize((320, 240))
        arr = np.asarray(gray, dtype=np.float32)

    # 3x3 discrete Laplacian kernel convolution using pure numpy slices
    lap = (
        arr[:-2, 1:-1]
        + arr[2:, 1:-1]
        + arr[1:-1, :-2]
        + arr[1:-1, 2:]
        - 4.0 * arr[1:-1, 1:-1]
    )
    blur_score = float(np.var(lap))
    glare_ratio = float(np.mean(arr >= 245.0))
    brightness_mean = float(np.mean(arr))

    return ImageQualityMetrics(
        blur_score=round(blur_score, 2),
        glare_ratio=round(glare_ratio, 4),
        brightness_mean=round(brightness_mean, 2),
        blur_ok=blur_score >= 45.0,
        glare_ok=glare_ratio <= 0.22,
        brightness_ok=40.0 <= brightness_mean <= 230.0,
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
        ("meter_cabinet_modern_sls", ("meter_cabinet_modern", "modern_sls", "meter_cabinet_blurry", "meter_cabinet", "zaehlerschrank")),
        ("equipotential_bonding_bar", ("equipotential", "bonding", "potentialausgleich", "pas_")),
        ("corrugated_fibre_cement_roof", ("eternit", "corrugated", "fibre_cement", "fiber_cement", "asbest", "wellplatten")),
        ("roof_tiles_frankfurt_pan", ("frankfurt", "roof_tile", "roof_surface", "dachziegel", "roof")),
        ("gas_boiler_with_tank", ("gas_boiler", "boiler_with_tank", "hot_water_tank", "speicher", "heating_system")),
        ("instantaneous_water_heater", ("instantaneous", "durchlauferhitzer", "under_sink")),
        ("heat_pump_outdoor_location", ("heat_pump", "outdoor", "waermepumpe", "clearance")),
        ("wallbox_garage_wall", ("wallbox", "garage", "charger")),
    ]
    for tag, keywords in rules:
        if any(re.search(re.escape(kw), text) for kw in keywords):
            return tag, is_sealed
    return "unknown", is_sealed


def _clip_visual_tag(image_bytes: bytes) -> str | None:
    """Optional local CLIP zero-shot classifier when VISION_BACKEND=clip and transformers is installed."""
    global _CLIP_MODEL, _CLIP_PROCESSOR
    try:
        import torch
        from transformers import CLIPModel, CLIPProcessor
    except ImportError:
        return None

    if _CLIP_MODEL is None or _CLIP_PROCESSOR is None:
        model_id = "openai/clip-vit-base-patch32"
        _CLIP_PROCESSOR = CLIPProcessor.from_pretrained(model_id)
        _CLIP_MODEL = CLIPModel.from_pretrained(model_id)
        _CLIP_MODEL.eval()

    with Image.open(io.BytesIO(image_bytes)) as img:
        rgb = img.convert("RGB")
    prompts = [desc for _, desc in DOMAIN_VISUAL_LABELS]
    inputs = _CLIP_PROCESSOR(text=prompts, images=rgb, return_tensors="pt", padding=True)
    with torch.no_grad():
        outputs = _CLIP_MODEL(**inputs)
        probs = outputs.logits_per_image.softmax(dim=1)[0]
    best_idx = int(probs.argmax().item())
    return DOMAIN_VISUAL_LABELS[best_idx][0]


def inspect_photo_bytes(
    image_bytes: bytes,
    filename: str = "capture.jpg",
    field_note: str = "",
    visual_tag_override: str | None = None,
) -> tuple[PhotoCheckInput, ImageQualityMetrics, Literal["clip", "heuristic", "caller_supplied"]]:
    """Run local quality metrics and visual tagging on raw photo bytes."""
    metrics = analyze_image_quality(image_bytes)
    _, is_sealed = _heuristic_visual_tag(filename, field_note)

    if visual_tag_override:
        return (
            PhotoCheckInput(
                blur_ok=metrics.blur_ok,
                glare_ok=metrics.glare_ok,
                brightness_ok=metrics.brightness_ok,
                visual_tag=visual_tag_override,
                is_sealed=is_sealed,
            ),
            metrics,
            "caller_supplied",
        )

    if settings.vision_backend.lower() == "clip":
        clip_tag = _clip_visual_tag(image_bytes)
        if clip_tag:
            return (
                PhotoCheckInput(
                    blur_ok=metrics.blur_ok,
                    glare_ok=metrics.glare_ok,
                    brightness_ok=metrics.brightness_ok,
                    visual_tag=clip_tag,
                    is_sealed=is_sealed,
                ),
                metrics,
                "clip",
            )

    tag, is_sealed = _heuristic_visual_tag(filename, field_note)
    return (
        PhotoCheckInput(
            blur_ok=metrics.blur_ok,
            glare_ok=metrics.glare_ok,
            brightness_ok=metrics.brightness_ok,
            visual_tag=tag,
            is_sealed=is_sealed,
        ),
        metrics,
        "heuristic",
    )
