# HANDOVER: FieldProof AI

**Last updated:** 2026-11-29, 11:00 CET
**Deadline:** Sunday, Nov 29, 2026 at 12:00 CET (submission). Pitching from 14:30 CET.
**Repo:** https://github.com/rhaveen-sa/fieldproof-ai
**Live app:** https://rhaveen-sa.github.io/fieldproof-ai/ | **Deck:** https://rhaveen-sa.github.io/fieldproof-ai/pitch.html
**People:** `@rhaveen-sa` (engineering, owner), `@simonlampertcreativellc` (design)

Rules for agents: [AGENTS.md](AGENTS.md). Verified numbers: [docs/FACTS.md](docs/FACTS.md).
Older history is in `git log`. This file shows only the current state.

## What the product is

FieldProof AI helps a solar or heat-pump consultant during a site visit.
1. **On site, offline:** a quick photo check, then a small trained AI on the device. It warns about costly problems (for example an old fuse box, EUR 2,500) and says which photo is still missing.
2. **After the visit, online:** one online review (Google Gemini today) drafts the Reonic checklist and finds where the owner said something different from the photos.
3. **Office and customer:** the planner sees proof per answer. The report can always be sent. The customer signs later by link.

## Merged on 2026-11-29 (morning)

| PR | What |
| :--- | :--- |
| #36 | 10 synthetic visits, prompts and Tavily rules |
| #37 | 44 px touch targets, real Reonic schema offline, `?api=` override |
| #38 | Correct pitch numbers, stage warm-up step |
| #39 | Judge panel rounds 1 and 2 |
| #40 | Live Gradium speech in and out, partner proof report |
| #41, #42 | Reonic visit cache (memory and disk, live results only) |
| #44 | Plain-language labels in the app, deck and script. "One online review" wording (reversed: name Gemini, see AGENTS.md) |
| #45 | Real Reonic visit 1 story on slide 5. Plain names for mismatch and asbestos flags |
| #46 | Aikido AutoFix: pinned third-party action |
| #47 | All 7 Aikido findings fixed (SQL injection, workflow trigger and permissions, transcript path, checkout credentials, asserts) |

## Open PRs

| PR | Owner | Status |
| :--- | :--- | :--- |
| #35 | design review | Architecture doc and design suggestions. Waits for Simon |
| #43 | old bot branch | Closed. Replaced by #48 (merged): Pixel 7 and desktop tests (56/56 on 4 devices), real Reonic visits 1 to 3 on the public link from live runs, native app detection |

## Open risks before the pitch

1. Do not restart the backend. Reonic visits 1 to 3 are warm. See [docs/DEMO_RUNBOOK.md](docs/DEMO_RUNBOOK.md).
2. The demo videos in `../demo-videos/` show the old button names. Record a new video from `../VIDEO_SCRIPT_2MIN.md`, or say the video shows an earlier build.
3. Tavily has no key. It uses saved citations.
4. Aikido is clean: 0 open issues after the rescan (see docs/AIKIDO_SCAN.md).
5. The Gemini review fills only about 1 in 10 items. The offline warnings are the strong part. Say this honestly.

## Next steps

- `@rhaveen-sa`: submit on the hackathon dashboard before 12:00 (repo, live app, deck, video).
- `@simonlampertcreativellc`: review #35.
- Any agent: follow [AGENTS.md](AGENTS.md). Rebase on `origin/main` before you start.
