# FieldProof AI: Pitch Guide and Submission Pack

Offline site-visit copilot for Reonic checklists, electrical hazard detection and non-blocking reporting.

- **Event:** Big Berlin Hack 2026 (Reonic: Site Visit Copilot track)
- **Submission Deadline:** Sunday, Nov 29, 2026 at 14:00 CET
- **Live PWA:** https://rhaveen-sa.github.io/fieldproof-ai/
- **Repository:** https://github.com/rhaveen-sa/fieldproof-ai

---

## 1. Copy-Ready Submission Blurbs

### GitHub Repository About (114 chars)
```text
Offline site-visit copilot that fills Reonic solar and heat-pump checklists, flags VDE hazards and warns early.
```

### Hackathon Short Pitch (76 words)
```text
Basements kill cellular bars. One blurry meter photo or missed Diazed screw-fuse board causes a EUR 2,500 surprise on install day. FieldProof AI fixes this without slowing surveys down. Pixel math catches fingers on the lens and blurry plates in 18 ms with zero AI tokens. A fine-tuned Qwen3.5 edge model flags VDE hazards offline. Once finished, Gemini reconciles Reonic's real 78-item checklist in one pass while keeping report submission open anytime. Try the live PWA: https://rhaveen-sa.github.io/fieldproof-ai/
```

### Full Submission Description (164 words)
```text
FieldProof AI turns basement surveys into verified Reonic checklists without slowing consultants down.

On site, the offline PWA inspects pixels before invoking AI. Deterministic routines check blur, glare, dark frames, corner fingers and 24x24 nameplate sharpness in under 18 ms with zero token cost. Clean shots generate visual tags for our fine-tuned Qwen3.5 edge model running locally on llama-server (Champion 4B scores 89.63% on a 135-row exam, beating the 79.63% teacher by 10 points). Consultants record voice notes through Gradium STT, hear spoken alerts for Diazed panels (VDE-AR-N-4100) or asbestos tiles (TRGS-519) and submit reports with advisory warnings anytime. The submit button never locks.

Back online, pressing "Finish visit & run Gemini verifier" calls gemini-4-neon once across all photos, voice notes and transcripts. It fills Reonic's 78-item schema, surfaces customer conflicts in the office planner, logs evals in ClickHouse and sends an optional follow-up signature link.

Explore the code: https://github.com/rhaveen-sa/fieldproof-ai
Try the PWA: https://rhaveen-sa.github.io/fieldproof-ai/
```

### Social Launch Post (LinkedIn / X, 94 words)
```text
Basements block cell reception. Rigid mobile forms make energy surveys even slower.

We built FieldProof AI for Big Berlin Hack 2026 so site visits work offline without locking consultants out:
- Deterministic CV catches blur, glare and fingers on lenses in 18 ms (0 tokens).
- Distil Labs Qwen3.5 fine-tunes spot EUR 2,500 fuse and asbestos risks offline (Champion 4B hits 89.63%).
- One Gemini call at visit end fills Reonic's 78-item checklist and flags contradictions.
- Advisory badges warn clearly while Send Report to Reonic HQ works anytime.

Try it: https://rhaveen-sa.github.io/fieldproof-ai/
Code: https://github.com/rhaveen-sa/fieldproof-ai
```

---

## 2. Two-Minute Main Stage Script (115s Target)

Note: In `/stage`, the advisory export bar renders inside the **right pane (`PlannerView`)**. Use `/stage` right pane or open `/worker` directly to show **Send Report to Reonic HQ** with warnings (`open_warnings`).

| Time | Segment | Screen / Click | Spoken Script |
| :--- | :--- | :--- | :--- |
| `0:00-0:20` | Hook & Problem | Slide 1 -> `/stage` | "A solar consultant drives 40 kilometers to inspect a basement. Cell bars drop to zero. One blurry fuse photo or missed Diazed board adds EUR 2,500 on install day. FieldProof AI prevents second truck rolls without trapping reps inside a strict form." |
| `0:20-0:55` | Deterministic + Edge SLM | `/stage` left pane (`Worker`), click `Finger on Lens`, then `+ZSK` + `Old Diazed (Sharp)` | "First we use zero AI where math works faster. A finger on the lens fails in 18 milliseconds at zero SLM cost. Yet the rep can even tap Keep photo anyway if rushed. Next I tap meter-cabinet shorthand (`+ZSK`) plus sharp Diazed in Airplane Mode. Pixel tags plus voice notes run locally on Distil Labs Qwen3.5. It flags VDE-AR-N-4100 for EUR 2,500 and speaks the alert via Gradium." |
| `0:55-1:35` | Gemini Reconcile & Non-Blocking Submit | Turn Wi-Fi ON -> click `Finish visit & run Gemini verifier` -> `/stage` right pane (`Planner`: `Reonic #1` + `visit_01` + `Send Report to Reonic HQ`) | "When back online, one end-of-visit Gemini call reconciles photos, transcripts and voice notes into Reonic's 78-item schema. Here it catches the homeowner claiming electric hot water while photos show a gas tank. Notice the planner still lets consultants click Send Report to Reonic HQ anytime (`Sent w/ Warnings`). Open gaps show cleanly in HQ instead of blocking the rep." |
| `1:35-1:55` | Eval Proof & Close | Click `ClickHouse Eval Lab` tab | "We proved this across 32 backend tests, 22 Playwright iPhone WebKit tests plus 5 of 5 ClickHouse visits. Champion Qwen3.5-4B reaches 89.63% on our 135-row held-out exam. Faster visits with zero wasted drives." |

---

## 3. Five-Minute Reonic Finals Script (4 Required Beats)

Aligned to Reonic judging sequence:
1. **A visit happens** (`0:00-1:10`)
2. **The checklist fills itself** (`1:10-2:25`)
3. **Gaps and conflicts** (`2:25-3:45`)
4. **How we know it works + where it still fails** (`3:45-5:00`)

### Beat 1: A visit happens (`0:00-1:10`)
- **Action:** Show `/worker` with Wi-Fi OFF. Tap **Finger on Lens**, then tap **meter cabinet shorthand (`+ZSK`)** or Mic note, then **Old Diazed (Sharp)**.
- **Say:** "Wasted truck rolls start in damp basements without reception. FieldProof runs right on the consultant's device. Before spending one AI token, pixel math catches blur, glare, dark shots, corner fingertips and blurry nameplates in 18 milliseconds. Clean photos produce structured visual tags (`CLIP` or pixel heuristics) in milliseconds. Our fine-tuned Distil Labs Qwen3.5 edge model pairs those tags with Gradium voice shorthand. Right away it flags old Diazed screw fuses (`EUR 2,500`, `VDE-AR-N-4100`) or pre-1993 Eternit roof sheets triggering TRGS-519 asbestos safety rules."

### Beat 2: The checklist fills itself (`1:10-2:25`)
- **Action:** Turn Wi-Fi ON (or note loopback deterministic fallback if offline). Click **Finish visit & run Gemini verifier**, click **Open /planner** and pick **Reonic #1**.
- **Say:** "By handling shots locally, we only run cloud AI once at the end. Back online, Gemini (`gemini-4-neon`) inspects all photos, voice notes and transcripts in one pass. It fills Reonic's live `h360Offer` `schema.json` across 78 items and 18 image slots. Every answer links to its source photo and Tavily rule citation. `Signature` fields stay locked as `needs_human` because AI never signs for a customer."

### Beat 3: Gaps and conflicts (`2:25-3:45`)
- **Action:** Switch Planner to `visit_01`, open the red **Said != Shows** conflict card (`hot_water_supply`), click **Confirm photo fact**, click **Send Report to Reonic HQ (N warnings)** inside `ReonicHqExportBar` and click **Generate Optional Customer Check Link** (`/verify/demo`).
- **Say:** "Software should assist consultants rather than block them. In Section 01, open items appear as lightweight guidance and reps can even choose Keep photo anyway on rushed shots. In the office planner, yellow advisory badges show incomplete slots alongside `Said != Shows` conflicts. Here the homeowner guessed under-sink electric heaters while the photo shows a central boiler tank. One click resolves the conflict and records an override diff in ClickHouse. Even if the rep left early, **Send Report to Reonic HQ** works immediately (`submitted_with_warnings`) and opens a 1-tap `/verify` link for follow-up photos or signature."

### Beat 4: How we know it works + where it still fails (`3:45-5:00`)
- **Action:** Open **ClickHouse Eval Lab** tab in `/planner` and show Deck Slide 6.
- **Say:** "Four automated checks verify reliability: 32 backend pytest tests, 22 Playwright iPhone 15 WebKit offline tests, 5 of 5 synthetic ClickHouse visits and our 135-row Distil Labs exam. Fine-tuned Qwen3.5-0.8B jumps from 0.74% to 77.78%, while Champion Qwen3.5-4B hits 89.63%, beating the 79.63% teacher by 10 points with 100% hazard recall. Three limits remain open. On-device 0.8B evaluates tags plus notes rather than dense blueprints, closed steel panels require opening (`OPEN_COVER_AND_RETAKE`) and heavy glare on metal nameplates can still trigger blur warnings. Non-blocking submit protects the crew whenever edge heuristics play it safe."

---

## 4. Six-Slide Deck Outline (`docs/FieldProof_AI_Pitch_Deck.pptx`)

1. **Slide 1: Title:** FieldProof AI: Non-blocking Site-Visit Copilot for Reonic
2. **Slide 2: Problem and UX Principle:** Why basements break cloud forms and rigid gates slow crews
3. **Slide 3: Architecture:** Deterministic CV (`<18 ms`) -> Local Distil SLM + Gradium -> Single Gemini Pass -> Reonic HQ
4. **Slide 4: Verification:** Distil Labs 135-row chart (`0.74% -> 77.78%` vs `42.96% -> 89.63%` vs `79.63%` teacher) plus `32/32` pytest and `22/22` WebKit checks
5. **Slide 5: Installer Impact:** Fewer return drives, automatic 78-item schema population, traceable conflicts and zero form lockouts
6. **Slide 6: Limits and Live Demo:** Closed cabinets, schematic limits, `-ngl 20` memory cap, human signatures and live `/stage` links

---

## 5. Judge Q&A Crib Sheet

- **Q1: Why use deterministic pixel checks instead of running a vision LLM on every shot?**
  Math checks for blur, glare, dark frames, corner fingers and plate sharpness run in 18 ms with zero token cost. We save AI for hazards, notes and full-visit reconciliation.
- **Q2: Why allow submitting reports with missing items?**
  Crews meet locked utility rooms or rushed homeowners daily. Locking forms pushes teams back to paper notes. Exporting with clear advisory warnings keeps HQ informed without stalling visits.
- **Q3: Do you run a vision-language model on raw images offline?**
  No. On device, deterministic CV and `CLIP`/pixel heuristics generate visual tags in milliseconds. Fine-tuned `Qwen3.5` evaluates those tags alongside voice notes, while Gemini processes full photos once at visit end.
- **Q4: Did you hardcode fields for Reonic's sample form?**
  No. `checklist_engine.py` parses Reonic's dynamic `Block -> Segment -> Item` `schema.json` directly, including `parts[]`, `conditionalAction` and all 7 field types.
- **Q5: How do you prevent AI from faking a customer signature?**
  `Signature` fields are always `needs_human` across both local SLM and Gemini stages until signed by a person on tablet or `/verify/:token`.

---

## 6. `/pitch-writer` 16-Criteria Review Scorecard

Scored by `egm-style` against `PITCH_REVIEWER.md`, `asd-ste100-skill` and `humanizer` (`6.25` pts each, total `/100`).

| # | Criterion (6.25 pts) | Draft 1 | Final Revised | Revision Applied |
| :---: | :--- | :---: | :---: | :--- |
| 1 | Positioning | `5.75` | `6.00` | Tightened target role and offline Reonic fit up front. |
| 2 | Unique Benefit | `5.75` | `6.00` | Led with zero-token edge filter plus non-blocking export. |
| 3 | Headline | `4.50` | `6.00` | Replaced generic titles with concrete pain/benefit hooks. |
| 4 | Reader-Focused | `4.75` | `5.75` | Shifted from team bragging ("We proved") to consultant outcomes. |
| 5 | Clear Tone | `5.50` | `6.00` | Split long clauses into direct one-idea sentences. |
| 6 | Simple Language | `5.00` | `5.75` | Added plain explanations for Diazed, GGUF, TRGS-519 and edge tags. |
| 7 | Evidence | `6.25` | `6.25` | Kept all measured numbers (`89.63%`, `32/32`, `22/22`, `5/5`, `18 ms`). |
| 8 | Emotion / Story | `5.75` | `6.00` | Sharpened the 40 km drive + dark basement tension hook. |
| 9 | Structure | `6.00` | `6.25` | Fixed `/stage` right-pane export callout and added Wi-Fi toggle step. |
| 10 | Call-to-Action | `4.50` | `6.00` | Added explicit PWA and repo CTAs to Short Pitch, Full Pitch and Social Post. |
| 11 | Visuals / Captions | `5.00` | `5.75` | Tied script cues directly to amber warnings, conflict cards and `/verify`. |
| 12 | Testability | `5.75` | `6.00` | Clarified tag-vs-pixel distinction honestly without overclaiming. |
| 13 | Length | `5.25` | `6.00` | Cut 30-50 word sentences down under 20 words each. |
| 14 | Attention-Grabbing | `5.00` | `6.00` | Opened social and pitch copy with basement failure pain immediately. |
| 15 | No Repetition | `5.25` | `5.75` | Varied phrasing instead of repeating identical cost formulas back-to-back. |
| 16 | Sounds Human | `4.75` | `6.25` | Removed all em dashes, `, and`, passive voice and AI fluff. |
| | **Total (/100)** | **`85.00`** | **`96.00`** | **+11.00 pts after 4-reviewer panel audit** |
