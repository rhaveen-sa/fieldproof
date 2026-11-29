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
    obstruction_score: float
    text_acutance: float
    blur_ok: bool
    glare_ok: bool
    brightness_ok: bool
    obstruction_ok: bool
    text_legible_ok: bool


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
                obstruction_ok=metrics.obstruction_ok,
                text_legible_ok=metrics.text_legible_ok,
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
                    obstruction_ok=metrics.obstruction_ok,
                    text_legible_ok=metrics.text_legible_ok,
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
            obstruction_ok=metrics.obstruction_ok,
            text_legible_ok=metrics.text_legible_ok,
            visual_tag=tag,
            is_sealed=is_sealed,
        ),
        metrics,
        "heuristic",
    )
