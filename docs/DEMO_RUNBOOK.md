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
Web Pitch:     https://rhaveen-sa.github.io/fieldproof-ai/pitch.html (arrow keys move, F fullscreen, Cmd+P PDF; local docs/pitch.html or /pitch)
Verified on:   main after PR #65: 74/74 pytest, 68/68 Playwright on 4 devices, 10/10 synthetic visits PASS
Re-verify:     Sunday 2026-11-29 at 11:00 CET
```

## Warm-up before you go on stage (mandatory)

Measured on 2026-11-29 at 09:55 CET: Gemini on real Reonic visit 1 takes about **120 s**. Stage 3/4 can drop the connection and fall back to the deterministic checklist. Never run it live for the first time on stage.

1. Merge PR #41 (visit cache). Run `git checkout main && git pull` in the main checkout. The backend runs from that folder.
2. Restart the backend: stop the old `uvicorn`, then run `.venv/bin/uvicorn backend.app.main:app --host 127.0.0.1 --port 8000`. Start `llama-server` if it is not up. Check `curl -s 127.0.0.1:8000/health`.
   - After a dependency change, run `uv sync --extra vision`. A plain `uv sync` removes `torch`, and the photo model then falls back to file-name guessing. Check that a photo check returns `"vision_mode": "clip"`.
3. At least 10 minutes before the pitch, run `curl -s -m 280 -X POST "127.0.0.1:8000/api/visits/reonic/1?max_photos=6" > /dev/null`. The first call takes about 2 minutes. The result is cached in memory and in `backend/data/reonic_cache/`, so later calls and restarts are instant. Use `?refresh=true` only to force a rerun.
4. On stage, open `/planner?visit=reonic_1`. It loads the stored result at once.
5. Run `curl -s -X POST 127.0.0.1:8000/api/voice/speak -H 'content-type: application/json' -d '{"text":"Test"}'` and check `"mode": "gradium_live"`. If it says `browser_speech_fallback`, restart the backend.

---

## Five-Minute Reonic Finals Script (4 Required Beats)

Each beat starts from its own independent checkpoint. If any step stalls for 20 seconds, switch one tier down and keep talking.

| Beat | Time | Proves | Checkpoint | Live Clicks | Fallback |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. A visit happens** | `0:00-1:10` | Pixel check before any AI (blur, glare, dark) + **Keep photo anyway** + offline Distil Labs `Qwen3.5-0.8B` risk warning | `http://127.0.0.1:5173/worker` with `Wi-Fi OFF` | Tap **Continue without recording**. In **Field notes**, type `Old fuse box, screw fuses on a wooden board`. On the **Photos of Meter Cabinet** row, tap the library button and pick `data/sample-reonic-challenge/images/03_meter_cabinet_blurry.jpg`: the result says **Retake photo** and `blurry`. Tap **Keep photo anyway**. Pick `01_meter_cabinet_old_diazed.jpg` on the same row: **Risk found: Old fuse box must be replaced**, `Extra cost if missed: about €2,500`. If the photo is auto-filed to **House connection box**, tap **Keep in Meter cabinet anyway**. Tap **Check flagged points**: Step 2 shows the critical points and **Can follow later**. Tap **Send anyway (N critical open)**: the 1 s send ends on **Checklist sent to the office** | Clip `01-worker-offline.mp4` (old build) |
| **2. Checklist fills itself** | `1:10-2:25` | The 4-stage Gemini review (`gemini-4-neon`) drafts the real 78-item Reonic `h360Offer` checklist after the visit | `Wi-Fi ON` -> `http://127.0.0.1:5173/planner?visit=reonic_1` | Open the planner link (the planner has no visit buttons; pick the visit with `?visit=`). It loads the cached Gemini result at once. Show filled slots, the **Proof** panel, **Risks found** (open **Show rule and source** for the saved Tavily citation) and the `needs_human` signature guard | Clip `02-planner-reonic.mp4` (old build) |
| **3. Gaps & conflicts (Non-blocking)** | `2:25-3:45` | `Said != Shows` conflict + send works with open items | `/planner?visit=visit_01` or `/planner?visit=reonic_1` | On the conflict card (**Homeowner Said** next to **Photo Shows**), click **Use Photo** (or **Ask Owner**). Click **Send Report to Reonic HQ (N warnings)**: it works with open items and shows `Sent w/ Warnings`. Click **Generate Optional Customer Check Link**, then **Open Pass** -> `/verify/demo` (**Test Sharp Photo**, signature pad) | Clip `03-customer-verify.mp4` (old build) |
| **4. Proof & failure bounds** | `3:45-5:00` | Measured quality (local model `0.74% -> 77.78%` vs big cloud model `79.63%`, `74/74` pytest, `68/68` mobile tests) + honest limits | **ClickHouse Eval Lab** button (top right of the planner, opens `/analytics`) + Deck slide 5 (Results) and slide 10 (Honest limits) | Click **ClickHouse Eval Lab** (top right). Show the `10/10` synthetic visit pass rate, the local model before and after training (`0.0074 -> 0.7778`), the override log and slide 10 limits | Static slide 5 + slide 10 |

---

## Two-Minute Main Stage Cut (115s Total)

Note: In `/stage`, the worker is the **left pane** and the planner is the **right pane**. `<ReonicHqExportBar>` shows only in the right pane. The worker has its own send button in Step 2. Follow these exact panes:
1. `0:00-0:20` Hook + why a non-blocking copilot beats rigid forms (`EUR 2,500` hidden old fuse box risk).
2. `0:20-0:55` `/stage` **left pane (`Worker`)** with Wi-Fi OFF: tap **Continue without recording**. Type `Old fuse box, screw fuses on a wooden board` in **Field notes**. On **Photos of Meter Cabinet**, tap the library button and pick `01_meter_cabinet_old_diazed.jpg`. Show **Risk found: Old fuse box must be replaced** (`about €2,500`). Tap **Check flagged points**, then **Send anyway (N critical open)** to show **Checklist sent to the office**.
3. `0:55-1:35` Toggle Wi-Fi ON. In the **right pane (`Planner`)**, open `/planner?visit=reonic_1` (cached Gemini result). Show the **Tile type** conflict card (**Homeowner Said** next to **Photo Shows**) and click **Use Photo**. Click **Send Report to Reonic HQ (N warnings)** to show `Sent w/ Warnings` and zero lockouts.
4. `1:35-1:55` Click **ClickHouse Eval Lab** (top right, opens `/analytics`): show `10/10` evals and the local model at `77.78%` vs `79.63%` for the big cloud model. Drop live Eval Lab click at `1:35` and quote slide 5 numbers if short on time.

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
  *"Our numbers are on slides 5 and 6: 10 of 10 test visits pass, 68 phone tests pass, and our local model is almost as good as the big cloud model, with no internet."*
- **Projector adapter fails:**
  Buddy (`@simonlampertcreativellc`) mirrors backup laptop holding `docs/pitch.html`, PDF export and MP4 clips.

---

## Pre-Flight Checklist (Sunday 11:00 CET)

- [ ] Plug laptop into power; disable sleep, screensaver and notifications (**Do Not Disturb**).
- [ ] Verify `.env` stays untracked and hidden from shared terminal tabs.
- [ ] Run `./distil/scripts/serve_local_slm.sh` (`127.0.0.1:8080/health` -> `200`).
- [ ] Run FastAPI (`127.0.0.1:8000`) and Vite (`127.0.0.1:5173`).
- [ ] Run `./scripts/demo_reset.sh` and confirm all 4 checks print `OK`.
- [ ] Rehearse the Wi-Fi toggle once. Run Beat 1 with Wi-Fi OFF (blurry photo -> **Keep photo anyway** -> old fuse box photo with the field note -> **Check flagged points** -> **Send anyway**). Turn Wi-Fi ON for Beat 2 (`/planner?visit=reonic_1`). Check Beat 3 (**Use Photo**, **Send Report to Reonic HQ**).
- [ ] Keep the two sample photos ready to pick: `data/sample-reonic-challenge/images/03_meter_cabinet_blurry.jpg` and `01_meter_cabinet_old_diazed.jpg`. The app has no one-tap demo photo buttons any more.
- [ ] Confirm Tier 3 MP4 clips (`01-worker-offline.mp4`, `02-planner-reonic.mp4`, `03-customer-verify.mp4`) and [docs/pitch.html](docs/pitch.html) exist and open cleanly on both presenter and buddy laptops.
- [ ] Open clean browser window (110% zoom) with two tabs: `/stage` and `/pitch` (`https://rhaveen-sa.github.io/fieldproof-ai/pitch.html`; arrow keys move, press `F` fullscreen, `Cmd+P` PDF).
