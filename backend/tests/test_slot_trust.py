"""The worker's chosen slot wins when the photo model is unsure."""

from backend.app.services.local_slm import apply_slot_advisory
from contracts.schemas import OfflineAuditEnvelope


def _envelope(assigned: str) -> OfflineAuditEnvelope:
    env = OfflineAuditEnvelope.model_construct()
    env.audit = type("A", (), {"assigned_slot": assigned})()
    env.slot_mismatch = False
    env.auto_refiled_to = None
    env.advisory_warning = None
    env.unrelated_subject = False
    return env


def test_low_confidence_keeps_worker_slot() -> None:
    env = apply_slot_advisory(
        _envelope("photo_heating_system"),
        visual_tag="gas_boiler_with_tank",
        expected_slot="photos_roof_surfaces",
        vision_confidence=0.43,
    )
    assert env.audit.assigned_slot == "photos_roof_surfaces"
    assert env.slot_mismatch is False
    assert env.auto_refiled_to is None


def test_high_confidence_still_refiles() -> None:
    env = apply_slot_advisory(
        _envelope("photo_heating_system"),
        visual_tag="gas_boiler_with_tank",
        expected_slot="photos_roof_surfaces",
        vision_confidence=0.95,
    )
    assert env.audit.assigned_slot == "photo_heating_system"
    assert env.slot_mismatch is True
    assert env.auto_refiled_to == "photo_heating_system"
