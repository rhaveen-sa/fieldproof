"""ClickHouse Cloud mirror: rows go to Cloud as JSON data, and Cloud errors never raise."""

from __future__ import annotations

import json
from unittest.mock import MagicMock

import pytest

from backend.app.services import clickhouse_store
from backend.app.services.clickhouse_store import ClickHouseEvalStore, _CloudMirror
from contracts.schemas import OverrideDiffRecord


def _diff(value: str) -> OverrideDiffRecord:
    return OverrideDiffRecord(
        visit_id="v1",
        item_id="roof_tile_type",
        previous_value=value,
        new_value="fibre cement",
        previous_status="conflict",
        new_status="filled",
        editor="planner",
        created_at="2026-11-29T10:00:00Z",
    )


@pytest.fixture
def cloud_client(monkeypatch: pytest.MonkeyPatch) -> MagicMock:
    monkeypatch.setattr(clickhouse_store.settings, "clickhouse_host", "example.invalid")
    client = MagicMock()
    monkeypatch.setattr(_CloudMirror, "_make_client", lambda self: client)
    return client


def _drain(store: ClickHouseEvalStore) -> None:
    assert store._cloud is not None
    store._cloud._queue.join()


def test_no_host_means_no_cloud(tmp_path, monkeypatch):
    monkeypatch.setattr(clickhouse_store.settings, "clickhouse_host", "")
    store = ClickHouseEvalStore(data_dir=tmp_path / "chdb")
    assert store._cloud is None
    assert store.get_eval_summary()["cloud_sync"] is False


def test_configured_host_sends_row_as_json_data(tmp_path, cloud_client):
    store = ClickHouseEvalStore(data_dir=tmp_path / "chdb")
    attack = "x'); DROP TABLE fieldproof.override_diffs; --\\"
    store.insert_override_diff(_diff(attack))
    _drain(store)

    cloud_client.raw_insert.assert_called_once()
    args, kwargs = cloud_client.raw_insert.call_args
    assert args[0] == "fieldproof.override_diffs"
    assert kwargs["fmt"] == "JSONEachRow"
    row = json.loads(kwargs["insert_block"].decode("utf-8"))
    assert row["previous_value"] == attack
    # DDL ran, but no SQL text carries the row value.
    for call in cloud_client.command.call_args_list:
        assert attack not in call.args[0]
    assert store.get_eval_summary()["cloud_sync"] is True
    # Local chdb still holds the row.
    assert any(r["previous_value"] == attack for r in store.list_override_diffs(limit=5))


def test_cloud_failure_does_not_raise(tmp_path, cloud_client):
    cloud_client.raw_insert.side_effect = RuntimeError("cloud down")
    store = ClickHouseEvalStore(data_dir=tmp_path / "chdb")
    store.insert_override_diff(_diff("a"))
    _drain(store)
    assert store._cloud is not None
    assert store._cloud.last_error == "RuntimeError"
    assert store.list_override_diffs(limit=5)[0]["previous_value"] == "a"


def test_cloud_connect_failure_does_not_raise(tmp_path, monkeypatch):
    monkeypatch.setattr(clickhouse_store.settings, "clickhouse_host", "example.invalid")

    def boom(self):
        raise ConnectionError("no network")

    monkeypatch.setattr(_CloudMirror, "_make_client", boom)
    store = ClickHouseEvalStore(data_dir=tmp_path / "chdb")
    store.insert_override_diff(_diff("b"))
    _drain(store)
    assert store._cloud is not None
    assert store._cloud.last_error == "ConnectionError"
