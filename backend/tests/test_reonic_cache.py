"""Real Reonic visit results are cached so the planner never waits 2 minutes twice."""

from __future__ import annotations

from pathlib import Path

import pytest

from backend.app.services import visit_store as vs

pytestmark = pytest.mark.skipif(
    not (vs.REAL_REONIC_DIR / "transcripts" / "transcript-1.json").is_file(),
    reason="real Reonic pack not present",
)


def _store(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> tuple[vs.VisitStore, list[int]]:
    calls: list[int] = []
    real = vs.reconcile_visit

    def counting(request, schema=None):
        calls.append(1)
        monkeypatch.setattr(vs.settings, "gemini_api_key", "")
        return real(request, schema=schema)

    monkeypatch.setattr(vs, "reconcile_visit", counting)
    monkeypatch.setattr(vs.settings, "gemini_api_key", "")
    store = vs.VisitStore()
    store.reonic_cache_dir = tmp_path
    return store, calls


def test_second_load_hits_memory_cache(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    store, calls = _store(tmp_path, monkeypatch)
    first = store.load_and_reconcile_real_reonic_visit(1, max_photos=0)
    second = store.load_and_reconcile_real_reonic_visit(1, max_photos=0)
    assert len(calls) == 1
    assert second is first
    assert store.get_visit("reonic_transcript_1", auto_load_demo=False) is first


def test_disk_cache_survives_restart_and_refresh_reruns(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    store, _ = _store(tmp_path, monkeypatch)
    first = store.load_and_reconcile_real_reonic_visit(1, max_photos=0)
    assert (tmp_path / "visit-1-photos-0.json").is_file()

    fresh, fresh_calls = _store(tmp_path, monkeypatch)
    again = fresh.load_and_reconcile_real_reonic_visit(1, max_photos=0)
    assert fresh_calls == []
    assert again.model_dump() == first.model_dump()

    fresh.load_and_reconcile_real_reonic_visit(1, max_photos=0, refresh=True)
    assert len(fresh_calls) == 1
