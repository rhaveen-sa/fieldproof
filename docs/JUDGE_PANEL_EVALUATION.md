# FieldProof AI: 5-Judge Expert Panel Evaluation

This document records a two-round blind audit of FieldProof AI before the Big Berlin Hack 2026 submission at 12:00 CET.

## 1. Panel Grounding and Methodology

We inspected community review skills with `npx skills find "code review"` (`mattpocock/skills@code-review`, `obra/superpowers@requesting-code-review`, `addyosmani/agent-skills@code-review-and-quality` and `wshobson/agents@code-review-excellence`). We combined those patterns with a multi-persona LLM critic rubric. Each judge scores independently out of 100 using concrete file and runtime evidence.

| Judge | Archetype | Standards Checked |
| :--- | :--- | :--- |
| **Judge 1** | Master German Solar/SHK and VDE Inspector | VDE-AR-N 4100/4105, TRGS 519, TA Laerm, DIN 18015, Paragraph 14a EnWG and basement ergonomics |
| **Judge 2** | Edge AI and Small-Model Researcher (Karpathy style) | Data hygiene, held-out eval rigor, SLM vs classifier proof, latency and quantization honesty |
| **Judge 3** | Swiss Industrial Design and UX Director (Rams / Mueller-Brockmann style) | `DESIGN.md` fidelity, 44-64px touch targets, non-blocking ergonomics and visual hierarchy |
| **Judge 4** | Reonic Product Lead and Energy-Tech VC | `schema.json` depth, installer ROI, 5-min and 2-min pitch clarity and live demo reliability |
| **Judge 5** | Principal Security and Reliability Architect | Offline fallback resilience, secret hygiene, human-only `Signature` lock and API error paths |

---

## 2. Round 1 Blind Audit (Baseline `b7fdcfa`)

Baseline checks ran on commit `b7fdcfa`:
- Backend `pytest`: `46/46` passed (`5.34s`).
- Synthetic `evals/run_evals.py`: `5/5` visits passed (`100.0%` slot accuracy, `100.0%` hazard recall, `100.0%` conflict recall, `100.0%` valid JSON, `1232.39 ms` average latency).
- Secret scan on `git ls-files`: `0` tracked `.env` files and `0` leaked API keys.

### Round 1 Scores and Actionable Defects

| Judge | Round 1 Score | Verified Evidence and Defects Found |
| :--- | :---: | :--- |
| **Judge 1: VDE/SHK Inspector** | `78 / 100` | `tavily_rules.py` lacks R290 `Schutzbereich` clearance notes, residential `35/40 dB(A)` nighttime limits, `DIN-18015` `Ringraumdichtung` details and `>4.2 kW` `ENWG-14A` dimming notes. `evals/synthetic_visits/` covers only 5 visits and misses `HEMS`, `GRID_REGISTRATION`, `DIN-18015`, `ENWG-14A`, `VDE-AR-N-4105` and German `verplombt` HAK cases. |
| **Judge 2: Edge AI Researcher** | `82 / 100` | `gemini_pipeline.py` prompts (`STAGE1_SYSTEM_PROMPT`, `STAGE2_SYSTEM_PROMPT`, `STAGE34_SYSTEM_PROMPT`) omit `WALLBOX`, `HEMS`, `GRID_REGISTRATION`, `DIN-18015`, `ENWG-14A` and `VDE-AR-N-4105`. `evals/run_evals.py` reports `0.0` ms for Distil held-out rows without contrasting live M4 `llama-server` latency and `v2` dataset validation. |
| **Judge 3: Swiss UX Director** | `76 / 100` | `WorkerView.tsx` uses `h-9` (36px) for shorthand chips and `h-10` (40px) for trade toggles instead of glove-ready `44px+` touch targets. `VerifyView.tsx` uses small `py-2`/`py-1.5` buttons and lacks `min-h-[44px]` on the signature `Clear` button. `PlannerView.tsx` uses compact `py-1` visit switchers. |
| **Judge 4: Reonic Lead and VC** | `74 / 100` | `frontend/src/lib/api.ts` falls back to `MOCK_SCHEMA`, `"Offline Fallback"` stubs and `buildInlineDemoThumb` SVGs in standalone mode instead of real 78-item Reonic fixtures and JPEGs. Pitch copy cites stale `5/5`, `32/32` and `24/24` numbers. `04-split-stage.mp4` and `fieldproof-full-demo.mp4` need updated live recordings. |
| **Judge 5: Security and Reliability** | `80 / 100` | `frontend/src/lib/api.ts` lacks a runtime `?api=<url>` override for field phone testing. `frontend/vite.config.ts` `globPatterns` omits `demo-pack/` JSON and JPEG precache. `docs/PLAN.md` lists a stale `14:00` deadline and `docs/STACK.md` mixes future native plugins with shipped `llama-server` architecture. |
| **Round 1 Panel Mean** | **`78.0 / 100`** | **Dispatched concrete Round 1 defects on board post `#7` to `@pwa-mobile`, `@evals-distil` and `@arch-docs`.** |

---

## 3. Round 2 Re-Verification (Pending Worker Fixes)

Round 2 starts once `@pwa-mobile`, `@evals-distil` and `@arch-docs` fix Round 1 defects and notify `@judge-panel`.

### Round 2 result (2026-11-29, 10:05 CET)

Round 2 used live runs, not file reading only. Evidence:
- PR #36: 57/57 pytest and 10/10 synthetic visits pass (100% hazard recall, 100% conflict recall, 100% valid JSON).
- PR #37 and #38: CI green, including the iPhone WebKit and mobile Chromium suite.
- Live partner run against the local stack at 09:55 CET:
  - Distil Labs SLM, offline on `llama-server`: flags `METER_CABINET_REPLACEMENT` (VDE-AR-N 4100, EUR 2,500) and the missing HAK photo in about 1.5 s.
  - Gradium TTS: live after a backend restart. The old process had stale code and fell back to the browser voice.
  - Gemini on real Reonic visit 1: about **120 s**. Stage 3/4 dropped the connection and fell back. Readiness was 8% (5 of 64 items).
  - Tavily: no API key, so the cited offline fallback answered.
  - ClickHouse: embedded `chdb` only. ClickHouse Cloud is not set up.
  - Aikido: no scan has run yet.

| Judge | Round 1 | Round 2 | Fixed since round 1 | Still open |
| :--- | :---: | :---: | :--- | :--- |
| Judge 1: VDE/SHK Inspector | 78 | 85 | 10 visits with HEMS, grid registration, DIN 18015, EnWG 14a, VDE-AR-N 4105 and sealed HAK cases. R290 and TA Laerm rule notes (PR #36) | Tavily runs offline only. No live rule lookup. |
| Judge 2: Edge AI Researcher | 82 | 84 | Live M4 latency now in the eval note. Prompts cover the new trades | Demo runs the 0.8B (77.8%), which is below the teacher (79.6%). The deck now says so (PR #38). Base 0.74% is mostly a format failure. Say that if asked. |
| Judge 3: Swiss UX Director | 76 | 83 | Worker, verify and export controls are 44 px or more (PR #37) | Planner desktop controls are still small. Final visual calls stay with the designer. |
| Judge 4: Reonic Lead and VC | 74 | 72 | Real Reonic schema works offline in the PWA (PR #37). Pitch numbers are correct (PR #38) | **Real visit readiness is 8% after a 2-minute Gemini run.** This is the weakest point for the Reonic track. The planner reruns Gemini on every open, which freezes a live demo. A cache fix is with the backend owner. |
| Judge 5: Security and Reliability | 80 | 82 | `?api=` override for phone tests (http(s) only). 0 tracked `.env` files and 0 key patterns in git | No Aikido report. Gemini Stage 3/4 drops the connection. |
| **Panel mean** | **78.0** | **81.2** | | |

**Verdict.** The offline part is strong and well measured. The online part is the risk. A judge who opens Reonic #1 sees a long wait and an 8% checklist. Fix order before 12:00:
1. Cache the Reonic visit result and pre-run it before the pitch.
2. Make Stage 3/4 retry once, then raise readiness on the real pack. Use more photos or a longer Stage 3/4 timeout.
3. Run the Aikido scan from the dashboard and add the screenshot.
4. Add a Tavily key, or call Tavily "cached citations" in the pitch.
