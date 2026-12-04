# Demo script: 2 minutes, record it yourself

Uses the button names in the app on 2026-11-29 (after PRs #57, #60 and #62).
Numbers come from [FACTS.md](FACTS.md) only.

## Before you record (5 minutes)

1. Backend: `curl -s 127.0.0.1:8000/health` shows `"status":"ok"`.
2. Photo model: one photo check returns `"vision_mode": "clip"`. If not, run `uv sync --extra vision` and restart the backend.
3. Warm Reonic visit 1: open [127.0.0.1:5173/planner?visit=reonic_1](http://127.0.0.1:5173/planner?visit=reonic_1) once. It must load at once.
4. Put 2 photos on the desktop for the upload:
   - **Old fuse box:** `data/reonic-challenge/images/Gemini_Generated_Image_hsizg1hsizg1hsiz.jpeg`
   - **Roof:** `data/reonic-challenge/images/Gemini_Generated_Image_j2dsl7j2dsl7j2ds.jpeg` (old fibre cement roof)
5. Open 3 browser tabs: `/worker` (phone size: DevTools, iPhone 15), `/planner?visit=reonic_1` and `/verify/demo`.
6. Turn on the screen recorder (macOS: `Cmd+Shift+5`). Turn off notifications.

## The script

| Time | Screen | Click | Say |
| :--- | :--- | :--- | :--- |
| 0:00 | Pitch slide 1 | none | "You are a consultant in a basement. There is no signal. You miss one photo of the fuse box. On install day, the installer finds an old fuse box. That is EUR 2,500 nobody planned and a second drive." |
| 0:15 | **Field App** `/worker` | Tick the customer consent box. Click **Start recording** | "FieldProof stops that on site. This is the Field App. It works with no internet." |
| 0:22 | Field App, checklist | Upload the **old fuse box** photo | "I take a photo of the meter cabinet. Our small model, trained with Distil Labs, checks it on this laptop in about 1.5 seconds. No internet." |
| 0:35 | Field App, photo result | Point at the warning | "Old fuse box. It must be replaced, about EUR 2,500. Gradium reads the warning out loud. The app also tells me which photo I still need." |
| 0:50 | Field App | Upload the **roof** photo. Click **Next photo** | "If the photo model is unsure, the slot I picked wins." |
| 0:58 | Field App, review | Click **Send to the office**. Show **Critical: check before sending**. Click **Confirm & send** | "I see the critical points first. I can always send. The app never blocks me." |
| 1:10 | **Office Desk** `/planner?visit=reonic_1` | Open the red mismatch card | "In the office, the Gemini review compares what the owner said with the photos. This is real Reonic visit 1. The owner said clay tiles. The photos show fibre cement panels, which can contain asbestos." |
| 1:28 | Office Desk, or pitch slide 8 (EUR 8,100) | Point at the risk total | "One visit. 5 risks worth EUR 8,100. All found before install day." |
| 1:35 | Office Desk | Click **Send Report to Reonic HQ**. Click **Preview Reonic JSON** | "The planner exports the Reonic checklist for HQ. Every answer links to its photo." |
| 1:43 | **Homeowner Link** `/verify/demo` | Show the signature box | "The homeowner sends a missing photo and signs later by link. The AI never signs." |
| 1:50 | Pitch slide 5 (Results) | none | "Our offline model went from 0.7% to 77.8% after training. The big cloud model gets 79.6%. Aikido scanned the code: 0 open issues. ClickHouse stores every test run. Try it yourself: the links are at the top of our README." |

## Read-aloud version (lines only, Reonic first)

Follows the 4 beats Reonic asked for. Screen cues are in brackets.

**Hook** [Pitch slide 8]
1. One real Reonic site visit. 5 risks worth EUR 8,100. All found before install day.
2. Today, someone fills the Reonic checklist by hand after each visit. It is slow, and things get missed.
3. They miss an old meter cabinet, an asbestos roof or a photo nobody took.
4. FieldProof is a copilot for this. It reads the photos and the conversation and fills the checklist for you. It flags what is missing or does not match.

**1. A visit happens** [Field App, `/worker`]
5. On site, the consultant takes photos and talks to the homeowner, as always.
6. With **Start recording**, Gradium turns what they say into text, live.

**2. The checklist fills itself** [Office Desk, `/planner?visit=reonic_1`]
7. Back in the office, the planner opens the Office Desk.
8. Every answer shows its proof: the photo or the line from the conversation.
9. The photos are already sorted into the right slots.
10. The planner can change any answer. The checklist updates at once.

**3. Gaps and conflicts** [Office Desk, red conflict card]
11. Here is a conflict. The homeowner said clay tiles. The photos show fibre cement, which can contain asbestos.
12. FieldProof flags it. The planner trusts the photo, and the answer is fixed.
13. A photo is missing? The homeowner sends it later by link and signs. The AI never signs.

**4. How we know it works** [Pitch slide 6, then slide 10]
14. We tested it on 10 visits where we wrote the right answers first. It caught every hazard and every conflict.
15. ClickHouse stores every test run, so we can compare each change.
16. Where it still fails: on real visits, the Gemini review fills about 1 in 10 items. It never guesses. The planner fills the rest, with the proof in front of them.
17. On site, a small offline model trained with Distil Labs warns about an old fuse box in about 1.5 seconds. It needs no signal.
18. Find the gaps before install day, not on it. The links are at the top of our README.

## If something goes wrong

- A photo gives no warning: write "old fuse box" in the note field and upload again.
- The planner is slow: use the public link [rhaveen-sa.github.io/fieldproof-ai/planner?visit=reonic_1](https://rhaveen-sa.github.io/fieldproof-ai/planner?visit=reonic_1). It has visits 1 to 3 saved.
- Do not show the Office Desk with `visit_01` after the worker part. New worker photos do not show there yet.

## Honest limits (say them if a judge asks)

- The online review fills about 1 in 10 checklist items. The offline warnings are the strong part.
- "Send Report to Reonic HQ" shows the report. It does not post to a Reonic server yet.
- Tavily uses saved citations, because there is no key.

## Slide map (new 11-slide deck, PR #67)

| Slide | Topic |
| :--- | :--- |
| 1 | Title: zero bars, zero return drives |
| 2 | The problem: gaps cost money |
| 3 | Advisory, never blocking |
| 4 | How it works: 3 steps |
| 5 | Results: 0.7% to 77.8% |
| 6 | Tests: 72/72, 60/60, Aikido |
| 7 | Real Reonic visit: clay tiles vs fibre cement |
| 8 | One visit: 5 risks, EUR 8,100 |
| 9 | Who it helps |
| 10 | Honest limits |
| 11 | Live demo link |
