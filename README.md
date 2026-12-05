# FieldProof AI

**A site-visit copilot for Reonic. It fills the Reonic checklist from the visit photos and the conversation, shows the proof for every answer and flags what is missing or does not match. Before install day.**

[![Live app](https://img.shields.io/badge/Live_app-open-ff5500)](https://rhaveen-sa.github.io/fieldproof-ai/)
[![Pitch deck](https://img.shields.io/badge/Pitch_deck-open-111111)](https://rhaveen-sa.github.io/fieldproof-ai/pitch.html)
[![Demo video](https://img.shields.io/badge/Demo_video-2_min-ff5500)](https://github.com/rhaveen-sa/fieldproof-ai/releases/download/demo-video-2026-11-29/fieldproof-demo-2min.mp4)
![Backend tests](https://img.shields.io/badge/backend_tests-72%2F72-2ea44f)
![Browser tests](https://img.shields.io/badge/browser_tests-68%2F68_on_4_devices-2ea44f)
[![Aikido](https://img.shields.io/badge/Aikido-0_open_issues-2ea44f)](docs/AIKIDO_SCAN.md)
![Offline model](https://img.shields.io/badge/offline_model-0.7%25_%E2%86%92_77.8%25-ff5500)

> **Judges, start here.**
> **Watch:** [2-minute demo video](https://github.com/rhaveen-sa/fieldproof-ai/releases/download/demo-video-2026-11-29/fieldproof-demo-2min.mp4)
> **Try it:** [Field App (consultant)](https://rhaveen-sa.github.io/fieldproof-ai/worker) · [Office Desk (planner, real Reonic visit 1)](https://rhaveen-sa.github.io/fieldproof-ai/planner?visit=reonic_1) · [Reonic HQ report](https://rhaveen-sa.github.io/fieldproof-ai/checklist-preview) · [Homeowner Link](https://rhaveen-sa.github.io/fieldproof-ai/verify/demo) · [Stage view](https://rhaveen-sa.github.io/fieldproof-ai/stage?visit=reonic_1)
> **Proof:** [Partner proof](docs/PARTNER_PROOF.md) · [Aikido security scan](docs/AIKIDO_SCAN.md) · [Verified numbers](docs/FACTS.md) · [Demo script](docs/DEMO_SCRIPT.md) · [Pitch deck](https://rhaveen-sa.github.io/fieldproof-ai/pitch.html)

Built for the **Reonic: Site Visit Copilot** track at Big Berlin Hack 2026.

## Product tour: one real visit, every view (2 minutes, nothing to install)

**Watch first:** [2-minute demo video](https://github.com/rhaveen-sa/fieldproof-ai/releases/download/demo-video-2026-11-29/fieldproof-demo-2min.mp4). A consultant photographs an old fuse box in a basement with no signal. FieldProof flags the EUR 2,500 risk on site and fills the Reonic checklist with proof for every answer. The planner then sees real Reonic visit 1: an asbestos roof the homeowner called clay tiles, and 6 risks worth EUR 8,550 found before install day.

Real Reonic visit 1 is already filled in, with its photos and conversation. Open the links in order:

| # | View | Who | What to look at |
| :--- | :--- | :--- | :--- |
| 1 | [Field App](https://rhaveen-sa.github.io/fieldproof-ai/worker) | Consultant on site | Start the visit, take photos, see the instant warnings |
| 2 | [Office Desk](https://rhaveen-sa.github.io/fieldproof-ai/planner?visit=reonic_1) | Planner | The filled checklist, the proof for every answer, the tile-vs-asbestos conflict and 6 risks worth EUR 8,550 |
| 3 | [Reonic HQ report](https://rhaveen-sa.github.io/fieldproof-ai/checklist-preview) | Reonic HQ | A complete Reonic checklist, segment by segment |
| 4 | [Homeowner check](https://rhaveen-sa.github.io/fieldproof-ai/verify/visit_01) | Homeowner | Add a missing photo and sign |
| 5 | [Side by side](https://rhaveen-sa.github.io/fieldproof-ai/stage?visit=reonic_1) | Everyone | Field App and Office Desk on one screen |


<table>
  <tr>
    <td align="center" width="33%"><img src="docs/assets/screenshots/worker-start.png" width="260" alt="Start screen of the worker app"><br><sub><b>1. Start the visit</b><br>On the phone, also offline.</sub></td>
    <td align="center" width="33%"><img src="docs/assets/screenshots/worker-hazard.png" width="260" alt="Offline warning: old fuse box must be replaced, extra cost about 2,500 euros"><br><sub><b>2. Warning on the spot</b><br>The trained local model runs with no internet.</sub></td>
    <td align="center" width="33%"><img src="docs/assets/screenshots/verify.png" width="260" alt="Customer page to send a missing photo and sign"><br><sub><b>3. Customer link</b><br>Missing photos and the signature come later.</sub></td>
  </tr>
</table>

<p align="center"><img src="docs/assets/screenshots/planner.png" width="900" alt="Office Desk with real Reonic visit 1: site photos, 2 conflicts, 6 risks worth 8,550 euros and the proof for each answer"><br>
<sub><b>4. Office Desk, real Reonic visit 1.</b> Site photos, the filled checklist and the proof for each answer. The owner said clay tiles. The photos show fibre cement panels (possible asbestos). 6 risks worth €8,550 on one visit.</sub></p>

## The problem

After every site visit, someone fills out the Reonic checklist by hand. It is slow, and costly things get missed: an old meter cabinet, an asbestos roof, a photo nobody took. On real Reonic visit 1, FieldProof found 6 risks worth EUR 8,550 before install day.

## What it does

| Step | Who | What happens |
| :--- | :--- | :--- |
| 1. A visit happens | Consultant, **Field App** | Takes photos and talks to the homeowner, as always. Each photo is checked at once for blur, glare or a finger on the lens. Works with no signal. |
| 2. The checklist fills itself | Planner, **Office Desk** | The online review reads the photos and the conversation and fills the Reonic checklist. Every answer links to its photo or its line in the conversation. Photos go to the right slots. |
| 3. Gaps and conflicts | Planner, **Office Desk** | Flags missing photos, missing answers and owner-vs-photo mismatches, for example "clay tiles" said but fibre cement seen. The planner fixes it in one click and the checklist updates. |
| 4. Report and sign-off | Reonic HQ and homeowner | The planner exports the filled checklist for Reonic HQ. The homeowner sends a missing photo and signs by link. The AI never signs. |

```mermaid
flowchart LR
  A["Phone in the basement<br/>(no signal)"] --> B["Photo check<br/>blur, glare, finger"]
  B --> C["Trained local model<br/>Distil Labs, offline"]
  C --> D["Spoken warning<br/>Gradium"]
  C --> E["Visit back online"]
  E --> F["One online review<br/>4 stages, once per visit"]
  F --> G["Planner: checklist with proof<br/>and owner-vs-photo mismatches"]
  G --> H["Report to Reonic HQ"]
  G --> I["Customer link<br/>missing photo + signature"]
  F -. results .-> J[("ClickHouse<br/>test results")]
```

**On site, with no signal:** a small model trained with Distil Labs warns about an old fuse box or an asbestos roof in about 1.5 seconds. Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/FACTS.md](docs/FACTS.md).

**Links:** [Live app](https://rhaveen-sa.github.io/fieldproof-ai/) · [Pitch deck](https://rhaveen-sa.github.io/fieldproof-ai/pitch.html) · [Pitch and submission pack](docs/PITCH_AND_SUBMISSION.md) · [Demo runbook](docs/DEMO_RUNBOOK.md) · [Partner proof](docs/PARTNER_PROOF.md) · [Aikido scan](docs/AIKIDO_SCAN.md) · [Rules for agents](AGENTS.md)

## Open every screen

FieldProof has three apps for three people. Each link opens one of them.

#### 1. Field App: for the consultant on site (phone, works offline)

| Screen | What you do there | Live app | On the laptop |
| :--- | :--- | :--- | :--- |
| Site visit | Take photos, speak notes, get warnings, send the report | [Open](https://rhaveen-sa.github.io/fieldproof-ai/worker) | [127.0.0.1:5173/worker](http://127.0.0.1:5173/worker) |

#### 2. Office Desk: for the planner and Reonic HQ (laptop, online)

| Screen | What you do there | Live app | On the laptop |
| :--- | :--- | :--- | :--- |
| Planner desk (real Reonic visit 1) | Site photos, the filled checklist, proof for each answer, the tile-vs-asbestos conflict and 6 risks worth EUR 8,550. Send the report to Reonic HQ | [Open](https://rhaveen-sa.github.io/fieldproof-ai/planner?visit=reonic_1) | [127.0.0.1:5173/planner?visit=reonic_1](http://127.0.0.1:5173/planner?visit=reonic_1) |
| Reonic HQ report | See the filled Reonic checklist that HQ gets | [Open](https://rhaveen-sa.github.io/fieldproof-ai/checklist-preview) | [127.0.0.1:5173/checklist-preview](http://127.0.0.1:5173/checklist-preview) |

#### 3. Homeowner Link: for the customer (any phone, no login)

| Screen | What you do there | Live app | On the laptop |
| :--- | :--- | :--- | :--- |
| Homeowner check | Send a missing photo and sign the visit | [Open](https://rhaveen-sa.github.io/fieldproof-ai/verify/demo) | [127.0.0.1:5173/verify/demo](http://127.0.0.1:5173/verify/demo) |

The homeowner gets this link from the planner (**Generate Optional Customer Check Link**). It is a separate page. It shows only that one visit.

#### For judges

| Screen | What it shows | Live app | On the laptop |
| :--- | :--- | :--- | :--- |
| Test results | Every test run, stored in ClickHouse | [Open](https://rhaveen-sa.github.io/fieldproof-ai/analytics) | [127.0.0.1:5173/analytics](http://127.0.0.1:5173/analytics) |
| Stage view | Field App and Office Desk side by side | [Open](https://rhaveen-sa.github.io/fieldproof-ai/stage?visit=reonic_1) | [127.0.0.1:5173/stage?visit=reonic_1](http://127.0.0.1:5173/stage?visit=reonic_1) |
| Pitch deck | The pitch | [Open](https://rhaveen-sa.github.io/fieldproof-ai/pitch.html) | [127.0.0.1:5173/pitch](http://127.0.0.1:5173/pitch) |
| Backend API | Every visit the backend holds (developers) | not public | [127.0.0.1:8000/docs](http://127.0.0.1:8000/docs) |

The live app runs without the laptop backend. It uses saved results for Reonic visits 1 to 3. To use your laptop backend from a phone, open the app with `?api=https://<your-laptop-address>:8000`.

### Where the data goes

All screens talk to one server: the FastAPI backend on the laptop (`127.0.0.1:8000`). There is no second server.

1. **Consultant takes a photo.** The phone checks it offline. Then it sends the photo and the note to the backend, on visit `visit_01`.
2. **Consultant taps "Check flagged points", then "Confirm & send" (or "Send anyway").** The phone saves the checklist for the office. The online review (`POST /api/visits/{visit_id}/reconcile`) runs after the visit. The worker screen has no button for it today.
3. **Planner opens `/planner`.** The planner shows answers, photos as proof and owner-vs-photo mismatches. Each planner fix is saved to ClickHouse (laptop and Cloud). Open `/planner?visit=visit_01` to see the photos the consultant just took. Add `&reset=true` to start the visit fresh.
4. **"Send Report to Reonic HQ"** shows the report that Reonic HQ gets: the filled checklist as Reonic JSON. You can see it, copy it or download it. Today the button does not post to a Reonic server. It connects to the Reonic API with one call when HQ opens an intake endpoint. `/checklist-preview` shows the filled checklist the way Reonic HQ sees it.

**Check it yourself:** open [127.0.0.1:8000/docs](http://127.0.0.1:8000/docs) and run `GET /api/visits` to see every visit the backend holds.

Visits live in the backend memory. A backend restart clears new worker data. Reonic visits 1 to 3 always reload from the disk cache.

## Reonic submission checklist

| Requirement | Where to inspect | Status |
| :--- | :--- | :--- |
| Working demo & fallback plan | Live PWA `/stage` plus [docs/DEMO_RUNBOOK.md](docs/DEMO_RUNBOOK.md) (Tier 2 loopback & MP4 backup clips) | Ready |
| Setup, pipeline, image note & limits | [Quick start](#quick-start), [Architecture](#how-fieldproof-ai-works), [Image note](#synthetic-and-public-image-note), [Limits](#known-limitations) | Complete |
| Short pitch deck & script | [Live Web Pitch Deck](https://rhaveen-sa.github.io/fieldproof-ai/pitch.html), [docs/pitch.html](docs/pitch.html) & [docs/PITCH_AND_SUBMISSION.md](docs/PITCH_AND_SUBMISSION.md) | Complete |

---

## Why consultants need it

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
   +--> Tier 2: End-of-visit online review, 4 stages, once per visit (POST /api/visits/{visit_id}/reconcile)
   |      gemini-4-neon (google-genai >= 3.5.0 Interactions API) reconciles all photos, transcripts & voice notes
   |      Detects "Said != Shows" conflicts · Tavily attaches VDE citations · ClickHouse chdb logs evals
   |      Signature items remain needs_human
   |
[Non-Blocking Report Export + Optional Customer Check Link] (/verify/:token)
          Worker sends anytime ("Check flagged points" -> "Send anyway"); planner exports via "Send Report to Reonic HQ"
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
- **One-view form (Step 1 of 2):** Every checklist question and required photo is one form. A **Next** control opens the next open photo or question. Reps can tap **Keep photo anyway** on photo-check alerts.
- **Review and send (Step 2 of 2):** **Check flagged points** lists critical points first (risks, mismatches, missing photos) and then **Can follow later** (photo quality, signature). Each point links back to the row where it is fixed. **Confirm & send** (or **Send anyway** with open points) plays a 1 s send and ends on **Checklist sent to the office**. Nothing is locked.

### 3. End-of-visit online review and Office Planner (`/planner`)
- Instead of calling cloud vision per shot, `POST /api/visits/{visit_id}/reconcile` runs **once** after the visit. The planner loads the result (real Reonic visits 1 to 3 come from the cache). The worker screen has no button for this step.
- **Model (Google Gemini `gemini-4-neon` today, see the partner table):** Concurrent Stage 1 and Stage 2 tasks extract evidence from all photos, transcripts and voice notes. Stage 3 surfaces `"Said != Shows"` conflicts. Stage 4 fills Reonic's dynamic `h360Offer` schema (`78` items, `18` `Image` slots, `48` photos, `3` transcripts).
- **Human-only signatures:** `Signature` items always stay `needs_human`.
- **Tavily & ClickHouse:** **Tavily** adds live compliance citations to hazards. Embedded **ClickHouse (`chdb`)** logs 5-visit evals, planner overrides and the 9-model Distil curve.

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
- **End-to-end evals (`evals/run_evals.py`):** `10/10` synthetic ground-truth visits pass `100.00%` of slot, hazard, conflict and schema checks.
- **Backend API & unit tests (`pytest`):** `74/74` tests pass across contracts, dynamic schema, deterministic CV, local SLM, Gemini, Gradium and Tavily.
- **Mobile browser QA (`npm run test:mobile`):** `68/68` Playwright checks pass on `iPhone 15` WebKit, mobile Chromium, Android `Pixel 7` and desktop Chrome. They cover all routes (including `/pitch`), uploads, advisory warnings and offline mode.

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
├── evals/                       5 synthetic ground-truth visits and ClickHouse benchmark runner
├── scripts/                     Reonic pack verifier (verify_reonic_pack.py) & 1-command stage reset (demo_reset.sh)
└── docs/                        Pitch & submission pack, web deck (pitch.html), demo runbook, build plan and UI spec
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
- `/planner`: Office planner. Opens a sample visit (hand-filled sample data with site photos). Pick a visit with `?visit=reonic_1` (to `reonic_3`) or `?visit=visit_01` (to `visit_05`)
- `/analytics`: ClickHouse Eval Lab
- `/stage`: 1-click split view (Worker Phone + Office Planner)
- `/checklist-preview`: Full Reonic `h360Offer` populated checklist view
- `/pitch`: Redirects to `pitch.html` (Live Web Pitch Deck; arrow keys move, press `F` fullscreen, `Cmd+P` PDF)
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
