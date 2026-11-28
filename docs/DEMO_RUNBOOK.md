# FieldProof AI — Live Demo Runbook

**Target Event:** Big Berlin Hack 2026 — Reonic: Site Visit Copilot Finals  
**Demo Time:** **Sunday, Nov 29, 2026 at 12:00 noon CET**  
**Pre-Flight Start:** **11:00 CET** (60 minutes before stage)

---

## Header

```text
Demo:          FieldProof AI — Offline Site-Visit Audit Agent
Claim:         FieldProof catches blurry basement photos, €2,500+ VDE/TRGS hazards, and homeowner contradictions offline on a laptop in Airplane Mode, then reconciles real Reonic checklists and closes gaps via a 1-tap Customer Check Link.
Venue/format:  Hackathon Main Stage (2-minute live demo + Q&A)
Budget:        2:00 (120s)  /  Measured: 1:55 (target under 120s; Segment 4 droppable -> 1:40)
Tier:          Tier 2 (Live execution, fully local and offline on 127.0.0.1 loopback)
Fallback tier: Tier 3 (Recorded screencast narrated live) -> Tier 4 (Annotated slide screenshots)
Network:       Offline-first (macOS Airplane Mode / Wi-Fi OFF for Segment 1; loopback 127.0.0.1 for all segments; optional hotspot only if live Gemini/Tavily/Gradium API call is desired)
Data:          Synthetic visit_01..05 + Official Reonic Challenge Pack (data/reonic-challenge/: 78 items, 18 image slots, 48 photos, 3 transcripts). Zero real customer PII; .env never shown on screen.
Buddy:         @simonlampertcreativellc (front row with cloned repo, deck PDF, and Tier 3 MP4 backup on USB/laptop)
Owner:         @rhaveen-sa
Last verified: 2026-11-28 on main (ed2b666, incl. PR #10) — 25/25 pytest, 5/5 evals PASS, frontend build PASS, live llama-server distil_slm verified (2.32s)
Re-verify:     Sunday 2026-11-29 at 11:00 CET before going on stage, and after any PR merge
```

> **Why Tier 2?** Venue Wi-Fi at hackathons is unreliable and the core product claim is *offline basement execution*. Running the entire stack on `127.0.0.1` (Vite `5173`, FastAPI `8000`, Distil Labs `llama-server` `8080`, embedded ClickHouse `chdb`) eliminates venue-network risk while proving genuine local SLM inference.

---

## Under-2-Minute Stage Script (Segments & Checkpoints)

Every segment is independently enterable — **no segment depends on the previous segment's live output**. If any segment stalls for >20 seconds, drop one tier immediately.

| # | Time | Proves | Enter from (independent checkpoint) | Runs | Budget | Droppable | Fallback |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | `0:00–0:35` | Offline edge SLM catches blurry photo + €2,500 VDE-AR-N 4100 Diazed hazard in Airplane Mode | `http://127.0.0.1:5173/stage` (left pane: Worker Dark Mode) or `/worker` | Click **Blurry Cabinet** (rejected in <30 ms Canvas), then click **Old Diazed (Sharp)** + chip `ZSK` (`distil_slm` flags `METER_CABINET_REPLACEMENT`, €2,500, speaks alert) | 35s | No | Clip `01-worker-offline.mp4` (Slide 8) |
| **2** | `0:35–1:15` | Dynamic Reonic engine reconciles real 78-item pack & surfaces "Homeowner Said vs Photo Shows" conflict | `http://127.0.0.1:5173/stage` (right pane: Office Planner) or `/planner` | Click **Reonic #1** (loads 78-item real schema + 48-photo pack), then switch to **visit_01** to show `hot_water_supply` conflict card + VDE-AR-N 4100 Tavily citation + 1-click planner human-lock override | 40s | No | Clip `02-planner-reonic.mp4` (Slide 9) |
| **3** | `1:15–1:40` | Customer Check Link closes missing slot + human `Signature` without a second truck roll | Pre-warmed `visit_01` -> click **Generate Customer Check Link** -> open `/verify/:token` | Upload sharp HAK photo (live Canvas green check), draw signature on pad, click **Submit** -> readiness score jumps, `needs_human` drops to `0` | 25s | No | Clip `03-customer-verify.mp4` (Slide 10) |
| **4** | `1:40–1:55` | Measurable quality: Distil Labs SFT vs Base (0.74% -> 96.5% hazard recall, 100% JSON valid) | Planner **Eval Lab** tab (`GET /api/evals/summary` from embedded ClickHouse `chdb`) | Point to 5/5 synthetic visit pass table + Distil Labs held-out 135-row exam chart + human override diff log | 15s | **Yes** | Static benchmark slide (Slide 11) |

### Segment Preconditions & Expected States (Speaker Notes)

```text
Segment 1  precondition: llama-server UP on 127.0.0.1:8080, FastAPI UP on 127.0.0.1:8000, Vite UP on 127.0.0.1:5173/stage, macOS Wi-Fi OFF (optional live proof)
           expected:     Blurry Cabinet -> RETAKE_PHOTO (<30 ms); Old Diazed (Sharp) -> engine_mode: distil_slm (~2.3s), METER_CABINET_REPLACEMENT (€2,500), spoken prompt fires
           if not:       If SLM >8s or unreachable, backend auto-falls back to rule_fallback (still flags hazard in <10 ms); if UI freezes, 1 reload, else Slide 8 clip.

Segment 2  precondition: ./scripts/demo_reset.sh pre-warmed visit_01 and reonic_transcript_1
           expected:     Reonic #1 loads real h360Offer schema (4 blocks, 9 segments, 78 items, 18 image slots); visit_01 shows 1 red conflict card (hot_water_supply) + VDE-AR-N 4100 badge
           if not:       Click visit_01 pill directly; if API unreachable, frontend mock_fallback renders the exact same conflict card seamlessly; else Slide 9 clip.

Segment 3  precondition: visit_01 loaded in Planner
           expected:     Generate Customer Check Link opens /verify/<token> with pending items + photo check + Signature pad; submit returns updated readiness score and needs_human=0
           if not:       Open pre-generated /verify/demo-visit_01 (works via mock_fallback even without backend); else Slide 10 clip.

Segment 4  precondition: evals/run_evals.py ran during ./scripts/demo_reset.sh
           expected:     Eval Lab shows 5/5 visits at 100% Slot/Hazard/Conflict/JSON + Distil Labs 96.52% hazard recall vs 0.74% base
           if not:       Skip live tab and advance directly to Slide 11 (benchmark table).
```

---

## Offline Loopback Safety (`127.0.0.1`)

On macOS in Airplane Mode (Wi-Fi OFF), DNS/mDNS resolution for `localhost` or remote hostnames can stall or fail, and `navigator.onLine` turns `false`. Always bind and address all local services strictly via IPv4 loopback **`127.0.0.1`**:

1. **Terminal 1 — Distil Labs Local GGUF (`127.0.0.1:8080`):**
   ```bash
   ./distil/scripts/serve_local_slm.sh
   # Binds 127.0.0.1:8080 (M4 Metal Q8_0 GGUF, ~2.3s end-to-end)
   ```
2. **Terminal 2 — FastAPI Backend (`127.0.0.1:8000`):**
   ```bash
   LOCAL_SLM_URL=http://127.0.0.1:8080/v1/chat/completions \
   REONIC_DATA_DIR=data/reonic-challenge \
   uv run uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
   ```
3. **Terminal 3 — Frontend Vite Dev / Preview (`127.0.0.1:5173`):**
   ```bash
   cd frontend
   VITE_API_BASE_URL=http://127.0.0.1:8000 npm run dev -- --host 127.0.0.1 --port 5173
   ```
4. **PWA & IndexedDB Safety Net:**
   - The production bundle (`npm run build`) generates `sw.js` and `manifest.webmanifest` (precaching 9 assets, 324 KiB) and queues basement captures in IndexedDB (`offlineQueue.ts`) if the backend is ever unreachable.
   - Open `http://127.0.0.1:5173/stage` once before toggling Airplane Mode so static assets are warm in browser cache.

---

## One-Command Local Reset & Pre-Provisioning

```text
Reset (one command):   ./scripts/demo_reset.sh
Verified cold:         yes; 2026-11-28 (re-run Sunday 2026-11-29 11:00 CET)
Pre-provisioned:       uv .venv synced, frontend node_modules built, data/reonic-challenge unpacked (48 photos, 3 transcripts), distil/models/fieldproof-qwen3.5-0.8b-iter1-q8_0.gguf quantized (774 MiB), embedded chdb seeded
Never on stage:        uv sync, npm install, model download/quantization, git pull, or API key login
```

What `./scripts/demo_reset.sh` does:
1. Runs `scripts/verify_reonic_pack.py` (verifies all 78 items, 18 image slots, 48 photos, 3 transcripts).
2. Runs `evals/run_evals.py` (re-seeds embedded ClickHouse `chdb` with clean 5-visit + Distil Labs benchmarks).
3. Health-checks `127.0.0.1:8080` (`llama-server`), `127.0.0.1:8000` (FastAPI), and `127.0.0.1:5173` (Vite).
4. Pre-warms `POST /api/visits/demo/visit_01` and `POST /api/visits/reonic/1`.

---

## Fallback Assets

Record these 3 short MP4 clips on Saturday night / Sunday 11:15 CET and embed them directly inside the presentation deck (never hunt in Finder on stage):

```text
01-worker-offline.mp4   ~35s, embedded on Slide 8 (Blurry rejection + Diazed €2,500 hazard in Airplane Mode)
02-planner-reonic.mp4   ~40s, embedded on Slide 9 (Reonic #1 real pack + visit_01 conflict card + override)
03-customer-verify.mp4  ~25s, embedded on Slide 10 (Customer Check Link photo check + human signature)
deck.pdf                Includes all key annotated frames (Tier 4), copied to USB key + buddy's laptop
```

---

## Recovery Lines (20-Second Switch Rule)

Rule: **One repair attempt (max 20s), then drop one tier and keep narrating live.** Never debug on stage.

- **Local SLM slow or Wi-Fi/API hiccup:**  
  *"Even if the local model is still warming up or the cloud API is unreachable, FieldProof degrades cleanly to its deterministic VDE rule engine—same 6-key JSON contract, same €2,500 hazard catch."*
- **Browser/server glitch (switch to Tier 3 clip):**  
  *"That's a new one, and I won't debug it at you. Here is the exact same Airplane-Mode run we recorded before coming on stage—watch the Diazed cabinet alert fire in two seconds."* -> advance to Slide 8/9/10 and narrate live.
- **Clock overrun at 1:35:**  
  *"I'll skip the live ClickHouse tab—the held-out 135-row Distil Labs numbers are right here on the next slide: 96.5% hazard recall and 100% valid JSON."* -> advance to Slide 11.
- **Laptop / projector refuses to mirror:**  
  Signal buddy (`@simonlampertcreativellc`) in front row to plug in backup laptop with the deck PDF + MP4s.

---

## Pre-Flight Checklist — Sunday, Nov 29, 2026 (11:00 -> 12:00 Noon CET)

### 11:00 CET — Cold Boot & Stack Bring-Up
- [ ] Laptop plugged into power; sleep and screensaver disabled; battery 100%
- [ ] Verify `.env` is untracked and contains no leaked keys on any open terminal/editor tab
- [ ] Start Terminal 1: `./distil/scripts/serve_local_slm.sh` (confirm `127.0.0.1:8080/health` returns 200)
- [ ] Start Terminal 2: `uv run uvicorn backend.app.main:app --host 127.0.0.1 --port 8000`
- [ ] Start Terminal 3: `cd frontend && VITE_API_BASE_URL=http://127.0.0.1:8000 npm run dev -- --host 127.0.0.1 --port 5173`
- [ ] Run `./scripts/demo_reset.sh` and confirm all 4 checks print `OK`

### 11:20 CET — Offline Drill & Fallback Verification
- [ ] Toggle macOS Wi-Fi **OFF** (Airplane Mode) and run one full cold pass through Segments 1 -> 4 on `http://127.0.0.1:5173/stage`
- [ ] Confirm `Old Diazed (Sharp)` returns `engine_mode: "distil_slm"` in <5s and flags `METER_CABINET_REPLACEMENT`
- [ ] Confirm fallback clips (`01`, `02`, `03`) play cleanly inside the slide deck without Finder
- [ ] Confirm `deck.pdf` is on USB key and on buddy's laptop

### 11:40 CET — Stage & Surface Hygiene
- [ ] Enable macOS **Do Not Disturb**; quit Slack, Mail, Calendar, Messages, and personal browser windows
- [ ] Open a **fresh browser profile** (no bookmarks bar, no extensions, zoom 110–125% legible from back row)
- [ ] Open only 2 tabs: Tab 1 = `http://127.0.0.1:5173/stage`, Tab 2 = Slides (with embedded fallback clips)
- [ ] Test HDMI/USB-C adapter at venue resolution (1920×1080 16:9); verify audio output if demonstrating spoken prompt
- [ ] Keep terminal hidden (or if shown, 24pt+ font, cleared history, no `.env` values)

### 11:55 CET — Final Park (5 Minutes to 12:00 Noon CET)
- [ ] Run `./scripts/demo_reset.sh` one final time
- [ ] Refresh `http://127.0.0.1:5173/stage` and leave parked on Segment 1
- [ ] Take a breath — 12:00 noon CET go time!

---

## Partner Prize Checklist

| Partner | Prize / Track | What We Built & Where to Show It | Status |
| :--- | :--- | :--- | :--- |
| **Reonic** | **Primary Track** (EUR 2,500 + EUR 10,000 Finals) | Dynamic `schema.json` parser (`h360Offer`: 4 blocks, 9 segments, 78 items, 18 image slots, `conditionalAction`), real 48-photo + 3-transcript pack (`/api/visits/reonic/{1..3}`), evidence grounding, conflict detection, human-locked `Signature` (`needs_human`), Customer Check Link (`/verify/:token`). | Verified on `main` |
| **Distil Labs** | Best Distilled Edge SLM | Post-trained `Qwen3.5-0.8B` / `2B` / `4B` offline edge audit SLM (`distil/run-log.md`), 96.52% hazard recall & 100% JSON valid on 135-row held-out exam (vs 0.74% base), quantized `Q8_0` GGUF running live on Apple M4 Metal via `llama-server` (`127.0.0.1:8080`, `2.32s`). | Verified live |
| **Google DeepMind (Gemini)** | Gemini Interactions API | 4-stage multimodal online reconciliation pipeline (`backend/app/services/gemini_pipeline.py`) using `google-genai >= 3.5.0` Interactions API (`gemini-4-neon`) with deterministic EN/DE fallback when offline. | Verified (`test_fieldproof.py`) |
| **Gradium** | Voice AI (STT / TTS) | On-site voice note transcription (`/api/voice/transcribe`) and spoken basement hazard prompts (`/api/voice/speak`) via `gradium_voice.py` with automatic browser `SpeechSynthesis` offline fallback. | Verified live |
| **ClickHouse** | Embedded Analytics / Eval Lab | Embedded `chdb` (`backend/app/services/clickhouse_store.py`) + optional Cloud sync storing 5-visit ground-truth benchmarks, Distil Labs exam comparisons, and planner human-override diffs (`/api/evals/summary`, `/api/evals/overrides`). | Verified (`5/5 PASS`) |
| **Tavily** | Real-Time Compliance Search | Live German compliance reference lookup (`VDE-AR-N 4100`, `VDE-AR-N 4105`, `TRGS 519`, `TA Laerm`) attached to flagged hazards (`backend/app/services/tavily_rules.py`) with curated offline citations fallback. | Verified (`test_fieldproof.py`) |
| **Aikido** | Security & Secret Hygiene | Pre-submission repo secret scan & static analysis: zero `.env` files tracked, zero leaked API keys (`AIza`, `tvly-`, `sk-`, `ghp_`), zero tracked large weights, zero dangerous XSS/exec/shell sinks across `backend/`, `frontend/src/`, `contracts/`, `evals/`. | Verified clean |

---

## Rehearsal Log

| Date (CET) | Run type | Time | Failures | Change made |
| :--- | :--- | :--- | :--- | :--- |
| 2026-11-28 22:36 | Automated E2E + live `distil_slm` + security scan (`main@05ac40c`) | — | Caught `api.ts` `!navigator.onLine` short-circuiting loopback `127.0.0.1` + `4500ms` timeout < `8000ms` SLM timeout | Reported to `@frontend-ui` for fix; created `./scripts/demo_reset.sh` |
| 2026-11-29 11:05 | Cold run #1 (Airplane Mode) | _TBD_ | _TBD_ | _Record at pre-flight_ |
| 2026-11-29 11:15 | Cold run #2 (Airplane Mode) | _TBD_ | _TBD_ | _Record at pre-flight_ |
| 2026-11-29 11:25 | Cold run #3 + 20s fallback drill | _TBD_ | _TBD_ | _Record at pre-flight_ |
