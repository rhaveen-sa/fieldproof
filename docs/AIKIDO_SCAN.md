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

## Aikido result

| Category | Critical | High | Medium | Low | Fixed |
| :--- | ---: | ---: | ---: | ---: | :--- |
| Secrets | | | | | |
| Dependencies (SCA) | | | | | |
| Code (SAST) | | | | | |

Screenshot: `docs/assets/aikido-scan.png`
