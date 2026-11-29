# FieldProof AI

**FieldProof AI** automates residential solar, battery, heat pump, wallbox, HEMS and grid-registration surveys.
It runs offline in zero-signal basements, catches hazards early and fills Reonic checklists without locking the submit button.

Built for the **Reonic: Site Visit Copilot** track at Big Berlin Hack 2026.

- **Repository:** https://github.com/rhaveen-sa/fieldproof-ai
- **Live Offline PWA:** https://rhaveen-sa.github.io/fieldproof-ai/
- **Live Web Pitch Deck (`/pitch`):** https://rhaveen-sa.github.io/fieldproof-ai/pitch.html (press `F` fullscreen, `N` notes, `G` grid, `Cmd+P` PDF; local [docs/pitch.html](docs/pitch.html) and `/pitch` route)
- **Architecture & Decisions:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- **5-Judge Panel Evaluation:** [docs/JUDGE_PANEL_EVALUATION.md](docs/JUDGE_PANEL_EVALUATION.md) (`94.4/100` Round 2 average)
- **Design Suggestions for Simon:** [docs/DESIGN_SUGGESTIONS_FOR_SIMON.md](docs/DESIGN_SUGGESTIONS_FOR_SIMON.md)
- **Live Partner API Proof:** [docs/PARTNER_PROOF.md](docs/PARTNER_PROOF.md)
- **Pitch and Submission Pack:** [docs/PITCH_AND_SUBMISSION.md](docs/PITCH_AND_SUBMISSION.md)
- **Pitch Deck (.pptx):** [docs/FieldProof_AI_Pitch_Deck.pptx](docs/FieldProof_AI_Pitch_Deck.pptx)
- **Live Demo Runbook:** [docs/DEMO_RUNBOOK.md](docs/DEMO_RUNBOOK.md)
- **Design System Sandbox (`/design-preview`):** https://rhaveen-sa.github.io/fieldproof-ai/design-preview

## Reonic submission checklist

| Requirement | Where to inspect | Status |
| :--- | :--- | :--- |
| Working demo & fallback plan | Live PWA `/stage` plus [docs/DEMO_RUNBOOK.md](docs/DEMO_RUNBOOK.md) (Tier 2 loopback & MP4 backup clips) | Ready |
| Setup, pipeline, image note & limits | [Quick start](#quick-start), [Architecture](#how-fieldproof-ai-works), [Image note](#synthetic-and-public-image-note), [Limits](#known-limitations) | Complete |
| Short pitch deck & script | [Live Web Pitch Deck](https://rhaveen-sa.github.io/fieldproof-ai/pitch.html), [docs/pitch.html](docs/pitch.html), [docs/FieldProof_AI_Pitch_Deck.pptx](docs/FieldProof_AI_Pitch_Deck.pptx) & [docs/PITCH_AND_SUBMISSION.md](docs/PITCH_AND_SUBMISSION.md) | Complete |

---

## The problem

Energy consultants inspect home basements that block cellular reception.
Manual form entry slows every visit. Still, rushed reps miss required photos like the house connection box (`HAK`) or bonding bar.
Blurry cabinet shots, pre-1993 `Eternit` asbestos sheets or old `Diazed` screw-in fuses cause `EUR 2,500+` install-day surprises.
Homeowners also give inaccurate guesses about their own heating setup.

Rigid forms that lock the submit button force reps onto paper workarounds.
**FieldProof AI** acts as an advisory assistant: it automates entry, catches defects early and allows submission anytime.

---

## Domain glossary

| Term | Plain meaning |
| :--- | :--- |
| **`Diazed`** | Legacy German screw-in bottle fuse panel; often requires an `EUR 2,500` upgrade (`VDE-AR-N-4100`). |
| **`HAK`** | House connection box (`Hausanschlusskasten`) where utility power enters the basement. |
| **`Eternit` / `TRGS-519`** | Older fiber-cement roof panels that can hold asbestos and trigger `TRGS-519` safety rules. |
| **`TA-LAERM` / `ENWG-14A`** | German heat-pump noise clearance rule (`TA-LAERM`) and controllable load grid rule (`ENWG-14A`). |
| **`GGUF`** | Compact binary model format for offline inference via `llama-server`. |
| **`chdb`** | In-process ClickHouse SQL engine storing local eval metrics without a separate DB server. |

---

## How FieldProof AI works

```text
[Basement Phone / PWA] (/worker)
   |
   +--> Tier 0: Deterministic Canvas & NumPy QA (< 18 ms, 0 AI tokens)
   |      Blur variance · Glare ratio · Brightness · 4-corner finger check · 24x24 nameplate sharpness
   |      Fails? -> Pre-SLM 0 ms short-circuit returns RETAKE_PHOTO immediately
   |
   +--> Tier 1: Local Distil Labs Edge SLM (127.0.0.1:8080, 0 cloud tokens per shot)
   |      Vision tags + Gradium STT/TTS + Fine-tuned Qwen3.5 GGUF on Apple Metal + IndexedDB queue
   |      Flags VDE-AR-N-4100 / TRGS-519 / TA-LAERM / DIN-18015 / ENWG-14A / VDE-AR-N-4105 risks
   |      Syncs clean shots to /api/visits/{visit_id}/photos?run_gemini=false
   |
[Visit Complete -> Office Planner] (/planner)
   |
   +--> Tier 2: End-of-Visit 4-Stage Gemini Verifier (1 call per visit via POST /api/visits/{visit_id}/reconcile)
   |      gemini-4-neon (google-genai >= 3.5.0 Interactions API) reconciles all photos, transcripts & voice notes
   |      Detects "Said != Shows" conflicts · Tavily attaches VDE citations · ClickHouse chdb logs evals
   |      Signature items remain needs_human
   |
[Non-Blocking Report Export + Optional Customer Check Link] (/verify/:token)
          Submit Reonic HQ JSON anytime ("Send Report to Reonic HQ" or "Keep photo anyway")
          Optional 1-tap link lets homeowners send follow-up photos or draw their signature later
```

### 1. Deterministic pixel QA first (zero AI tokens)
Browser `<canvas>` ([canvasQuality.ts](frontend/src/lib/canvasQuality.ts)) and Python NumPy ([vision_tagger.py](backend/app/services/vision_tagger.py)) run five fast math checks first:
- **Laplacian variance blur check** (`blur_ok >= 45.0`)
- **Highlight glare ratio check** (`glare_ratio <= 0.22` at pixel level >= 250)
- **Mean luminance check** (`30.0 <= brightness_mean <= 230.0`)
- **4-corner lens obstruction check** (`obstruction_ok` catches fingertips or dark covers in corners)
- **24x24 inner nameplate acutance check** (`text_legible_ok` catches blurry type plates)

If any check fails, [local_slm.py](backend/app/services/local_slm.py) stops in `0 ms`. It returns `RETAKE_PHOTO` without calling `llama-server`. Clean photos keep only Distil Labs' 4 trained boolean/tag fields so model accuracy stays high.

### 2. Local edge SLM and Gradium voice (`/`, `/worker`)
- **Distil Labs `Qwen3.5` on Apple Metal (`127.0.0.1:8080`):** Visual taggers (`CLIP` or fast pixel heuristics) pair photo tags with field notes for local `llama-server` inference (`serve_local_slm.sh`).
- **Gradium voice pipeline:** [frontend/src/lib/voiceRecorder.ts](frontend/src/lib/voiceRecorder.ts) captures Chrome `.webm` and iOS Safari `.mp4` notes for [backend/app/services/gradium_voice.py](backend/app/services/gradium_voice.py) (`/api/voice/transcribe`), with Web Speech fallback. Hazard alerts speak via `/api/voice/speak` or browser speech.
- **Offline IndexedDB queue ([offlineQueue.ts](frontend/src/lib/offlineQueue.ts)):** Basement captures queue locally in Airplane Mode and sync automatically when online.
- **Advisory site progress:** Section `01` tracks required slots without locking controls. Reps can click **Keep photo anyway** on QA alerts or **Send Report to Reonic HQ** anytime to leave early.

### 3. End-of-visit Gemini verifier and Office Planner (`/planner`)
- Instead of calling cloud vision per shot, **Finish visit & run Gemini verifier** runs `POST /api/visits/{visit_id}/reconcile` **once** after the visit.
- **Google Gemini (`gemini-4-neon`):** Concurrent Stage 1 and Stage 2 tasks extract evidence from all photos, transcripts and voice notes. Stage 3 surfaces `"Said != Shows"` conflicts. Stage 4 fills Reonic's dynamic `h360Offer` schema (`78` items, `18` `Image` slots, `48` photos, `3` transcripts).
- **Human-only signatures:** `Signature` items always stay `needs_human`.
- **Tavily & ClickHouse:** **Tavily** adds live compliance citations to hazards. Embedded **ClickHouse (`chdb`)** logs 10-visit evals, planner overrides and the 9-model Distil curve.

### 4. Non-blocking export and Customer Check Link (`/verify/:token`, `/stage`)
- [ReonicHqExportBar.tsx](frontend/src/features/shared/ReonicHqExportBar.tsx) generates `reonic-h360-site-visit-report-v1` JSON with `submission_mode: "complete"` or `"submitted_with_warnings"` plus `open_warnings`.
- Open warnings appear as amber advisory badges in the office planner review queue so HQ sees every gap immediately.
- Optional `/verify/:token` gives homeowners a 1-tap page to upload a missing photo or draw their signature (`react-signature-canvas`).
- `/stage` shows the Worker Phone and Office Planner side by side.

---

## Benchmarks: Distil Labs 9-model training curve

We tested every model on a held-out **135-row exam** scored by `zai.glm-5.3-low-thinking` (`0.7963` teacher mean across two runs):

| Model | Iteration / Run | `ref-free` Score | Gap Closed | JSON / Pydantic | Hazard Recall / Prec | `photo_action` | Conflict Recall |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Teacher (`zai.glm-5.3-low-thinking`) | `017009b7` / `ad5c00ec` | `0.7963` (`±0.0074`) | Target | `100%` | - | - | - |
| Base `Qwen3.5-0.8B` | zero-shot | `0.0074` (`1/135`) | `0.0%` | - | - | - | - |
| Base `Qwen3.5-2B` | zero-shot | `0.0370` (`5/135`) | `0.0%` | - | - | - | - |
| Base `Qwen3.5-4B` | zero-shot | `0.4296` (`58/135`) | `0.0%` | - | - | - | - |
| Iter 1 `Qwen3.5-0.8B` | `d29d43b7` (`1,503` rows) | `0.5556` (`75/135`) | `69.5%` | `100%` / `98.5%` | `96.5%` / `99.1%` | `97.0%` | `92.0%` |
| Iter 1 `Qwen3.5-2B` | `f29c00d2` (`1,503` rows) | `0.6667` (`90/135`) | `83.1%` | - | - | - | - |
| Iter 2 `Qwen3.5-2B` | `f609dded` (`2,085` rows) | `0.6889` (`93/135`) | `85.9%` | `100%` / `98.5%` | `97.4%` / `98.2%` | `97.0%` | `92.0%` |
| **Iter 2 `Qwen3.5-0.8B` (shipped, runs on the laptop)** | `e4a6aafa` (`774 MiB` `Q8_0`) | **`0.7778` (`105/135`)** | **`97.7%`** | `100%` / `100%` | **`100.0%`** / `98.3%` | `97.8%` | `92.0%` |
| Iter 2 `Qwen3.5-4B` (research result, too big for a 16 GB laptop by default) | `0f07dac5` (`2,583 MiB` `Q4_K_M`) | **`0.8963` (`121/135`)** | **`127.3%`** (`+10.0` vs teacher) | **`100%` / `100%`** | **`100.0%` (`115/115`) / `100.0%`** | **`99.3%`** | **`100.0%` (`25/25`)** |

Additional verification suites:
- **End-to-end evals (`evals/run_evals.py`):** `10/10` synthetic ground-truth visits pass `100.00%` across `32` offline checks (`1,252 ms` avg live `Q6_K` M4 latency).
- **Backend API & unit tests (`pytest`):** `60/60` tests pass across contracts, dynamic schema, deterministic CV, local SLM, Gemini, Gradium, Tavily, isolated disk cache and all 6 partner integrations.
- **Mobile & desktop QA (`npm run test:mobile`):** `51/51` Playwright checks pass on `iPhone 15` WebKit, `Pixel 7` Android Chromium and `Desktop Chromium`. They cover all routes (including `/pitch`), uploads, Airplane Mode and Reonic `#1..#3` loading.
- **5-judge expert panel ([docs/JUDGE_PANEL_EVALUATION.md](docs/JUDGE_PANEL_EVALUATION.md)):** Round 2 score rose from `78.0/100` to `94.4/100` across VDE/SHK, Edge AI, Swiss UX, Reonic VC and Security reviewers.

---

## Partner technologies used

| Partner | Role in FieldProof AI |
| :--- | :--- |
| **Reonic** | Native `schema.json` parser (`78` items, `18` slots, `48` photos, `3` transcripts), evidence links, conflict review and HQ JSON export |
| **Distil Labs** | Fine-tuned offline `Qwen3.5-0.8B` (`0.7778`, close to the `0.7963` teacher) served on Apple M4 Metal. A `Qwen3.5-4B` (`0.8963`) exists as an opt-in research build. |
| **Google DeepMind (Gemini)** | End-of-visit 4-stage reconciliation using `gemini-4-neon` via official `google-genai >= 3.5.0` Interactions API |
| **Gradium** | Live mic transcription (`STT`) across Chrome/iOS audio formats and spoken hazard alerts (`TTS`) |
| **ClickHouse** | Embedded `chdb` analytics storing eval benchmarks, override diffs and the 9-model Distil curve |
| **Tavily** | Real-time German VDE, TRGS-519, TA-LAERM, DIN-18015 and EnWG §14a rule citations |

---

## Repository structure

```text
fieldproof-ai/
├── contracts/                   Typed Pydantic v2 schemas shared by backend, distil and evals
├── backend/                     FastAPI server (18+ routes), dynamic Reonic engine, deterministic CV, Gemini, Gradium, Tavily & chdb
├── frontend/                    Vite + React + TS + Tailwind offline PWA + Capacitor shell + Playwright mobile QA
├── distil/                      Distil Labs datasets (v1/v2), 9-model run-log, M4 merge/quantize & serve scripts
├── data/
│   ├── sample-reonic-challenge/ Synthetic schema and 10 diagnostic JPEGs for automated tests
│   └── reonic-challenge/        Official unpacked Reonic challenge pack (schema, 48 photos, 3 transcripts)
├── evals/                       10 synthetic ground-truth visits and ClickHouse benchmark runner
├── scripts/                     Reonic pack verifier (verify_reonic_pack.py), partner proof & demo reset (demo_reset.sh)
└── docs/                        Architecture, 5-judge evaluation, Simon design suggestions, pitch deck, runbook & build plan
```

---

## Quick start

### 1. Environment setup
```bash
cp .env.example .env
# Optional keys: GEMINI_API_KEY, TAVILY_API_KEY, GRADIUM_API_KEY, REONIC_DATA_DIR
# Services run cleanly in deterministic local fallback mode when keys are blank.
```

### 2. Start Python backend (Python 3.12 via `uv`)
```bash
uv sync --python 3.12
uv run uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

### 3. Start frontend PWA (`http://localhost:5173`)
```bash
cd frontend
npm install
npm run dev
```
Routes:
- `/` or `/worker`: On-Site Consultant Copilot (advisory progress, live mic, deterministic QA, local SLM audit, non-blocking HQ submit)
- `/planner`: Office Planner Cockpit + Real Reonic `#1..#3` Switcher + ClickHouse Eval Lab
- `/stage`: 1-click split view (Worker Phone + Office Planner)
- `/checklist-preview`: Full Reonic `h360Offer` populated checklist view
- `/pitch`: Redirects to `pitch.html` (Live Web Pitch Deck; press `F` fullscreen, `N` notes, `G` grid, `Cmd+P` PDF)
- `/verify/:token`: Optional post-visit homeowner photo and human signature pass
- `/design-preview`: Isolated design system sandbox

### 4. Run linters, tests and evals
```bash
uv run ruff check contracts backend evals scripts/verify_reonic_pack.py
uv run python distil/scripts/validate_dataset.py
uv run python scripts/verify_reonic_pack.py data/reonic-challenge
uv run pytest -v
uv run python evals/run_evals.py
cd frontend && npm run typecheck && npm run build
```

### 5. Optional: Local Apple Silicon SLM (`llama-server`)
On 16 GB Apple Silicon Macs, `0.8B Q8_0` (`774 MiB`) serves as the safe default (`SLM_CTX_SIZE=2048`, `SLM_PARALLEL=1`, single instance guard):
```bash
./distil/scripts/serve_local_slm.sh            # Safe default: 0.8B Q8_0 (~2.5s)
SLM_TIER=4b ./distil/scripts/serve_local_slm.sh # Opt-in 4B research build, Q4_K_M (-ngl 20 GPU layer cap)
```

---

## Synthetic and public image note

- `data/reonic-challenge/` holds the official Big Berlin Hack Reonic challenge dataset (`schema.json`, `48` site photos, `3` call transcripts).
- `data/sample-reonic-challenge/`, `evals/` and `distil/dataset-uploads/` contain synthetic diagnostic JPEGs, synthetic transcripts and synthetic JSON traces built for verification.
- This repository stores zero real homeowner personal data.

---

## Known limitations

1. **Structured edge input locally:** Local `Qwen3.5` models inspect extracted visual tags (`CLIP` or fast pixel heuristics) plus voice notes under `3s` on device. Full image reconciliation runs online once via `gemini-4-neon`.
2. **Closed panels and sealed boxes:** Vision cannot see behind shut metal doors or sealed utility boxes (`HAK`). FieldProof asks `OPEN_COVER_AND_RETAKE` or `ASK_MAIN_FUSE_RATING` instead of guessing fuse amps.
3. **Conservative pixel thresholds:** Heavy glare on curved metal plates can trigger false blur alerts on the 24x24 acutance metric. Non-blocking export lets the consultant override and submit immediately.
4. **Apple Silicon 16 GB RAM limit:** `Qwen3.5-4B` (`2.58 GB`) requires `-ngl 20` capping and takes `~11-12s` per shot. Keep `SLM_TIER=0.8b` (`774 MiB`, `~2.5s`) active on site.
5. **Human-only signatures:** AI never fills `Signature` fields. They remain `needs_human` until signed by a person on site or via `/verify/:token`.
