"""Aikido finding: ClickHouse writes must treat values as data, never as SQL."""

from backend.app.services.clickhouse_store import ClickHouseEvalStore
from contracts.schemas import OverrideDiffRecord


def test_override_diff_injection_string_is_stored_as_text(tmp_path):
    store = ClickHouseEvalStore(data_dir=tmp_path / "chdb")
    attack = "x'); DROP TABLE fieldproof.override_diffs; --\\"
    store.insert_override_diff(
        OverrideDiffRecord(
            visit_id="v1",
            item_id="roof_tile_type",
            previous_value=attack,
            new_value="fibre cement",
            previous_status="conflict",
            new_status="filled",
            editor="planner",
            created_at="2026-11-29T10:00:00Z",
        )
    )
    rows = store.list_override_diffs(limit=5)
    assert any(r["previous_value"] == attack for r in rows)
    assert store.get_eval_summary()["total_override_diffs"] >= 1
