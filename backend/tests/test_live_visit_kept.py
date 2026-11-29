"""Opening a demo visit again keeps photos the consultant already added."""

from backend.app.services.visit_store import VisitStore


def test_reload_keeps_live_visit_and_reset_clears_it() -> None:
    store = VisitStore()
    first = store.load_and_reconcile_demo_visit("visit_01")
    marker = object()
    store._visits["visit_01"] = marker  # stand-in for a visit with new photos
    assert store.load_and_reconcile_demo_visit("visit_01") is marker
    fresh = store.load_and_reconcile_demo_visit("visit_01", reset=True)
    assert fresh is not marker
    assert fresh.visit_id == first.visit_id
