# FieldProof AI: Pitch Guide and Submission Pack

Offline site-visit copilot for Reonic checklists, German VDE hazards and non-blocking reporting.

- **Event:** Big Berlin Hack 2026 (Reonic: Site Visit Copilot track)
- **Submission Deadline:** Sunday, Nov 29, 2026 at 12:00 CET
- **Live PWA:** https://rhaveen-sa.github.io/fieldproof-ai/
- **Live Web Pitch Deck (HTML):** https://rhaveen-sa.github.io/fieldproof-ai/pitch.html (arrow keys move, press `F` fullscreen, `Cmd+P` PDF; local [docs/pitch.html](docs/pitch.html) plus `/pitch` route)
- **Architecture and Evaluation:** [docs/ARCHITECTURE.md](ARCHITECTURE.md) | [docs/JUDGE_PANEL_EVALUATION.md](JUDGE_PANEL_EVALUATION.md)
- **Repository:** https://github.com/rhaveen-sa/fieldproof-ai

---

## 1. Copy-Ready Submission Blurbs

### GitHub Repository About (114 chars)
```text
Offline site-visit copilot that fills Reonic solar and heat-pump checklists, flags VDE hazards and warns early.
```

### Hackathon Short Pitch (79 words)
```text
Basements kill cellular bars. One blurry meter photo or missed Diazed screw-fuse board causes a EUR 2,500 surprise on install day. FieldProof AI fixes this without slowing surveys down. Pixel math catches fingers on the lens and blurry plates in 18 ms with zero AI tokens. Fine-tuned Qwen3.5 flags 6 German trade hazards offline. Once online, Gemini reconciles Reonic's real 78-item checklist in one pass while keeping report submission open anytime. Try the live PWA: https://rhaveen-sa.github.io/fieldproof-ai/
```

### Full Submission Description (164 words)
```text
FieldProof AI turns basement surveys into verified Reonic checklists without slowing consultants down.

On site, the offline PWA inspects pixels before invoking AI. Deterministic math checks blur, glare, dark frames, corner fingers and 24x24 nameplate sharpness in under 18 ms with zero tokens. Clean shots generate visual tags for our fine-tuned Qwen3.5 edge model on llama-server. After training, the small local model scores 77.78% on 135 unseen test cases, close to the 79.63% of the big cloud teacher model, and it runs with no internet. Consultants record voice notes through Gradium STT. They hear spoken warnings for Diazed panels (VDE-AR-N-4100), Eternit asbestos (TRGS-519), R290 heat pumps (TA-LAERM), Weisse Wanne conduits (DIN-18015), Steuerbox dead zones (ENWG-14A) and existing PV (VDE-AR-N-4105). Reports submit with advisory warnings anytime. The submit button never locks.

Back online, one Gemini review reads all photos and notes. It drafts Reonic's 78-item checklist (about 1 in 10 items today on real visits), finds where the owner said something different from the photos and creates an optional signature link for the customer. Test results are stored in embedded ClickHouse.

Explore the code: https://github.com/rhaveen-sa/fieldproof-ai
Try the PWA: https://rhaveen-sa.github.io/fieldproof-ai/
```

### Social Launch Post (LinkedIn / X, 110 words)
```text
Basements block cell reception. Rigid mobile forms make energy surveys even slower.

We built FieldProof AI as an open hackathon prototype for Big Berlin Hack 2026:
- Deterministic CV catches blur, glare and fingers on lenses in 18 ms (0 tokens).
- Distil Labs Qwen3.5 fine-tunes spot EUR 2,500 fuse and TRGS-519 asbestos risks offline (the local model goes from 0.74% to 77.78% after training).
- One Gemini review at the end drafts Reonic's 78-item checklist and links each answer it fills to its photo.
- Open points are listed in a review step, but the consultant can always send the checklist.

Try the prototype in Airplane Mode on /worker and upload a blurry meter shot. Tell us in the replies what feels clunky.

PWA: https://rhaveen-sa.github.io/fieldproof-ai/
Code: https://github.com/rhaveen-sa/fieldproof-ai
```

---

## 2. Two-Minute Main Stage Script (115s Target)

Note: In `/stage`, the worker is the **left pane** and the planner is the **right pane**. **Send Report to Reonic HQ** (with `open_warnings`) is only in the right pane. The worker sends from its own Step 2 screen.

| Time | Segment | Screen / Click | Spoken Script |
| :--- | :--- | :--- | :--- |
| `0:00-0:20` | Hook & Problem | Slide 1 -> `/stage` | "A solar consultant drives 40 kilometres to a house and goes into the basement. There is no signal. One blurry photo or one missed old fuse box means €2,500 extra on install day, or a second drive. FieldProof catches that while the consultant is still in the basement." |
| `0:20-0:55` | Offline check | `/stage` left pane (`Worker`), Wi-Fi OFF. Tap `Continue without recording`. Type `Old fuse box, screw fuses on a wooden board` in `Field notes`. On `Photos of Meter Cabinet`, pick `03_meter_cabinet_blurry.jpg`, tap `Keep photo anyway`, then pick `01_meter_cabinet_old_diazed.jpg`. Tap `Check flagged points` | "We are offline now. First a simple check: this photo is blurry, so the app asks for a new one. The worker can still keep it. Now the old fuse box. A small AI that we trained runs right here on the laptop, with no internet. It says: this fuse box must be replaced, about €2,500 extra if missed. One tap shows the critical points first and what can follow later." |
| `0:55-1:35` | Office view and open items | Wi-Fi ON -> `/stage` right pane (`Planner`), click `Reonic #1` (cached), then `Visit 01`, `Use Photo (...)` and `Send Report to Reonic HQ (N warnings)` | "Back online, one Gemini review drafts the Reonic checklist and links each answer to its photo. Here the homeowner said they have small electric heaters, but the photo shows a gas tank. The office fixes that in one click. The report can always be sent, with the open items listed, so nobody gets stuck." |
| `1:35-1:55` | Proof & Close | Click `ClickHouse Eval Lab` tab | "Does it work? Before training, the small model got 0.7% of our 135 test cases right. After training: 77.8%, and it caught every hazard. 72 backend tests and 56 browser tests on 4 devices pass. The Gemini review is still early: on real Reonic visits it filled about 1 in 10 items. The offline warnings are what we are proud of." |

---

## 3. Five-Minute Reonic Finals Script (4 Required Beats)

Aligned to Reonic judging sequence:
1. **A visit happens** (`0:00-1:10`)
2. **The checklist fills itself** (`1:10-2:25`)
3. **Gaps and conflicts** (`2:25-3:45`)
4. **How we know it works + where it still fails** (`3:45-5:00`)

### Beat 1: A visit happens (`0:00-1:10`)
- **Action:** Show `/worker` with Wi-Fi OFF. Tap **Continue without recording** (or tick consent and tap **Start recording**). Type `Old fuse box, screw fuses on a wooden board` in **Field notes**. On the **Photos of Meter Cabinet** row, tap the library button and pick `03_meter_cabinet_blurry.jpg`, then tap **Keep photo anyway**. Pick `01_meter_cabinet_old_diazed.jpg` on the same row to show **Risk found: Old fuse box must be replaced**. Tap **Check flagged points**, then **Send anyway (N critical open)** to show **Checklist sent to the office**.
- **Say:** "Wasted truck rolls start in damp basements without reception. FieldProof runs right on the consultant's device. Before spending one AI token, pixel math catches blur, glare, dark shots, corner fingertips and blurry nameplates in 18 milliseconds. Clean photos produce structured visual tags using fast image taggers in milliseconds. Our fine-tuned Distil Labs Qwen3.5 edge model pairs those tags with Gradium voice shorthand across all 6 trades. Right away it flags old Diazed screw fuses (`EUR 2,500`, `VDE-AR-N-4100`) or pre-1993 Eternit roof sheets (`TRGS-519`)."

### Beat 2: The checklist fills itself (`1:10-2:25`)
- **Action:** Turn Wi-Fi ON. Open `/planner?visit=reonic_1`, or click **Reonic #1** in `/planner`. It loads the cached Gemini review at once. The worker screen has no button that starts the Gemini review any more.
- **Say:** "By checking photos offline, we need only one Gemini review at the end. Back online, the Gemini review inspects all photos, voice notes and transcripts in one pass. It fills Reonic's live `h360Offer` `schema.json` across 78 items and 18 image slots. Every answer links to its source photo and Tavily rule citation (`VDE-AR-N-4100`, `VDE-AR-N-4105`, `TRGS-519`, `TA-LAERM`, `ENWG-14A`, `DIN-18015`). `Signature` fields stay locked as `needs_human` because AI never signs for a customer."

### Beat 3: Gaps and conflicts (`2:25-3:45`)
- **Action:** Click **Visit 01** in the planner. On the red **Homeowner Said vs Photo Shows** card (`hot_water_supply`), click **Use Photo (...)**. Click **Send Report to Reonic HQ (N warnings)** inside `ReonicHqExportBar`. Click **Generate Optional Customer Check Link**, then **Open Pass** (`/verify/demo`).
- **Say:** "Software should assist consultants rather than block them. On the phone, open items stay lightweight. Reps can tap Keep photo anyway on rushed shots. Step 2 splits critical points from points that can follow later, and Send anyway always works. In the office planner, yellow advisory badges show incomplete slots alongside `Said != Shows` conflicts. Here the homeowner guessed under-sink electric heaters while the photo shows a central boiler tank. One click resolves the conflict and records an override diff in ClickHouse. Even if a rep leaves early, **Send Report to Reonic HQ** works immediately (`submitted_with_warnings`). It also creates a 1-tap `/verify` link for follow-up photos or human signature."

### Beat 4: How we know it works + where it still fails (`3:45-5:00`)
- **Action:** Open **ClickHouse Eval Lab** tab in `/planner` and show deck slide 5 (Results) and slide 6 (tests).
- **Say:** "We test every part we ship. We run 72 backend pytest tests, 56 Playwright checks (iPhone 15, Android Pixel 7, mobile and desktop Chrome), 10 of 10 ClickHouse ground-truth visits (`32` offline checks) and our 135-row Distil Labs exam. Our local model goes from 0.74% to 77.78% after training. The big cloud model gets 79.63%, so we are almost as good, with no internet. It caught every hazard in the test set. Four honest limits remain open. On-device 0.8B evaluates tags and notes rather than dense blueprints. Closed steel panels require opening (`OPEN_COVER_AND_RETAKE`), while sealed `verplombt` HAK boxes ask the fuse rating instead. Heavy glare on metal nameplates can trigger blur warnings. Non-blocking submit protects the crew whenever edge heuristics play it safe."

---

## 4. Deck Outline ([docs/pitch.html](docs/pitch.html), 11 slides)

Open the live web deck at https://rhaveen-sa.github.io/fieldproof-ai/pitch.html (or `/pitch`). Arrow keys move. Press `F` for fullscreen and `Cmd+P` for PDF export. Speaker notes are in each slide.

1. **Title:** Zero bars. Zero return drives.
2. **The problem:** Missing photos, bad photos and unproven homeowner claims.
3. **Advisory, never blocking:** The app warns. The worker decides. Send Report is always unlocked.
4. **How it works:** Instant photo check, offline AI (Distil Labs, Gradium), then the Gemini review after the visit.
5. **Results:** Local model `0.74% -> 77.78%` on 135 unseen test cases. Big cloud model `79.63%`.
6. **Built to hold up:** Aikido scan, `74/74` backend tests, `64/64` browser checks, `10/10` synthetic visits, about 1.5 s per photo.
7. **A real Reonic visit:** The owner said clay beaver-tail tiles. The photos show fibre cement panels.
8. **On one real visit:** 6 risks worth EUR 8,550.
9. **Who it helps:** Consultant, office planner, homeowner and HQ.
10. **Honest limits:** Closed cabinets, the Gemini review fills about 1 in 10 items, shiny labels, human signatures.
11. **Live demo:** The split stage at `/stage`.

---

## 5. Judge Q&A Crib Sheet

- **Q1: Why use deterministic pixel checks instead of running a vision LLM on every shot?**
  Math checks for blur, glare, dark frames, corner fingers and plate sharpness run in 18 ms with zero token cost. We save AI for hazards, notes and full-visit reconciliation.
- **Q2: Why allow submitting reports with missing items?**
  Crews meet locked utility rooms or rushed homeowners daily. Locking forms pushes teams back to paper notes. Exporting with clear advisory warnings keeps HQ informed without stalling visits.
- **Q3: Why fine-tune Qwen3.5 via Distil Labs instead of a standard image classifier?**
  A fixed classifier outputs one label per shot. Our SLM conditions on dynamic Reonic `available_slots`, cross-checks German/English speech vs photo tags, infers dependent `missing_slots` and emits a `<18`-word spoken prompt inside strict 6-key JSON.
- **Q4: Did you hardcode fields for Reonic's sample form?**
  No. `checklist_engine.py` parses Reonic's dynamic `Block -> Segment -> Item` `schema.json` directly, including `parts[]`, `conditionalAction` and all 7 field types.
- **Q5: How do you prevent AI from faking a customer signature?**
  `Signature` fields stay `needs_human` across both local SLM and Gemini stages until signed by a person on tablet or `/verify/:token`.
