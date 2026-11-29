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

## Read-aloud version (lines only)

1. You are in a basement. There is no signal. You miss one photo of the fuse box.
2. On install day, the installer finds an old fuse box. That costs EUR 2,500 and a second drive.
3. FieldProof stops this on site. It works with no internet.
4. I take a photo of the meter cabinet.
5. Our small model, trained with Distil Labs, checks it on this laptop in about 1.5 seconds.
6. It says: old fuse box, must be replaced, about EUR 2,500.
7. It also tells me which photo is still missing.
8. I can always send. The app never blocks me.
9. In the office, Google Gemini compares what the owner said with the photos.
10. This is real Reonic visit 1. The owner said clay tiles. The photos show fibre cement. That can contain asbestos.
11. One visit. 5 risks. EUR 8,100. All found before install day.
12. The planner exports the checklist for Reonic HQ. Each answer links to its photo.
13. The homeowner signs later by link. The AI never signs.
14. Gradium turns my voice into notes. ClickHouse stores every test run. Aikido found 0 open security issues.
15. Our offline model went from 0.7% to 77.8% after training. The big cloud model gets 79.6%.
16. Try it yourself. The links are at the top of our README.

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
| 6 | Tests: 72/72, 56/56, Aikido |
| 7 | Real Reonic visit: clay tiles vs fibre cement |
| 8 | One visit: 5 risks, EUR 8,100 |
| 9 | Who it helps |
| 10 | Honest limits |
| 11 | Live demo link |
