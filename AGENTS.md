# AGENTS.md: rules for every agent on FieldProof AI

Every AI agent (Claude Code, Codex, Gemini, Cursor and others) must follow this file.
If another note, plan or old handover disagrees with this file, this file wins.
The verified numbers live in [docs/FACTS.md](docs/FACTS.md). Never write a number that is not there.

## 1. Claim your work before you change anything

An open PR (draft or ready) is a claim. Two agents never work on the same scope at the same time.

1. Run `git fetch origin` and branch from `origin/main`. Use your own branch and your own git worktree.
2. Read, in this order: `AGENTS.md`, `docs/FACTS.md`, `HANDOVER.md`.
3. Run `python3 scripts/claims.py` to see the board: every open PR, its agent and its scope.
4. Run `python3 scripts/claims.py check <paths you plan to change>`.
   - "Free": continue.
   - "Busy": do not start. Comment on that PR to agree who goes first, or pick other work.
5. **Claim at once:** push an empty or first commit and open a **draft PR** within your first minutes. Its description starts with:
   ```
   Agent: <claude-code | antigravity | codex | cursor | GitHub name of a person>
   Scope: <area or files you own in this PR>
   ```
   CI fails a PR without these two lines (job "Agent claim").
6. CI posts an "Agent coordination check" comment on every PR. It lists other open PRs that change the same files. Read it after each push.
7. Never commit to another agent's branch unless its owner asks you. To change a claimed scope, comment on that PR.
8. Before you mark the PR ready, rebase on `origin/main` again and run `python3 scripts/check_context.py`.
9. Close your draft PR if you stop. A stale claim blocks others.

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
- **Honest claims.** In pitch materials you may say FieldProof "fills the checklist for you" and that it "never guesses" (owner decision, 2026-11-29). When you give a number, use the real one: the Gemini review fills about 1 in 10 checklist items on real Reonic visits. Tavily runs on saved citations until a key is set. Say so.
- **Showcase features are allowed (owner decision, 2026-11-29).** The goal is to win the hackathon. You may add a feature that does not fully work yet, if it impresses in the demo. Mark it "Preview" in the UI and in `HANDOVER.md`. Never put it in `docs/FACTS.md` as a measured result.
- **Design is Simon's call.** `frontend/src/design-system/` and `frontend/src/routes/DesignPreview.tsx` belong to `@simonlampertcreativellc`. Do not edit them. A design PR needs his review.
- **Merging.** Agents merge only when the user said so in this session. Non-design PRs may merge after all CI checks pass. Design PRs wait for Simon.
- **Secrets.** Never commit `.env` or keys. Never type keys into files or pages.
- **Security.** Keep the Aikido fixes: JSON inserts in `clickhouse_store.py`, safe file names in `gradium_voice.py`, `persist-credentials: false` on checkout, pinned third-party actions, no `pull_request_target`.

## 3. Local demo stack

- The backend runs from the main checkout on `127.0.0.1:8000`. The local model runs on `127.0.0.1:8080`. The demo app runs on `127.0.0.1:5173`.
- There is no demo freeze (owner decision, 2026-11-29). You may restart the backend and edit `backend/`. Reonic visits 1 to 3 load from `backend/data/reonic_cache/` after a restart. Keep that folder. `?refresh=true` forces a new Gemini run of about 2 minutes, and the app gives up after 12 s.
- Never run two `llama-server` instances. Never merge or quantize a model while `llama-server` runs (16 GB Mac).
- Steps before the pitch are in [docs/DEMO_RUNBOOK.md](docs/DEMO_RUNBOOK.md).

## 4. Writing style

Simplified Technical English: short sentences (about 20 words at most), active voice, one idea per sentence, common words. No em or en dashes. No comma before "and".

## 5. When you finish

Mark your PR ready, update `HANDOVER.md` (status, open PRs, open risks) and `docs/FACTS.md` (if a number changed) in the same PR as your work.
