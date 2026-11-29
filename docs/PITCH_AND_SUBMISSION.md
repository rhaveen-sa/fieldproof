# FieldProof AI: Pitch Guide and Submission Pack

Offline site-visit copilot for Reonic checklists, German VDE hazards and non-blocking reporting.

- **Event:** Big Berlin Hack 2026 (Reonic: Site Visit Copilot track)
- **Submission Deadline:** Sunday, Nov 29, 2026 at 12:00 CET
- **Live PWA:** https://rhaveen-sa.github.io/fieldproof-ai/
- **Live Web Pitch Deck (HTML):** https://rhaveen-sa.github.io/fieldproof-ai/pitch.html (press `F` fullscreen, `N` notes, `G` grid, `Cmd+P` PDF; local [docs/pitch.html](docs/pitch.html) plus `/pitch` route)
- **PowerPoint Deck:** [docs/FieldProof_AI_Pitch_Deck.pptx](docs/FieldProof_AI_Pitch_Deck.pptx)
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

On site, the offline PWA inspects pixels before invoking AI. Deterministic math checks blur, glare, dark frames, corner fingers and 24x24 nameplate sharpness in under 18 ms with zero tokens. Clean shots generate visual tags for our fine-tuned Qwen3.5 edge model on llama-server. Champion 4B scores 89.63% on a 135-row exam, beating the 79.63% teacher by 10 points. Consultants record voice notes through Gradium STT. They hear spoken warnings for Diazed panels (VDE-AR-N-4100), Eternit asbestos (TRGS-519), R290 heat pumps (TA-LAERM), Weisse Wanne conduits (DIN-18015), Steuerbox dead zones (ENWG-14A) and existing PV (VDE-AR-N-4105). Reports submit with advisory warnings anytime. The submit button never locks.

Back online, Finish visit & run Gemini verifier calls gemini-4-neon once across all photos and notes. It fills Reonic's 78-item schema across 6 trades, logs evals across 6 partner APIs in ClickHouse chdb and creates an optional human-signature link.

Explore the code: https://github.com/rhaveen-sa/fieldproof-ai
Try the PWA: https://rhaveen-sa.github.io/fieldproof-ai/
```

### Social Launch Post (LinkedIn / X, 110 words)
```text
Basements block cell reception. Rigid mobile forms make energy surveys even slower.

We built FieldProof AI as an open hackathon prototype for Big Berlin Hack 2026:
- Deterministic CV catches blur, glare and fingers on lenses in 18 ms (0 tokens).
- Distil Labs Qwen3.5 fine-tunes spot EUR 2,500 fuse and TRGS-519 asbestos risks offline (Champion 4B hits 89.63%).
- One Gemini call at visit end fills Reonic's 78-item checklist across 6 trades with Tavily rule citations.
- Advisory badges warn clearly while Send Report to Reonic HQ works anytime.

Try the prototype in Airplane Mode on /worker and upload a blurry meter shot. Tell us in the replies what feels clunky.

PWA: https://rhaveen-sa.github.io/fieldproof-ai/
Code: https://github.com/rhaveen-sa/fieldproof-ai
```

---

## 2. Two-Minute Main Stage Script (115s Target)

Note: In `/stage`, the advisory export bar renders inside the **right pane (`PlannerView`)**. Use `/stage` right pane or open `/worker` directly to show **Send Report to Reonic HQ** with warnings (`open_warnings`).

| Time | Segment | Screen / Click | Spoken Script |
| :--- | :--- | :--- | :--- |
| `0:00-0:20` | Hook & Problem | Slide 1 -> `/stage` | "A solar consultant drives 40 kilometers to inspect a basement. Cell bars drop to zero. One blurry fuse photo or missed Diazed board adds EUR 2,500 on install day. FieldProof AI prevents second truck rolls without trapping reps inside a strict form." |
| `0:20-0:55` | Deterministic + Edge SLM | `/stage` left pane (`Worker`), click `Finger on Lens`, then `+ZSK` + `Old Diazed (Sharp)` | "First we use zero AI where math works faster. A finger on the lens fails in 18 milliseconds at zero SLM cost. Yet the rep can tap Keep photo anyway if rushed. Next I tap meter-cabinet shorthand (`+ZSK`) plus sharp Diazed in Airplane Mode. Pixel tags plus voice notes run locally on Distil Labs Qwen3.5. It flags VDE-AR-N-4100 for EUR 2,500 and speaks the alert via Gradium." |
| `0:55-1:35` | Gemini Reconcile & Non-Blocking Submit | Turn Wi-Fi ON -> click `Finish visit & run Gemini verifier` -> `/stage` right pane (`Planner`: `Reonic #1` + `visit_01` + `Send Report to Reonic HQ`) | "When back online, one end-of-visit Gemini call reconciles photos, transcripts and voice notes into Reonic's 78-item schema. Here it catches the homeowner claiming electric hot water while photos show a gas tank. Notice the planner lets consultants click Send Report to Reonic HQ anytime (`Sent w/ Warnings`). Open gaps show cleanly in HQ instead of blocking the rep." |
| `1:35-1:55` | Eval Proof & Close | Click `ClickHouse Eval Lab` tab | "We proved this across 60 backend tests, 10 of 10 ClickHouse ground-truth visits, 6 partner APIs and 51 of 51 Playwright checks across iPhone, Android and Desktop. Champion Qwen3.5-4B reaches 89.63% on our 135-row held-out exam. Faster visits with zero wasted drives." |

---

## 3. Five-Minute Reonic Finals Script (4 Required Beats)

Aligned to Reonic judging sequence:
1. **A visit happens** (`0:00-1:10`)
2. **The checklist fills itself** (`1:10-2:25`)
3. **Gaps and conflicts** (`2:25-3:45`)
4. **How we know it works + where it still fails** (`3:45-5:00`)

### Beat 1: A visit happens (`0:00-1:10`)
- **Action:** Show `/worker` with Wi-Fi OFF. Tap **Finger on Lens**, then tap **meter cabinet shorthand (`+ZSK`)** or Mic note, then **Old Diazed (Sharp)**.
- **Say:** "Wasted truck rolls start in damp basements without reception. FieldProof runs right on the consultant's device. Before spending one AI token, pixel math catches blur, glare, dark shots, corner fingertips and blurry nameplates in 18 milliseconds. Clean photos produce structured visual tags using fast image taggers in milliseconds. Our fine-tuned Distil Labs Qwen3.5 edge model pairs those tags with Gradium voice shorthand across all 6 trades. Right away it flags old Diazed screw fuses (`EUR 2,500`, `VDE-AR-N-4100`) or pre-1993 Eternit roof sheets (`TRGS-519`)."

### Beat 2: The checklist fills itself (`1:10-2:25`)
- **Action:** Turn Wi-Fi ON (or note loopback deterministic fallback if offline). Click **Finish visit & run Gemini verifier**, click **Open /planner** and pick **Reonic #1**.
- **Say:** "By handling shots locally, we only run cloud AI once at the end. Back online, Gemini (`gemini-4-neon`) inspects all photos, voice notes and transcripts in one pass. It fills Reonic's live `h360Offer` `schema.json` across 78 items and 18 image slots. Every answer links to its source photo and Tavily rule citation (`VDE-AR-N-4100`, `VDE-AR-N-4105`, `TRGS-519`, `TA-LAERM`, `ENWG-14A`, `DIN-18015`). `Signature` fields stay locked as `needs_human` because AI never signs for a customer."

### Beat 3: Gaps and conflicts (`2:25-3:45`)
- **Action:** Switch Planner to `visit_01`, open the red **Said != Shows** conflict card (`hot_water_supply`), click **Use Photo**, click **Send Report to Reonic HQ (N warnings)** inside `ReonicHqExportBar` and click **Generate Optional Customer Check Link** (`/verify/demo`).
- **Say:** "Software should assist consultants rather than block them. In Section 01, open items stay lightweight. Reps can tap Keep photo anyway on rushed shots. In the office planner, yellow advisory badges show incomplete slots alongside `Said != Shows` conflicts. Here the homeowner guessed under-sink electric heaters while the photo shows a central boiler tank. One click resolves the conflict and records an override diff in ClickHouse. Even if a rep leaves early, **Send Report to Reonic HQ** works immediately (`submitted_with_warnings`). It also creates a 1-tap `/verify` link for follow-up photos or human signature."

### Beat 4: How we know it works + where it still fails (`3:45-5:00`)
- **Action:** Open **ClickHouse Eval Lab** tab in `/planner` and show Deck Slide 6.
- **Say:** "Automated checks verify every layer across all 6 partner integrations. We run 60 backend pytest tests, 51 Playwright checks (iPhone 15 WebKit, Pixel 7 Android and Desktop), 10 of 10 ClickHouse ground-truth visits (`32` offline checks) and our 135-row Distil Labs exam. Fine-tuned Qwen3.5-0.8B jumps from 0.74% to 77.78%. Champion Qwen3.5-4B hits 89.63%, beating the 79.63% teacher by 10 points. The 16 GB demo laptop runs the 0.8B with 100% hazard recall. Four honest limits remain open. On-device 0.8B evaluates tags and notes rather than dense blueprints. Closed steel panels require opening (`OPEN_COVER_AND_RETAKE`), while sealed `verplombt` HAK boxes ask the fuse rating instead. Heavy glare on metal nameplates can trigger blur warnings. Non-blocking submit protects the crew whenever edge heuristics play it safe."

---

## 4. Six-Slide Deck Outline ([docs/pitch.html](docs/pitch.html) & [docs/FieldProof_AI_Pitch_Deck.pptx](docs/FieldProof_AI_Pitch_Deck.pptx))

Open the live web deck at https://rhaveen-sa.github.io/fieldproof-ai/pitch.html (or `/pitch`). Press `F` for fullscreen, `N` for speaker notes, `G` for grid view and `Cmd+P` for PDF export.

1. **Slide 1: Title:** FieldProof AI: Non-blocking Site-Visit Copilot for Reonic
2. **Slide 2: Problem and UX Principle:** Why basements break cloud forms and rigid gates slow crews
3. **Slide 3: Architecture:** Deterministic CV (`<18 ms`) -> Local Distil SLM + Gradium -> Single Gemini Pass -> Reonic HQ
4. **Slide 4: Verification:** Distil Labs 135-row chart (`0.74% -> 77.78%` vs `42.96% -> 89.63%` vs `79.63%` teacher) plus `60/60` pytest, `51/51` Playwright checks and `10/10` ClickHouse visits (`1,252 ms` avg Q6_K M4)
5. **Slide 5: Installer Impact:** Fewer return drives, automatic 78-item schema population, traceable conflicts and zero form lockouts
6. **Slide 6: Limits and Live Demo:** Closed cabinets, schematic limits, 16 GB laptop GPU memory cap, human signatures and live `/stage` links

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
