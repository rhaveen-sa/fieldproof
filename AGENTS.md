# AGENTS.md: rules for every agent on FieldProof AI

Every AI agent (Claude Code, Codex, Gemini, Cursor and others) must follow this file.
If another note, plan or old handover disagrees with this file, this file wins.
The verified numbers live in [docs/FACTS.md](docs/FACTS.md). Never write a number that is not there.

## 1. Before you change anything

1. Run `git fetch origin` and start your branch from `origin/main`. Never work on an old base.
2. Read, in this order: `AGENTS.md`, `docs/FACTS.md`, `HANDOVER.md`.
3. Run `gh pr list --state open`. If an open PR already covers your task, do not start a second one. Comment on it or ask the owner.
4. Use your own branch and your own git worktree. Never commit to another agent's branch unless its owner asks you.
5. Before you open a PR, rebase on `origin/main` again.

## 2. Hard rules (CI enforces the ones marked CI)

- **No AI attribution on GitHub (CI).** No `Co-Authored-By: Claude` (or any AI) trailer. No "Generated with Claude Code" or similar line in commits, PR bodies or comments.
- **Numbers only from `docs/FACTS.md` (CI for known stale numbers).** If you change a number (a test count, a score), rerun the check, update `docs/FACTS.md` in the same PR and update every place that shows it.
- **The deck is one file in two places (CI).** `docs/pitch.html` and `frontend/public/pitch.html` must be identical.
- **The pitch sells the shipped local model (CI).** The demo runs `Qwen3.5-0.8B` on a 16 GB laptop. Do not put the 4B model on the deck or in spoken scripts. The README may list it as a research build only.
- **Two audiences (user decision, 2026-11-29).**
  - **Pitch materials** (`docs/pitch.html` and its copy, `docs/PITCH_AND_SUBMISSION.md`, `docs/DEMO_RUNBOOK.md`, the video script, the submission text): one pitch for every judge and partner. Name each partner where it does the work. The cloud step is "the Gemini review" (Google Gemini).
  - **Product surfaces** (`README.md` and the app UI in `frontend/src/`): generic, like a product campaign. The cloud step is "online review". Partners appear only in the README partner table (CI).
  - Never write "Gemini once" or "one Gemini call": the review runs 4 stages (CI). Never write "Big cloud AI".
- **Plain language on screen.** Users and judges see plain names, for example "Old fuse box must be replaced". Rule codes (VDE-AR-N 4100, TRGS 519 and others) stay in tooltips and in the exported Reonic report. Add new hazard codes to `frontend/src/lib/tradeHazardMeta.ts` with a plain `shortTitle` and `meaning`.
- **Honest claims.** The cloud review fills about 1 in 10 checklist items on real Reonic visits. Do not say it "fills the checklist". Tavily runs on saved citations until a key is set. Say so.
- **Design is Simon's call.** `frontend/src/design-system/` and `frontend/src/routes/DesignPreview.tsx` belong to `@simonlampertcreativellc`. Do not edit them. A design PR needs his review.
- **Merging.** Agents merge only when the user said so in this session. Non-design PRs may merge after all CI checks pass. Design PRs wait for Simon.
- **Secrets.** Never commit `.env` or keys. Never type keys into files or pages.
- **Security.** Keep the Aikido fixes: JSON inserts in `clickhouse_store.py`, safe file names in `gradium_voice.py`, `persist-credentials: false` on checkout, pinned third-party actions, no `pull_request_target`.

## 3. Live demo stack (until the pitch ends)

- The backend runs from the main checkout on `127.0.0.1:8000`. The local model runs on `127.0.0.1:8080`. The demo app runs on `127.0.0.1:5173`.
- **Do not restart the backend** and **do not call `?refresh=true`**. Reonic visits 1 to 3 are cached from live runs. A cold run takes about 2 minutes, and the app gives up after 12 s.
- Never run two `llama-server` instances. Never merge or quantize a model while `llama-server` runs (16 GB Mac).
- Steps before the pitch are in [docs/DEMO_RUNBOOK.md](docs/DEMO_RUNBOOK.md).

## 4. Writing style

Simplified Technical English: short sentences (about 20 words at most), active voice, one idea per sentence, common words. No em or en dashes. No comma before "and".

## 5. When you finish

Update `HANDOVER.md` (status, open PRs, open risks) and `docs/FACTS.md` (if a number changed) in the same PR as your work.
