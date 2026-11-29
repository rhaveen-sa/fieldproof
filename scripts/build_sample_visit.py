"""Build the sample filled visit for the planner.

Fills the real Reonic h360Offer checklist (frontend/public/demo-pack/real-pack-schema.json)
with hand-written sample answers and links the 10 bundled site photos
(frontend/public/demo-pack/gallery/) to the photo items.

This is SAMPLE DATA for the planner layout. It is not output of the online review.
The real Reonic visits (reonic-1..3.json) stay unchanged.

Run: python3 scripts/build_sample_visit.py
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACK = ROOT / "frontend" / "public" / "demo-pack"
SCHEMA = PACK / "real-pack-schema.json"
REONIC_1 = PACK / "reonic-1.json"
OUT = PACK / "sample-visit.json"

# Bundled site photos (see frontend/src/features/planner/PhotoGallery.tsx).
FUSE_BOX_BASEMENT = "Gemini_Generated_Image_z587n9z587n9z587.jpeg"
BOILER_NICHE = "Gemini_Generated_Image_y6e1xey6e1xey6e1.jpeg"
BASEMENT_TANK = "Gemini_Generated_Image_xue694xue694xue6.jpeg"
ROOF_TILES = "Gemini_Generated_Image_x5hsetx5hsetx5hs.jpeg"
WALL_BOILER = "Gemini_Generated_Image_vytndzvytndzvytn.jpeg"
ROOF_LADDER = "Gemini_Generated_Image_ud0zlwud0zlwud0z.jpeg"
CELLAR_WALL = "Gemini_Generated_Image_ts3bdcts3bdcts3b.jpeg"
METER_CABINET_OPEN = "Gemini_Generated_Image_sevd9xsevd9xsevd.jpeg"
METER_CABINET_HALL = "Gemini_Generated_Image_rmd9u5rmd9u5rmd9.jpeg"
DIGITAL_METER = "Gemini_Generated_Image_r6syotr6syotr6sy.jpeg"

# item id prefix -> answer. Photos are file names. Items not listed stay open on purpose.
ANSWERS: dict[str, object] = {
    # PV: basic customer information
    "6c27d96c": "7-10 kWp",
    "b5e75f13": "Yes",
    "9e6950c6": "In 2-3 months",
    "b9ff8b42": "No",
    "3a610b58": "Wants a battery later. Black modules preferred. Wallbox in 2026.",
    # PV: building and scaffolding
    "e38f2040": "No",
    "f2e029d6": "Owner and primary residence",
    "bd6aa2b7": "Yes",
    "b3d365c5": ROOF_LADDER,
    "c492d8da": "Detached house, built 1978. Roof renewed 2009.",
    # PV: roof planning
    "842e9534": ROOF_TILES,
    "faf31360": "35°",
    "d9a11fbf": "Pantile",
    "8386b490": ROOF_LADDER,
    # PV: meter cabinet
    "9b1143a1": METER_CABINET_OPEN,
    "9e18fc3f": "Yes",
    "adf45a2f": "ZS-2 / Hager, 1 meter field",
    # HP: basic planning information
    "1de0a7b5": "No",
    "aeea755f": "Gas boiler heats the water. Storage tank in the basement.",
    # HP: indoor technical feasibility
    "a154952f": WALL_BOILER,
    "02baa8c8": BOILER_NICHE,
    "4de79312": "Basement stairs: 82 cm wide, 1.95 m high.",
    "7715652d": BASEMENT_TANK,
    "409f7ad8": CELLAR_WALL,
    "f2efc498": "Old fuse box in the basement. Damp corner near the stairs.",
    # HP: outdoor technical feasibility
    "a2aa5384": "10-20 m",
    "ba7ef50f": "Gravel area on the north side. Hedge to the neighbour.",
    # Grid operator registration: PV system
    "5b22bc4f": "Module 1",
    "f44ea8c2": "EEBUS (digital)",
    "0c08e347": "No",
    "28e68255": "Basement, next to the stairs",
    "95a7efc3": "Single-family house",
    "bbb6898c": "No",
    "c72e7218": "Yes",
    "2541a74d": DIGITAL_METER,
    "2dd18f63": FUSE_BOX_BASEMENT,
    "148134d0": ["No distracting reflections", "Correct brightness (adjust the brightness settings)"],
    # Grid operator registration: heat pump
    "493519fa": "Module 1",
    "562091a5": "EEBUS (digital)",
    "56a5c6e3": "Hallway, meter cabinet",
    "3f99f655": "Yes",
    "8725cdfd": METER_CABINET_HALL,
}

# A short quote from the visit for a few answers (sample transcript).
QUOTES: dict[str, tuple[int, str]] = {
    "6c27d96c": (8, "Something around eight, nine kilowatt peak would be great."),
    "9e6950c6": (12, "Ideally before summer, so in two or three months."),
    "f2e029d6": (15, "We own it and we live here."),
    "d9a11fbf": (41, "The roof was redone in 2009 with normal pantiles."),
    "4de79312": (77, "The basement stairs are a bit narrow, watch your head."),
}

# One sample conflict: owner says instantaneous heater, the basement photo shows a storage tank.
CONFLICT_ID = "b4da743f"


def main() -> None:
    schema = json.loads(SCHEMA.read_text())
    reonic = json.loads(REONIC_1.read_text())
    flags = [f for f in reonic["flags"] if f["code"] in {"METER_CABINET_REPLACEMENT", "CABLE_ROUTING_PENETRATION"}]

    items: dict[str, dict] = {}
    used_prefixes: set[str] = set()
    photo_analyses: dict[str, dict] = {}

    for block in schema["blocks"]:
        for seg in block["segments"]:
            for spec in seg["items"]:
                iid = spec["id"]
                prefix = iid[:8]
                base = {
                    "item_id": iid,
                    "label": spec["label"],
                    "type": spec["type"],
                    "block_id": block["id"],
                    "segment_id": seg["id"],
                    "value": None,
                    "status": "missing",
                    "confidence": None,
                    "evidence": [],
                    "note": None,
                    "customer_question": None,
                    "human_locked": False,
                    "conflict_homeowner_claim": None,
                    "conflict_photo_fact": None,
                }
                if spec["type"] in {"Title", "Description"}:
                    base.update(value=spec["label"], status="untouched")
                elif spec["type"] == "Signature":
                    base.update(status="needs_human")
                elif prefix == CONFLICT_ID:
                    base.update(
                        value=["Instantaneous water heater"],
                        status="conflict",
                        confidence=0.9,
                        evidence=[
                            {
                                "type": "transcript",
                                "file": None,
                                "segment": 64,
                                "quote": "Hot water comes from a small heater, I think. An instant one.",
                                "detail": "Owner says instantaneous water heater",
                            },
                            {
                                "type": "photo",
                                "file": BASEMENT_TANK,
                                "segment": None,
                                "quote": None,
                                "detail": "Basement photo shows a hot water storage tank next to the meter.",
                            },
                        ],
                        note="Photo disagrees with the owner. A planner must confirm.",
                        conflict_homeowner_claim="Instantaneous water heater",
                        conflict_photo_fact="Hot water storage tank",
                    )
                elif prefix in ANSWERS:
                    value = ANSWERS[prefix]
                    used_prefixes.add(prefix)
                    evidence = []
                    if spec["type"] == "Image":
                        evidence.append(
                            {"type": "photo", "file": value, "segment": None, "quote": None, "detail": spec["label"]}
                        )
                        pa = photo_analyses.setdefault(
                            value,
                            {
                                "filename": value,
                                "quality": {"usable": True, "issues": []},
                                "matched_image_slots": [],
                                "visible_facts": [],
                            },
                        )
                        pa["matched_image_slots"].append(iid)
                    if prefix in QUOTES:
                        seg_no, quote = QUOTES[prefix]
                        evidence.append(
                            {"type": "transcript", "file": None, "segment": seg_no, "quote": quote, "detail": None}
                        )
                    base.update(value=value, status="filled", confidence=0.9, evidence=evidence)
                items[iid] = base

    unused = set(ANSWERS) - used_prefixes
    if unused:
        raise SystemExit(f"Answer ids not in schema: {sorted(unused)}")

    fillable = [i for i in items.values() if i["type"] not in {"Title", "Description"}]
    counts = {s: sum(1 for i in fillable if i["status"] == s) for s in ("filled", "missing", "conflict", "needs_human")}
    readiness = max(0, min(100, round(counts["filled"] / len(fillable) * 100) - counts["conflict"] * 10))

    visit = {
        "visit_id": "sample",
        "customer_name": "Sample visit: Weber family",
        "address": "Sample data, filled by hand",
        "trades_in_scope": ["PV", "HEAT_PUMP"],
        "schema_id": schema["schema_id"],
        "readiness_score": readiness,
        "total_active_items": len(fillable),
        "filled_count": counts["filled"],
        "missing_count": counts["missing"],
        "conflict_count": counts["conflict"],
        "needs_human_count": counts["needs_human"],
        "pipeline_mode": "deterministic_fallback",
        "items": items,
        "flags": flags,
        "photo_analyses": list(photo_analyses.values()),
        "transcript_claims": [],
        "updated_at": "2026-11-29T12:00:00Z",
    }
    OUT.write_text(json.dumps(visit, indent=2, ensure_ascii=False) + "\n")
    print(f"Wrote {OUT.relative_to(ROOT)}: {counts} readiness {readiness}%")


if __name__ == "__main__":
    main()
