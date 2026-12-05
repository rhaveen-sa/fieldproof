# FACTS.md: the only verified numbers

Use only these numbers in the deck, scripts, README, video and submission text.
If you measure a new number, change it here first, in the same PR.

**Last verified:** 2026-12-05, live rerun of Reonic visit 1 with its own photo set (see the online review section). Backend tests 74/74. Browser tests 68/68.

## Tests

| Check | Result | How to rerun |
| :--- | :--- | :--- |
| Backend tests | 74/74 pass on `main` | `uv run pytest -q` |
| Mobile browser tests | 68/68 pass on 4 device profiles: iPhone 15 WebKit, mobile Chromium, Android Pixel 7 and desktop Chrome | `cd frontend && npx playwright test` |
| Synthetic visits | 10/10 pass: 100% hazard recall, 100% conflict recall, 100% valid JSON | `uv run python evals/run_evals.py` |

If a PR adds browser projects (for example Pixel 7 or desktop), update the mobile test row here.

## Local model (Distil Labs, shipped)

| Model | Score on 135 unseen test cases |
| :--- | :--- |
| `Qwen3.5-0.8B` before training | 0.74% |
| `Qwen3.5-0.8B` after training (**ships, runs on the laptop**) | 77.78%, 100% hazard recall |
| Big cloud teacher model | 79.63% |
| `Qwen3.5-4B` after training (research build, **not on the deck**) | 89.63%, too big for a 16 GB laptop by default |

Live speed: about 1.3 to 1.5 s per photo on the M4 laptop (`Q6_K`, `llama-server`).

## Photo model (CLIP, offline)

Measured 2026-11-29 on 40 Reonic photos that a person labelled by hand (8 photos with no matching slot left out):

| Model | Correct slot | Warm speed per photo |
| :--- | :--- | :--- |
| `clip-vit-base-patch32` (**ships today**) | 34/40 | about 31 ms |
| `clip-vit-large-patch14` | 38/40 | about 102 ms |

Both models still label the 2 sample roof photos in `data/sample-reonic-challenge/` wrong. Since PR #65, the slot the worker picked wins when the model is under 50% sure.

## Gemini review (online, after the visit)

- Real Reonic visits 1 to 3, cached from live runs: filled 6, 9 and 6 of 64 items. Say "about 1 in 10 items".
- A cold run takes about 2 to 3 minutes.
- Reonic visit 1 found 6 risks worth EUR 8,550: possible asbestos 3,500, old fuse box 2,500, wall drilling 1,200, existing solar 900, no internet for the control box 450 and one owner-vs-photo mismatch (0). Live run 2026-12-05, about 2 min 17 s.
- Visit 1 mismatch: the owner said clay beaver-tail tiles. The site photo shows a corrugated fibre cement roof (possible asbestos). Since 2026-12-05, visit 1 uses its own photo set (`REONIC_VISIT_PHOTOS` in `visit_store.py`), so this photo really shows fibre cement. Before, the photo showed a tiled roof behind a tree.

## Partners

| Partner | Status |
| :--- | :--- |
| Reonic | Real `schema.json`, 78 items, 3 real transcripts |
| Distil Labs | Live, offline |
| Google DeepMind (Gemini) | Live, partial: step 3/4 can drop and fall back |
| Gradium | Live speech out and speech in |
| ClickHouse | Live. Embedded `chdb` on the laptop, mirrored to ClickHouse Cloud (GCP europe-west4). Cloud holds 81 eval runs and 75 planner corrections (synced 2026-11-29). New rows go to Cloud in the background |
| Tavily | Code ready. Saved citations only, because `TAVILY_API_KEY` is empty |
| Aikido | First scan: 7 findings. Fixed in PRs #46 and #47. Rescan at 10:52 CET: 0 open issues |

## Not true, do not claim

- "51/51 tests", "Pixel 7" or "desktop" tests (not on `main` yet).
- "The cloud review fills the checklist".
- "Live Tavily search".
- "The 4B model runs in the demo".
