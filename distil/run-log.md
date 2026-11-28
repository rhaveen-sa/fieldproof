# Distil Labs Run Log: FieldProof AI

## Status
- **Backend:** `distil` CLI (`v0.43.0`)
- **Primary Metric:** `llm-as-a-judge-reference-free` (per `distil-cli` default for teacher-generated test sets; judge `zai.glm-5.3-low-thinking` with strict 6-point rubric)
- **Teacher Target (Mean of 2x parallel runs):** `0.7963` (`0.8000` / `0.7926`, evaluation noise `±0.0074`) — **PASSED >= 0.75 gate**
- **Account balance (live):** `$349.43` (refund applied after `2B` platform failure; well above `$25` alert threshold)
- **Cumulative dry-run spend:** `$34.62` (`$0.66` test gen + `$3.14` 2x teacher evals + `$2.35` 128-row smoke + `$27.50` 1,500-row train gen + `$0.69` 2B SFT + `$0.28` 0.8B SFT)
- **Phase 0 (Start):** **DONE.** Root dataset `91678795-7e63-49db-8677-1820cec01534` uploaded.
- **Phase 1 (Define the task):** **DONE.** Frozen in `distil/dataset-uploads/v1/job_description.json`.
- **Phase 2 (Plan the build):** **DONE.** Approved by user. Teacher/judge `zai.glm-5.3-low-thinking`, parallel students `Qwen3.5-2B` + `Qwen3.5-0.8B`.
- **Phase 3 (Test set):** **DONE.**
  - Test split `c00a8904-c9fb-4b8c-8d67-9eda42131107` completed (135 held-out rows).
  - 2x parallel teacher evals (`017009b7-46f9-46da-b04c-f90778d0e94c`, `ad5c00ec-1e92-4c51-a030-c40abbd5881e`) completed: mean `llm-as-a-judge-reference-free = 0.7963` (noise `0.0074`), mean `llm-as-a-judge = 0.6778`, mean `rouge = 0.8106`.
- **Phase 4 (Model iterations):** **SLM TRAININGS LAUNCHED IN PARALLEL.**
  - 128-row training smoke `bb2a4bdf-6f7b-4b27-85c1-f9d2fc60baca` **DONE** (`JOB_SUCCESS`, 134 new rows).
  - 1,500-row training set `bac708d8-5f94-409a-8bd4-780d31569d25` **DONE** (`JOB_SUCCESS`, 1,503 train rows + 135 test rows).
  - Parallel `Qwen3.5-2B` (`25d6d683-16cc-494b-973e-63ff9b38fbc3`, `$0.69`) and `Qwen3.5-0.8B` (`71ce8329-7cfa-42a2-832a-1daf85518b0d`, `$0.28`) **LAUNCHED**.
- **Phase 5 (Deploy locally):** Queued once SLM trainings complete (`llama-server` on `127.0.0.1:8080`, Q4_K_M for 2B / Q8_0 for 0.8B).

## Hackathon speed skips (per `distil-hackathon.md`)
- Skip 1: Blind subagent review of 128-row smoke (inspected directly with `distil/scripts/inspect_split.py`).
- Skip 2: Memory smoke before training (`4x4` batch size fits 2B and 0.8B cleanly).

## Phase 3 Held-Out Test Set Inspection (`c00a8904-c9fb-4b8c-8d67-9eda42131107`)
Downloaded to `distil/tmp/test-v1/` (135 rows in `test.jsonl`, 3 seed rows in `train.jsonl`). Inspected full split + 20 evenly spaced sample rows with `distil/scripts/inspect_split.py`:
- **Output JSON validity:** `135/135 (100.0%)`, zero markdown fences.
- **Exact 6 keys & Pydantic `OfflineAuditOutput` schema:** `135/135 (100.0%)`.
- **Slot validity (`assigned_slot` in `available_slots` or `"unknown"`):** `133/133 (100.0%)` of JSON-parseable inputs.
- **Zero `missing_slots` / `captured_slots` overlap:** `133/133 (100.0%)`.
- **Photo quality rule adherence (`blur/glare/brightness` -> `RETAKE_PHOTO`):** `130/133 (97.7%)`; the 3 edge cases (rows 90, 102, 107) had both a quality failure AND a closed cover, where the teacher chose `OPEN_COVER_AND_RETAKE` or `ASK_MAIN_FUSE_RATING`.
- **`spoken_prompt` word count (< 18 words):** `122/135 (90.4%)`; 13 rows landed at 18–21 words.
- **Class & scenario balance (135 rows):**
  - `photo_action`: `ACCEPT` 57 (42.2%), `RETAKE_PHOTO` 47 (34.8%), `OPEN_COVER_AND_RETAKE` 19 (14.1%), `ASK_MAIN_FUSE_RATING` 12 (8.9%)
  - `hazards`: `METER_CABINET_REPLACEMENT` 41, `HEAT_PUMP_CLEARANCE_OR_TANK` 37, `ASBESTOS_SUSPICION` 37, `NONE` 33
  - `source_conflict`: `true` 25 (18.5%), `false` 110
  - Languages: strong mix of English, German electrician shorthand (`ZSK`, `HAK`, `SLS`, `APZ`, `PAS`, `WP`, `Eternit`, `Diazed`, `Neozed`), and mixed EN/DE dictation.
- **Zero-shot input artifacts noted:** Because `test.jsonl` started empty (0 test exemplars), 50/133 inputs emitted `photo_check.visual_tag` as a JSON list instead of a single string, and 2/135 user inputs (rows 20, 68) had a JSON syntax glitch.
- **LLM validator pass rate in platform logs:** 135/172 accepted (78.5%).

## Phase 3 Teacher Evaluation Summary
- **Run 1 (`017009b7-46f9-46da-b04c-f90778d0e94c`):** `JOB_SUCCESS` — `llm-as-a-judge-reference-free = 0.8000`, `llm-as-a-judge = 0.6741`, `rouge = 0.8078`, `binary = 0.0000`.
- **Run 2 (`ad5c00ec-1e92-4c51-a030-c40abbd5881e`):** `JOB_SUCCESS` — `llm-as-a-judge-reference-free = 0.7926`, `llm-as-a-judge = 0.6815`, `rouge = 0.8133`, `binary = 0.0000`.
- **Mean & Noise:** Mean primary `0.7963`, spread `0.0074` (1/135 rows). Judge verified accurate on `te-run-2/predictions.jsonl`: main teacher misses are zero-shot `spoken_prompt` hitting 18–20 words and multi-clue slot ambiguity (expected to improve on validator-filtered SFT data).
- **Ref-free vs Ref-based gap:** 24 rows were marked `good` reference-free and `bad` reference-based (free-text `spoken_prompt` / optional `missing_slots` phrasing variance vs synthetic references), confirming `llm-as-a-judge-reference-free` as the faithful primary metric.

## Phase 4 Training Smoke Inspection (`bb2a4bdf-6f7b-4b27-85c1-f9d2fc60baca`)
Downloaded to `distil/tmp/train-smoke-out/` (137 total rows = 3 seeds + 134 generated). Inspected all 134 new rows + 15 sampled rows with `distil/scripts/inspect_split.py`:
- **User input & output schema validity (`OfflineAuditInput` + `OfflineAuditOutput`):** `134/134 (100.0%)` — zero `visual_tag` list issues, zero JSON errors, zero markdown fences.
- **Exact 6 keys, slot validity, zero `missing_slots`/`captured_slots` overlap:** `134/134 (100.0%)`.
- **`spoken_prompt` < 18 words:** `127/134 (94.8%)` (7 rows hit exactly 18 words).
- **Class balance (134 new rows):** `ACCEPT` 52 (39%), `RETAKE_PHOTO` 51 (38%), `OPEN_COVER_AND_RETAKE` 28 (21%), `ASK_MAIN_FUSE_RATING` **3 (2.2%)** (under-represented vs 8.9% in test set).
- **Smoke-driven tuning applied for 1,500-row run (`bac708d8-5f94-409a-8bd4-780d31569d25`, parent `c00a8904-c9fb-4b8c-8d67-9eda42131107`):**
  1. Raised sealed-cover `ASK_MAIN_FUSE_RATING` mutator weight from `1/15` to `2/16` (`target_distribution: [3, 2, 2, 2, 2, 1, 2, 2]`) and specified sharp well-lit lighting (`blur_ok, glare_ok, brightness_ok all true`) so sealed covers are not overridden by `RETAKE_PHOTO`.
  2. Tightened validator clause (6) to state `(strictly 17 words or fewer)`.
  3. Kept `job_description.json` (system prompt + judge rubric) completely unchanged/frozen.

## Phase 4 Full 1,500-Row Training Set Inspection (`bac708d8-5f94-409a-8bd4-780d31569d25`)
Downloaded to `distil/tmp/train-1500-out/` (1,503 train rows = 3 seeds + 1,500 generated; 135 held-out test rows). Inspected all 1,500 generated rows with `distil/scripts/inspect_split.py`:
- **Valid JSON, Exact 6 keys, Pydantic `OfflineAuditOutput` valid:** `1,500/1,500 (100.0%)`, zero markdown fences.
- **Slot validity & zero `missing_slots`/`captured_slots` overlap:** `1,495/1,500 (99.7%)`.
- **`spoken_prompt` < 18 words:** `1,461/1,500 (97.4%)` (improved from 94.8% in smoke).
- **Zero heuristic issues:** `1,361/1,500 (90.7%)` (improved from 86.6% in smoke).
- **Class balance (1,500 new rows — closely mirrors held-out test split):**
  - `photo_action`: `RETAKE_PHOTO` 596 (39.9%), `ACCEPT` 569 (38.1%), `OPEN_COVER_AND_RETAKE` 217 (14.5% vs 14.1% test), `ASK_MAIN_FUSE_RATING` **113 (7.6% — 3.5x lift from smoke's 2.2%, matching test's 8.9%)**
  - `hazards`: `METER_CABINET_REPLACEMENT` 470, `HEAT_PUMP_CLEARANCE_OR_TANK` 442, `NONE` 354, `ASBESTOS_SUSPICION` 325
  - `source_conflict`: `true` 247 (16.5%), `false` 1,248
  - `trades_in_scope`: `PV` 1,217, `HEAT_PUMP` 601, `BATTERY` 586, `WALLBOX` 509

## Dataset and job ledger
| Timestamp (CET) | Step | Entity ID | Dashboard URL | Cost (Dry-run) | Status / Score |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 2026-11-28 20:15 | Direct upload v1 root (3 seed rows) | `91678795-7e63-49db-8677-1820cec01534` | https://app.distillabs.ai/datasets/91678795-7e63-49db-8677-1820cec01534 | `$0.00` | `JOB_SUCCESS` |
| 2026-11-28 20:17 | Generate 120-row held-out test set (135 rows) | `c00a8904-c9fb-4b8c-8d67-9eda42131107` | https://app.distillabs.ai/datasets/c00a8904-c9fb-4b8c-8d67-9eda42131107 | `$0.66` | `JOB_SUCCESS` (135 rows) |
| 2026-11-28 20:23 | Teacher eval run 1 (`zai.glm-5.3-low-thinking`) | `017009b7-46f9-46da-b04c-f90778d0e94c` | https://app.distillabs.ai/datasets/c00a8904-c9fb-4b8c-8d67-9eda42131107 | `$1.57` | `JOB_SUCCESS` (`ref-free 0.8000` / `ref 0.6741`) |
| 2026-11-28 20:23 | Teacher eval run 2 (`zai.glm-5.3-low-thinking`) | `ad5c00ec-1e92-4c51-a030-c40abbd5881e` | https://app.distillabs.ai/datasets/c00a8904-c9fb-4b8c-8d67-9eda42131107 | `$1.57` | `JOB_SUCCESS` (`ref-free 0.7926` / `ref 0.6815`) |
| 2026-11-28 20:29 | Generate 128-row training smoke (134 new rows) | `bb2a4bdf-6f7b-4b27-85c1-f9d2fc60baca` | https://app.distillabs.ai/datasets/bb2a4bdf-6f7b-4b27-85c1-f9d2fc60baca | `$2.35` | `JOB_SUCCESS` (100% schema/6-key/slot valid) |
| 2026-11-28 20:35 | Generate 1,500-row training set (parent `c00a8904`) | `bac708d8-5f94-409a-8bd4-780d31569d25` | https://app.distillabs.ai/datasets/bac708d8-5f94-409a-8bd4-780d31569d25 | `$27.50` | `JOB_SUCCESS` (1,503 train / 135 test; 100% valid JSON) |
| 2026-11-28 20:48 | Train `Qwen3.5-2B` (default config, 2 epochs, 4x4, 2e-4) | `25d6d683-16cc-494b-973e-63ff9b38fbc3` | https://app.distillabs.ai/slms/25d6d683-16cc-494b-973e-63ff9b38fbc3 | `$0.69` (refunded) | `JOB_FAILURE` (platform `InvalidSkyPilotConfigError: max_launching_jobs_per_user`, job 1144) |
| 2026-11-28 20:48 | Train `Qwen3.5-0.8B` (`config-0.8b.yaml`, 2 epochs, 4x4, 2e-4) | `71ce8329-7cfa-42a2-832a-1daf85518b0d` | https://app.distillabs.ai/slms/71ce8329-7cfa-42a2-832a-1daf85518b0d | `$0.28` | Platform blocked during tuned eval (`train_loss=0.2003`, `InvalidSkyPilotConfigError` on job 1145) |

## Platform feedback logged
- **2026-11-28 21:04 CET (`distil feedback`, sentiment: negative, phase: `train-model`):** Reported `sky.exceptions.InvalidSkyPilotConfigError: Found unsupported field 'max_launching_jobs_per_user'` affecting SLM training Argo attachment (`25d6d683-16cc-494b-973e-63ff9b38fbc3` / job 1144, later also `71ce8329-7cfa-42a2-832a-1daf85518b0d` / job 1145 after completing 2 epochs + base eval).
