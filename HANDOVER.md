# FieldProof AI — Handover and Shared Cowork Log

**Product:** **FieldProof AI** (*Offline Site-Visit Audit Agent*)  
**Last updated:** 2026-11-28 21:33 CET  
**Hard deadline:** Sunday, Nov 29, 2026 at 14:00 CET  
**Primary track:** Reonic: Site Visit Copilot (EUR 2,500 + EUR 10,000 Finals)  
**Repository:** `https://github.com/rhaveen-sa/fieldproof`  
**Live GitHub Pages:** `https://rhaveen-sa.github.io/fieldproof/` (Designer sandbox: `https://rhaveen-sa.github.io/fieldproof/design-preview`)  
**Collaborators:** `@rhaveen-sa` (Engineering & Orchestration), `@simonlampertcreativellc` (Design System & UI)

---

## Completed on `main`

### 1. Backend Core, 4-Stage Pipeline, Evals & Tests — Merged in PR `#3` (`18ee501`)
- **4-stage online reconciliation pipeline (`backend/app/services/gemini_pipeline.py`):** Official `google-genai >= 3.5.0` Interactions API (`client.interactions.create`, default `gemini-4-neon`) + full deterministic EN/DE fallback across Stages 1–4 with strict `Signature` `needs_human` invariant and Tavily citations (`VDE-AR-N-4100`, `TRGS-519`, `TA-LAERM`, `SOURCE_CONFLICT`).
- **FastAPI + VisitStore (`backend/app/main.py`, `backend/app/services/visit_store.py`):** 18 API endpoints, `human_locked` single-item `PATCH`, ClickHouse `OverrideDiffRecord` logging, incremental photo uploads, and `/verify/{token}` Customer Check Link.
- **Verification:** `ruff` 0 errors; `validate_dataset.py` PASS; `pytest -v` **21/21 passed**; `evals/run_evals.py` **EXIT 0 (PASS)** — **100.00%** slot accuracy, **100.00%** hazard recall, **100.00%** conflict recall, **100.00%** JSON valid across 5 visits / 14 offline checks (4.09 ms avg latency).

### 2. Design Sandbox, CI/CD, GitHub Pages & Real Reonic Data Pack — Merged in PR `#4` (`630fb6b`)
- **Design System & Sandbox (`frontend/src/design-system/`, `/design-preview`):** Neutral shared tokens & primitives (`StatusBadge`, `EvidenceCard`, `CaptureButton`, `SurfaceShell`) + zero-backend `/design-preview` sandbox + `frontend/README.md` + synced `docs/DESIGNER_ISSUE_1.md` and GitHub Issue `#1`.
- **GitHub Actions CI/CD (`.github/workflows/`):** `ci.yml`, `pages.yml` (live at `https://rhaveen-sa.github.io/fieldproof/`), `pr-review.yml`, and `auto-merge.yml` (`automerge` label).
- **Official Reonic Data Pack (`data/reonic-challenge/`, `scripts/verify_reonic_pack.py`):** Unpacked 54 files (40 MB, max 1.18 MB): real `schema.json` + `checklist.example.en.json` + `checklist.types.ts`, 48 real `.jpeg` photos, 3 transcripts (`transcript-1..3.json`).

### 3. Full Feature Views (Phase B) — PR `feat/frontend-features`
- Zero edits to `@simonlampertcreativellc`'s owned lane (`frontend/src/design-system/` and `frontend/src/routes/DesignPreview.tsx` untouched!).
- **`/worker` (`WorkerView.tsx`):** Mobile Field Action Queue with Exit Gate counter, live HTML5 `<canvas>` blur/glare/brightness analyzer (`canvasQuality.ts`) -> `POST /api/offline/audit-photo`, German shorthand quick chips (`HAK`, `SLS`, `APZ`, `ZSK`, `PAS`, `WP`, `Eternit`), hazard badges, and spoken alert (`POST /api/voice/speak` + `window.speechSynthesis` fallback).
- **`/planner` (`PlannerView.tsx`, `ChecklistRenderer.tsx`, `EvalLabPanel.tsx`):** 3-pane Office Planner Cockpit with `visit_01`..`visit_05` switcher, Needs Attention queue, Side-by-Side "Homeowner Said vs Photo Shows" conflict card (`[Use Photo]` / `[Ask Owner]`), dynamic Reonic checklist (all 7 types + `Signature` stays `needs_human`), photo uploader, Tavily compliance citations, 1-click Customer Check Link generator, and ClickHouse Eval Lab tab.
- **`/verify/:token` (`VerifyView.tsx`):** Mobile Homeowner Check Pass with plain questions, live photo quality check, and human signature canvas (`react-signature-canvas`).
- **`/stage` (`SplitStageView.tsx`):** 1-Click Split Stage putting dark basement `WorkerView` and daylight `PlannerView` side by side.
- Verified: `npm run typecheck && npm run build && npx vite build --base=/fieldproof/` exits 0.

---

## Active Branches & Ownership Split

| Branch / PR | Owner | Scope | Status |
| :--- | :--- | :--- | :--- |
| `feat/backend-core` (`PR #3`) | `@rhaveen-sa` | Core backend, 4-stage pipeline, evals & tests | **Merged** (`18ee501`) |
| `feat/design-sandbox-and-ci` (`PR #4`) | `@rhaveen-sa` | Design sandbox, CI/Pages/Auto-Review/Auto-Merge, Reonic pack | **Merged** (`630fb6b`) |
| `feat/frontend-features` (`PR #5`) | `@rhaveen-sa` | Full feature screens under `frontend/src/features/` (zero edits to `src/design-system/`) | Auto-merging on CI + Auto-Review pass |
| `design/ui-system` | `@simonlampertcreativellc` | `frontend/src/design-system/` and `frontend/src/routes/DesignPreview.tsx` | Active zero-conflict design lane (Issue `#1`) |
| `feat/reonic-real-pack-adapter` | `@rhaveen-sa` | Real Reonic `parts[]`, `conditionalAction`, `h360Installation`, transcript loader & `/api/visits/reonic/{1..3}` | Ready for verification & PR right after `@evals-and-tests` finishes tests |
| `feat/distil-slm-pipeline` (`PR #2`) | `@rhaveen-sa` | Distil Labs post-training (`Qwen3.5-2B` `f29c00d2-...` & `Qwen3.5-0.8B` `d29d43b7-...` running on 1,503 rows) | Open PR (`#2`) |

---

## Next Steps

### For `@simonlampertcreativellc`
1. Pull `main` and branch `design/ui-system`:
   ```bash
   git checkout main && git pull origin main
   git checkout -b design/ui-system
   ```
2. Run locally with zero backend/API keys (`cd frontend && npm install && npm run dev` -> `http://localhost:5173/design-preview`) or preview live at `https://rhaveen-sa.github.io/fieldproof/`.
3. Refine `frontend/src/design-system/` and `frontend/src/routes/DesignPreview.tsx` per Issue `#1` (`https://github.com/rhaveen-sa/fieldproof/issues/1`). All 5 live views inherit design-system changes automatically!

### For `@rhaveen-sa`
1. Review & merge upcoming `feat/reonic-real-pack-adapter` PR (native parsing of real 78-slot Reonic schema + 3 transcripts + 48 photos).
2. Populate local `.env` (never committed) with `GEMINI_API_KEY` (`gemini-4-neon`), `TAVILY_API_KEY`, and `GRADIUM_API_KEY`.
3. Collect completed `Qwen3.5-2B` and `Qwen3.5-0.8B` Distil Labs metrics & weights.

---

## Coordination Rules
- Never overwrite files owned by `@simonlampertcreativellc` (`frontend/src/design-system/` and `/design-preview`).
- Never commit `.env` files, API keys, or secrets.
- Every PR must update `HANDOVER.md` and pass `CI` + `Auto-Review`.
