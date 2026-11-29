# Aikido security scan

Aikido scans the public repo `rhaveen-sa/fieldproof-ai` for leaked secrets, vulnerable dependencies (SCA), code issues (SAST) and IaC problems.

## How to run it (5 minutes, repo owner only)

1. Open https://app.aikido.dev and sign in with the GitHub account that owns the repo.
2. Grant the Aikido GitHub app access to `fieldproof-ai` only.
3. Wait for the first scan to finish (about 2 to 4 minutes).
4. Open the repo in Aikido and take a screenshot of the issue summary.
5. Save it as `docs/assets/aikido-scan.png` and fill in the table below.

## Our own checks before the scan

| Check | Result |
| :--- | :--- |
| Tracked `.env` files | 0 (`.env` is in `.gitignore`) |
| API key patterns in tracked files (`AIza`, `tvly-`, `sk-`) | 0 |
| Keys in the browser bundle | 0 (all partner calls go through the FastAPI backend) |
| Human `Signature` field | Never filled by AI (`needs_human`) |

## Aikido result (2026-11-29, about 10:45 CET)

The first Aikido scan of `main` found **7 issues**. The screenshot shows the top 4. All 7 are listed below.

![Aikido scan of fieldproof-ai](assets/aikido-scan.png)

| Finding | Severity | File | Fix | Status |
| :--- | :--- | :--- | :--- | :--- |
| Potential SQL injection via string-based query building | Critical | `backend/app/services/clickhouse_store.py` | Rows are now written as JSON data (`INSERT ... FORMAT JSONEachRow`), never glued into SQL text. Table names come from a fixed allow-list. New test `test_clickhouse_injection.py` stores an injection string and reads it back as plain text. | Fixed in PR #47 |
| 3rd-party GitHub Actions should be pinned | High | `.github/workflows/ci.yml` | `astral-sh/setup-uv` pinned to a commit SHA. | Fixed by Aikido AutoFix PR #46 |
| Overly broad permissions in a workflow | Medium | `.github/workflows/auto-merge.yml` | Top-level `permissions: {}`. Only the one job gets `contents: write` and `pull-requests: write`. | Fixed in PR #47 |
| Unsafe GitHub Actions trigger (privilege escalation) | Medium | `.github/workflows/auto-merge.yml` | `pull_request_target` replaced with `pull_request`. The job runs only for branches in this repo, never for forks. | Fixed in PR #47 |
| Potential file inclusion via reading a file | Medium | `backend/app/services/gradium_voice.py` | The audio read itself uses memory only (`io.BytesIO`). The real risk was the transcript log: a client `visit_id` such as `../../x` could write outside the folder. Names now keep only safe characters, and the write must stay in `backend/data/transcripts/`. Uploaded file names are cut to a base name. New test `test_transcript_path_safety.py`. | Fixed in PR #47 |
| `actions/checkout` keeps Git credentials | Low | `ci.yml`, `pages.yml`, `pr-review.yml` | `persist-credentials: false` on all 6 checkout steps. | Fixed in PR #47 |
| Dangerous use of `assert` | Low | `generate_sample_images.py`, `clickhouse_store.py` | Replaced with explicit `if ...: raise` checks, which still run with `python -O`. | Fixed in PR #47 |

## Rescan after the fixes (2026-11-29, about 10:52 CET)

After PRs #46 and #47 merged, a new Aikido scan of `main` shows **0 open issues** ("12 issues solved just now").

![Aikido rescan: 0 issues](assets/aikido-scan-after.png)
