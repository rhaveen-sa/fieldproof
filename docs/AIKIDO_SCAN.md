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

The first Aikido scan of `main` found **7 issues**. The screenshot shows the top 4.

![Aikido scan of fieldproof-ai](assets/aikido-scan.png)

| Finding | Severity | File | Fix | Status |
| :--- | :--- | :--- | :--- | :--- |
| Potential SQL injection via string-based query building | Critical | `backend/app/services/clickhouse_store.py` | Rows are now written as JSON data (`INSERT ... FORMAT JSONEachRow`), never glued into SQL text. Table names come from a fixed allow-list. New test `test_clickhouse_injection.py` stores an injection string and reads it back as plain text. | Fixed in PR "fix(security): Aikido findings" |
| 3rd-party GitHub Actions should be pinned | High | `.github/workflows/ci.yml` | `astral-sh/setup-uv` pinned to a commit SHA. | Fixed by Aikido AutoFix PR #46 |
| Overly broad permissions in a workflow | Medium | `.github/workflows/auto-merge.yml` | Top-level `permissions: {}`. Only the one job gets `contents: write` and `pull-requests: write`. | Fixed in the same PR |
| Unsafe GitHub Actions trigger (privilege escalation) | Medium | `.github/workflows/auto-merge.yml` | `pull_request_target` replaced with `pull_request`. The job runs only for branches in this repo, never for forks. | Fixed in the same PR |
| 3 more findings | not shown | | Not visible in the screenshot. To be checked in the Aikido dashboard after a rescan. | Open |

Next step: press **Start Scan** in Aikido after these PRs merge, then replace the screenshot with the new result.
