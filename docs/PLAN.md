# FieldProof AI Build Plan and Shipped Status

**Stack:** Vite + React 18 + TypeScript, Offline PWA + Capacitor, FastAPI + `chdb` and Distil `Qwen3.5` `Q6_K`.
**Services:** `gemini-4-neon`, Gradium and Tavily (see [docs/STACK.md](STACK.md)).
**Architecture:** [docs/ARCHITECTURE.md](ARCHITECTURE.md).
**Design Spec:** [DESIGN.md](../DESIGN.md).
**Submission Deadline:** Sunday `2026-11-29` at `12:00 CET`.

---

## Shipped Baseline (All Core Phases Complete)

| Component | Location | Shipped Status |
| :--- | :--- | :--- |
| Worker, Planner, Stage, Verify, Checklist, Pitch routes | `frontend/src/features/*`, `frontend/src/App.tsx` | Shipped across all `8` routes (`56/56` Playwright mobile and browser QA pass) |
| Design system and sandbox | `frontend/src/design-system/`, `frontend/src/routes/DesignPreview.tsx` | Shipped by `@simonlampertcreativellc` per `DESIGN.md` |
| Deterministic pixel QA (Tier 0) | `frontend/src/lib/canvasQuality.ts`, `backend/app/services/vision_tagger.py` | Shipped (`4` to `18 ms` blur, glare, dark, 4-corner obstruction, `24x24` text acutance) |
| Offline CLIP + heuristic vision tagger | `backend/app/services/vision_tagger.py` | Shipped (`openai/clip-vit-base-patch32` on MPS, `14` domain labels + unrelated guard) |
| Edge Distil Labs SLM + M4 scripts | `backend/app/services/local_slm.py`, `distil/scripts/serve_local_slm.sh` | Shipped (`Qwen3.5-0.8B Q6_K` `600.57 MiB` default at `77.78%` vs `79.63%` teacher and `1.3` to `1.5 s` per photo; `Qwen3.5-4B` `89.63%` is a research build only and not on the deck) |
| Gradium voice STT / TTS + offline dictation | `backend/app/services/gradium_stream.py`, `gradium_voice.py`, `frontend/src/features/worker/` | Shipped (live WS `/api/voice/stream`, batch `/api/voice/transcribe`, `/api/voice/speak`, `@capgo/capacitor-speech-recognition`) |
| Dynamic Reonic schema + Gemini 4-stage pipeline | `backend/app/services/checklist_engine.py`, `gemini_pipeline.py` | Shipped (`6` trades, `6` German rules, `data/reonic-challenge/` `78` items / `18` image slots / `48` photos / `3` transcripts) |
| Embedded ClickHouse `chdb` + Eval Lab | `backend/app/services/clickhouse_store.py`, `evals/run_evals.py` | Shipped (`10/10` synthetic visits pass, `9`-model Distil curve, override diff log) |
| Non-blocking export + Customer Check Link | `frontend/src/features/shared/ReonicHqExportBar.tsx`, `VerifyView.tsx` | Shipped (`reonic-h360-site-visit-report-v1`, `submitted_with_warnings`, human `SignatureCanvas`) |
| Pitch pack and demo runbook | `docs/pitch.html`, `docs/FieldProof_AI_Pitch_Deck.pptx`, `docs/PITCH_AND_SUBMISSION.md`, `docs/DEMO_RUNBOOK.md` | Shipped (`62/62` pytest, `56/56` Playwright mobile and browser QA, `10/10` evals) |

---

## Phase Breakdown (Completed)

### Phase 1: Offline Mobile Worker Copilot (`/`, `/worker`)

- **PWA and Capacitor shell:** Configured `vite-plugin-pwa` (`sw.js`, `manifest.webmanifest`) plus `frontend/capacitor.config.ts` (`ai.fieldproof.app`) for iOS and Android.
- **Tier 0 pixel gate:** `canvasQuality.ts` downscales `12MP` to `48MP` images via `createImageBitmap` and runs 5 deterministic math checks in under `18 ms`.
- **Tier 1 edge AI:** `WorkerView.tsx` captures photos without blocking (`Take photo`, multi-select `Library`, `8` test samples). A serial queue drains `POST /api/offline/audit-photo`.
- **Smart Auto-File and advisory UX:** CLIP routes captures automatically (`slot_mismatch`, `auto_refiled_to`). It warns on unrelated photos while keeping **Keep photo anyway** and **Send Report to Reonic HQ** unlocked.
- **Offline persistence:** `offlineQueue.ts` stores captures in IndexedDB with a `1500 ms` timeout and `localStorage` fallback.

### Phase 2: Customer Check Link (`/verify/:token`)

- **Zero-install mobile pass:** `GET /api/verify/{token}` renders plain questions for missing or conflicting items.
- **Pre-upload QA:** `POST /api/verify/{token}/photo-check` runs the same blur, glare, brightness, obstruction and text checks before submission.
- **Human-only signature:** `react-signature-canvas` captures homeowner signatures (`POST /api/verify/{token}/submit`), updating the visit with `source: customer_check`.

### Phase 3: Office Planner Cockpit and Reonic Export (`/planner`, `/stage`, `/checklist-preview`)

- **3-pane review:** Shows `Needs Attention`, side-by-side `Homeowner Said vs Photo Shows` diffs and dynamic Reonic checklist items. It attaches saved Tavily citations (`VDE-AR-N-4100`, `TRGS-519`, `TA-LAERM`, `DIN-18015`, `ENWG-14A`, `VDE-AR-N-4105`) until `TAVILY_API_KEY` is set.
- **Real Reonic pack switcher:** Loads official `Reonic #1` through `Reonic #3` visits alongside synthetic `visit_01` through `visit_10`.
- **ClickHouse Eval Lab:** Displays `fieldproof.eval_runs` (`9`-model Distil curve) and `fieldproof.override_diffs` from `chdb`.
- **Non-blocking export:** `ReonicHqExportBar.tsx` outputs `reonic-h360-site-visit-report-v1` JSON with `submission_mode` (`complete` or `submitted_with_warnings`) and `open_warnings`.

### Phase 4: Demo, Pitch and QA Freeze (Sunday Morning Before `12:00 CET`)

- Expand `evals/synthetic_visits/` from `5` to `10` visits (`visit_01..10.json`), Tavily citations and Playwright QA (iPhone 15, Pixel 7, Desktop).
- Run 5-judge review rounds, record MP4 demo clips and open one clean integration PR (`feat/morning-production-ready`). Keep `@simonlampertcreativellc`'s design-system lane untouched.

---

## Remaining Post-Hackathon Roadmap

See [docs/ARCHITECTURE.md](ARCHITECTURE.md#6-future-scope-and-extension-roadmap) for next-phase engineering items:

1. **Native Swift / Kotlin `llama.cpp` Capacitor bridge** so phones execute `Q6_K` GGUF locally with no laptop server.
2. **ClickHouse override active-learning loop** feeding `fieldproof.override_diffs` back into Distil Labs SFT runs.
3. **Live Reonic CRM API / OAuth push** replacing manual JSON export in `ReonicHqExportBar.tsx`.
4. **Thermal / LiDAR clearance capture and schematic OCR** for automatic wall and boundary measurements.
5. **Multi-tenant ClickHouse Cloud analytics** across regional installer branches.
