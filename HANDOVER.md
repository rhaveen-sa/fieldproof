# FieldProof AI — Handover and Shared Cowork Log

**Product:** **FieldProof AI** (*Offline Site-Visit Audit Agent*)  
**Last updated:** 2026-11-28 20:57 CET  
**Hard deadline:** Sunday, Nov 29, 2026 at 14:00 CET  
**Primary track:** Reonic: Site Visit Copilot (EUR 2,500 + EUR 10,000 Finals)  
**Repository:** `https://github.com/rhaveen-sa/fieldproof`  
**Live GitHub Pages (once `feat/frontend-and-ci` merges to `main`):** `https://rhaveen-sa.github.io/fieldproof/` (Designer sandbox: `https://rhaveen-sa.github.io/fieldproof/design-preview`)  
**Collaborators:** `@rhaveen-sa` (Engineering & Orchestration), `@simonlampertcreativellc` (Design System & UI)

---

## Completed on `feat/backend-core`

- **4-stage online reconciliation pipeline (`backend/app/services/gemini_pipeline.py`):**
  - Uses official `google-genai >= 3.5.0` Interactions API (`client.interactions.create`) with default model `gemini-4-neon` (zero legacy `google-generativeai` or deprecated `gemini-2.5/2.0` usage).
  - Full deterministic EN/DE fallback across all 4 stages (Stage 1 photo slot sorting + quality check + visible facts; Stage 2 transcript/voice claim extraction with verbatim quotes, segment indices and `homeowner_guess`; Stage 3 photo-vs-speech contradiction detection; Stage 4 dynamic `show_if` fixed-point checklist assembly, Tavily compliance citations for `VDE-AR-N-4100`, `TRGS-519`, `TA-LAERM`, `SOURCE_CONFLICT`, and plain-English `customer_question`).
  - `Signature` items are **never** auto-filled by AI (`value=None`, `status="needs_human"` enforced before and after any live overlay).
- **Visit store & Customer Check Link (`backend/app/services/visit_store.py`):**
  - In-memory visit store with on-demand demo fixture loading (`visit_01`..`visit_05`), single-item `PATCH` preserving `human_locked`, dynamic `show_if` + readiness recomputation, embedded ClickHouse `OverrideDiffRecord` logging, incremental photo upload, and `/verify/{token}` Customer Check Link with live photo quality/SLM gating and human signature capture.
- **FastAPI application (`backend/app/main.py`):**
  - 18 API endpoints (`/health`, `/api/schema`, `/api/offline/audit`, `/api/offline/audit-photo`, `/api/visits`, `/api/visits/reconcile`, `/api/visits/demo/{visit_id}`, `/api/visits/{visit_id}`, `PATCH /api/visits/{visit_id}/items/{item_id}`, `POST /api/visits/{visit_id}/photos`, `POST /api/visits/{visit_id}/customer-link`, `GET /api/verify/{token}`, `POST /api/verify/{token}/photo-check`, `POST /api/verify/{token}/submit`, `/api/voice/transcribe`, `/api/voice/speak`, `/api/evals/summary`, `/api/evals/overrides`), CORS for `localhost:3000/5173`, and static `/images` mount.
- **Vision & model defaults (`backend/app/services/vision_tagger.py`, `backend/app/config.py`, `.env.example`):**
  - Calibrated diagnostic JPEG thresholds (`glare >= 250.0`, `30.0 <= brightness_mean <= 230.0`) so sharp diagnostic JPEGs (`01`, `07`) pass all 3 checks while `03` (blur), `04` (glare), and `09` (too dark) fail accurately.
  - Updated default `GEMINI_MODEL` to `gemini-4-neon`.
- **Lint & contract hygiene (`contracts/schemas.py`, `checklist_engine.py`, `gradium_voice.py`, `local_slm.py`, `tavily_rules.py`):**
  - Zero `ruff` errors across `contracts/`, `backend/`, and `evals/`.
- **Automated tests & eval harness (`backend/tests/test_fieldproof.py`, `evals/run_evals.py`):**
  - `uv run ruff check contracts backend evals`: **All checks passed! (0 errors)**
  - `uv run python distil/scripts/validate_dataset.py`: **VALIDATION PASSED** (3 seed rows, `config.yaml`, `job_description.json`)
  - `uv run pytest -v`: **21 passed in 1.10s** (isolated temporary `chdb` store)
  - `uv run python evals/run_evals.py`: **EXIT 0 (PASS)** — 5 synthetic visits + 14 offline edge audits persisted to embedded ClickHouse (`ClickHouseEvalStore`):

| Visit ID | Scenario | Mode | Slot Acc | Hazard Recall | Conflict Recall | JSON Valid | Offline Checks | Avg Latency (ms) |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| `visit_01` | Diazed Cabinet with Tank Conflict and Missing HAK | `deterministic_fallback/rule_fallback` | 100.00% | 100.00% | 100.00% | 100.00% | 3 | 8.74 |
| `visit_02` | Corrugated Eternit 1984 Roof with Narrow Cellar Door | `deterministic_fallback/rule_fallback` | 100.00% | 100.00% | 100.00% | 100.00% | 2 | 2.58 |
| `visit_03` | Modern Compliant Multi-Trade Installation | `deterministic_fallback/rule_fallback` | 100.00% | 100.00% | 100.00% | 100.00% | 3 | 2.38 |
| `visit_04` | Photo Quality Issues and Tight Neighbor Clearance | `deterministic_fallback/rule_fallback` | 100.00% | 100.00% | 100.00% | 100.00% | 3 | 3.98 |
| `visit_05` | Multi-Hazard Site with Asbestos, Diazed and Space Constraints | `deterministic_fallback/rule_fallback` | 100.00% | 100.00% | 100.00% | 100.00% | 3 | 2.40 |
| **OVERALL** | **5 visits** | — | **100.00%** | **100.00%** | **100.00%** | **100.00%** | **14** | **4.02** |

---

## Active Branches & Ownership Split

| Branch / PR | Owner | Scope | Status |
| :--- | :--- | :--- | :--- |
| `feat/backend-core` | `@rhaveen-sa` (Engineering) | `contracts/`, `backend/`, `evals/`, `.env.example`, `HANDOVER.md` | Ready for review (open PR) |
| `feat/frontend-and-ci` | `@rhaveen-sa` (Frontend & CI) | `frontend/` (Vite + React + TS + Tailwind + shadcn/ui), `.github/workflows/`, `scripts/verify_reonic_pack.py`, `docs/DESIGNER_ISSUE_1.md` | In progress — follows immediately after `feat/backend-core` |
| `design/ui-system` | `@simonlampertcreativellc` | `frontend/src/design-system/` and `/design-preview` (`frontend/src/routes/DesignPreview.tsx`) | Zero-conflict design lane (Issue `#1`: `https://github.com/rhaveen-sa/fieldproof/issues/1`) |
| `feat/distil-slm-pipeline` | `@rhaveen-sa` (ML / Distil Labs) | `distil/run-log.md`, `distil/scripts/`, SLM training (`Qwen3.5-2B` & `Qwen3.5-0.8B` running on 1,503-row dataset `bac708d8-5f94-409a-8bd4-780d31569d25`; teacher mean `0.7963`) | Open PR (`#2`) |

---

## Next Steps

### For `@rhaveen-sa`
1. Review and merge `feat/backend-core` (or apply the `automerge` label once CI lands).
2. Review and merge `feat/frontend-and-ci` as soon as it opens so GitHub Pages deploys and `@simonlampertcreativellc` can pull `frontend/` cleanly.
3. Drop the official `reonic-challenge/` data pack into `data/reonic-challenge/` when available on Discord `#reonic` and run `uv run python scripts/verify_reonic_pack.py`.
4. Populate local `.env` (never committed) with `GEMINI_API_KEY` (for `gemini-4-neon`), `TAVILY_API_KEY`, and `GRADIUM_API_KEY`.

### For `@simonlampertcreativellc`
1. Pull `main` after `feat/frontend-and-ci` merges (or check out `feat/frontend-and-ci` directly) and create branch `design/ui-system`.
2. Start the self-contained design sandbox with zero backend or API keys:
   ```bash
   cd frontend && npm install && npm run dev
   ```
   Then open `http://localhost:5173/design-preview`.
3. Edit only `frontend/src/design-system/` (`tokens.css`, `StatusBadge.tsx`, `EvidenceCard.tsx`, `CaptureButton.tsx`, `SurfaceShell.tsx`) and `frontend/src/routes/DesignPreview.tsx` per Issue `#1` (`https://github.com/rhaveen-sa/fieldproof/issues/1`). Never touch `backend/`, `contracts/`, `distil/`, or `evals/`.

---

## Coordination Rules
- Never overwrite files owned by `@simonlampertcreativellc` (`frontend/src/design-system/` and `/design-preview`) once his edits begin.
- Never commit `.env` files, API keys, or secrets.
- All changes land via feature branches and Pull Requests; agents **never** merge PRs.
