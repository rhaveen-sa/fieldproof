# FieldProof Distil Labs Use Case

## One-sentence task
Audit an offline solar PV, battery, heat pump or wallbox site-visit capture and return strict 6-key JSON with photo action, checklist slot, regulatory hazards, source conflict, missing dependent slots and a short spoken prompt.

## Input
A JSON object with 5 fields:
1. `trades_in_scope`: list from `PV`, `BATTERY`, `HEAT_PUMP`, `WALLBOX`
2. `captured_slots`: checklist slot IDs already captured
3. `available_slots`: valid checklist slot IDs from active `schema.json`
4. `photo_check`: `blur_ok`, `glare_ok`, `brightness_ok`, `visual_tag` (and optional seal state)
5. `field_note`: short consultant or homeowner note in English, German shorthand (`HAK`, `SLS`, `APZ`, `ZSK`, `PAS`, `WP`, `BWWP`, `Eternit`) or mixed EN/DE

## Output
Strict JSON with 6 exact keys and no markdown fences:
- `assigned_slot`
- `photo_action` (`ACCEPT | RETAKE_PHOTO | OPEN_COVER_AND_RETAKE | ASK_MAIN_FUSE_RATING`)
- `hazards` (`code`, `rule`, `risk_eur`, `reason`)
- `source_conflict` (`has_conflict`, `detail`)
- `missing_slots`
- `spoken_prompt` (one plain English sentence under 18 words)

## Costly mistakes
1. Accepting a blurry, dark or glare-ruined photo instead of requesting `RETAKE_PHOTO`.
2. Missing `METER_CABINET_REPLACEMENT` (EUR 2,500, `VDE-AR-N-4100`) or forgetting dependent `photo_house_connection_box` and `photo_equipotential_bonding` slots.
3. Missing `ASBESTOS_SUSPICION` (EUR 3,500, `TRGS-519`) on pre-1993 corrugated fibre cement / Eternit roofs.
4. Missing `HEAT_PUMP_CLEARANCE_OR_TANK` (EUR 1,800, `TA-LAERM`) when `HEAT_PUMP` is in scope and clearance is under 3m, access is under 0.8m or no tank space exists.
5. Missing `SOURCE_CONFLICT` when homeowner speech disagrees with `visual_tag`.
6. Outputting markdown fences or invalid JSON that breaks the offline parser.

## Target hardware
Apple M4 MacBook, 16 GB unified memory, 308 GB free disk.
- Primary student: `Qwen3.5-2B` quantized to `Q4_K_M` (~1.2 GB RAM, ~150-250 ms latency)
- Parallel backup student: `Qwen3.5-0.8B` quantized to `Q8_0` (~774 MB RAM, ~100 ms latency)
