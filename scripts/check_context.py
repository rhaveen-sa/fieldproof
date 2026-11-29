"""Context guard: fail CI when a change brings back stale or false claims.

Rules come from AGENTS.md. Run locally with:
    python3 scripts/check_context.py            # file checks
    python3 scripts/check_context.py --commits BASE..HEAD   # also check commit messages
"""

from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# Files that judges, users or the video read. AGENTS.md and docs/FACTS.md are not scanned:
# they name the banned claims on purpose.
PUBLIC_FILES = [
    "README.md",
    "HANDOVER.md",
    "docs/pitch.html",
    "frontend/public/pitch.html",
    "docs/PITCH_AND_SUBMISSION.md",
    "docs/DEMO_RUNBOOK.md",
]

BANNED = [
    (r"\b(?:46|32|24|57|51|60|28)\s?/\s?(?:46|32|24|57|51|60|28)\b", "stale test count; use docs/FACTS.md"),
    (r"\b(?:51 of 51|28 of 28)\b", "old test count; use docs/FACTS.md"),
    (r"Champion\s*4B|4B\s*Champion|4B beats the teacher", "the 4B is a research build, not the shipped model"),
    (r"Gemini once|one Gemini call|Single Gemini Pass|Big cloud AI", "the Gemini review runs 4 stages; say 'the Gemini review'"),
    (r"fills the checklist itself|fills Reonic's 78-item", "the Gemini review fills about 1 in 10 items"),
    (r"(?<!do not )(?<!not )(?<!never )restart the backend", "demo freeze: never tell anyone to restart the backend"),
]

# Demo freeze: these files must keep the no-restart rule so nobody removes it before the pitch.
DEMO_FREEZE_FILES = ["AGENTS.md", "docs/DEMO_RUNBOOK.md"]
DEMO_FREEZE_REQUIRED = [
    (re.compile(r"do not restart the backend", re.IGNORECASE), "missing demo freeze rule: 'Do not restart the backend'"),
    (re.compile(r"3 Reonic visits.*cached", re.IGNORECASE), "missing demo freeze note: the 3 Reonic visits are cached"),
]

# Product surfaces stay vendor-neutral: "online review", not "Gemini review" (AGENTS.md, two audiences).
PRODUCT_FILES = ["README.md"]
PRODUCT_DIRS = ["frontend/src"]
PRODUCT_BANNED = re.compile(r"Gemini review|Gemini verifier", re.I)

# The 4B may appear in the README as a research build only.
README_ALLOW = re.compile(r"research build|research result", re.I)

ATTRIBUTION = re.compile(r"Co-Authored-By:\s*(Claude|.*anthropic)|Generated with \[?Claude Code", re.I)


def check_files() -> list[str]:
    errors: list[str] = []
    for rel in PUBLIC_FILES:
        path = ROOT / rel
        if not path.is_file():
            continue
        for lineno, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            for pattern, why in BANNED:
                if re.search(pattern, line, re.I):
                    if rel == "README.md" and "4B" in pattern and README_ALLOW.search(line):
                        continue
                    errors.append(f"{rel}:{lineno}: {why}: {line.strip()[:120]}")
    product = [ROOT / f for f in PRODUCT_FILES]
    for d in PRODUCT_DIRS:
        product += [p for p in (ROOT / d).rglob("*") if p.suffix in {".ts", ".tsx"}]
    for path in product:
        if not path.is_file():
            continue
        for lineno, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if PRODUCT_BANNED.search(line):
                rel = path.relative_to(ROOT)
                errors.append(f"{rel}:{lineno}: product surface must say 'online review': {line.strip()[:120]}")
    a, b = ROOT / "docs/pitch.html", ROOT / "frontend/public/pitch.html"
    if a.is_file() and b.is_file() and a.read_bytes() != b.read_bytes():
        errors.append("docs/pitch.html and frontend/public/pitch.html differ; copy one to the other")
    for rel in ("AGENTS.md", "docs/FACTS.md", "CLAUDE.md", "GEMINI.md"):
        if not (ROOT / rel).is_file():
            errors.append(f"{rel} is missing")
    for rel in DEMO_FREEZE_FILES:
        path = ROOT / rel
        if not path.is_file():
            errors.append(f"{rel} is missing (demo freeze rule)")
            continue
        text = path.read_text(encoding="utf-8")
        for pattern, why in DEMO_FREEZE_REQUIRED:
            if not pattern.search(text):
                errors.append(f"{rel}: {why}")
    return errors


def check_commits(rev_range: str) -> list[str]:
    out = subprocess.run(
        ["git", "log", "--format=%H%n%B%n--END--", rev_range],
        cwd=ROOT, capture_output=True, text=True, check=True,
    ).stdout
    errors = []
    for block in out.split("--END--"):
        lines = block.strip().splitlines()
        if lines and ATTRIBUTION.search("\n".join(lines[1:])):
            errors.append(f"commit {lines[0][:10]}: AI attribution line; remove it (AGENTS.md)")
    return errors


def main() -> int:
    errors = check_files()
    if "--commits" in sys.argv:
        errors += check_commits(sys.argv[sys.argv.index("--commits") + 1])
    if errors:
        print("Context guard failed. See AGENTS.md and docs/FACTS.md.\n")
        print("\n".join(errors))
        return 1
    print("Context guard passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
