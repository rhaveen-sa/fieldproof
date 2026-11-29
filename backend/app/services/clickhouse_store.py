"""Embedded ClickHouse analytics store powered by chdb for Eval Lab and override diffs."""

from __future__ import annotations

import json
import logging
import threading
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any, TypeVar

from chdb import session as chdb_session

from backend.app.config import settings
from contracts.schemas import EvalRunRecord, OverrideDiffRecord

logger = logging.getLogger(__name__)
_LOCK = threading.Lock()
_T = TypeVar("_T")


def _sql_escape(value: str) -> str:
    return value.replace("\\", "\\\\").replace("'", "\\'")


def _is_chdb_lock_error(exc: Exception) -> bool:
    """Detect embedded ClickHouse exclusive file-lock contention from concurrent CLI runs."""
    msg = str(exc).lower()
    return any(
        tok in msg
        for tok in (
            "lock",
            "locked",
            "resource temporarily unavailable",
            "already open",
            "busy",
            "cannot open file",
            "db::exception",
        )
    )


class ClickHouseEvalStore:
    """Stores benchmark runs and planner correction diffs in embedded ClickHouse (chdb)."""

    def __init__(self, data_dir: Path | None = None) -> None:
        self.data_dir = data_dir or settings.resolved_chdb_dir
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self._sess: Any = None
        self._last_summary: dict[str, Any] | None = None
        self._last_overrides: list[dict[str, Any]] = []
        try:
            self._open_and_init()
        except Exception as exc:
            if _is_chdb_lock_error(exc):
                logger.warning(
                    "Embedded chdb at %s temporarily locked during init; deferring open: %s",
                    self.data_dir,
                    exc,
                )
            else:
                raise

    def _open_and_init(self) -> None:
        with _LOCK:
            if self._sess is None:
                self._sess = chdb_session.Session(str(self.data_dir))
            self._init_tables_unlocked()

    def _ensure_session(self) -> Any:
        if self._sess is None:
            self._open_and_init()
        return self._sess

    def _run_with_retry(self, fn: Callable[[], _T], attempts: int = 3) -> _T:
        last_exc: Exception | None = None
        for idx in range(attempts):
            try:
                return fn()
            except Exception as exc:
                last_exc = exc
                if not _is_chdb_lock_error(exc) or idx == attempts - 1:
                    raise
                time.sleep(0.12 * (idx + 1))
        assert last_exc is not None
        raise last_exc

    def _init_tables(self) -> None:
        with _LOCK:
            self._init_tables_unlocked()

    def _init_tables_unlocked(self) -> None:
        self._sess.query("CREATE DATABASE IF NOT EXISTS fieldproof")
        self._sess.query(
            """
            CREATE TABLE IF NOT EXISTS fieldproof.eval_runs (
                run_id String,
                visit_id String,
                model_name String,
                model_variant String,
                slot_accuracy Float64,
                hazard_recall Float64,
                conflict_recall Float64,
                json_valid_rate Float64,
                avg_latency_ms Float64,
                created_at String
            ) ENGINE = MergeTree()
            ORDER BY (created_at, run_id, visit_id)
            """
        )
        self._sess.query(
            """
            CREATE TABLE IF NOT EXISTS fieldproof.override_diffs (
                visit_id String,
                item_id String,
                previous_value String,
                new_value String,
                previous_status String,
                new_status String,
                editor String,
                created_at String
            ) ENGINE = MergeTree()
            ORDER BY (created_at, visit_id, item_id)
            """
        )

    def insert_eval_run(self, record: EvalRunRecord) -> None:
        sql = f"""
        INSERT INTO fieldproof.eval_runs VALUES (
            '{_sql_escape(record.run_id)}',
            '{_sql_escape(record.visit_id)}',
            '{_sql_escape(record.model_name)}',
            '{_sql_escape(record.model_variant)}',
            {record.slot_accuracy},
            {record.hazard_recall},
            {record.conflict_recall},
            {record.json_valid_rate},
            {record.avg_latency_ms},
            '{_sql_escape(record.created_at)}'
        )
        """

        def _exec() -> None:
            sess = self._ensure_session()
            with _LOCK:
                sess.query(sql)

        self._run_with_retry(_exec)

    def insert_override_diff(self, record: OverrideDiffRecord) -> None:
        sql = f"""
        INSERT INTO fieldproof.override_diffs VALUES (
            '{_sql_escape(record.visit_id)}',
            '{_sql_escape(record.item_id)}',
            '{_sql_escape(record.previous_value)}',
            '{_sql_escape(record.new_value)}',
            '{_sql_escape(record.previous_status)}',
            '{_sql_escape(record.new_status)}',
            '{_sql_escape(record.editor)}',
            '{_sql_escape(record.created_at)}'
        )
        """

        def _exec() -> None:
            sess = self._ensure_session()
            with _LOCK:
                sess.query(sql)

        try:
            self._run_with_retry(_exec)
        except Exception as exc:
            if _is_chdb_lock_error(exc):
                logger.warning(
                    "Skipped override_diff write while embedded chdb is locked by concurrent CLI: %s",
                    exc,
                )
                return
            raise

    def _query_json(self, sql: str) -> list[dict[str, Any]]:
        def _exec() -> list[dict[str, Any]]:
            sess = self._ensure_session()
            with _LOCK:
                raw = sess.query(sql, "JSONEachRow")
            text = str(raw).strip()
            if not text:
                return []
            return [json.loads(line) for line in text.splitlines() if line.strip()]

        return self._run_with_retry(_exec)

    def get_eval_summary(self) -> dict[str, Any]:
        try:
            by_model = self._query_json(
                """
                SELECT
                    model_name,
                    model_variant,
                    count() AS runs,
                    round(avg(slot_accuracy), 3) AS avg_slot_accuracy,
                    round(avg(hazard_recall), 3) AS avg_hazard_recall,
                    round(avg(conflict_recall), 3) AS avg_conflict_recall,
                    round(avg(json_valid_rate), 3) AS avg_json_valid_rate,
                    round(avg(avg_latency_ms), 2) AS avg_latency_ms
                FROM fieldproof.eval_runs
                GROUP BY model_name, model_variant
                ORDER BY avg_hazard_recall DESC, avg_latency_ms ASC
                """
            )
            recent = self._query_json(
                """
                SELECT * FROM fieldproof.eval_runs
                ORDER BY created_at DESC
                LIMIT 25
                """
            )
            override_count = self._query_json(
                "SELECT count() AS total FROM fieldproof.override_diffs"
            )
            summary: dict[str, Any] = {
                "engine": "clickhouse-chdb",
                "by_model": by_model,
                "recent_runs": recent,
                "total_override_diffs": int(override_count[0]["total"]) if override_count else 0,
            }
            self._last_summary = summary
            return summary
        except Exception as exc:
            if not _is_chdb_lock_error(exc):
                raise
            logger.warning("Embedded chdb busy during get_eval_summary; serving fallback: %s", exc)
            if self._last_summary is not None:
                return {
                    **self._last_summary,
                    "lock_busy": True,
                    "note": "Serving cached Eval Lab summary while a concurrent CLI eval run holds the chdb lock.",
                }
            return {
                "engine": "clickhouse-chdb",
                "by_model": [],
                "recent_runs": [],
                "total_override_diffs": 0,
                "lock_busy": True,
                "note": "Embedded ClickHouse is temporarily locked by a concurrent CLI eval run; retry shortly.",
            }

    def list_override_diffs(self, limit: int = 50) -> list[dict[str, Any]]:
        try:
            rows = self._query_json(
                f"""
                SELECT * FROM fieldproof.override_diffs
                ORDER BY created_at DESC
                LIMIT {int(limit)}
                """
            )
            self._last_overrides = rows
            return rows
        except Exception as exc:
            if not _is_chdb_lock_error(exc):
                raise
            logger.warning("Embedded chdb busy during list_override_diffs; serving cached rows: %s", exc)
            return list(self._last_overrides[: int(limit)])


_STORE: ClickHouseEvalStore | None = None


def get_eval_store() -> ClickHouseEvalStore:
    global _STORE
    if _STORE is None:
        _STORE = ClickHouseEvalStore()
    return _STORE
