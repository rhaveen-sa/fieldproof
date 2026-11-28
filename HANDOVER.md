# FieldProof AI — Handover and Shared Cowork Log

**Product:** **FieldProof AI** (*Offline Site-Visit Audit Agent*)  
**Last updated:** 2026-11-28 21:24 CET  
**Hard deadline:** Sunday, Nov 29, 2026 at 14:00 CET  
**Primary track:** Reonic: Site Visit Copilot (EUR 2,500 + EUR 10,000 Finals)  
**Repository:** `https://github.com/rhaveen-sa/fieldproof`  
**Live GitHub Pages:** `https://rhaveen-sa.github.io/fieldproof/` (Designer sandbox: `https://rhaveen-sa.github.io/fieldproof/design-preview`)  
**Collaborators:** `@rhaveen-sa` (Engineering & Orchestration), `@simonlampertcreativellc` (Design System & UI)

---

## Completed on `main`

### 1. Backend Core, 4-Stage Pipeline, Evals & Tests — Merged in PR `#3` (`18ee501`)
- **4-stage online reconciliation pipeline (`backend/app/services/gemini_pipeline.py`):** Official `google-genai >= 3.5.0` Interactions API (`client.interactions.create`, default `gemini-4-neon`) + full deterministic EN/DE fallback across Stage 1 (photo slot sorting + quality gating + visible facts), Stage 2 (transcript/voice claims with verbatim quotes & `homeowner_guess`), Stage 3 (photo-vs-speech conflicts), and Stage 4 (fixed-point `show_if` dynamic checklist assembly, Tavily citations for `VDE-AR-N-4100`, `TRGS-519`, `TA-LAERM`, `SOURCE_CONFLICT`, plain-English `customer_question`, strict `Signature` `needs_human` invariant).
- **FastAPI + VisitStore (`backend/app/main.py`, `backend/app/services/visit_store.py`):** 18 API endpoints, CORS (`localhost:3000/5173`), static `/images`, `human_locked` single-item `PATCH`, ClickHouse `OverrideDiffRecord` logging, incremental photo uploads, and `/verify/{token}` Customer Check Link with live quality/SLM checks and human signature capture.
- **Verification:** `ruff` 0 errors across `contracts/`, `backend/`, `evals/`; `distil/scripts/validate_dataset.py` PASS; `pytest -v` **21/21 passed**; `evals/run_evals.py` **EXIT 0 (PASS)** — **100.00%** slot accuracy, **100.00%** hazard recall, **100.00%** conflict recall, **100.00%** JSON valid across 5 visits / 14 offline checks (4.09 ms avg latency).

### 2. Design Sandbox, CI/CD, GitHub Pages & Real Reonic Data Pack — PR `feat/design-sandbox-and-ci`
- **Frontend Phase A (`frontend/`):** Vite + React + TypeScript + Tailwind CSS + shadcn/ui + Lucide icons + `react-signature-canvas`:
  - Shared design-system lane (`frontend/src/design-system/`: `tokens.css`, `StatusBadge.tsx`, `EvidenceCard.tsx`, `CaptureButton.tsx`, `SurfaceShell.tsx`, `index.ts`) and self-contained `/design-preview` sandbox (`frontend/src/routes/DesignPreview.tsx`).
  - `WorkerView` (`/worker`) with live in-browser HTML5 Canvas blur/glare/brightness analyzer (`src/lib/canvasQuality.ts`), German shorthand chips (`HAK`, `SLS`, `APZ`, `ZSK`, `PAS`, `WP`, `Eternit`), hazard badges, and voice readout; clean `SurfaceShell` routes for `/planner`, `/verify/:token`, `/stage`.
  - `BrowserRouter` wired with `basename={import.meta.env.BASE_URL}` so both local `http://localhost:5173/` and GitHub Pages `https://rhaveen-sa.github.io/fieldproof/` route cleanly.
  - Designer cowork quickstart in `frontend/README.md` + synced `docs/DESIGNER_ISSUE_1.md` and GitHub Issue `#1` (`https://github.com/rhaveen-sa/fieldproof/issues/1`).
  - Verified locally: `npm run build` and `npx vite build --base=/fieldproof/` both exit 0.
- **GitHub Actions CI/CD (`.github/workflows/`):**
  - `ci.yml`: `backend-checks` (uv + Python 3.12, ruff, dataset validation, pytest, evals), `frontend-build` (Node 24 Vite build), `secret-scan` (blocks `.env*` and `AIza`/`tvly-`/`sk-`).
  - `pages.yml`: Builds Vite app with `--base=/fieldproof/`, copies `dist/index.html` -> `dist/404.html`, deploys to `https://rhaveen-sa.github.io/fieldproof/`.
  - `pr-review.yml`: Automated PR checklist auditing `.env`/secrets, deprecated Gemini SDK/models, `HANDOVER.md` sync, and non-`design/*` edits to `frontend/src/design-system/`.
  - `auto-merge.yml`: Enables squash auto-merge for `automerge`-labeled PRs once CI + Auto-Review pass.
- **Real Reonic Data Pack (`data/reonic-challenge/` & `scripts/verify_reonic_pack.py`):**
  - Unpacked official Reonic pack committed directly (`54` files, `40 MB`, largest file `1.18 MB`): `checklist/schema.json` + `checklist.example.en.json` + `checklist.types.ts` (4 blocks, 9 segments, 76 items, 16 Image items / 18 upload parts), `48` real `.jpeg` photos, and `3` full ~30-min transcripts (`transcript-1..3.json`).
  - `.gitignore` updated to track unpacked `data/reonic-challenge/` while ignoring raw `*.zip` archives and `.env*` secrets.
- **Distil Labs Run Log (`distil/run-log.md`):**
  - Held-out test set `c00a8904-c9fb-4b8c-8d67-9eda42131107` (135 rows, 100% valid JSON), 2x teacher evals `zai.glm-5.3-low-thinking` (mean ref-free **0.7963**), 1,503-row train set `bac708d8-5f94-409a-8bd4-780d31569d25`, parallel `Qwen3.5-0.8B` & `Qwen3.5-2B` training logs.

---

## Active Branches & Ownership Split

| Branch / PR | Owner | Scope | Status |
| :--- | :--- | :--- | :--- |
| `feat/backend-core` (`PR #3`) | `@rhaveen-sa` | `contracts/`, `backend/`, `evals/`, `.env.example`, `HANDOVER.md` | **Merged into `main`** (`18ee501`) |
| `feat/design-sandbox-and-ci` | `@rhaveen-sa` | `frontend/` (Phase A + `/design-preview`), `.github/workflows/`, `docs/DESIGNER_ISSUE_1.md`, `scripts/verify_reonic_pack.py`, `data/reonic-challenge/`, `.gitignore`, `distil/run-log.md`, `HANDOVER.md` | Merging into `main` now |
| `design/ui-system` | `@simonlampertcreativellc` | `frontend/src/design-system/` and `frontend/src/routes/DesignPreview.tsx` | Zero-conflict design lane (Issue `#1`) |
| `feat/frontend-features` (Phase B) | `@rhaveen-sa` | `frontend/src/features/` (`PlannerView`, `VerifyView`, `SplitStageView`) only — never touches `src/design-system/` | Next PR immediately after Phase A lands |
| `feat/distil-slm-pipeline` (`PR #2`) | `@rhaveen-sa` | Distil Labs post-training scripts & SLM eval artifacts | Open PR (`#2`) |

---

## Next Steps

### For `@simonlampertcreativellc` (Ready NOW!)
1. Pull `main` and branch `design/ui-system`:
   ```bash
   git checkout main && git pull origin main
   git checkout -b design/ui-system
   ```
2. Run the self-contained design sandbox (zero Python, zero backend, zero API keys):
   ```bash
   cd frontend && npm install && npm run dev
   ```
   Open `http://localhost:5173/design-preview` (or inspect live deploy at `https://rhaveen-sa.github.io/fieldproof/design-preview`).
3. Own and refine `frontend/src/design-system/` and `frontend/src/routes/DesignPreview.tsx` per `frontend/README.md` and Issue `#1` (`https://github.com/rhaveen-sa/fieldproof/issues/1`). Real Reonic photos are also available in `data/reonic-challenge/images/`.

### For `@rhaveen-sa`
1. Backend Reonic real-schema adapter (`checklist_engine.py`): parse `parts[].text` options for 23 `Radio`/`Checkbox` items, expand multi-part `Image` slots (16 items -> 18 upload parts), support `conditionalAction` + `h360Installation` display types, and add transcript loader for `transcript-1..3.json`.
2. Populate local `.env` (never committed) with `GEMINI_API_KEY` (`gemini-4-neon`), `TAVILY_API_KEY`, and `GRADIUM_API_KEY`.
3. Follow up with Distil Labs on-site team on SkyPilot `max_launching_jobs_per_user` retry bug affecting `Qwen3.5-2B` / `0.8B` eval attach.

---

## Coordination Rules
- Never overwrite files owned by `@simonlampertcreativellc` (`frontend/src/design-system/` and `/design-preview`).
- Never commit `.env` files, API keys, or secrets.
- Every PR must update `HANDOVER.md` and pass `CI` + `Auto-Review`.
