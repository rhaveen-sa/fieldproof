"""Offline tests for scripts/clickhouse_cloud_sync.py (no network, no chdb)."""

import importlib.util
import json
from pathlib import Path

_PATH = Path(__file__).resolve().parents[1] / "scripts" / "clickhouse_cloud_sync.py"
_spec = importlib.util.spec_from_file_location("clickhouse_cloud_sync", _PATH)
sync = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(sync)


def test_parse_and_normalize_override_rows():
    text = (
        json.dumps({"visit_id": "v1", "item_id": "i1", "previous_value": None,
                    "new_value": "x", "previous_status": "missing", "new_status": "ok",
                    "editor": "e", "created_at": "2026-11-29", "extra": 1})
        + "\n\n"
    )
    rows = sync.normalize_rows("override_diffs", sync.parse_json_each_row(text))
    assert rows == [{"visit_id": "v1", "item_id": "i1", "previous_value": "",
                     "new_value": "x", "previous_status": "missing", "new_status": "ok",
                     "editor": "e", "created_at": "2026-11-29"}]


def test_eval_floats_are_coerced():
    rows = sync.normalize_rows("eval_runs", [{"run_id": "r", "slot_accuracy": "0.5"}])
    assert rows[0]["slot_accuracy"] == 0.5
    assert rows[0]["avg_latency_ms"] == 0.0
    assert list(rows[0]) == [name for name, _ in sync.TABLES["eval_runs"]["columns"]]


def test_payload_keeps_hostile_values_as_data():
    evil = "x'); DROP TABLE fieldproof.eval_runs; --"
    rows = [{"visit_id": evil, "item_id": "ü"}]
    body = sync.to_payload(rows)
    assert body.endswith(b"\n")
    assert [json.loads(line) for line in body.decode().splitlines()] == rows


def test_create_table_sql_matches_store_schema():
    ddl = sync.create_table_sql("override_diffs")
    assert ddl.startswith("CREATE TABLE IF NOT EXISTS fieldproof.override_diffs")
    assert "ENGINE = MergeTree() ORDER BY (created_at, visit_id, item_id)" in ddl
