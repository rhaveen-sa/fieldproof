"""Copy the embedded chdb Eval Lab data into ClickHouse Cloud.

Usage:
    uv run python scripts/clickhouse_cloud_sync.py [--chdb-dir PATH] [--env-file PATH]

The script never opens the live chdb dir. It copies the dir to a temp dir first,
because the running backend holds the chdb lock. Rows go to Cloud as JSONEachRow
data, never as SQL text. Each run truncates the Cloud tables and inserts again,
so reruns do not duplicate rows.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import sys
import tempfile
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
MAIN_CHECKOUT = Path("/Users/rhaveen/Antigravity/fieldproof")

DATABASE = "fieldproof"

# Same columns and engines as backend/app/services/clickhouse_store.py.
TABLES: dict[str, dict[str, Any]] = {
    "eval_runs": {
        "columns": [
            ("run_id", "String"),
            ("visit_id", "String"),
            ("model_name", "String"),
            ("model_variant", "String"),
            ("slot_accuracy", "Float64"),
            ("hazard_recall", "Float64"),
            ("conflict_recall", "Float64"),
            ("json_valid_rate", "Float64"),
            ("avg_latency_ms", "Float64"),
            ("created_at", "String"),
        ],
        "order_by": "(created_at, run_id, visit_id)",
    },
    "override_diffs": {
        "columns": [
            ("visit_id", "String"),
            ("item_id", "String"),
            ("previous_value", "String"),
            ("new_value", "String"),
            ("previous_status", "String"),
            ("new_status", "String"),
            ("editor", "String"),
            ("created_at", "String"),
        ],
        "order_by": "(created_at, visit_id, item_id)",
    },
}


def create_table_sql(table: str) -> str:
    """Build CREATE TABLE DDL from the fixed schema above (no user values)."""
    spec = TABLES[table]
    cols = ",\n    ".join(f"{name} {ctype}" for name, ctype in spec["columns"])
    return (
        f"CREATE TABLE IF NOT EXISTS {DATABASE}.{table} (\n    {cols}\n"
        f") ENGINE = MergeTree() ORDER BY {spec['order_by']}"
    )


def parse_json_each_row(text: str) -> list[dict[str, Any]]:
    """Parse chdb JSONEachRow output into dicts."""
    return [json.loads(line) for line in text.splitlines() if line.strip()]


def normalize_rows(table: str, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Keep only schema columns and coerce each value to its column type."""
    out = []
    for row in rows:
        clean: dict[str, Any] = {}
        for name, ctype in TABLES[table]["columns"]:
            value = row.get(name)
            if ctype == "Float64":
                clean[name] = float(value) if value is not None else 0.0
            else:
                clean[name] = "" if value is None else str(value)
        out.append(clean)
    return out


def to_payload(rows: list[dict[str, Any]]) -> bytes:
    """Encode rows as a JSONEachRow body."""
    return "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows).encode("utf-8")


def load_env(env_file: Path | None) -> Path:
    """Load KEY=VALUE lines into os.environ without overriding set vars."""
    candidates = [env_file] if env_file else [REPO_ROOT / ".env", MAIN_CHECKOUT / ".env"]
    for path in candidates:
        if path and path.is_file():
            for line in path.read_text().splitlines():
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, _, value = line.partition("=")
                value = value.strip().strip('"').strip("'")
                os.environ.setdefault(key.strip(), value)
            return path
    raise SystemExit("No .env found with ClickHouse Cloud credentials")


def detect_chdb_dir(arg: str | None) -> Path:
    if arg:
        return Path(arg).expanduser().resolve()
    raw = os.environ.get("CHDB_DATA_DIR", "backend/data/chdb")
    for base in (REPO_ROOT, MAIN_CHECKOUT):
        path = Path(raw) if Path(raw).is_absolute() else base / raw
        if (path / "metadata").is_dir():
            return path
    raise SystemExit("Cannot find the chdb data dir. Pass --chdb-dir.")


def read_local(chdb_dir: Path) -> dict[str, list[dict[str, Any]]]:
    """Copy the chdb dir to a temp dir and read both tables from the copy."""
    from chdb import session as chdb_session

    with tempfile.TemporaryDirectory(prefix="chdb-copy-") as tmp:
        copy = Path(tmp) / "chdb"
        shutil.copytree(chdb_dir, copy, symlinks=True)  # keep Atomic DB links
        (copy / "status").unlink(missing_ok=True)  # drop the live lock file
        sess = chdb_session.Session(str(copy))
        try:
            result = {}
            for table in TABLES:
                raw = sess.query(f"SELECT * FROM {DATABASE}.{table}", "JSONEachRow")
                result[table] = normalize_rows(table, parse_json_each_row(str(raw)))
            return result
        finally:
            sess.close()


def cloud_client():
    import clickhouse_connect

    return clickhouse_connect.get_client(
        host=os.environ["CLICKHOUSE_HOST"],
        port=int(os.environ.get("CLICKHOUSE_PORT", "8443")),
        username=os.environ.get("CLICKHOUSE_USER", "default"),
        password=os.environ["CLICKHOUSE_PASSWORD"],
        secure=True,
    )


def sync(chdb_dir: Path) -> dict[str, tuple[int, int]]:
    local = read_local(chdb_dir)
    client = cloud_client()
    client.command(f"CREATE DATABASE IF NOT EXISTS {DATABASE}")
    counts = {}
    for table, rows in local.items():
        client.command(create_table_sql(table))
        client.command(f"TRUNCATE TABLE {DATABASE}.{table}")
        if rows:
            client.raw_insert(f"{DATABASE}.{table}", insert_block=to_payload(rows), fmt="JSONEachRow")
        cloud_count = int(client.command(f"SELECT count() FROM {DATABASE}.{table}"))
        counts[table] = (len(rows), cloud_count)
    return counts


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--chdb-dir", help="Path to the chdb data dir (read via a temp copy)")
    parser.add_argument("--env-file", type=Path, help="Path to .env with CLICKHOUSE_* vars")
    args = parser.parse_args()

    env_path = load_env(args.env_file)
    chdb_dir = detect_chdb_dir(args.chdb_dir)
    print(f"env: {env_path}")
    print(f"chdb: {chdb_dir}")
    counts = sync(chdb_dir)
    ok = True
    for table, (local_n, cloud_n) in counts.items():
        match = local_n == cloud_n
        ok = ok and match
        print(f"{DATABASE}.{table}: local={local_n} cloud={cloud_n} {'OK' if match else 'MISMATCH'}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
