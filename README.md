# FieldProof AI

**FieldProof AI** (*Offline Site-Visit Audit Agent*) is an offline-first on-site consultant checklist copilot for residential solar PV, battery, heat pump, wallbox, HEMS, and grid-registration site visits.  
Built for the **Reonic: Site Visit Copilot** track at Big Berlin Hack 2026.

- **Repository:** https://github.com/rhaveen-sa/fieldproof-ai
- **Live Offline PWA (GitHub Pages):** https://rhaveen-sa.github.io/fieldproof-ai/
- **Designer Sandbox (`/design-preview`):** https://rhaveen-sa.github.io/fieldproof-ai/design-preview

## The problem
Energy consultants inspect homes inside concrete basements with zero cell signal.
Junior reps take blurry photos, miss critical shots (such as the house connection box or equipotential bonding bar), and overlook expensive hazards (old Diazed screw-fuse cabinets, pre-1993 asbestos roofs, or narrow heat-pump clearances).
Homeowners also give wrong guesses about their own heating equipment.
One missed photo forces a second site drive. One missed meter-cabinet upgrade adds EUR 2,500 on install day.

## How FieldProof AI works (Hybrid Offline Edge + Online Reconciliation)
1. **On-Site Consultant Checklist Copilot (`/`, `/worker`, offline PWA + loopback):**
   - Browser HTML5 `<canvas>` checks photo blur, glare, and brightness in under 30 ms.
   - Local Python edge service tags equipment type (`openai/clip-vit-base-patch32` or fast heuristic mode).
   - Fine-tuned **Distil Labs SLMs** running locally on Apple M4 Metal via `llama-server` (`127.0.0.1:8080`, `./distil/scripts/serve_local_slm.sh`):
     - **Champion `Qwen3.5-4B` (`0f07dac5`, `Q4_K_M`, 2.58 GB):** **`89.63%`** judge score (**+10.0 pts** above the `zai.glm-5.3-low-thinking` teacher at `79.63%`), **`100.0%`** hazard recall/precision (`115/115`), **`100.0%`** conflict recall (`25/25`), **`100.0%`** JSON & Pydantic valid.
     - **Mobile / Ultra-Fast `Qwen3.5-0.8B` (`e4a6aafa`, `Q8_0`, 774 MiB, safe default):** **`77.78%`** judge score (**97.7%** of teacher gap closed, **105x** over base), **`100.0%`** hazard recall, `~2.5s` end-to-end on M4 Metal.
   - Flags `VDE-AR-N-4100`, `TRGS-519`, `TA-LAERM`, `DIN-18015`, `ENWG-14A`, and `VDE-AR-N-4105` hazards + missing dependent photos, queues captures in IndexedDB when offline, and enforces a **Pre-Departure Gate** before exporting the verified report to Reonic HQ.
   - **Gradium** voice adapter reads the next action out loud and transcribes field voice notes.
2. **Office Planner Desktop Mode (`/planner`, online reconciliation):**
   - **Dynamic Reonic Engine** parses both `data/sample-reonic-challenge/` and the real 78-slot, 48-photo, 3-transcript `data/reonic-challenge/` pack (`Block -> Segment -> Item`, `parts[]`, `conditionalAction`, `h360Installation`, all 7 Reonic item types while keeping `Signature` strictly `needs_human`).
   - **Gemini 4-Stage Pipeline (`gemini-4-neon` via official `google-genai >= 3.5.0` Interactions API)** runs concurrent Stage 1+2 photo/transcript extraction, detects "Homeowner Said vs Photo Shows" conflicts side by side, and fills the active checklist incrementally (`5/5` live visits `100.00%` flags & conflicts).
   - **Tavily** attaches cited German compliance references (`VDE-AR-N-4100`, `VDE-AR-N-4105`, `TRGS-519`, `TA-LAERM`, `DIN-18015`, `ENWG-14A`) to flagged hazards.
   - **ClickHouse (`chdb`)** stores 5 synthetic benchmark runs, planner override diffs, and the full 9-model Distil Labs held-out progression in the Eval Lab.
3. **Optional Customer Check Link (`/verify/:token`) & Split Stage (`/stage`):**
   - Optional post-visit link if homeowner confirmation or human `Signature` (`react-signature-canvas`) is needed after departure.
   - `/stage` puts the On-Site Consultant Phone and Office Planner Cockpit side by side for live demos.

## Partner technologies used
| Partner | Role in FieldProof AI |
| :--- | :--- |
| **Reonic** | Native `checklist.types.ts` dynamic `schema.json` engine (78 slots, 48 real photos, 3 transcripts), evidence grounding, Pre-Departure Gate & HQ JSON export |
| **Distil Labs** | Fine-tuned offline `Qwen3.5-4B` (`0.8963` Champion) & `Qwen3.5-0.8B` (`0.7778` Mobile Winner) GGUF models on Apple M4 Metal |
| **Google DeepMind (Gemini)** | 4-stage online multimodal pipeline using `gemini-4-neon` and official `google-genai` Interactions API |
| **Gradium** | On-site voice note transcription (STT) and spoken basement hazard prompts (TTS) |
| **ClickHouse** | Embedded `chdb` analytics store for 5-visit eval benchmarks, 9-model Distil progression & human override diffs |
| **Tavily** | Real-time German VDE/TRGS/TA-LAERM/DIN/EnWG §14a compliance snippet lookup |

## Repository layout
```text
fieldproof-ai/
├── contracts/                   Typed Pydantic v2 schemas shared across backend, distil and evals
├── distil/                      Distil Labs dataset bundles (v1/v2), run log, M4 merge/quantize & serve scripts
├── data/
│   ├── sample-reonic-challenge/ Mock Reonic schema and 10 diagnostic JPEGs for automated tests
│   └── reonic-challenge/        Official unpacked Reonic challenge pack (schema, 48 photos, 3 transcripts)
├── backend/                     FastAPI server, dynamic Reonic engine, Gemini 4-stage pipeline, local SLM & tests
├── evals/                       5 synthetic ground-truth site visits and ClickHouse benchmark runner
├── frontend/                    Vite + React + TypeScript + Tailwind + Offline PWA + Capacitor app
├── scripts/                     Reonic pack verifier (`verify_reonic_pack.py`) & stage reset (`demo_reset.sh`)
└── docs/                        Designer Issue #1 brief, design guide, and live demo runbook
```

## Quick start

### 1. Configure environment
```bash
cp .env.example .env
# Optional: set GEMINI_API_KEY (gemini-4-neon), TAVILY_API_KEY, GRADIUM_API_KEY, REONIC_DATA_DIR.
# Every service runs cleanly in deterministic local fallback mode when keys are blank.
```

### 2. Start Python backend (Python 3.12 via `uv`)
```bash
uv sync --python 3.12
uv run uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

### 3. Start Vite + React + TypeScript PWA frontend
```bash
cd frontend
npm install
npm run dev
```
Open:
- `http://localhost:5173/` or `/worker` (On-Site Consultant Checklist Copilot + Pre-Departure Gate)
- `http://localhost:5173/planner` (Office Planner Cockpit + Real Reonic Switcher + ClickHouse Eval Lab)
- `http://localhost:5173/stage` (1-Click Split Stage)
- `http://localhost:5173/verify/demo` (Optional Customer Check Pass + Signature Pad)
- `http://localhost:5173/design-preview` (Isolated Design System Sandbox — zero backend required)

### 4. Run checks, tests and eval harness
```bash
uv run ruff check contracts backend evals scripts/verify_reonic_pack.py
uv run python distil/scripts/validate_dataset.py
uv run python scripts/verify_reonic_pack.py data/reonic-challenge
uv run pytest -v
uv run python evals/run_evals.py
```

### 5. Optional: Start local offline Apple M4 SLM (`llama-server`)
```bash
./distil/scripts/serve_local_slm.sh            # Safe default: 0.8B Q8_0 (774 MiB, ~2.5s)
SLM_TIER=4b ./distil/scripts/serve_local_slm.sh # Champion 4B Q4_K_M (-ngl 20 capped for 16 GB Macs)
```
