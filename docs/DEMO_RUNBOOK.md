# FieldProof AI: Live Demo Runbook

**Target Event:** Big Berlin Hack 2026 (Reonic: Site Visit Copilot)
**Submission Deadline:** **Sunday, Nov 29, 2026 at 12:00 CET**
**Stage Window:** Semi-finalist judging `14:30 CET` / Main Stage Finals `15:30 CET`
**Pre-Flight Start:** **11:00 CET** (60 minutes before submission freeze)

---

## Header

```text
Demo:          FieldProof AI (Non-blocking Offline Site-Visit Copilot)
Claim:         FieldProof catches blurry, finger-blocked and hazard-ridden basement photos offline via deterministic CV + Distil Labs SLM. It helps consultants fill 78-item Reonic checklists without blocking departure and reconciles everything once online via Gemini.
Format:        5-minute Reonic Track Finals (plus 2-minute Main Stage cut)
Tier:          Tier 2 (Live local execution on 127.0.0.1 loopback)
Fallback tier: Tier 3 (Pre-recorded MP4 clips in deck) -> Tier 4 (Annotated slides PDF)
Network:       Beat 1 runs Wi-Fi OFF (loopback 127.0.0.1); Beats 2-4 turn Wi-Fi ON for live Gemini/Tavily (or stay offline to show deterministic fallback)
Data:          Synthetic visit_01..10 + Official Reonic Pack (data/reonic-challenge/: 78 items, 18 image slots, 48 photos, 3 transcripts). Zero customer PII; .env hidden.
Buddy:         @simonlampertcreativellc (front row with cloned repo, deck.pdf and USB backup)
Owner:         @rhaveen-sa
Repo & PWA:    https://github.com/rhaveen-sa/fieldproof-ai | https://rhaveen-sa.github.io/fieldproof-ai/
Web Pitch:     https://rhaveen-sa.github.io/fieldproof-ai/pitch.html (F fullscreen, N notes, G grid, Cmd+P PDF; local docs/pitch.html or /pitch)
Verified on:   main after PR #65: 72/72 pytest, 56/56 Playwright on 4 devices, 10/10 synthetic visits PASS
Re-verify:     Sunday 2026-11-29 at 11:00 CET
```

## Warm-up before you go on stage (mandatory)

Measured on 2026-11-29 at 09:55 CET: Gemini on real Reonic visit 1 takes about **120 s**. Stage 3/4 can drop the connection and fall back to the deterministic checklist. Never run it live for the first time on stage.

1. Merge PR #41 (visit cache). Run `git checkout main && git pull` in the main checkout. The backend runs from that folder.
2. Restart the backend: stop the old `uvicorn`, then run `.venv/bin/uvicorn backend.app.main:app --host 127.0.0.1 --port 8000`. Start `llama-server` if it is not up. Check `curl -s 127.0.0.1:8000/health`.
   - After a dependency change, run `uv sync --extra vision`. A plain `uv sync` removes `torch`, and the photo model then falls back to file-name guessing. Check that a photo check returns `"vision_mode": "clip"`.
3. At least 10 minutes before the pitch, run `curl -s -m 280 -X POST "127.0.0.1:8000/api/visits/reonic/1?max_photos=6" > /dev/null`. The first call takes about 2 minutes. The result is cached in memory and in `backend/data/reonic_cache/`, so later calls and restarts are instant. Use `?refresh=true` only to force a rerun.
4. On stage, open `/planner` and pick **Reonic #1**. It loads the stored result at once.
5. Run `curl -s -X POST 127.0.0.1:8000/api/voice/speak -H 'content-type: application/json' -d '{"text":"Test"}'` and check `"mode": "gradium_live"`. If it says `browser_speech_fallback`, restart the backend.

---

## Five-Minute Reonic Finals Script (4 Required Beats)

Each beat starts from its own independent checkpoint. If any step stalls for 20 seconds, switch one tier down and keep talking.

| Beat | Time | Proves | Checkpoint | Live Clicks | Fallback |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. A visit happens** | `0:00-1:10` | Deterministic `<18 ms` pixel QA (`0 ms` pre-SLM gate) + `Keep photo anyway` + offline `Qwen3.5` hazard detection + Gradium voice note | `http://127.0.0.1:5173/worker` in Airplane Mode (`Wi-Fi OFF`) | Click **Photo: finger on lens** (returns `RETAKE_PHOTO` deterministically, `Lens: FINGER`; optional **Keep photo anyway** demo), tap **Photo: unreadable label** (`Text: BLURRY`), then tap `+ Old fuse box` (meter cabinet shorthand) + **Photo: old fuse box** (`distil_slm` flags `VDE-AR-N-4100`, `EUR 2,500`, speaks Gradium TTS alert) | Clip `01-worker-offline.mp4` |
| **2. Checklist fills itself** | `1:10-2:25` | End-of-visit 4-stage `gemini-4-neon` verifier populates real 78-item Reonic `h360Offer` pack once at visit end | Toggle `Wi-Fi ON` -> Worker Section `04` -> `/planner` | Click **Finish visit & run online review** (offline keeps `deterministic_fallback` cleanly), click **Open /planner**, switch to **Reonic #1** to show filled slots, evidence cards, Tavily citations and `needs_human` `Signature` guard | Clip `02-planner-reonic.mp4` |
| **3. Gaps & conflicts (Non-blocking)** | `2:25-3:45` | `Said != Shows` conflict resolution + advisory submit works with open items | `/planner` `visit_01` + `ReonicHqExportBar` | Open red `hot_water_supply` conflict card, click **Confirm photo fact**, click **Send Report to Reonic HQ (N warnings)** (enabled even when items remain open -> `Sent w/ Warnings`, `submitted_with_warnings`), click **Generate Optional Customer Check Link** -> `/verify/demo` sharp photo + signature pad | Clip `03-customer-verify.mp4` |
| **4. Proof & failure bounds** | `3:45-5:00` | Measured quality (local model `0.74% -> 77.78%` vs big cloud model `79.63%`, `72/72` pytest, `56/56` mobile tests) + honest limits | Planner **ClickHouse Eval Lab** tab + Deck Slide 4 & 6 | Show `10/10` synthetic visit pass rate, the local model before and after training (`0.0074 -> 0.7778`), override log and Slide 6 failure bounds | Static Slide 4 + Slide 6 |

---

## Two-Minute Main Stage Cut (115s Total)

Note: In `/stage`, `<ReonicHqExportBar>` renders in the **right pane (`PlannerView`)** (and on `/worker` standalone). Follow these exact panes:
1. `0:00-0:20` Hook + why non-blocking copilot UX beats rigid forms (`EUR 2,500` hidden Diazed risk).
2. `0:20-0:55` `/stage` **left pane (`Worker`)** with Wi-Fi OFF: click **Photo: finger on lens** (`<18 ms` deterministic check), then `+ Old fuse box` + **Photo: old fuse box** (`VDE-AR-N-4100`, `EUR 2,500`, Gradium TTS).
3. `0:55-1:35` Toggle Wi-Fi ON -> click **Finish visit & run online review** -> in `/stage` **right pane (`Planner`)**, show **Reonic #1** plus `visit_01` conflict resolution, then click **Send Report to Reonic HQ** at the top of the right pane to show `Sent w/ Warnings` and zero lockouts.
4. `1:35-1:55` Open **Eval Lab** tab: show `10/10` evals and the local model at `77.78%` vs `79.63%` for the big cloud model. Drop live Eval Lab click at `1:35` and quote Slide 4 numbers if short on time.

---

## Local 127.0.0.1 Bring-Up & 16 GB Apple Silicon Guardrails

Always address `127.0.0.1` instead of `localhost` so macOS Airplane Mode avoids mDNS stalls:

1. **Terminal 1 (Distil Labs Local GGUF, `127.0.0.1:8080`):**
   ```bash
   ./distil/scripts/serve_local_slm.sh
   # Safe default for 16 GB Mac: Iter 2 Qwen3.5-0.8B Q8_0 (774 MiB, ~2.5s, SLM_CTX_SIZE=2048, SLM_PARALLEL=1)
   # Opt-in 4B research build (not for the demo): SLM_TIER=4b ./distil/scripts/serve_local_slm.sh (-ngl 20 GPU cap, ~11-12s)
   ```
   Never start two `llama-server` processes at once or quantize models while `llama-server` runs.

2. **Terminal 2 (FastAPI Backend, `127.0.0.1:8000`):**
   ```bash
   LOCAL_SLM_URL=http://127.0.0.1:8080/v1/chat/completions \
   REONIC_DATA_DIR=data/reonic-challenge \
   uv run uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
   ```

3. **Terminal 3 (Vite Frontend, `127.0.0.1:5173`):**
   ```bash
   cd frontend
   VITE_API_BASE_URL=http://127.0.0.1:8000 npm run dev -- --host 127.0.0.1 --port 5173
   ```

4. **One-Command Pre-Flight Reset:**
   ```bash
   ./scripts/demo_reset.sh
   ```
   Verifies `data/reonic-challenge` (`78` items, `18` image slots, `48` photos, `3` transcripts), re-seeds ClickHouse `chdb`, health-checks `:8080`, `:8000`, `:5173` and pre-warms `visit_01` plus `reonic/1`.

---

## Recovery Lines (20-Second Switch Rule)

Rule: **Try one quick reload (max 20 seconds), then drop one tier and keep narrating.**

- **Local SLM cold or slow:**
  *"While the local model warms up, deterministic rules and pixel checks keep the exact same contract and catch the EUR 2,500 hazard in milliseconds."*
- **Live browser glitch (drop to Tier 3 clip):**
  *"Rather than debug live, here is the recorded run from our pre-flight Airplane-Mode test earlier today."*
- **Clock overrun before Beat 4:**
  *"Our numbers are on slide 4: 10 of 10 test visits pass, 28 phone tests pass, and our local model is almost as good as the big cloud model, with no internet."*
- **Projector adapter fails:**
  Buddy (`@simonlampertcreativellc`) mirrors backup laptop holding `FieldProof_AI_Pitch_Deck.pptx`, PDF export and MP4 clips.

---

## Pre-Flight Checklist (Sunday 11:00 CET)

- [ ] Plug laptop into power; disable sleep, screensaver and notifications (**Do Not Disturb**).
- [ ] Verify `.env` stays untracked and hidden from shared terminal tabs.
- [ ] Run `./distil/scripts/serve_local_slm.sh` (`127.0.0.1:8080/health` -> `200`).
- [ ] Run FastAPI (`127.0.0.1:8000`) and Vite (`127.0.0.1:5173`).
- [ ] Run `./scripts/demo_reset.sh` and confirm all 4 checks print `OK`.
- [ ] Rehearse Wi-Fi toggle once: run Beat 1 with Wi-Fi OFF (`Photo: finger on lens` -> `Photo: old fuse box`), turn Wi-Fi ON for Beat 2 (`Finish visit & run online review`), verify Beat 3 (`Send Report to Reonic HQ`).
- [ ] Confirm Tier 3 MP4 clips (`01-worker-offline.mp4`, `02-planner-reonic.mp4`, `03-customer-verify.mp4`), [docs/pitch.html](docs/pitch.html) and [docs/FieldProof_AI_Pitch_Deck.pptx](docs/FieldProof_AI_Pitch_Deck.pptx) exist and open cleanly on both presenter and buddy laptops.
- [ ] Open clean browser window (110% zoom) with two tabs: `/stage` and `/pitch` (`https://rhaveen-sa.github.io/fieldproof-ai/pitch.html`; press `F` fullscreen, `N` notes, `G` grid, `Cmd+P` PDF).
