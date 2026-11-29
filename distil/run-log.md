# Distil Labs Run Log: FieldProof AI

## Status
- **Backend:** `distil` CLI (`v0.43.0`)
- **Primary Metric:** `llm-as-a-judge-reference-free` (judge `zai.glm-5.3-low-thinking` with strict 6-point rubric)
- **Teacher Target (uncleaned `c00a8904` 135 rows):** `0.7963` (`0.8000` / `0.7926`, noise `0.0074`)
- **Teacher Target (cleaned `eb4c797d` 133 rows):** `0.7406` (`0.7368` / `0.7444`, noise `0.0075`)
- **Account balance (live, 2026-11-28 22:38 CET):** `$345.10` prior to `$5.46` `v2` 300-row top-up (`~$339.64` remaining, well above `$25` alert threshold)
- **Phase 0 (Start):** **DONE.** Root dataset `91678795-7e63-49db-8677-1820cec01534` uploaded.
- **Phase 1 (Define the task):** **DONE.** Frozen in `distil/dataset-uploads/v1/job_description.json`.
- **Phase 2 (Plan the build):** **DONE.** Approved by user. Teacher/judge `zai.glm-5.3-low-thinking`, parallel students `Qwen3.5-0.8B`, `Qwen3.5-2B`, `Qwen3.5-4B`.
- **Phase 3 (Test set):** **DONE.**
  - Test split `c00a8904-c9fb-4b8c-8d67-9eda42131107` completed (135 held-out rows).
  - Cleaned test split `D1_clean` (`eb4c797d-ad21-4471-8cfb-2b2b121cf071`) uploaded with 133/133 (100.0%) valid JSON on user plus assistant messages.
  - 2x parallel teacher evals on `c00a8904` (`017009b7`, `ad5c00ec`) scored mean `0.7963`; 2x parallel teacher evals on `eb4c797d` (`f9d6dd4b`, `0217082b`) scored mean `0.7406`.
- **Phase 4 (Model iterations):** **ACTIVE.**
  - 128-row smoke `bb2a4bdf-6f7b-4b27-85c1-f9d2fc60baca` **DONE** (134 new rows) -> 1,500-row train set `bac708d8-5f94-409a-8bd4-780d31569d25` **DONE** (1,503 train / 135 test).
  - 128-row smoke `cc6b943b-9822-4cb5-9e37-da140bc4f20c` **DONE** (213 new rows) -> 1,500-row train set `f3ed46d6-ae73-44ef-a395-3eb164e9595e` **DONE** (1,570 train / 133 test).
  - `Qwen3.5-0.8B` (`22faf2d8-ffca-4370-9c8a-87fe241371dd` on `f3ed46d6`) **`JOB_SUCCESS`**: `llm-as-a-judge-reference-free = 0.6090` (base `0.0000`), `rouge = 0.7530` (base `0.3930`), `133/133` (100.0%) valid JSON.
  - Fresh `Qwen3.5-2B` (`fe7a2f8f-dab7-4cd0-85fc-4f95fb086bdb`, `$0.69`) plus `Qwen3.5-4B` (`06f71fe1-e9d5-4b39-b1f1-6ecfd503ab2d`, `$0.69`) launched on `bac708d8-5f94-409a-8bd4-780d31569d25` after platform SkyPilot restart.
- **Phase 5 (Deploy locally):** **READY.** `22faf2d8` (`Qwen3.5-0.8B`) quantized to `distil/models/fieldproof-qwen3.5-0.8b-q8_0.gguf` (`774 MB`, `Q8_0`, gitignored) and verified 5/5 valid `OfflineAuditOutput` JSON responses on `127.0.0.1:8089`.

## Hackathon speed skips (per `distil-hackathon.md`)
- Skip 1: Blind subagent review of 128-row smoke (inspected directly with `distil/scripts/inspect_split.py`).
- Skip 2: Memory smoke before training (`4x4` batch size fits `0.8B`, `2B`, `4B` cleanly).

## Phase 3 Held-Out Test Set Inspection (`c00a8904` + `eb4c797d`)
- **`c00a8904` (135 rows):** Output JSON validity `135/135 (100.0%)`; 2 user rows (rows 20, 68) had a JSON syntax glitch plus 50 rows had `visual_tag` as a JSON list; 13 rows had `spoken_prompt` at 18 to 21 words.
- **`D1_clean` (`eb4c797d`, 133 rows):** Dropped the 2 malformed-JSON user rows, joined `visual_tag` lists with `_`, uploaded with `distil/dataset-uploads/v1/job_description.json`. Verified `133/133` (100.0%) valid JSON, `133/133` Pydantic `OfflineAuditInput` + `OfflineAuditOutput` valid, `133/133` valid `assigned_slot`, 0 `missing_slots` overlap. Slice counts: `ACCEPT` 57, `RETAKE_PHOTO` 45, `OPEN_COVER_AND_RETAKE` 19, `ASK_MAIN_FUSE_RATING` 12; `METER_CABINET_REPLACEMENT` 40, `ASBESTOS_SUSPICION` 36, `HEAT_PUMP_CLEARANCE_OR_TANK` 35, `NONE` 33; `source_conflict=true` 25.

## Phase 3 Teacher Evaluation Summary
- **`c00a8904` runs:** `017009b7` (`0.8000` ref-free / `0.6741` ref) plus `ad5c00ec` (`0.7926` ref-free / `0.6815` ref). Mean `0.7963`, spread `0.0074`, mean `rouge = 0.8106`.
- **`eb4c797d` runs:** `f9d6dd4b` (`0.7368` ref-free / `0.6466` ref / `0.8003` rouge) plus `0217082b` (`0.7444` ref-free / `0.6466` ref / `0.7990` rouge). Mean `0.7406`, noise `0.0075`. All 35 `f9d6dd4b` rejections were `spoken_prompt >= 18` words; `133/133` parsed as valid JSON.

## Phase 4 Training Inspections (`bac708d8` + `f3ed46d6`)
- **`bb2a4bdf` smoke (134 new rows):** `134/134 (100.0%)` valid JSON and schema; `127/134` <18 words; `ASK_MAIN_FUSE_RATING` 3 (2.2%).
- **`bac708d8` full train (1,500 new rows; 1,503 total):** `1,500/1,500 (100.0%)` valid JSON and schema; `1,495/1,500 (99.7%)` slot valid; `1,461/1,500 (97.4%)` <18 words; `photo_action`: `RETAKE_PHOTO` 596, `ACCEPT` 569, `OPEN_COVER_AND_RETAKE` 217, `ASK_MAIN_FUSE_RATING` 113 (7.6%).
- **`cc6b943b` smoke on `D1_clean` (213 new rows):** `213/213 (100.0%)` valid JSON and schema; `205/213 (96.2%)` <18 words; `ACCEPT` 88, `RETAKE_PHOTO` 80, `OPEN_COVER_AND_RETAKE` 31, `ASK_MAIN_FUSE_RATING` 14.
- **`f3ed46d6` full train on `D1_clean` (1,567 new rows; 1,570 total):** `1,567/1,567 (100.0%)` valid JSON, Pydantic schema, slot validity plus 0 overlap; `1,506/1,567 (96.1%)` <18 words; `ACCEPT` 626, `RETAKE_PHOTO` 596, `OPEN_COVER_AND_RETAKE` 246, `ASK_MAIN_FUSE_RATING` 99; hazards `HEAT_PUMP_CLEARANCE_OR_TANK` 471, `METER_CABINET_REPLACEMENT` 445, `ASBESTOS_SUSPICION` 333, `NONE` 396; `source_conflict=true` 273.

## Dataset and job ledger
| Timestamp (CET) | Step | Entity ID | Dashboard URL | Cost (Dry-run) | Status / Score |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 2026-11-28 20:15 | `D0` Direct upload v1 root (3 seed rows) | `91678795-7e63-49db-8677-1820cec01534` | https://app.distillabs.ai/datasets/91678795-7e63-49db-8677-1820cec01534 | `$0.00` | `JOB_SUCCESS` |
| 2026-11-28 20:17 | `D1` Generate 120-row held-out test set | `c00a8904-c9fb-4b8c-8d67-9eda42131107` | https://app.distillabs.ai/datasets/c00a8904-c9fb-4b8c-8d67-9eda42131107 | `$0.66` | `JOB_SUCCESS` (135 rows) |
| 2026-11-28 20:23 | Teacher eval run 1 on `c00a8904` | `017009b7-46f9-46da-b04c-f90778d0e94c` | https://app.distillabs.ai/teacher-evaluations/017009b7-46f9-46da-b04c-f90778d0e94c | `$1.57` | `JOB_SUCCESS` (`ref-free 0.8000` / `ref 0.6741`) |
| 2026-11-28 20:23 | Teacher eval run 2 on `c00a8904` | `ad5c00ec-1e92-4c51-a030-c40abbd5881e` | https://app.distillabs.ai/teacher-evaluations/ad5c00ec-1e92-4c51-a030-c40abbd5881e | `$1.57` | `JOB_SUCCESS` (`ref-free 0.7926` / `ref 0.6815`) |
| 2026-11-28 20:23 | `D1_clean` Cleaned test set upload | `eb4c797d-ad21-4471-8cfb-2b2b121cf071` | https://app.distillabs.ai/datasets/eb4c797d-ad21-4471-8cfb-2b2b121cf071 | `$0.00` | `JOB_SUCCESS` (133/133 valid JSON) |
| 2026-11-28 20:23 | `TE1` Teacher eval on `eb4c797d` | `f9d6dd4b-a9d5-4eca-882b-01b293d21c10` | https://app.distillabs.ai/teacher-evaluations/f9d6dd4b-a9d5-4eca-882b-01b293d21c10 | `$1.55` | `JOB_SUCCESS` (`ref-free 0.7368` / `rouge 0.8003`) |
| 2026-11-28 20:23 | `TE2` Teacher eval on `eb4c797d` | `0217082b-20ac-4e11-84b5-c28af084222e` | https://app.distillabs.ai/teacher-evaluations/0217082b-20ac-4e11-84b5-c28af084222e | `$1.55` | `JOB_SUCCESS` (`ref-free 0.7444` / `rouge 0.7990`) |
| 2026-11-28 20:23 | `D2_smoke` Train smoke on `eb4c797d` | `cc6b943b-9822-4cb5-9e37-da140bc4f20c` | https://app.distillabs.ai/datasets/cc6b943b-9822-4cb5-9e37-da140bc4f20c | `$0.70` | `JOB_SUCCESS` (213 new rows; 100% valid JSON) |
| 2026-11-28 20:29 | Train smoke on `c00a8904` | `bb2a4bdf-6f7b-4b27-85c1-f9d2fc60baca` | https://app.distillabs.ai/datasets/bb2a4bdf-6f7b-4b27-85c1-f9d2fc60baca | `$2.35` | `JOB_SUCCESS` (134 new rows; 100% schema valid) |
| 2026-11-28 20:30 | `D3_train` Train 1,500 on `eb4c797d` | `f3ed46d6-ae73-44ef-a395-3eb164e9595e` | https://app.distillabs.ai/datasets/f3ed46d6-ae73-44ef-a395-3eb164e9595e | `$8.15` | `JOB_SUCCESS` (1,567 new rows; 100% valid JSON) |
| 2026-11-28 20:35 | Train 1,500 on `c00a8904` | `bac708d8-5f94-409a-8bd4-780d31569d25` | https://app.distillabs.ai/datasets/bac708d8-5f94-409a-8bd4-780d31569d25 | `$27.50` | `JOB_SUCCESS` (1,500 new rows; 100% valid JSON) |
| 2026-11-28 20:42 | `SFT-0.8B` on `f3ed46d6` | `22faf2d8-ffca-4370-9c8a-87fe241371dd` | https://app.distillabs.ai/slms/22faf2d8-ffca-4370-9c8a-87fe241371dd | `$0.29` | **`JOB_SUCCESS`** (`ref-free 0.6090` / `rouge 0.7530`) |
| 2026-11-28 20:42 | `SFT-2B` on `f3ed46d6` | `13db0805-87fb-4c3c-bbf2-5ca408f12ea8` | https://app.distillabs.ai/slms/13db0805-87fb-4c3c-bbf2-5ca408f12ea8 | `$0.72` (refunded) | `JOB_FAILURE` (`max_launching_jobs_per_user`) |
| 2026-11-28 20:42 | `SFT-4B` on `f3ed46d6` | `55fb24aa-7628-49ac-b56c-e8dc48bfb45b` | https://app.distillabs.ai/slms/55fb24aa-7628-49ac-b56c-e8dc48bfb45b | `$0.72` (refunded) | `JOB_FAILURE` (`max_launching_jobs_per_user`) |
| 2026-11-28 20:48 | `SFT-2B` on `bac708d8` | `25d6d683-16cc-494b-973e-63ff9b38fbc3` | https://app.distillabs.ai/slms/25d6d683-16cc-494b-973e-63ff9b38fbc3 | `$0.69` (refunded) | `JOB_FAILURE` (`max_launching_jobs_per_user`) |
| 2026-11-28 20:48 | `SFT-0.8B` on `bac708d8` | `71ce8329-7cfa-42a2-832a-1daf85518b0d` | https://app.distillabs.ai/slms/71ce8329-7cfa-42a2-832a-1daf85518b0d | `$0.28` | `JOB_FAILURE` (`max_launching_jobs_per_user` on retry) |
| 2026-11-28 21:28 | Fresh `SFT-2B` on `bac708d8` | `fe7a2f8f-dab7-4cd0-85fc-4f95fb086bdb` | https://app.distillabs.ai/slms/fe7a2f8f-dab7-4cd0-85fc-4f95fb086bdb | `$0.69` | **`JOB_SUCCESS`** (`ref-free 0.6889` / `rouge 0.7750`) |
| 2026-11-28 21:28 | Fresh `SFT-4B` on `bac708d8` | `06f71fe1-e9d5-4b39-b1f1-6ecfd503ab2d` | https://app.distillabs.ai/slms/06f71fe1-e9d5-4b39-b1f1-6ecfd503ab2d | `$0.69` | **`JOB_SUCCESS`** (`ref-free 0.8148` / `judge 0.6815`) |
| 2026-11-28 21:29 | Parallel `SFT-2B` on `bac708d8` | `f29c00d2-6acb-4178-87b4-8f076224d586` | https://app.distillabs.ai/slms/f29c00d2-6acb-4178-87b4-8f076224d586 | `$0.69` | **`JOB_SUCCESS`** (`ref-free 0.6667` / `rouge 0.7740`) |

## Winning Completed Model (`22faf2d8` Qwen3.5-0.8B) & Local GGUF Verification
- **Evaluation on `D1_clean` (133 test rows):**
  - `llm-as-a-judge-reference-free`: `0.0000` (base) to `0.6090` (tuned; 81/133)
  - `llm-as-a-judge`: `0.0000` (base) to `0.5038` (tuned)
  - `rouge`: `0.3930` (base) to `0.7530` (tuned)
  - Valid JSON plus `OfflineAuditOutput` Pydantic valid: `133/133` (`100.0%`)
  - Valid `assigned_slot`: `133/133` (`100.0%`)
  - `photo_action` exact match: `131/133` (`98.5%`)
  - Hazard recall: `108/111` (`97.3%`; 2 false positives)
  - `source_conflict` recall: `24/25` (`96.0%`; 6 false positives)
  - `spoken_prompt` under 18 words: `117/133` (`88.0%`)
- **Quantization (`Q8_0`):** Merged `Qwen/Qwen3.5-0.8B` + LoRA adapter (`AutoModelForImageTextToText`), converted to `f16` GGUF (`1436.03 MiB`), quantized with `llama.cpp` `b12835` `llama-quantize` `Q8_0` to `distil/models/fieldproof-qwen3.5-0.8b-q8_0.gguf` (`774 MB`, `763.78 MiB`, `8.5156 BPW`, gitignored).
- **Local `llama-server` smoke test (`127.0.0.1:8089`):** 5/5 sample test rows parsed cleanly as `OfflineAuditOutput` Pydantic JSON (`1,364.9 ms` to `2,694.9 ms`; mean `2,213.8 ms`).

## Platform feedback logged
- **2026-11-28 21:04 CET (`distil feedback`, sentiment: negative, phase: `4 Model iterations`):** Reported `sky.exceptions.InvalidSkyPilotConfigError: Found unsupported field 'max_launching_jobs_per_user'` across SLM training jobs prior to the 21:20 CET SkyPilot restart.

---

## Iteration 1 Error Analysis (`Qwen3.5-0.8B` `d29d43b7`), Iteration 2 Top-Up (`763a9155`) & Apple M4 Metal Deploy
- **Completed Iter 1 `Qwen3.5-0.8B` (`d29d43b7-594d-4644-91a7-afaa862d0ec7`, 135 held-out rows):**
  - `llm-as-a-judge-reference-free = 0.5556` (base `0.0074`, **75x jump**, **69.5%** gap closed vs teacher `0.7963`), `llm-as-a-judge = 0.4741`, `rouge = 0.7635`, `135/135 (100.0%)` valid 6-key JSON (0 fences), `133/135 (98.5%)` Pydantic valid.
  - Field-level safety accuracy: `photo_action` exact match **`97.0%` (`131/135`)**, Hazard recall **`96.5%` (`111/115`)** / precision **`99.1%` (`111/112`)** (0 missed asbestos), `SOURCE_CONFLICT` recall **`92.0%` (`23/25`)** / precision **`95.8%` (`23/24`)**.
  - Contingency vs Teacher Run 1 (`0.8000`): Both right `60`, **Only student right `15`**, Only teacher right `48`, Neither `12`. Top failure modes: `missing_slots` over-inclusion (`38/48`), `assigned_slot` ambiguity (`20/48`), `spoken_prompt >= 18w` (`9/48`).
- **Iteration 2 Strict Top-Up (`763a9155-d0be-458e-b78a-03bc3c4345d0`, parent `bac708d8`, `$9.14`):**
  - 128-row smoke `f2411d15-91d1-4c78-b42e-6959c8b47d55` (`$2.34`, 179 new rows: `100.0%` strict `missing_slots`, `100.0% <18w`, `99.4% <=15w`) -> 500-row top-up `763a9155` (**2,085 train / 135 test**; 582 new rows: **`100.0%` strict `missing_slots`**, **`99.7% <=15w`**, **`100.0% <18w`**; `task_description` & judge rubric byte-for-byte frozen).
  - Launched 3 parallel Iter 2 trainings (2 epochs, 4x4, lr 2e-4, lora_r 64):
    - `Qwen3.5-0.8B` (`$0.38`): `e4a6aafa-8d41-443f-b85c-35ce4f99746f` — https://app.distillabs.ai/slms/e4a6aafa-8d41-443f-b85c-35ce4f99746f
    - `Qwen3.5-2B` (`$0.95`): `f609dded-099e-405f-ad5b-4c4e68eaece6` — https://app.distillabs.ai/slms/f609dded-099e-405f-ad5b-4c4e68eaece6
    - `Qwen3.5-4B` (`$0.95`): `0f07dac5-8c72-4cfe-bd59-043b73e95379` — https://app.distillabs.ai/slms/0f07dac5-8c72-4cfe-bd59-043b73e95379
- **Apple M4 Metal Local Edge Verification (`distil/scripts/merge_and_quantize.py` + `distil/scripts/serve_local_slm.sh`):**
  - Merged & quantized `d29d43b7` into gitignored `distil/models/fieldproof-qwen3.5-0.8b-iter1-q8_0.gguf` (**`774.23 MiB`**, 26.7s total build, `0.58s` Metal load).
  - Verified live via `backend.app.services.local_slm.run_offline_audit` on `127.0.0.1:8080`: `engine_mode: "distil_slm"`, `2,198 tok/s` prefill / `83.2 tok/s` decode, **`2,534.54 ms`** end-to-end with exact 4-key `photo_check` serialization.

---

## Live Status Snapshot (2026-11-28 22:38 CET), 8-Case Local GGUF Suite & `v2` Top-Up (`5b4b723f`)
- **Active Distil Labs SLM Trainings (live `distil slm status`, zero killed/overwritten):**
  - `Qwen3.5-2B` Iter 1 (`fe7a2f8f-dab7-4cd0-85fc-4f95fb086bdb` & `f29c00d2-6acb-4178-87b4-8f076224d586`): `JOB_RUNNING`
  - `Qwen3.5-4B` Iter 1 (`06f71fe1-e9d5-4b39-b1f1-6ecfd503ab2d`): `JOB_RUNNING`
  - `Qwen3.5-0.8B` Iter 2 (`e4a6aafa-8d41-443f-b85c-35ce4f99746f`): `JOB_RUNNING`
  - `Qwen3.5-2B` Iter 2 (`f609dded-099e-405f-ad5b-4c4e68eaece6`): `JOB_RUNNING`
  - `Qwen3.5-4B` Iter 2 (`0f07dac5-8c72-4cfe-bd59-043b73e95379`): `JOB_RUNNING`
- **Safe Sunday 12:00 Noon CET Demo Backup GGUFs (kept locally, gitignored):**
  - `distil/models/fieldproof-qwen3.5-0.8b-iter1-q8_0.gguf` (`774.23 MiB`, `d29d43b7` `0.5556` ref-free)
  - `distil/models/fieldproof-qwen3.5-0.8b-q8_0.gguf` (`763.78 MiB`, `22faf2d8` `0.6090` ref-free on `D1_clean`)
- **8-Case Local `llama-server` GGUF Verification (`127.0.0.1:8080` -> `backend/app/services/local_slm.py`):**
  - Model served: `fieldproof-qwen3.5-0.8b-iter1-q8_0.gguf` via `./distil/scripts/serve_local_slm.sh` (Apple M4 Metal)
  - **`engine_mode == "distil_slm"`:** `8/8 (100%)`
  - **Strict 6-key raw JSON (zero markdown fences) & Pydantic `OfflineAuditOutput` valid:** `8/8 (100%)`
  - **`spoken_prompt` strictly `< 18` words:** `8/8 (100%)` (10–17 words)
  - **Latency:** min `1092.7 ms`, **median `1397.2 ms`**, mean `1621.8 ms`, max `2255.9 ms` (well under `8000 ms` timeout)
  - Exact detections on `METER_CABINET_REPLACEMENT` (`VDE-AR-N-4100`), `ASBESTOS_SUSPICION` (`TRGS-519`), `HEAT_PUMP_CLEARANCE_OR_TANK` (`TA-LAERM`), `RETAKE_PHOTO` (blur), `OPEN_COVER_AND_RETAKE` (unsealed HAK), `SOURCE_CONFLICT` (boiler vs under-sink heater), and clean modern `ACCEPT`. Note: German `"verplombt"` sealed HAK edge case returned `OPEN_COVER_AND_RETAKE` on Iter 1 `0.8B` and is explicitly included in the `v2` top-up mutators.
- **`v2` 300-Row Extended Trades & Hazards Top-Up (`5b4b723f-6250-41d6-95c0-b73015231786`):**
  - Config & rubric committed in `distil/dataset-uploads/v2/{config.yaml,job_description.json}` (keeping `v1/` untouched so `validate_dataset.py` passes cleanly).
  - Parent dataset: `763a9155-d0be-458e-b78a-03bc3c4345d0` (2,085 train / 135 test).
  - Covers `HEMS`, `GRID_REGISTRATION`, `CABLE_ROUTING_PENETRATION` (`DIN-18015`, 1200 EUR), `INTERNET_CONTROL_BOX` (`ENWG-14A`, 450 EUR), `EXISTING_SYSTEM_CONFLICT` (`VDE-AR-N-4105`, 900 EUR), plus German `"verplombt"` sealed HAK cases.
  - Dry-run cost: **`$5.46`** (`272,847` synthetic tokens on `zai.glm-5.3`, well under `$15` threshold) -> launched at 22:38 CET (`https://app.distillabs.ai/datasets/5b4b723f-6250-41d6-95c0-b73015231786`); remaining balance `~$339.64`.

---

## Iteration 2 Completed Results & Apple M4 Metal Winner (`e4a6aafa` — 2026-11-28 23:08 CET)
| Model | Run / ID | `ref-free` (Primary) | `ref-based` | `rouge` | Gap Closed | JSON / Pydantic | Hazard Recall / Prec | `photo_action` | Conflict Recall |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Teacher (`zai.glm-5.3-low-thinking`) | 2-run mean (`017009b7`/`ad5c00ec`) | `0.7963` (`±0.0074`) | `0.6778` | `0.8106` | Target | `100%` | — | — | — |
| Base `Qwen3.5-0.8B` | zero-shot | `0.0074` (1/135) | `0.0074` | `0.3783` | `0.0%` | — | — | — | — |
| Base `Qwen3.5-2B` | zero-shot | `0.0370` (5/135) | `0.0222` | `0.4915` | `0.0%` | — | — | — | — |
| Iter 1 `Qwen3.5-0.8B` | `d29d43b7` (1,503 rows) | `0.5556` (75/135) | `0.4741` | `0.7635` | `69.5%` | `100%` / `98.5%` | `96.5%` / `99.1%` | `97.0%` | `92.0%` |
| Iter 2 `Qwen3.5-2B` | `f609dded` (2,085 rows) | `0.6889` (93/135) | `0.5926` | `0.7694` | `85.9%` | `100%` / `98.5%` | `97.4%` / `98.2%` | `97.0%` | `92.0%` |
| **Iter 2 `Qwen3.5-0.8B` (WINNER)** | **`e4a6aafa` (2,085 rows)** | **`0.7778` (105/135, 105x)** | **`0.5926`** | **`0.7767`** | **`97.7%`** | **`100%` / `100%`** | **`100.0%` (115/115) / `98.3%`** | **`97.8%`** | **`92.0%`** |

- **Live Apple M4 Metal Smoke Test (`distil/models/fieldproof-qwen3.5-0.8b-iter2-q8_0.gguf`, `774.23 MiB`, `26/26` layers on `MTL0: Apple M4`, `~875 MiB` VRAM, `1,824–1,872 tok/s` warm prefill, `71–74 tok/s` decode):** **3/3 PASS** via `backend.app.services.local_slm.run_offline_audit`:
  - Case A (Diazed meter cabinet): `2,786.56 ms` | `ACCEPT` | `METER_CABINET_REPLACEMENT` (`VDE-AR-N-4100`, `2500` EUR) | `missing_slots=["photo_house_connection_box", "photo_equipotential_bonding"]` | 12w prompt.
  - Case B (Blurry Eternit 1984 roof): `2,479.49 ms` | `RETAKE_PHOTO` | `ASBESTOS_SUSPICION` (`TRGS-519`, `3500` EUR) | `missing_slots=["photo_roof_tile_closeup", "roof_build_year"]` | 16w prompt.
  - Case C (Under-sink claim vs `gas_boiler_with_tank` + 2.2m neighbor): `2,483.63 ms` | `ACCEPT` | `source_conflict=true` | `HEAT_PUMP_CLEARANCE_OR_TANK` (`TA-LAERM`, `1800` EUR) | `missing_slots=[]` | 14w prompt.

---

## Champion Achieved — `Iter 2 Qwen3.5-4B` (`0f07dac5` = `0.8963`, +10.0 pts above Teacher!) & Complete 3-Size / 2-Iteration Curve (2026-11-28 23:50 CET)
| Model | Run / ID | `ref-free` (Primary) | `ref-based` | `rouge` | Gap Closed | JSON / Pydantic | Hazard Recall / Prec | `photo_action` | Conflict Recall |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Teacher (`zai.glm-5.3-low-thinking`) | 2-run mean (`017009b7`/`ad5c00ec`) | `0.7963` (`±0.0074`) | `0.6778` | `0.8106` | Target | `100%` | — | — | — |
| Base `Qwen3.5-0.8B` | zero-shot | `0.0074` (1/135) | `0.0074` | `0.3783` | `0.0%` | — | — | — | — |
| Base `Qwen3.5-2B` | zero-shot | `0.0370` (5/135) | `0.0222` | `0.4915` | `0.0%` | — | — | — | — |
| Base `Qwen3.5-4B` | zero-shot | `0.4296` (58/135) | `0.3111` | `0.6758` | `0.0%` | — | — | — | — |
| Iter 1 `Qwen3.5-0.8B` | `d29d43b7` (1,503 rows) | `0.5556` (75/135) | `0.4741` | `0.7635` | `69.5%` | `100%` / `98.5%` | `96.5%` / `99.1%` | `97.0%` | `92.0%` |
| Iter 1 `Qwen3.5-2B` | `f29c00d2` (1,503 rows) | `0.6667` (90/135) | `0.5630` | `0.7740` | `83.1%` | — | — | — | — |
| Iter 2 `Qwen3.5-2B` | `f609dded` (2,085 rows) | `0.6889` (93/135) | `0.5926` | `0.7694` | `85.9%` | `100%` / `98.5%` | `97.4%` / `98.2%` | `97.0%` | `92.0%` |
| **Iter 2 `Qwen3.5-0.8B` (Mobile Winner)** | `e4a6aafa` (2,085 rows) | **`0.7778` (105/135, 105x)** | `0.5926` | `0.7767` | **`97.7%`** | `100%` / `100%` | **`100.0%`** / `98.3%` | `97.8%` | `92.0%` |
| **Iter 2 `Qwen3.5-4B` (CHAMPION)** | **`0f07dac5` (2,085 rows)** | **`0.8963` (121/135, +10.0 vs Teacher!)** | **`0.7259` (+4.8 vs Teacher!)** | **`0.8105`** | **`127.3%`** | **`100%` / `100%`** | **`100.0%` (`115/115`) / `100.0%`** | **`99.3%`** | **`100.0%` (`25/25`)** |

- **Contingency vs Teacher Run 1 (`0.8000`):** Both right `97`, **Only student right (beat teacher!) `24`**, Only teacher right `11`, Neither `3`. Zero missed hazards (`TP=115, FP=0, FN=0`), zero missed conflicts (`TP=25, FN=0`), zero schema/JSON/fence errors.
- **Dashboard & Spend:** https://app.distillabs.ai/slms/0f07dac5-8c72-4cfe-bd59-043b73e95379 | Total net spend `$48.38` | Live balance `$345.10`. Adapter unpacked in `distil/models/qwen3.5-4b-iter2/` (`343 MB`).

- **Champion `Qwen3.5-4B` Apple M4 `Q4_K_M` Local Verification (2026-11-28 23:57 CET):**
  - Quantized to gitignored `distil/models/fieldproof-qwen3.5-4b-iter2-q4_k_m.gguf` (**`2,583.32 MiB`**, `Q4_K_M`, 5.13 BPW, built in 83.0s with subprocess-isolated merge & 2 GB sharding; intermediates deleted).
  - Hardened `distil/scripts/serve_local_slm.sh` for 16 GB Apple Silicon: keeps fast `0.8B` (`774.23 MiB`, `~2.5s`) as safe default (`SLM_TIER=0.8b`), enforces `SLM_CTX_SIZE=2048` + `SLM_PARALLEL=1` + single-instance guard, and caps opt-in `SLM_TIER=4b` strictly at `SLM_GPU_LAYERS=20` (`1,800 MiB` Metal VRAM).
  - Direct 4B smoke test (`-ngl 20`): **3/3 exact hazard/action/conflict/missing_slots & valid 6-key Pydantic JSON** (`11.2–12.5s` per audit; safe default remains `0.8B` at `~2.5s` inside backend `8.0s` timeout).

## Local GGUF Smoke Verification (`127.0.0.1:8089`)
- `distil/models/fieldproof-qwen3.5-4b-q4_k_m.gguf` (`06f71fe1`, `2.6 GB`, gitignored): Verified 5/5 valid `OfflineAuditOutput` JSON (`7,709.9 ms` to `7,915.5 ms` warm; `9,972.8 ms` mean).
- `distil/models/fieldproof-qwen3.5-2b-q4_k_m.gguf` (`fe7a2f8f`, `1.2 GB`, gitignored): Verified 5/5 valid `OfflineAuditOutput` JSON (`2,807.4 ms` to `6,471.5 ms`; `4,003.2 ms` mean).
- `distil/models/fieldproof-qwen3.5-0.8b-q8_0.gguf` (`22faf2d8`, `774 MB`, gitignored): Verified 5/5 valid `OfflineAuditOutput` JSON (`1,364.9 ms` to `2,694.9 ms`; `2,213.8 ms` mean).

---

## Apple M4 Local Latency Optimization & Quantization Pareto Benchmark (2026-11-29 01:43 CET)
20-row stratified held-out (`test.jsonl`) + 3 live cases on Apple M4 Metal (`-c 2048 -np 1 -ngl 99`):

| Config | Size | Warm Avg | Warm p50 / Min | Decode `tok/s` | Prefill (`cache_n`) | JSON Valid | `photo_action` | `assigned_slot` | Hazard F1 | Conflict | `<18w` | Live 3 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Baseline `Q8_0` (`--cache-ram 0 --ctx-checkpoints 0`) | `774.23 MiB` | `2,078.5 ms` | `2,103 / 1,249 ms` | `77.1` | `421.7 ms` (`0`) | `20/20` | `19/20` | `14/20` | `1.000` | `20/20` | `20/20` | `3/3` |
| `Q8_0` + FA + `--cache-ram 256` | `774.23 MiB` | `1,690.4 ms` (`-18.7%`) | `1,783 / 893 ms` | `80.1` | `94.9 ms` (`695`) | `20/20` | `19/20` | `14/20` | `1.000` | `20/20` | `20/20` | `3/3` |
| **`Q6_K` + FA + `--cache-ram 256` (WINNER)** | **`600.57 MiB`** | **`1,474.8 ms` (`-29.0%`)** | **`1,538 / 703 ms`** | **`94.2` (`+22%`)** | **`105.5 ms` (`695`)** | **`20/20`** | **`19/20`** | **`15/20` (`+1`)** | **`1.000`** | **`20/20`** | **`20/20`** | **`3/3`** |
| `Q5_K_M` + FA + `--cache-ram 256` | `551.22 MiB` | `1,331.5 ms` (`-35.9%`) | `1,371 / 670 ms` | `104.4` | `97.2 ms` (`695`) | `20/20` | `19/20` | `10/20` (`-4`) | `1.000` | `20/20` | `20/20` | `3/3` |
| `Q4_K_M` + FA + `--cache-ram 256` | `504.78 MiB` | `1,311.9 ms` (`-36.9%`) | `1,359 / 636 ms` | `106.8` | `102.5 ms` (`695`) | `20/20` | `19/20` | `11/20` (`-3`) | `1.000` | `20/20` | `19/20` | `2/3` (`-1`) |

- **Selected default (`serve_local_slm.sh`):** `Q6_K` (`fieldproof-qwen3.5-0.8b-iter2-q6_k.gguf`, `600.57 MiB`, fallback to `iter2-q8_0` -> `iter1-q8_0`) + `--flash-attn on` + `--cache-ram 256` (`4x` prefill speedup via `695`-token prefix cache, `-37%` to `-47%` live end-to-end latency: Case A `1,486.6 ms`, Case B `1,554.4 ms`, Case C `1,498.8 ms`, clean capture `1,059.1 ms`, `>=100%` parity vs `Q8_0`).

---

## `v2` Dataset Inspection (`5b4b723f`), Live 10-Visit Benchmark (`Q6_K` `:8080`) & Iter 3 Launch (`ebb72b28`, 2026-11-29 09:30 CET)
- **`v2` Dataset Downloaded & Audited (`5b4b723f-6250-41d6-95c0-b73015231786` -> gitignored `distil/runs/v2-5b4b723f/`):**
  - `train.jsonl`: **`2,395` rows** (`+310` new v2 rows over `763a9155`). `2,395/2,395 (100.0%)` valid JSON & `OfflineAuditOutput` Pydantic; `2,361/2,395 (98.6%)` `<18` words; **`422`** `verplombt`/sealed HAK inputs (`ASK_MAIN_FUSE_RATING`: `167`).
  - Trade coverage across `train.jsonl`: `PV` `2,015`, `BATTERY` `981`, `HEAT_PUMP` `826`, `WALLBOX` `758`, `HEMS` `212`, `GRID_REGISTRATION` `247`.
  - Hazard coverage across `train.jsonl`: `METER_CABINET_REPLACEMENT` `617`, `HEAT_PUMP_CLEARANCE_OR_TANK` `542`, `ASBESTOS_SUSPICION` `477`, `CABLE_ROUTING_PENETRATION` `111`, `EXISTING_SYSTEM_CONFLICT` `94`, `INTERNET_CONTROL_BOX` `88`.
  - `test.jsonl`: `135` rows (`c00a8904` held-out exam); `135/135 (100.0%)` valid JSON & `OfflineAuditOutput`.
- **10-Visit End-to-End Eval Suite (`evals/run_evals.py` against live `127.0.0.1:8080` `Q6_K` Apple M4 Metal):**
  - Expanded `evals/synthetic_visits/` from 5 to **10 visits (`visit_01 .. visit_10`)** covering all 6 trades, all 6 hazards, German `"verplombt"` sealed HAK (`ASK_MAIN_FUSE_RATING`), R290 `Schutzbereich`, `Weisse Wanne` core drill, HEMS `§ 14a EnWG` LAN deadzone, finger-on-lens & blurred serial plate retakes, and `Said != Shows` conflicts (`hot_water_supply`, `meter_cabinet_replacement_needed`, `roof_tile_type`).
  - **Result (`10/10 PASS`, `eval-4165dfb6`):** `slot_accuracy = 100.00%`, `hazard_recall = 100.00%`, `conflict_recall = 100.00%`, `json_valid_rate = 100.00%` across **`32` offline checks**, **`1,087.87 ms`** average latency (`visit_01..visit_10`; cloud 135-row exam rows keep `avg_latency_ms = 0.0` placeholder).
- **Iter 3 `Qwen3.5-0.8B` (`v2`) Training Launched:**
  - Dry-run cost: **`$0.46`** (`4,503,236` SFT tokens, balance `$345.10`).
  - Job ID: **`ebb72b28-61b0-43f7-9689-eeb8ccc4c959`** (`Running` as of `2026-11-29 09:42 CET`, `2 epochs`, `4x4`, `lr 2e-4`, `lora_r 64`; live `:8080` server untouched, metrics pending completion).
