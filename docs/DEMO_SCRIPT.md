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
| 0:00 | Pitch slide 1 or a basement photo | none | "Site visits happen in basements with no signal. A missed photo or an old fuse box means a second drive and EUR 2,500 surprises on install day." |
| 0:15 | **Field App** `/worker` | Tick the customer consent box. Click **Start recording** | "This is the Field App for the consultant. It runs offline on the phone." |
| 0:25 | Field App, checklist | Upload the **old fuse box** photo | "I take a photo of the meter cabinet. A small trained model on the device checks it in about 1.5 seconds, with no internet." |
| 0:35 | Field App, photo result | Point at the warning | "It flags the old fuse box: it must be replaced, about EUR 2,500. It also says which photo is still missing." |
| 0:50 | Field App | Upload the **roof** photo. Click **Next photo** | "The roof photo goes to the right slot. If the photo model is unsure, the slot I picked wins." |
| 1:00 | Field App, review | Click **Send to the office**. Show **Critical: check before sending**. Click **Confirm & send** | "Before sending, it shows only the critical points. I can always send. Nothing blocks the consultant." |
| 1:15 | **Office Desk** `/planner?visit=reonic_1` | Open the red mismatch card | "This is real Reonic visit 1. The owner said clay tiles. The photos show fibre cement panels, which can contain asbestos. 5 risks worth EUR 8,100 on one visit." |
| 1:35 | Office Desk | Click **Send Report to Reonic HQ**. Click **Preview Reonic JSON** | "The planner sends the filled Reonic checklist to Reonic HQ, with photo proof for each answer." |
| 1:45 | **Homeowner Link** `/verify/demo` | Show the signature box | "The homeowner can send a missing photo and sign later by link. The AI never signs." |
| 1:55 | Pitch slide 4 | none | "Offline model: 0.7% before training, 77.8% after, close to the big cloud model at 79.6%. Built with Reonic, Distil Labs, Google Gemini, Gradium, ClickHouse and Aikido." |

## If something goes wrong

- A photo gives no warning: write "old fuse box" in the note field and upload again.
- The planner is slow: use the public link [rhaveen-sa.github.io/fieldproof-ai/planner?visit=reonic_1](https://rhaveen-sa.github.io/fieldproof-ai/planner?visit=reonic_1). It has visits 1 to 3 saved.
- Do not show the Office Desk with `visit_01` after the worker part. New worker photos do not show there yet.

## Honest limits (say them if a judge asks)

- The online review fills about 1 in 10 checklist items. The offline warnings are the strong part.
- "Send Report to Reonic HQ" shows the report. It does not post to a Reonic server yet.
- Tavily uses saved citations, because there is no key.
