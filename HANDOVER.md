# FieldProof AI — Handover and Shared Cowork Log

**Product:** **FieldProof AI** (*Offline Site-Visit Audit Agent*)  
**Last updated:** 2026-11-28 23:45 CET  
**Hard deadline:** Sunday, Nov 29, 2026 at 12:00 noon CET  
**Primary track:** Reonic: Site Visit Copilot (EUR 2,500 + EUR 10,000 Finals)  
**Repository:** `https://github.com/rhaveen-sa/fieldproof`  
**Live GitHub Pages (PWA):** `https://rhaveen-sa.github.io/fieldproof/` (`sw.js`, `manifest.webmanifest`, `/design-preview`, `/worker`, `/planner`, `/verify/:token`, `/stage`)  
**Collaborators:** `@rhaveen-sa` (Engineering & Orchestration), `@simonlampertcreativellc` (Design System & UI)

---

## Completed on `main`

- **PR `#2` (`feat/distil-slm-pipeline`, merged `e1118e8`):** Distil Labs post-training run log, split inspection scripts, and `D1_clean` `Qwen3.5-0.8B` (`0.6090`) baseline.
- **PR `#3` (`feat/backend-core`, merged `18ee501`):** 4-stage online reconciliation pipeline (`google-genai >= 3.5.0` Interactions API, `gemini-4-neon` + deterministic EN/DE fallback), 18-route FastAPI app, `VisitStore` + Customer Check Link, tests & ClickHouse eval harness.
- **PR `#4` (`feat/design-sandbox-and-ci`, merged `630fb6b`):** Neutral Vite + React + TS + Tailwind design system (`frontend/src/design-system/` + `/design-preview` + `frontend/README.md` + Issue `#1`), 4 GitHub Actions workflows (`ci.yml`, `pages.yml`, `pr-review.yml`, `auto-merge.yml`), and unpacked official Reonic data pack (`data/reonic-challenge/`: 54 files, 40 MB, 48 photos, 3 transcripts).
- **PR `#5` (`feat/frontend-features`, merged `a39369e`):** Full Phase B views (`/worker`, `/planner`, `/verify/:token`, `/stage`) with 0 edits to `src/design-system/`.
- **PR `#6` (`feat/reonic-real-pack-adapter`, merged `49ed769`):** Native real Reonic schema (`parts[].text`, 18 expanded multi-part `Image` slots, `conditionalAction`, `h360Installation`), `transcript-1..3.json` loader, `/api/visits/reonic/{1..3}`, and idempotent ClickHouse Distil Labs benchmarks (`25/25` pytest passing).
- **PR `#7` (`feat/pwa-capacitor-reonic-ui`, merged `b4c1ff4`):** True Offline PWA (`vite-plugin-pwa`, live `sw.js` + `manifest.webmanifest` verified `HTTP/2 200`), IndexedDB basement capture queue (`offlineQueue.ts`), Capacitor iOS/Android shell (`ai.fieldproof.app`), and Real Reonic `#1/#2/#3` switcher in `PlannerView.tsx` (0 edits to `src/design-system/`).
- **PR `#8` (`feat/local-slm-metal-and-payload-fix`, merged `05ac40c`):**
  - `backend/app/services/local_slm.py`: Added `_serialize_slm_payload()` emitting Distil Labs' exact 4-key `photo_check` shape (`blur_ok`, `glare_ok`, `brightness_ok`, `visual_tag`), preventing `is_sealed: false` drift on live local GGUF inference, and raised `httpx.AsyncClient(timeout=8.0)` for Apple M4 Metal cold starts and 2B/4B GGUF models.
  - `distil/scripts/merge_and_quantize.py` & `distil/scripts/serve_local_slm.sh`: Reusable Apple M4 Metal merge/f16/`Q8_0` (`774.23 MiB`, 26.7s) + `llama-server` deployment scripts verified live (`engine_mode: "distil_slm"`, `2,198 tok/s` prefill / `83.2 tok/s` decode, `2,534 ms` end-to-end).
  - `distil/run-log.md`: Merged full Iter 1 (`d29d43b7` `0.5556` / 96.5% hazard recall / 99.1% precision / 100% JSON valid) error analysis + Iter 2 500-row strict top-up (`763a9155`, 2,085 train rows) + 3 parallel Iter 2 trainings (`Qwen3.5-0.8B` `e4a6aafa`, `Qwen3.5-2B` `f609dded`, `Qwen3.5-4B` `0f07dac5`).
- **PR `#9` (`feat/reonic-trades-and-hazards`, merged `96df01e`):** Added `HEMS` and `GRID_REGISTRATION` trades to `TradeType`, plus `CABLE_ROUTING_PENETRATION` (`DIN-18015`), `INTERNET_CONTROL_BOX` (`ENWG-14A`) and `EXISTING_SYSTEM_CONFLICT` (`VDE-AR-N-4105`) detectors and Tavily citations across `local_slm.py`, `gemini_pipeline.py`, `checklist_engine.py`, and `tavily_rules.py` (27/27 `pytest` passed, `evals/run_evals.py` 100% PASS).
- **PR `#11` (`feat/distil-v2-and-gguf`, merged `4e61380`):**
  - Verified local Apple M4 Metal `llama-server` (`127.0.0.1:8080`) serving safe `v1` backup GGUF (`distil/models/fieldproof-qwen3.5-0.8b-iter1-q8_0.gguf`, gitignored) against `backend/app/services/local_slm.py`: **8/8 `distil_slm`**, **8/8 strict 6-key raw JSON**, **8/8 `<18w` spoken prompts**, median latency **`1397.2 ms`** (mean `1621.8 ms`, max `2255.9 ms`).
  - Prepared `distil/dataset-uploads/v2/` (`config.yaml`, `job_description.json`) and launched `$5.46` 300-row `v2` top-up (`5b4b723f-6250-41d6-95c0-b73015231786`, parent `763a9155`) covering `HEMS`, `GRID_REGISTRATION`, `CABLE_ROUTING_PENETRATION` (`DIN-18015`), `INTERNET_CONTROL_BOX` (`ENWG-14A`), and `EXISTING_SYSTEM_CONFLICT` (`VDE-AR-N-4105`). Remaining Distil Labs balance `~$339.64`.

- **PR `#13` (`feat/iter2-winner-benchmarks-and-m4-scripts`):**
  - **Iter 2 WINNER `Qwen3.5-0.8B` (`e4a6aafa`, 2,085 rows):** Hit **`0.7778`** (`105/135`, **97.7% of teacher gap closed**, **105x** over base `0.0074`, beating `Qwen3.5-2B f609dded` `0.6889` by `+8.9 pts`), **100.0% hazard recall (`115/115`)**, **100.0% Pydantic & 6-key JSON valid**, quantized to `distil/models/fieldproof-qwen3.5-0.8b-iter2-q8_0.gguf` (`774.23 MiB`), verified **3/3 PASS live on Apple M4 Metal** (`2.48–2.79s`, `engine_mode="distil_slm"`).
  - Updated `evals/run_evals.py` (`record_distil_benchmarks()` persisting all 6 real Base/Iter1/Iter2/Teacher models idempotently to ClickHouse), `distil/scripts/serve_local_slm.sh` & `merge_and_quantize.py` (defaulting to `iter2` with `iter1` fallback), `distil/run-log.md`, and `backend/tests/test_fieldproof.py` (28/28 tests passing).
- **PR `#14` (`feat/onsite-consultant-reonic-hq-gate`):**
  - Refocused `/` landing cleanly onto the **On-Site Consultant Checklist Copilot (`/worker`)** while preserving `/worker`, `/planner`, `/verify/:token`, `/stage`, and `/design-preview` (0 edits to `frontend/src/design-system/` or `DesignPreview.tsx`).
  - Added shared `ReonicHqExportBar.tsx` 3-step consultant workflow (`1. On-Site Capture & Exit Gate -> 2. Checklist Review & Send to Reonic HQ -> 3. Optional Follow-up Link`), Pre-Departure Gate blocker readout (`X missing · Y conflicts · Z signatures`), locked **"Send Complete Report to Reonic HQ"** button with Reonic-formatted JSON export (`reonic-h360-site-visit-report-v1`), and optional post-visit `/verify/:token` framing across `WorkerView`, `PlannerView`, and `VerifyView`.
---

## Active Branches & Ownership Split

| Branch / PR | Owner | Scope | Status |
| :--- | :--- | :--- | :--- |
| `feat/local-slm-metal-and-payload-fix` (`PR #8`) | `@rhaveen-sa` | `local_slm.py` 4-key payload & 8s timeout, M4 Metal merge/serve scripts, unified `distil/run-log.md` | Merged (`05ac40c`) |
| `feat/reonic-trades-and-hazards` (`PR #9`) | `@rhaveen-sa` | `HEMS` & `GRID_REGISTRATION` trades + `DIN-18015` / `ENWG-14A` / `VDE-AR-N-4105` detectors & Tavily citations | Merged (`96df01e`) |
| `feat/distil-v2-and-gguf` (`PR #11`) | `@rhaveen-sa` | Live SLM status, 8/8 local M4 GGUF verification, `distil/dataset-uploads/v2/` & `$5.46` 300-row `v2` top-up (`5b4b723f`) | Merged (`4e61380`) |
| `feat/iter2-winner-benchmarks-and-m4-scripts` (`PR #13`) | `@rhaveen-sa` | Iter 2 WINNER `Qwen3.5-0.8B` (`e4a6aafa` `0.7778` / 100% hazard recall / 3/3 live M4 Metal PASS) ClickHouse 6-model Eval Lab + M4 scripts | Merged (`e606a65`) |
| `feat/onsite-consultant-reonic-hq-gate` (`PR #14`) | `@rhaveen-sa` | On-Site Consultant Checklist Copilot `/` landing, Pre-Departure Gate -> Send Complete Report to Reonic HQ JSON export, optional `/verify/:token` fallback (0 edits to `src/design-system/`) | Merging (`automerge`) |
| `feat/ui-extended-trades-hazards` (`PR #10`) | `@rhaveen-sa` | Surface `HEMS` & `GRID_REGISTRATION` trades, `DIN-18015` / `ENWG-14A` / `VDE-AR-N-4105` infrastructure hazard badges & shorthand chips in `WorkerView` & `PlannerView`, loopback Airplane-Mode fix + 10s SLM timeout in `api.ts` (0 edits to `src/design-system/`) | Merged (`ed2b666`) |
| `docs/demo-runbook-and-qa` (`PR #12`) | `@rhaveen-sa` | Sunday 12:00 noon CET live demo runbook (`docs/DEMO_RUNBOOK.md`), one-command reset (`scripts/demo_reset.sh`), E2E QA & secret/SAST hygiene verification | Merged (`8f5605f`) |
| `fix/local-slm-16gb-metal-guard` | `@rhaveen-sa` | `distil/scripts/serve_local_slm.sh` 16 GB Apple Silicon Metal guard (`SLM_CTX_SIZE=2048`, auto-cap `GPU_LAYERS=20` for `*4b*` on <=16 GB macOS, single `llama-server` guard unless `SLM_ALLOW_MULTI=1`) | Open PR |
| `design/ui-system` | `@simonlampertcreativellc` | `frontend/src/design-system/` and `frontend/src/routes/DesignPreview.tsx` | Active zero-conflict design lane (Issue `#1`) |

---

## Next Steps

### For `@simonlampertcreativellc`
1. Pull `main` and branch `design/ui-system`, then run `cd frontend && npm install && npm run dev` -> `http://localhost:5173/design-preview` (or live PWA at `https://rhaveen-sa.github.io/fieldproof/`).
2. Refine `frontend/src/design-system/` and `frontend/src/routes/DesignPreview.tsx` per Issue `#1` (`https://github.com/rhaveen-sa/fieldproof/issues/1`).

### For `@rhaveen-sa`
1. Once Iter 2 `Qwen3.5-0.8B` / `2B` / `4B` finish, run `distil/scripts/merge_and_quantize.py` to drop the winning GGUF into `distil/models/` and launch `./distil/scripts/serve_local_slm.sh` for Sunday's Airplane-Mode live demo!
   - **16 GB Apple Silicon Metal Guard (`serve_local_slm.sh`):** Defaults to `SLM_CTX_SIZE=2048` and `SLM_PARALLEL=1`, auto-caps `GPU_LAYERS=20` with a warning banner if a `*4b*` GGUF is launched on a `<=16 GB` Mac without explicit `SLM_GPU_LAYERS` (prefer `0.8B` or `2B` on 16 GB Macs), and refuses to start a second `llama-server` process unless `SLM_ALLOW_MULTI=1`.
2. Keep local `.env` untracked (`GEMINI_API_KEY` for `gemini-4-neon`, `TAVILY_API_KEY`, `GRADIUM_API_KEY`).

---

## Coordination Rules
- Never overwrite files owned by `@simonlampertcreativellc` (`frontend/src/design-system/` and `/design-preview`).
- Never commit `.env` files, API keys, or secrets.
- Every PR must update `HANDOVER.md` and pass `CI` + `Auto-Review`.
