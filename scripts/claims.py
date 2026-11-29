"""Who is working on what: open PRs as claims, so two agents never do the same work.

Usage:
    python3 scripts/claims.py                      # board: every open PR, its agent and scope
    python3 scripts/claims.py check PATH [PATH..]  # which open PRs already touch these paths
    python3 scripts/claims.py --pr N [--markdown]  # overlap of PR N with all other open PRs (CI)

An open PR (draft or ready) is a claim on the files it changes and on the "Scope:" it declares.
Needs the GitHub CLI (`gh`) with access to the repo.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys


def gh_json(args: list[str]) -> list[dict]:
    out = subprocess.run(["gh", *args], capture_output=True, text=True, check=True).stdout
    return json.loads(out or "[]")


def open_prs() -> list[dict]:
    prs = gh_json([
        "pr", "list", "--state", "open", "--limit", "100",
        "--json", "number,title,isDraft,headRefName,author,body,files,updatedAt",
    ])
    for pr in prs:
        body = pr.get("body") or ""
        pr["agent"] = _field(body, "Agent") or pr["author"]["login"]
        pr["scope"] = _field(body, "Scope") or ""
        pr["paths"] = [f["path"] for f in pr.get("files") or []]
    return prs


def _field(body: str, name: str) -> str:
    m = re.search(rf"^\s*\**{name}\**\s*:\s*(.+)$", body, re.I | re.M)
    return m.group(1).strip() if m else ""


def _touches(paths: list[str], wanted: list[str]) -> list[str]:
    hits = []
    for w in wanted:
        w = w.rstrip("/")
        hits += [p for p in paths if p == w or p.startswith(w + "/")]
    return sorted(set(hits))


def board() -> int:
    prs = open_prs()
    if not prs:
        print("No open PRs. Nothing is claimed.")
        return 0
    print(f"{'PR':>5}  {'state':6}  {'agent':22}  {'files':>5}  title / scope")
    for pr in prs:
        state = "draft" if pr["isDraft"] else "ready"
        print(f"#{pr['number']:>4}  {state:6}  {pr['agent'][:22]:22}  {len(pr['paths']):>5}  {pr['title'][:70]}")
        if pr["scope"]:
            print(f"{'':45}scope: {pr['scope'][:90]}")
    return 0


def check(paths: list[str]) -> int:
    clashes = [(pr, _touches(pr["paths"], paths)) for pr in open_prs()]
    clashes = [(pr, hits) for pr, hits in clashes if hits]
    if not clashes:
        print("Free: no open PR touches these paths. Open a draft PR now to claim them.")
        return 0
    print("Busy: these open PRs already touch your paths. Coordinate first (comment on the PR).")
    for pr, hits in clashes:
        print(f"  #{pr['number']} ({pr['agent']}): {', '.join(hits[:8])}")
    return 1


def pr_overlap(number: int, markdown: bool) -> int:
    prs = open_prs()
    mine = next((p for p in prs if p["number"] == number), None)
    if mine is None:
        print(f"PR #{number} is not open.")
        return 0
    rows = []
    for other in prs:
        if other["number"] == number:
            continue
        shared = sorted(set(mine["paths"]) & set(other["paths"]))
        if shared:
            rows.append((other, shared))
    if markdown:
        print("<!-- agent-coordination -->")
        print("### Agent coordination check")
        if not rows:
            print("No other open PR changes the same files. You own this scope.")
        else:
            print("Other open PRs change the same files. Agree who goes first, then rebase on `origin/main`.\n")
            print("| PR | Agent | Shared files |")
            print("| :--- | :--- | :--- |")
            for other, shared in rows:
                print(f"| #{other['number']} | {other['agent']} | {', '.join(f'`{s}`' for s in shared[:6])} |")
    else:
        for other, shared in rows:
            print(f"#{other['number']} ({other['agent']}): {', '.join(shared)}")
    return 0


def main(argv: list[str]) -> int:
    if len(argv) > 1 and argv[1] == "check":
        return check(argv[2:])
    if "--pr" in argv:
        return pr_overlap(int(argv[argv.index("--pr") + 1]), "--markdown" in argv)
    return board()


if __name__ == "__main__":
    sys.exit(main(sys.argv))
