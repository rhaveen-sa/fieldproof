# FieldProof

FieldProof is an offline-first site-visit audit copilot for residential solar PV, battery, heat pump and wallbox installations.
We built FieldProof for the **Reonic: Site Visit Copilot** track at Big Berlin Hack 2026.

## The problem
Energy consultants inspect homes inside concrete basements with zero cell signal.
Junior reps take blurry photos, miss critical shots (such as the house connection box) and overlook expensive hazards (old Diazed screw-fuse cabinets or pre-1993 asbestos roofs).
Homeowners also give wrong guesses about their own heating equipment.
One missed photo forces a second site drive. One missed meter-cabinet upgrade adds EUR 2,500 on install day.

## How FieldProof works (3-screen hybrid architecture)
1. **Worker Basement Phone Mode (`/worker`, offline loopback):**
   - Browser Canvas checks photo blur, glare and brightness in under 30 ms.
   - Local Python edge service tags equipment type (`openai/clip-vit-base-patch32` or fast heuristic mode).
   - Fine-tuned **Distil Labs SLM** (`Qwen3.5-2B` quantized via `llama-server` on `127.0.0.1:8080`, with deterministic rule fallback before weights load) audits the capture against active `schema.json` slots and English/German shorthand notes (`HAK`, `SLS`, `APZ`, `ZSK`, `PAS`, `WP`, `BWWP`, `Eternit`).
   - Returns strict JSON flagging VDE-AR-N 4100, TRGS 519 and TA Laerm hazards plus missing dependent photos.
   - **Gradium** voice adapter reads the next action out loud and transcribes field voice notes.
2. **Office Planner Desktop Mode (`/planner`, online reconciliation):**
   - **Dynamic Reonic Engine** parses any `schema.json` (`Block -> Segment -> Item`), evaluates `show_if` visibility rules and supports all 7 Reonic item types while keeping `Signature` as `needs_human`.
   - **Gemini 4-Stage Pipeline (`gemini-4-hydrogen` via `google-genai` Interactions API)** sorts photos into Image slots, extracts transcript claims with verbatim quotes, flags "Homeowner Said vs Photo Shows" conflicts side by side and fills the active checklist incrementally.
   - **Tavily** attaches cited German compliance references (`VDE-AR-N 4100`, `VDE-AR-N 4105`, `TRGS 519`, `TA Laerm`) to flagged hazards.
   - **ClickHouse (`chdb` + optional Cloud)** stores 5 synthetic ground-truth benchmark runs and planner override diffs in the Eval Lab.
3. **Customer Check Link (`/verify/[token]`, homeowner mobile):**
   - Planner generates one verification link for `missing` or `conflict` checklist items.
   - Homeowner answers plain questions, uploads a photo checked live for blur/glare/brightness and signs the human `Signature` pad.

## Partner technologies used
| Partner | Role in FieldProof |
| :--- | :--- |
| **Reonic** | Dynamic `schema.json` checklist engine, evidence grounding, conflict detection and Customer Check Link |
| **Distil Labs** | Fine-tuned offline `Qwen3.5-2B` and `Qwen3.5-0.8B` edge audit SLM (`distil/dataset-uploads/v1/`) |
| **Google DeepMind (Gemini)** | 4-stage online multimodal pipeline using `gemini-4-hydrogen` and `google-genai` Interactions API |
| **Gradium** | On-site voice note transcription (STT) and spoken basement hazard prompts (TTS) |
| **ClickHouse** | Embedded `chdb` analytics store for 5-visit eval benchmarks and human override diffs |
| **Tavily** | Real-time German VDE/TRGS/TA Laerm compliance snippet lookup |
| **Aikido** | Repo secret and static security scan before final submission |

## Repository layout
```text
fieldproof/
├── contracts/                  Typed Pydantic schemas shared across backend, distil and evals
├── distil/                     Distil Labs dataset bundle, config, seed rows and validator
├── data/sample-reonic-challenge/ Dynamic-compatible sample Reonic schema, transcripts and test images
├── backend/                    FastAPI server, dynamic checklist engine, edge SLM and partner adapters
├── evals/                      5 synthetic ground-truth site visits and ClickHouse benchmark runner
├── frontend/                   Next.js App Router app (design-system sandbox + 3 product screens)
└── docs/                       Designer Issue #1 brief and architecture notes
```

## Quick start

### 1. Configure environment
```bash
cp .env.example .env
# Optional: set GEMINI_API_KEY, TAVILY_API_KEY, GRADIUM_API_KEY and REONIC_DATA_DIR.
# Every service runs in deterministic local fallback mode when keys are blank.
```

### 2. Start Python backend (Python 3.12 via `uv`)
```bash
uv sync --python 3.12
uv run uvicorn backend.app.main:app --reload --port 8000
```

### 3. Start Next.js frontend
```bash
cd frontend
npm install
npm run dev
```
Open:
- `http://localhost:3000/` (Landing hub)
- `http://localhost:3000/worker` (Worker Basement Phone Mode)
- `http://localhost:3000/planner` (Office Planner Desktop Mode + Eval Lab)
- `http://localhost:3000/design-preview` (Isolated design system sandbox)

### 4. Run tests and 5-visit benchmark
```bash
uv run pytest
uv run python distil/scripts/validate_dataset.py
uv run python evals/run_evals.py
```

## Known limitations
- Until the Distil Labs GPU training job runs and `llama-server` serves the quantized `.gguf` file on `127.0.0.1:8080`, the offline edge audit falls back to a deterministic rule engine matching the exact 6-key JSON contract.
- When `GEMINI_API_KEY`, `TAVILY_API_KEY` or `GRADIUM_API_KEY` are blank, those adapters return transparent `mode: "fallback"` responses so the full workflow stays runnable offline.
- Real Reonic starter images and schemas load automatically when `REONIC_DATA_DIR` points to the unpacked `reonic-challenge/` directory.
