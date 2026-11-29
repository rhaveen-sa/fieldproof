Agent: <who made this: claude-code, antigravity, codex, cursor or a person's GitHub name>
Scope: <the area or files this PR owns, e.g. frontend/src/features/planner, docs/pitch.html>

## What and why

<2 to 4 short sentences>

## Checklist

- [ ] I started from `origin/main` and rebased again before this push.
- [ ] I read `AGENTS.md`, `docs/FACTS.md` and `HANDOVER.md`.
- [ ] I ran `python3 scripts/claims.py check <my paths>` and no other open PR owns this scope (or we agreed in a comment).
- [ ] Numbers I changed are updated in `docs/FACTS.md`.
- [ ] `HANDOVER.md` has a row for this PR.
- [ ] No AI attribution lines in commits or this text.
- [ ] Demo freeze: I did not restart the backend, call `?refresh=true` or edit `backend/data/reonic_cache/`. The 3 Reonic visits stay cached.
- [ ] Design files (`frontend/src/design-system/`, `DesignPreview.tsx`) are untouched, or Simon is a reviewer.
