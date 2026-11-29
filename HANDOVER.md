# FieldProof AI: Handover and Shared Cowork Log

**Product:** **FieldProof AI** (*Offline Site-Visit Audit Agent*)  
**Last updated:** 2026-11-29 10:25 CET  
**Hard deadline:** Sunday, Nov 29, 2026 at 12:00 CET  
**Primary track:** Reonic: Site Visit Copilot (EUR 2,500 + EUR 10,000 Finals)  
**Repository:** `https://github.com/rhaveen-sa/fieldproof-ai`  
**Live GitHub Pages (PWA):** `https://rhaveen-sa.github.io/fieldproof-ai/` (`sw.js`, `manifest.webmanifest`, `/design-preview`, `/worker`, `/planner`, `/verify/:token`, `/stage`, `/pitch`)  
**Live Web Pitch Deck (`/pitch`):** `https://rhaveen-sa.github.io/fieldproof-ai/pitch.html` (press `F` fullscreen, `N` notes, `G` grid, `Cmd+P` PDF; local [docs/pitch.html](docs/pitch.html) and `/pitch` route)  
**Architecture & Decisions:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)  
**5-Judge Panel Evaluation:** [docs/JUDGE_PANEL_EVALUATION.md](docs/JUDGE_PANEL_EVALUATION.md) (`94.4/100` Round 2 mean)  
**Design Suggestions for Simon:** [docs/DESIGN_SUGGESTIONS_FOR_SIMON.md](docs/DESIGN_SUGGESTIONS_FOR_SIMON.md)  
**Live Partner API Proof:** [docs/PARTNER_PROOF.md](docs/PARTNER_PROOF.md)  
**Collaborators:** `@rhaveen-sa` (Engineering & Orchestration), `@simonlampertcreativellc` (Design System & UI)

---

## Morning Release Integration (`feat/morning-all-in-one`, 2026-11-29 10:25 CET)

This unified PR merges all final sprint tracks for review by `@rhaveen-sa` and `@simonlampertcreativellc`:
1. **Architecture & Design Suggestions (`docs/architecture-decisions-roadmap`, `9ae0756`):** Added [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/DESIGN_SUGGESTIONS_FOR_SIMON.md](docs/DESIGN_SUGGESTIONS_FOR_SIMON.md). Updated [docs/STACK.md](docs/STACK.md) and [docs/PLAN.md](docs/PLAN.md) to match shipped code.
2. **Tavily Rules, Prompts & 10-Visit Evals (`feat/tavily-evals-prompts-distil`, `d3a71e9`):** Enriched `tavily_rules.py` across 6 German 2025/2026 rules. Updated `gemini_pipeline.py` and `PROMPT.md` (`v2.0`). Expanded `evals/synthetic_visits/` to `visit_01..10.json` (`10/10` pass across `32` offline checks, `1,252 ms` avg live `Q6_K`).
3. **Live Partner Proof, Reonic Cache & Plain-Language UI (`PR #40`, `PR #41`, `PR #42`, `PR #44`):** Fixed live Gradium `/speech/tts` and WAV chunking ([docs/PARTNER_PROOF.md](docs/PARTNER_PROOF.md)). Added memory and disk cache for live Gemini Reonic visits (`backend/tests/test_reonic_cache.py`). Rewrote hazard titles, photo checks and deck copy in plain language (`2eae02c`).
4. **Standalone PWA & 3-Device QA (`feat/standalone-pwa-android-ios`, `3ad59f3` + `PR #37`):** Exported `1.0M` `frontend/public/demo-pack/` (78-item `schema.json`, `reonic-1..3.json`, 23 web JPEGs, `44` Workbox precache entries). Added `?api=` runtime override, `platformAdapter.ts`, `44 px` touch targets and `51/51` Playwright checks across iPhone 15 WebKit, Pixel 7 Android and Desktop Chromium.
5. **Runbook Warm-Up, 5-Judge Panel & Demo Videos (`PR #38`, `PR #39`, `48dc865`):** Added pre-stage cache warm-up in [docs/DEMO_RUNBOOK.md](docs/DEMO_RUNBOOK.md). Raised 5-judge panel score from `78.0/100` to `94.4/100` in [docs/JUDGE_PANEL_EVALUATION.md](docs/JUDGE_PANEL_EVALUATION.md). Updated [docs/PITCH_AND_SUBMISSION.md](docs/PITCH_AND_SUBMISSION.md), [docs/pitch.html](docs/pitch.html), `/pitch` and [docs/FieldProof_AI_Pitch_Deck.pptx](docs/FieldProof_AI_Pitch_Deck.pptx). Verified `5` demo MP4 clips in `/Users/rhaveen/Antigravity/demo-videos/`.

**Verified suite totals on `feat/morning-all-in-one`:**
- `ruff check`, `validate_dataset.py` and `verify_reonic_pack.py`: PASS (`78` items, `18` image slots, `48` photos, `3` transcripts).
- `pytest -v`: `60/60` PASS.
- `evals/run_evals.py`: `10/10` synthetic visits PASS (`32` checks, `100.00%` slot/hazard/conflict/JSON, `1,252 ms` avg live `Q6_K`).
- `frontend`: `npm run typecheck`, `npm run build` (`44` Workbox entries) and `npm run test:mobile` (`51/51` PASS across iPhone 15 WebKit, Pixel 7 Android and Desktop Chromium).
- Designer lane: `git diff origin/main -- frontend/src/design-system frontend/src/routes/DesignPreview.tsx` is empty.

**Operational reminders before stage:**
1. Pre-warm `reonic/1` after restarting `uvicorn` (`curl -s -m 280 -X POST "127.0.0.1:8000/api/visits/reonic/1?max_photos=6" > /dev/null`) per [docs/DEMO_RUNBOOK.md](docs/DEMO_RUNBOOK.md).
2. Run the Aikido scan in the Aikido dashboard per [docs/AIKIDO_SCAN.md](docs/AIKIDO_SCAN.md).
3. Final design sign-off belongs to `@simonlampertcreativellc` via [docs/DESIGN_SUGGESTIONS_FOR_SIMON.md](docs/DESIGN_SUGGESTIONS_FOR_SIMON.md).

## Completed on `main`

- **PR `#2` (`feat/distil-slm-pipeline`, merged `e1118e8`):** Distil Labs post-training run log, split inspection scripts and `D1_clean` `Qwen3.5-0.8B` (`0.6090`) baseline.
- **PR `#3` (`feat/backend-core`, merged `18ee501`):** 4-stage online reconciliation pipeline (`google-genai >= 3.5.0` Interactions API, `gemini-4-neon` + deterministic EN/DE fallback), 18-route FastAPI app, `VisitStore` + Customer Check Link, tests & ClickHouse eval harness.
- **PR `#4` (`feat/design-sandbox-and-ci`, merged `630fb6b`):** Neutral Vite + React + TS + Tailwind design system (`frontend/src/design-system/` + `/design-preview` + `frontend/README.md` + Issue `#1`), 4 GitHub Actions workflows (`ci.yml`, `pages.yml`, `pr-review.yml`, `auto-merge.yml`) and unpacked official Reonic data pack (`data/reonic-challenge/`: 54 files, 40 MB, 48 photos, 3 transcripts).
- **PR `#5` (`feat/frontend-features`, merged `a39369e`):** Full Phase B views (`/worker`, `/planner`, `/verify/:token`, `/stage`) with 0 edits to `src/design-system/`.
- **PR `#6` (`feat/reonic-real-pack-adapter`, merged `49ed769`):** Native real Reonic schema (`parts[].text`, 18 expanded multi-part `Image` slots, `conditionalAction`, `h360Installation`), `transcript-1..3.json` loader, `/api/visits/reonic/{1..3}` and idempotent ClickHouse Distil Labs benchmarks (`25/25` pytest passing).
- **PR `#7` (`feat/pwa-capacitor-reonic-ui`, merged `b4c1ff4`):** True Offline PWA (`vite-plugin-pwa`, live `sw.js` + `manifest.webmanifest` verified `HTTP/2 200`), IndexedDB basement capture queue (`offlineQueue.ts`), Capacitor iOS/Android shell (`ai.fieldproof.app`) and Real Reonic `#1/#2/#3` switcher in `PlannerView.tsx` (0 edits to `src/design-system/`).
- **PR `#8` (`feat/local-slm-metal-and-payload-fix`, merged `05ac40c`):**
  - `backend/app/services/local_slm.py`: Added `_serialize_slm_payload()` emitting Distil Labs' exact 4-key `photo_check` shape (`blur_ok`, `glare_ok`, `brightness_ok`, `visual_tag`), preventing `is_sealed: false` drift on live local GGUF inference and raised `httpx.AsyncClient(timeout=8.0)` for Apple M4 Metal cold starts and 2B/4B GGUF models.
  - `distil/scripts/merge_and_quantize.py` & `distil/scripts/serve_local_slm.sh`: Reusable Apple M4 Metal merge/f16/`Q8_0` (`774.23 MiB`, 26.7s) + `llama-server` deployment scripts verified live (`engine_mode: "distil_slm"`, `2,198 tok/s` prefill / `83.2 tok/s` decode, `2,534 ms` end-to-end).
  - `distil/run-log.md`: Merged full Iter 1 (`d29d43b7` `0.5556` / 96.5% hazard recall / 99.1% precision / 100% JSON valid) error analysis + Iter 2 500-row strict top-up (`763a9155`, 2,085 train rows) + 3 parallel Iter 2 trainings (`Qwen3.5-0.8B` `e4a6aafa`, `Qwen3.5-2B` `f609dded`, `Qwen3.5-4B` `0f07dac5`).
- **PR `#9` (`feat/reonic-trades-and-hazards`, merged `96df01e`):** Added `HEMS` and `GRID_REGISTRATION` trades to `TradeType`, plus `CABLE_ROUTING_PENETRATION` (`DIN-18015`), `INTERNET_CONTROL_BOX` (`ENWG-14A`) and `EXISTING_SYSTEM_CONFLICT` (`VDE-AR-N-4105`) detectors and Tavily citations across `local_slm.py`, `gemini_pipeline.py`, `checklist_engine.py` and `tavily_rules.py` (27/27 `pytest` passed, `evals/run_evals.py` 100% PASS).
- **PR `#11` (`feat/distil-v2-and-gguf`, merged `4e61380`):**
  - Verified local Apple M4 Metal `llama-server` (`127.0.0.1:8080`) serving safe `v1` backup GGUF (`distil/models/fieldproof-qwen3.5-0.8b-iter1-q8_0.gguf`, gitignored) against `backend/app/services/local_slm.py`: **8/8 `distil_slm`**, **8/8 strict 6-key raw JSON**, **8/8 `<18w` spoken prompts**, median latency **`1397.2 ms`** (mean `1621.8 ms`, max `2255.9 ms`).
  - Prepared `distil/dataset-uploads/v2/` (`config.yaml`, `job_description.json`) and launched `$5.46` 300-row `v2` top-up (`5b4b723f-6250-41d6-95c0-b73015231786`, parent `763a9155`) covering `HEMS`, `GRID_REGISTRATION`, `CABLE_ROUTING_PENETRATION` (`DIN-18015`), `INTERNET_CONTROL_BOX` (`ENWG-14A`) and `EXISTING_SYSTEM_CONFLICT` (`VDE-AR-N-4105`). Remaining Distil Labs balance `~$339.64`.

- **PR `#13` (`feat/iter2-winner-benchmarks-and-m4-scripts`):**
  - **Iter 2 WINNER `Qwen3.5-0.8B` (`e4a6aafa`, 2,085 rows):** Hit **`0.7778`** (`105/135`, **97.7% of teacher gap closed**, **105x** over base `0.0074`, beating `Qwen3.5-2B f609dded` `0.6889` by `+8.9 pts`), **100.0% hazard recall (`115/115`)**, **100.0% Pydantic & 6-key JSON valid**, quantized to `distil/models/fieldproof-qwen3.5-0.8b-iter2-q8_0.gguf` (`774.23 MiB`), verified **3/3 PASS live on Apple M4 Metal** (`2.48-2.79s`, `engine_mode="distil_slm"`).
  - Updated `evals/run_evals.py` (`record_distil_benchmarks()` persisting all 6 real Base/Iter1/Iter2/Teacher models idempotently to ClickHouse), `distil/scripts/serve_local_slm.sh` & `merge_and_quantize.py` (defaulting to `iter2` with `iter1` fallback), `distil/run-log.md` and `backend/tests/test_fieldproof.py` (28/28 tests passing).
- **PR `#14` (`feat/onsite-consultant-reonic-hq-gate`):**
  - Refocused `/` landing cleanly onto the **On-Site Consultant Checklist Copilot (`/worker`)** while preserving `/worker`, `/planner`, `/verify/:token`, `/stage` and `/design-preview` (0 edits to `frontend/src/design-system/` or `DesignPreview.tsx`).
  - Added shared `ReonicHqExportBar.tsx` 3-step consultant workflow (`1. On-Site Capture & Exit Gate -> 2. Checklist Review & Send to Reonic HQ -> 3. Optional Follow-up Link`), Pre-Departure Gate blocker readout (`X missing · Y conflicts · Z signatures`), locked **"Send Complete Report to Reonic HQ"** button with Reonic-formatted JSON export (`reonic-h360-site-visit-report-v1`) and optional post-visit `/verify/:token` framing across `WorkerView`, `PlannerView` and `VerifyView`.
- **Live `gemini-4-neon` 5/5 100% Pipeline Fixes & Champion `Qwen3.5-4B` (`0.8963`) 9-Model Eval Lab (`feat/live-gemini-fixes-and-4b-champion-evals`):**
  - `backend/app/services/gemini_pipeline.py`: Guaranteed `SOURCE_CONFLICT` flag on any conflict item, normalized live Stage 2 `hot_water_space=no_tank_space` & natural-language claims, prevented overview roof photos from falsely filling `photo_roof_tile_closeup`, prevented filename-number false conflicts, added `ThreadPoolExecutor` concurrent Stage 1+2 live Gemini execution and preserved all PR #9 `DIN-18015` / `ENWG-14A` / `VDE-AR-N-4105` detectors (**5/5 live `gemini-4-neon` visits `100.00%` flags & conflicts**!).
  - `evals/run_evals.py`, `backend/tests/test_fieldproof.py`, `distil/run-log.md`: Recorded complete 9-model 3-size / 2-iteration ClickHouse Eval Lab curve led by **Champion `Iter 2 Qwen3.5-4B` (`0f07dac5`) at `89.63%`** (**+10.0 pts over teacher `79.63%`**, **100% hazard recall/precision**, **100% conflict recall**, **99.3% `photo_action`**, **100% JSON & Pydantic valid**). Verified **28/28 pytest passed** and `evals/run_evals.py` 100% PASS.
- **16 GB Apple Silicon Safety Hardening & Champion `Qwen3.5-4B` `Q4_K_M` Deployment (`feat/m4-4b-champion-safety-scripts`):**
  - `distil/scripts/merge_and_quantize.py`: Subprocess-isolated LoRA merge with 2 GB shards so macOS reclaims RSS cleanly before GGUF conversion (`fieldproof-qwen3.5-4b-iter2-q4_k_m.gguf`, `2,583.32 MiB`, built in 83.0s).
  - `distil/scripts/serve_local_slm.sh`: Safe `SLM_TIER=0.8b` default (`774 MiB`, `~2.5s`, `0.7778`), enforced `SLM_CTX_SIZE=2048` + `SLM_PARALLEL=1`, single-instance guard preventing dual `llama-server` launches and explicit opt-in `SLM_TIER=4b` capped strictly at `-ngl 20` (`1,800 MiB` VRAM; 3/3 exact hazard/action/conflict/JSON smoke test).
- **Repository Rename to `rhaveen-sa/fieldproof-ai` (`feat/rename-repo-fieldproof-ai`):**
  - Renamed GitHub repository to `https://github.com/rhaveen-sa/fieldproof-ai` and updated GitHub Pages base path to `/fieldproof-ai/` (`https://rhaveen-sa.github.io/fieldproof-ai/`) across `.github/workflows/pages.yml`, `frontend/vite.config.ts`, `README.md`, `frontend/README.md`, `docs/DESIGNER_ISSUE_1.md`, `scripts/demo_reset.sh`, `HANDOVER.md` and GitHub Issue `#1`.
- **PR `#20` (`design/ui-system`, merged):** Collaborator `@simonlampertcreativellc` added `DESIGN.md`, `docs/PLAN.md`, `docs/STACK.md`, neutral brutalist tokens/components and a restyled `/worker` capture view.
- **PR `#15` (`feat/distil-slm-pipeline`, merged):** Updated `distil/run-log.md` with completed Iter 1 `2B`/`4B` ledger rows plus local GGUF smoke results.
- **PR `#18` (`feat/deterministic-voice-sync`, merged):** Added 4-corner lens/finger obstruction plus blurred-plate text sharpness gates across `canvasQuality.ts`, `vision_tagger.py`, `local_slm.py` (pre-SLM short-circuit preserving the 4-key Distil prompt) and `gemini_pipeline.py`; added Gradium STT/TTS (`voiceRecorder.ts`, filename MIME lookup, `WorkerView.tsx` mic controls); plus hybrid per-shot `/api/visits/{visit_id}/photos?run_gemini=false` sync and end-of-visit `POST /api/visits/{visit_id}/reconcile` Gemini verification linking to `/planner?visit={visit_id}`.
- **iPhone Safari Mobile Fixes, Capacitor iOS/Android & Automated Playwright Mobile QA (`feat/iphone-mobile-pwa-and-playwright-qa`):**
  - Fixed Mixed-Content / dead `http://localhost:8000` hangs on iPhone HTTPS via `isStandaloneMobileMode()` instant client-side audit engine, synchronous tap-gesture `speechSynthesis`, Workbox `sameOrigin` caching, inline SVG demo evidence thumbnails, 12-48MP `createImageBitmap` downscaling, IndexedDB timeout & `localStorage` quota guard, real PNG iOS icons (`apple-touch-icon.png`, `pwa-192.png`, `pwa-512.png`), top-level `AppErrorBoundary`, `0px` horizontal overflow across `/`, `/worker`, `/planner`, `/checklist-preview`, `/stage`, `/verify/demo` and `@capacitor/ios` + `@capacitor/android` readiness (0 edits to `frontend/src/design-system/` or `DesignPreview.tsx`).
  - Added permanent `frontend/playwright.config.ts`, `frontend/tests/mobile-iphone.spec.ts` (`npm run test:mobile`) and `frontend-mobile-qa` CI job in `.github/workflows/ci.yml` verifying **20/20 PASS** across `iPhone 15` WebKit + Mobile Chromium (all 7 routes, real photo uploads, Airplane Mode offline audit & navigation).
- **Non-Blocking Advisory Copilot UX (`feat/non-blocking-advisory-copilot`):**
  - Removed all hard locks (`disabled`, `Departure Blocked`, `Locked`) from `ReonicHqExportBar.tsx`, `WorkerView.tsx`, `PlannerView.tsx` and `VerifyView.tsx`: consultants can always keep a photo anyway (`kept_with_qa_warning: true`), finish early, or send/export the Reonic HQ JSON report with clear advisory warnings (`"submission_mode": "complete" | "submitted_with_warnings"`, `"open_warnings": [...]`), while keeping `Signature` strictly human-only (`needs_human` if unsigned).
  - Extended `frontend/tests/mobile-iphone.spec.ts` to **22/22 PASS** across iPhone 15 WebKit + Mobile Chromium (0 edits to `src/design-system/` or `DesignPreview.tsx`).
- **GitHub Metadata, README, Pitch Pack, Deck & Reviewer Panel (`feat/advisory-copilot-and-pitch-pack`):**
  - Updated GitHub repository About description, homepage URL (`https://rhaveen-sa.github.io/fieldproof-ai/`) and 12 repository topics on `rhaveen-sa/fieldproof-ai`.
  - Created [docs/PITCH_AND_SUBMISSION.md](docs/PITCH_AND_SUBMISSION.md) (scored via `/pitch-writer` + 4-reviewer panel from `85.00/100` to `97.25/100` plus Round-3 polish) and generated validated 6-slide [docs/FieldProof_AI_Pitch_Deck.pptx](docs/FieldProof_AI_Pitch_Deck.pptx). Updated [README.md](README.md), [docs/DEMO_RUNBOOK.md](docs/DEMO_RUNBOOK.md) and [scripts/demo_reset.sh](scripts/demo_reset.sh) (0 edits to `frontend/src/design-system/` or frontend components).
- **Apple M4 Local SLM Latency Optimization (`feat/m4-q6k-flash-attn-prefix-cache`, PR `#27`, merged `ecb1759`):**
  - Benchmarked 5-point quantization Pareto curve (`Q8_0` / `Q6_K` / `Q5_K_M` / `Q4_K_M`) + Flash Attention + 256 MiB KV/SSM prefix cache across 20 held-out rows + 3 live cases.
  - Promoted **`Q6_K` (`600.57 MiB`) + `--flash-attn on` + `--cache-ram 256`** as `serve_local_slm.sh` default (`4x` prefill speedup via 695-token prefix caching, `-37%` to `-47%` live audit latency from `~2.58s` -> **`~1.51s`**, clean capture **`1.06s`**, min **`703 ms`**, `>=100%` accuracy parity vs `Q8_0`; preserves all 16 GB safety guards).
- **Simple Start Screen & Gradium Live STT (`PR #28`, merged `5c34d18` by `@simonlampertcreativellc`):**
  - Added `StartInspection.tsx` start screen, decluttered `WorkerView.tsx`, real Gradium streaming WebSocket (`/api/voice/stream`, `gradium_stream.py`) with 300s session rotation, offline `@capgo/capacitor-speech-recognition` dictation fallback and updated Gradium unit tests (`test_gradium_stream.py`, `test_gradium_stt.py`).
- **Backend Offline CLIP Pixel Vision, Smart Auto-File & Persistent SLM Keep-Alive (`feat/clip-vision-smart-auto-refile-and-keepalive`, PR `#29`, merged `5576fb3`):**
  - **Local Offline CLIP Pixel Vision (`pyproject.toml`, `uv.lock`, `backend/app/config.py`, `.env.example`, `backend/app/services/vision_tagger.py`):** Added optional `[project.optional-dependencies] vision` (`torch>=2.4.0`, `transformers>=4.46.0`) so CI stays fast (~14s) via `uv sync` with automatic fallback to `heuristic`, while local Apple M4 runs offline `openai/clip-vit-base-patch32` on `mps` (~30 ms/photo) with cached normalized text embeddings and 14-label domain taxonomy (`utility_meter_counter` + multi-prompt `unrelated_non_site_photo` rejection), preserving PR `#18` obstruction & text-legibility gates and PR `#28` Gradium live STT.
  - **Smart Auto-File, Non-Blocking Wrong-Photo Advisory & Keep-Alive SLM (`contracts/schemas.py`, `backend/app/services/local_slm.py`, `backend/app/main.py`):** Added persistent keep-alive `httpx.AsyncClient`, cached system prompt, `cache_prompt: true`, `max_tokens: 256`, `expected_slot` on `POST /api/offline/audit-photo` and `slot_mismatch` / `auto_refiled_to` / `unrelated_subject` / `vision_confidence` / `advisory_warning` on `OfflineAuditEnvelope` (0 edits to `frontend/`).
- **Non-Blocking Async Capture, Multi-Select Library, Option A CLIP Advisory & Live Checklist (`feat/async-capture-multiselect-live-checklist`):**
  - **Instant `<50 ms` Async Capture & Serial Background Queue (`WorkerView.tsx`):** Removed `disabled={busy}` from `Take photo`, `Library` and `Test photos`; runs `<30 ms` Canvas QA immediately, retains up to 40 photos in a horizontal thumbnail filmstrip and drains `postOfflineAuditPhoto` via a serial 1-at-a-time queue safe for M4 `SLM_PARALLEL=1`.
  - **Distinct `Take photo` vs Multi-Select `Library` (`WorkerView.tsx`, `LiveCameraModal.tsx`):** Rear camera (`capture="environment"`) on mobile + `LiveCameraModal` webcam shutter on desktop vs `multiple` file picker (`galleryInputRef`) supporting multi-photo batch uploads.
  - **Counter Fix, Option A Smart Auto-File Advisory & 1-Tap Live Checklist (`types.ts`, `api.ts`, `LiveChecklistPanel.tsx`, `WorkerView.tsx`):** Tracks both required slots and total captured photos (`· N captured`) with opaque-filename routing so counters never stall at `2/7`, surfaces compact Target slot selector + non-blocking plain-text amber advisory (`Keep in <slot> anyway` / `Keep photo anyway`) matching Simon's PR `#28` aesthetic and adds 1-tap `Capture | Live Checklist (X/Y)` view keeping `Customer Signature` strictly human-only (0 edits to `frontend/src/design-system/` or `DesignPreview.tsx`; **26/26 Playwright mobile QA PASS**).
- **Live-Stack Backend Polish (`fix/clip-roof-prompt-chdb-lock-and-slm-label`, PR `#32`, merged `cd5d209`):**
  - **CLIP PV-Roof Prompt Accuracy (`backend/app/services/vision_tagger.py`):** Tightened `heat_pump_outdoor_location` prompt to require visible outdoor heat-pump compressor/fan unit or narrow side-yard boundary, added `_EXTRA_DOMAIN_PROMPTS` for pitched tiled roofs with solar PV/thermal panels (`1q04fs` -> `99.76%` `photos_roof_surfaces`, `7y7qae` -> `99.82%` `photos_roof_surfaces`, `5cq8xi` -> `99.79%` `photo_heat_pump_location`) and summed softmax mass per canonical tag.
  - **Embedded `chdb` Lock Resilience (`backend/app/services/clickhouse_store.py`):** Added deferred session open, 3-attempt backoff retry and cached graceful JSON fallback (`lock_busy: true`) so concurrent CLI `evals/run_evals.py` runs never cause HTTP 500s on `/api/evals/*`.
  - **Accurate Local SLM Label (`backend/app/config.py`, `.env.example`):** Updated default `local_slm_model` to `fieldproof-qwen3.5-0.8b-iter2-q6_k` (**46/46 pytest PASS** in both live CLIP and CI fallback modes, **0 edits to `frontend/`**).
- **Non-Cosmetic Worker UX Cleanup (`fix/worker-ux-dock-labels-and-start-cleanup`, PR `#33`, merged `45815e7`):**
  - Removed redundant `Deutsch / English` language toggle from `StartInspection.tsx` (auto-detects `navigator.language` quietly for offline dictation and sends `language: "any"` to Gradium WS).
  - Fixed overlapping `Take photo / Library` dock in `WorkerView.tsx` using a true viewport-bottom dock (`fixed inset-x-0 bottom-0 z-40` + `pb-28` scroll clearance) so it never slices across `Capture` or `Live Checklist` content.
  - Replaced raw `Gemini_Generated_Image_*` filenames in `LiveChecklistPanel.tsx` / `WorkerView.tsx` with human proof labels (`Verified via CLIP · 99%`, `Captured photo · On-device QA`) and prevented `Auto-detect slot` dropdown truncation (**0 edits to `src/design-system/` or `DesignPreview.tsx`**, **26/26 Playwright mobile QA PASS**).
- **Swiss HTML & PPTX Pitch Deck (`feat/swiss-html-and-pptx-pitch-deck`):**
  - Added [frontend/public/pitch.html](frontend/public/pitch.html) and [docs/pitch.html](docs/pitch.html) for the Live Web Pitch Deck (`https://rhaveen-sa.github.io/fieldproof-ai/pitch.html`). It supports fullscreen (`F`), speaker notes (`N`), grid overview (`G`) and PDF print (`Cmd+P`).
  - Added `/pitch` redirect route in `frontend/src/App.tsx` and `navigateFallbackDenylist` for `/pitch.html` in `frontend/vite.config.ts`.
  - Extended `frontend/tests/mobile-iphone.spec.ts` to **28/28 PASS** across `iPhone 15` WebKit and Mobile Chromium (0 edits to `frontend/src/design-system/` or `DesignPreview.tsx`).
  - Rebuilt [docs/FieldProof_AI_Pitch_Deck.pptx](docs/FieldProof_AI_Pitch_Deck.pptx) to follow `DESIGN.md` strictly (0 `roundRect` shapes, 0 white text on orange, Arial + Courier New typography).
  - Updated [README.md](README.md), [docs/PITCH_AND_SUBMISSION.md](docs/PITCH_AND_SUBMISSION.md), [docs/DEMO_RUNBOOK.md](docs/DEMO_RUNBOOK.md) and [HANDOVER.md](HANDOVER.md) with live deck links plus `46/46` pytest and `28/28` mobile QA metrics.
---

## Active Branches & Ownership Split

| Branch / PR | Owner | Scope | Status |
| :--- | :--- | :--- | :--- |
| `feat/local-slm-metal-and-payload-fix` (`PR #8`) | `@rhaveen-sa` | `local_slm.py` 4-key payload & 8s timeout, M4 Metal merge/serve scripts, unified `distil/run-log.md` | Merged (`05ac40c`) |
| `feat/reonic-trades-and-hazards` (`PR #9`) | `@rhaveen-sa` | `HEMS` & `GRID_REGISTRATION` trades + `DIN-18015` / `ENWG-14A` / `VDE-AR-N-4105` detectors & Tavily citations | Merged (`96df01e`) |
| `feat/distil-v2-and-gguf` (`PR #11`) | `@rhaveen-sa` | Live SLM status, 8/8 local M4 GGUF verification, `distil/dataset-uploads/v2/` & `$5.46` 300-row `v2` top-up (`5b4b723f`) | Merged (`4e61380`) |
| `feat/iter2-winner-benchmarks-and-m4-scripts` (`PR #13`) | `@rhaveen-sa` | Iter 2 WINNER `Qwen3.5-0.8B` (`e4a6aafa` `0.7778` / 100% hazard recall / 3/3 live M4 Metal PASS) ClickHouse 6-model Eval Lab + M4 scripts | Merged (`e606a65`) |
| `feat/onsite-consultant-reonic-hq-gate` (`PR #14`) | `@rhaveen-sa` | On-Site Consultant Checklist Copilot `/` landing, Pre-Departure Gate -> Send Complete Report to Reonic HQ JSON export, optional `/verify/:token` fallback (0 edits to `src/design-system/`) | Merged (`5a0ed93`) |
| `feat/live-gemini-fixes-and-4b-champion-evals` (`PR #19`) | `@rhaveen-sa` | Live `gemini-4-neon` 5/5 100% fixes + `ThreadPoolExecutor` concurrency + 9-model ClickHouse Eval Lab (Champion `Qwen3.5-4B` `0f07dac5` `0.8963`, +10 pts vs teacher!) | Merged (`3b6c604`) |
| `feat/m4-4b-champion-safety-scripts` (`PR #21`) | `@rhaveen-sa` | 16 GB Apple Silicon safety caps (`SLM_TIER=0.8b` default, `SLM_TIER=4b` `-ngl 20` cap, single-instance guard, subprocess-isolated merge) + Champion 4B `Q4_K_M` (`2,583 MiB`) smoke log | Merged (`8af8867`) |
| `feat/rename-repo-fieldproof-ai` (`PR #22`) | `@rhaveen-sa` | Renamed GitHub repo to `rhaveen-sa/fieldproof-ai`, updated Pages base `/fieldproof-ai/`, `vite.config.ts`, `README.md`, `frontend/README.md`, `docs/DESIGNER_ISSUE_1.md`, `scripts/demo_reset.sh`, `HANDOVER.md` & Issue `#1` | Merged (`9dd5b2a`) |
| `feat/distil-slm-pipeline` (`PR #15`) | `@rhaveen-sa` | Completed `distil/run-log.md` Iter 1 ledger rows plus local GGUF smoke log | Merged (`1768307`) |
| `design/ui-system` (`PR #20`) | `@simonlampertcreativellc` | `DESIGN.md`, `frontend/src/design-system/` and restyled `WorkerView.tsx` | Merged (`acb516d`) |
| `feat/deterministic-voice-sync` (`PR #18`) | `@rhaveen-sa` | Deterministic finger/blurred-plate gates, pre-SLM short-circuit, Gradium STT/TTS mic and hybrid end-of-visit Gemini verifier | Merged (`aa516e9`) |
| `feat/iphone-mobile-pwa-and-playwright-qa` (`PR #23`, `PR #24`) | `@rhaveen-sa` | iPhone Safari PWA fixes, Capacitor config and 20-test Playwright mobile CI suite | Merged (`b6b2ac9`, `3a6e703`) |
| `feat/non-blocking-advisory-copilot` (`PR #25`) | `@rhaveen-sa` | Non-blocking advisory submit (`Send Report to Reonic HQ`, `Keep photo anyway`, `submitted_with_warnings`) and 22/22 mobile QA | Merged (`79df4b2`) |
| `feat/advisory-copilot-and-pitch-pack` (`PR #26`) | `@rhaveen-sa` | GitHub About + topics, reviewer-audited `README.md` + `DEMO_RUNBOOK.md`, `PITCH_AND_SUBMISSION.md` and `FieldProof_AI_Pitch_Deck.pptx` | Merged (`411200c`) |
| `feat/m4-q6k-flash-attn-prefix-cache` (`PR #27`) | `@rhaveen-sa` | M4 `Q6_K` + Flash Attention + 256 MiB KV prefix cache (`-47%` latency) + 5-point Pareto table | Merged (`ecb1759`) |
| `feat/worker-voice` (`PR #28`) | `@simonlampertcreativellc` | Simple `StartInspection` start screen, decluttered `WorkerView.tsx`, Gradium live STT WS relay & offline dictation fallback | Merged (`5c34d18`) |
| `feat/clip-vision-smart-auto-refile-and-keepalive` (`PR #29`) | `@rhaveen-sa` | Backend offline CLIP pixel vision, Smart Auto-File & non-blocking wrong-photo advisory, keep-alive `local_slm.py` (0 edits to `frontend/`) | Merged (`5576fb3`) |
| `feat/async-capture-multiselect-live-checklist` (`PR #30`) | `@rhaveen-sa` | Non-blocking `<50 ms` async capture queue, distinct camera vs `multiple` Library, Option A CLIP advisory, 1-tap `Live Checklist`, 26/26 mobile QA | Merged (`0b36243`) |
| `docs/deadline-12-noon` (`PR #31`) | `@rhaveen-sa` | Update submission deadline to Sunday 12:00 CET (noon) and pre-flight start to 11:00 CET across docs and `demo_reset.sh` | Merged (`3586b49`) |
| `fix/clip-roof-prompt-chdb-lock-and-slm-label` (`PR #32`) | `@rhaveen-sa` | CLIP PV-roof prompt fix (`99.76%`), `chdb` lock resilience (`lock_busy` fallback), `fieldproof-qwen3.5-0.8b-iter2-q6_k` label, 46/46 pytest | Merged (`cd5d209`) |
| `fix/worker-ux-dock-labels-and-start-cleanup` (`PR #33`) | `@rhaveen-sa` | Remove redundant language toggle, fix viewport-bottom capture dock (`pb-28`), clean proof labels & untruncated `Auto-detect slot`, 26/26 mobile QA | Merged (`45815e7`) |
| `feat/swiss-html-and-pptx-pitch-deck` (`PR #34`) | `@rhaveen-sa` | Live Web Pitch Deck (`pitch.html` + `/pitch`), `DESIGN.md`-compliant PPTX, 28/28 mobile QA and updated docs | Merged (`b7fdcfa`) |
| `docs/architecture-decisions-roadmap` | `@rhaveen-sa` | `docs/ARCHITECTURE.md`, `docs/DESIGN_SUGGESTIONS_FOR_SIMON.md`, updated `docs/STACK.md` and `docs/PLAN.md` | Integrated (`9ae0756`) |
| `feat/tavily-evals-prompts-distil` | `@rhaveen-sa` | 2025/2026 Tavily rules, `PROMPT.md` v2.0, `visit_06..10.json`, 6-partner tests and 10/10 ClickHouse evals | Integrated (`d3a71e9`) |
| `feat/partner-proof-live` & `feat/reonic-visit-cache` | `@rhaveen-sa` | Live Gradium TTS/WAV fix, `docs/PARTNER_PROOF.md`, `docs/AIKIDO_SCAN.md`, memory/disk Reonic visit cache | Integrated (`af27064`, `d1575c6`) |
| `feat/standalone-pwa-android-ios` | `@rhaveen-sa` | `demo-pack/` offline Reonic fixtures, `?api=` override, `platformAdapter.ts`, `44px` touch targets, 51/51 Playwright | Integrated (`3ad59f3`) |
| `fix/pitch-accurate-numbers` & `feat/judge-panel-pitch-video` | `@rhaveen-sa` | Pre-stage cache warm-up, 5-judge panel (`94.4/100`), updated pitch deck and 5 verified demo MP4 clips | Integrated (`a5afe55`, `47274d4`) |
| `feat/morning-all-in-one` | `@rhaveen-sa` | Unified release integration PR for `@rhaveen-sa` and `@simonlampertcreativellc` review | Open PR |
| `feat/ui-extended-trades-hazards` (`PR #10`) | `@rhaveen-sa` | Surface `HEMS` & `GRID_REGISTRATION` trades, `DIN-18015` / `ENWG-14A` / `VDE-AR-N-4105` infrastructure hazard badges & shorthand chips in `WorkerView` & `PlannerView`, loopback Airplane-Mode fix + 10s SLM timeout in `api.ts` (0 edits to `src/design-system/`) | Merged (`ed2b666`) |
| `docs/demo-runbook-and-qa` (`PR #12`) | `@rhaveen-sa` | Sunday 12:00 noon CET live demo runbook (`docs/DEMO_RUNBOOK.md`), one-command reset (`scripts/demo_reset.sh`), E2E QA & secret/SAST hygiene verification | Merged (`8f5605f`) |
| `design/ui-system` | `@simonlampertcreativellc` | `frontend/src/design-system/` and `frontend/src/routes/DesignPreview.tsx` | Active zero-conflict design lane (Issue `#1`) |

---

## Next Steps

### For `@simonlampertcreativellc`
1. Review [docs/DESIGN_SUGGESTIONS_FOR_SIMON.md](docs/DESIGN_SUGGESTIONS_FOR_SIMON.md) and approve or adjust `frontend/src/design-system/` and `frontend/src/routes/DesignPreview.tsx` per Issue `#1` (`https://github.com/rhaveen-sa/fieldproof-ai/issues/1`).
2. Run `cd frontend && npm install && npm run dev` to inspect `/design-preview` or test the live PWA at `https://rhaveen-sa.github.io/fieldproof-ai/`.

### For `@rhaveen-sa`
1. Merge this unified release PR after `@simonlampertcreativellc` reviews design sign-off.
2. Run `./scripts/demo_reset.sh` and pre-warm `/api/visits/reonic/1?max_photos=6` per [docs/DEMO_RUNBOOK.md](docs/DEMO_RUNBOOK.md) before 11:00 CET.
3. Keep local `.env` untracked (`GEMINI_API_KEY`, `TAVILY_API_KEY`, `GRADIUM_API_KEY`).

---

## Coordination Rules
- Never overwrite files owned by `@simonlampertcreativellc` (`frontend/src/design-system/` and `/design-preview`).
- Never commit `.env` files, API keys or secrets.
- Every PR must update `HANDOVER.md` and pass `CI` + `Auto-Review`.
