"""Shared test setup."""

from __future__ import annotations

from pathlib import Path

import pytest

from backend.app.services import visit_store


@pytest.fixture(autouse=True)
def _isolate_reonic_cache(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Tests must never read or write the real demo cache in backend/data/reonic_cache/."""
    cache = tmp_path / "reonic_cache"
    monkeypatch.setattr(visit_store, "REONIC_CACHE_DIR", cache)
    real_init = visit_store.VisitStore.__init__

    def init(self, *args, **kwargs):  # type: ignore[no-untyped-def]
        real_init(self, *args, **kwargs)
        self.reonic_cache_dir = cache

    monkeypatch.setattr(visit_store.VisitStore, "__init__", init)
    store = visit_store._VISIT_STORE
    if store is not None:
        monkeypatch.setattr(store, "reonic_cache_dir", cache)
        monkeypatch.setattr(store, "_reonic_cache", {})
