"""Comprehensive unit and API integration tests for FieldProof."""

from __future__ import annotations

import io
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFilter

from backend.app.config import REPO_ROOT, settings
from backend.app.services import clickhouse_store, visit_store
from backend.app.services.checklist_engine import (
    build_empty_filled_items,
    collect_active_items,
    list_fillable_slot_ids,
    load_reonic_transcript,
    load_schema_from_dict,
    load_schema_from_dir,
)
from backend.app.services.clickhouse_store import ClickHouseEvalStore
from backend.app.services.gemini_pipeline import _deterministic_stage1_photo
from backend.app.services.gradium_voice import resolve_audio_mime_type
from backend.app.services.local_slm import (
    _serialize_slm_payload,
    deterministic_offline_audit,
    run_offline_audit,
)
from backend.app.services.vision_tagger import analyze_image_quality, inspect_photo_bytes
from backend.app.services.visit_store import VisitStore
from contracts.schemas import (
    ChecklistItem,
    ChecklistSchema,
    CustomerCheckLinkResponse,
    EvalRunRecord,
    ItemStatus,
    ItemType,
    OfflineAuditEnvelope,
    OfflineAuditInput,
    OfflineAuditOutput,
    PhotoAction,
    PhotoCheckInput,
    SiteVisitPhotoInput,
    TradeType,
    VisitAuditResult,
)

SAMPLE_IMAGES_DIR = REPO_ROOT / "data" / "sample-reonic-challenge" / "images"
SAMPLE_DATA_DIR = REPO_ROOT / "data" / "sample-reonic-challenge"
REAL_REONIC_DIR = REPO_ROOT / "data" / "reonic-challenge"

ALL_TEST_SLOTS = [
    "photos_roof_surfaces",
    "photo_roof_tile_closeup",
    "photos_meter_cabinet",
    "photo_house_connection_box",
    "photo_equipotential_bonding",
    "photo_heating_system",
    "photo_heat_pump_location",
    "photo_wallbox_location",
]


# ---------------------------------------------------------------------------
# 1. Dynamic Reonic Checklist Schema & Visibility Rules
# ---------------------------------------------------------------------------


def test_dynamic_schema_loading_and_all_seven_item_types() -> None:
    schema = load_schema_from_dir(SAMPLE_DATA_DIR)
    assert schema.schema_id == "reonic-default"
    assert len(schema.blocks) >= 5

    all_trades = [TradeType.PV, TradeType.BATTERY, TradeType.HEAT_PUMP, TradeType.WALLBOX]
    active = collect_active_items(
        schema,
        trades_in_scope=all_trades,
        current_values={"meter_cabinet_replacement_needed": "Yes"},
    )
    observed_types = {item.type for _, _, item in active}
    assert observed_types == set(ItemType)


def test_show_if_visibility_rules_for_trades_and_items() -> None:
    schema = load_schema_from_dir(SAMPLE_DATA_DIR)

    # Trade-level show_if: PV only excludes Heat Pump, Battery and Wallbox blocks.
    pv_only_ids = {
        item.id for _, _, item in collect_active_items(schema, trades_in_scope=[TradeType.PV])
    }
    assert "roof_tile_type" in pv_only_ids
    assert "photos_meter_cabinet" in pv_only_ids
    assert "hot_water_supply" not in pv_only_ids
    assert "battery_location_notes" not in pv_only_ids
    assert "photo_wallbox_location" not in pv_only_ids

    # Item-level show_if: photo_equipotential_bonding only active when replacement == "Yes".
    assert "photo_equipotential_bonding" not in pv_only_ids

    when_no = {
        item.id
        for _, _, item in collect_active_items(
            schema,
            trades_in_scope=[TradeType.PV],
            current_values={"meter_cabinet_replacement_needed": "No"},
        )
    }
    assert "photo_equipotential_bonding" not in when_no

    when_yes = {
        item.id
        for _, _, item in collect_active_items(
            schema,
            trades_in_scope=[TradeType.PV],
            current_values={"meter_cabinet_replacement_needed": "Yes"},
        )
    }
    assert "photo_equipotential_bonding" in when_yes


def test_external_reonic_schema_dict_adaptation() -> None:
    custom_raw = {
        "id": "custom-partner-schema",
        "name": "Partner Custom Visit",
        "sections": [
            {
                "id": "sec_1",
                "name": "Roof Check",
                "groups": [
                    {
                        "id": "grp_1",
                        "name": "Basics",
                        "fields": [
                            {"key": "hdr", "title": "Intro", "type": "heading"},
                            {"key": "hint", "title": "Note", "type": "hint"},
                            {
                                "key": "has_asbestos",
                                "title": "Suspected Asbestos?",
                                "type": "single_select",
                                "choices": [{"label": "Yes"}, {"label": "No"}],
                            },
                            {
                                "key": "asbestos_photo",
                                "title": "Close-up Photo",
                                "type": "photo",
                                "condition": {"field": "has_asbestos", "value": "Yes"},
                            },
                            {"key": "sig", "title": "Sign Off", "type": "signature"},
                        ],
                    }
                ],
            }
        ],
    }
    parsed = load_schema_from_dict(custom_raw)
    assert parsed.schema_id == "custom-partner-schema"

    hidden_ids = {item.id for _, _, item in collect_active_items(parsed, [TradeType.PV], {})}
    assert "asbestos_photo" not in hidden_ids

    shown_ids = {
        item.id
        for _, _, item in collect_active_items(parsed, [TradeType.PV], {"has_asbestos": "Yes"})
    }
    assert "asbestos_photo" in shown_ids


def test_signature_always_needs_human_and_decorative_items_untouched() -> None:
    schema = load_schema_from_dir(SAMPLE_DATA_DIR)
    all_trades = [TradeType.PV, TradeType.BATTERY, TradeType.HEAT_PUMP, TradeType.WALLBOX]
    items = build_empty_filled_items(schema, all_trades)

    assert items["title_customer_basics"].status == ItemStatus.UNTOUCHED
    assert items["desc_customer_basics"].status == ItemStatus.UNTOUCHED

    sig = items["customer_signature"]
    assert sig.type == ItemType.SIGNATURE
    assert sig.value is None
    assert sig.status == ItemStatus.NEEDS_HUMAN

    fillable = list_fillable_slot_ids(schema, all_trades)
    assert "customer_signature" not in fillable
    assert "title_customer_basics" not in fillable
    assert "desc_customer_basics" not in fillable
    assert "roof_tile_type" in fillable


# ---------------------------------------------------------------------------
# 2. Local Vision Tagger Quality Checks on Synthetic Diagnostic JPEGs
# ---------------------------------------------------------------------------


def test_analyze_image_quality_on_real_synthetic_jpegs() -> None:
    blurry = analyze_image_quality((SAMPLE_IMAGES_DIR / "03_meter_cabinet_blurry.jpg").read_bytes())
    assert blurry.blur_ok is False

    glare = analyze_image_quality((SAMPLE_IMAGES_DIR / "04_hak_closed_cover_glare.jpg").read_bytes())
    assert glare.glare_ok is False

    dark = analyze_image_quality((SAMPLE_IMAGES_DIR / "09_basement_too_dark.jpg").read_bytes())
    assert dark.brightness_ok is False

    diazed = analyze_image_quality(
        (SAMPLE_IMAGES_DIR / "01_meter_cabinet_old_diazed.jpg").read_bytes()
    )
    assert diazed.blur_ok is True
    assert diazed.glare_ok is True
    assert diazed.brightness_ok is True

    boiler = analyze_image_quality((SAMPLE_IMAGES_DIR / "07_gas_boiler_with_tank.jpg").read_bytes())
    assert boiler.blur_ok is True
    assert boiler.glare_ok is True
    assert boiler.brightness_ok is True


def test_inspect_photo_bytes_heuristic_tagging_and_sealed_flag(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "vision_backend", "heuristic")
    raw = (SAMPLE_IMAGES_DIR / "04_hak_closed_cover_glare.jpg").read_bytes()
    photo_check, metrics, mode = inspect_photo_bytes(
        raw,
        filename="04_hak_closed_cover_glare.jpg",
        field_note="HAK verplombt, Deckel zu",
    )
    assert mode == "heuristic"
    assert metrics.glare_ok is False
    assert photo_check.glare_ok is False
    assert photo_check.visual_tag == "house_connection_box_closed_cover"
    assert photo_check.is_sealed is True


# ---------------------------------------------------------------------------
# 3. Offline SLM Deterministic Audit Rules
# ---------------------------------------------------------------------------


def _assert_valid_offline_output(output: OfflineAuditOutput) -> None:
    reparsed = OfflineAuditOutput.model_validate_json(output.model_dump_json())
    assert reparsed == output
    words = output.spoken_prompt.split()
    assert 0 < len(words) < 18, f"spoken_prompt must be <18 words, got {len(words)}: {output.spoken_prompt!r}"


def test_local_slm_vde_ar_n_4100_and_missing_hak_pas() -> None:
    payload = OfflineAuditInput(
        trades_in_scope=[TradeType.PV, TradeType.HEAT_PUMP],
        captured_slots=[],
        available_slots=ALL_TEST_SLOTS,
        photo_check=PhotoCheckInput(
            blur_ok=True,
            glare_ok=True,
            brightness_ok=True,
            visual_tag="meter_cabinet_old_diazed_wood_backing",
        ),
        field_note="ZSK alt, Diazed Schraubsicherungen, kein SLS, kein APZ",
    )
    out = deterministic_offline_audit(payload)
    _assert_valid_offline_output(out)
    assert out.photo_action == PhotoAction.ACCEPT
    assert out.assigned_slot == "photos_meter_cabinet"
    assert any(
        h.code == "METER_CABINET_REPLACEMENT" and h.rule == "VDE-AR-N-4100" and h.risk_eur == 2500
        for h in out.hazards
    )
    assert "photo_house_connection_box" in out.missing_slots
    assert "photo_equipotential_bonding" in out.missing_slots

    # Already captured HAK and PAS should not be re-listed in missing_slots.
    payload_captured = payload.model_copy(
        update={"captured_slots": ["photo_house_connection_box", "photo_equipotential_bonding"]}
    )
    out_captured = deterministic_offline_audit(payload_captured)
    _assert_valid_offline_output(out_captured)
    assert "photo_house_connection_box" not in out_captured.missing_slots
    assert "photo_equipotential_bonding" not in out_captured.missing_slots


def test_local_slm_trgs_519_asbestos_and_missing_closeup_year() -> None:
    payload = OfflineAuditInput(
        trades_in_scope=[TradeType.PV],
        captured_slots=[],
        available_slots=ALL_TEST_SLOTS,
        photo_check=PhotoCheckInput(
            blur_ok=True,
            glare_ok=True,
            brightness_ok=True,
            visual_tag="corrugated_fibre_cement_roof",
        ),
        field_note="Eternit Wellplatten Baujahr 1984",
    )
    out = deterministic_offline_audit(payload)
    _assert_valid_offline_output(out)
    assert out.assigned_slot == "photos_roof_surfaces"
    assert any(
        h.code == "ASBESTOS_SUSPICION" and h.rule == "TRGS-519" and h.risk_eur == 3500
        for h in out.hazards
    )
    assert "photo_roof_tile_closeup" in out.missing_slots
    assert "roof_build_year" in out.missing_slots


def test_local_slm_ta_laerm_distance_access_and_no_tank_rules() -> None:
    # Case 1: Neighbor distance < 3m
    dist_out = deterministic_offline_audit(
        OfflineAuditInput(
            trades_in_scope=[TradeType.HEAT_PUMP],
            available_slots=ALL_TEST_SLOTS,
            photo_check=PhotoCheckInput(visual_tag="heat_pump_outdoor_location"),
            field_note="WP Abstand 2.2m zum Nachbar",
        )
    )
    _assert_valid_offline_output(dist_out)
    assert any(
        h.code == "HEAT_PUMP_CLEARANCE_OR_TANK" and h.rule == "TA-LAERM" and h.risk_eur == 1800
        for h in dist_out.hazards
    )

    # Case 2: Access width < 0.8m
    width_out = deterministic_offline_audit(
        OfflineAuditInput(
            trades_in_scope=[TradeType.HEAT_PUMP],
            available_slots=ALL_TEST_SLOTS,
            photo_check=PhotoCheckInput(visual_tag="gas_boiler_with_tank"),
            field_note="Cellar door width 0.72m narrow passage",
        )
    )
    _assert_valid_offline_output(width_out)
    assert any(h.code == "HEAT_PUMP_CLEARANCE_OR_TANK" for h in width_out.hazards)

    # Case 3: Instantaneous water heater with no tank space
    tank_out = deterministic_offline_audit(
        OfflineAuditInput(
            trades_in_scope=[TradeType.HEAT_PUMP],
            available_slots=ALL_TEST_SLOTS,
            photo_check=PhotoCheckInput(visual_tag="instantaneous_water_heater"),
            field_note="Durchlauferhitzer, kein Platz fuer Speicher",
        )
    )
    _assert_valid_offline_output(tank_out)
    assert any(h.code == "HEAT_PUMP_CLEARANCE_OR_TANK" for h in tank_out.hazards)

    # Case 4: Not flagged when HEAT_PUMP is not in trades_in_scope
    pv_only_out = deterministic_offline_audit(
        OfflineAuditInput(
            trades_in_scope=[TradeType.PV],
            available_slots=ALL_TEST_SLOTS,
            photo_check=PhotoCheckInput(visual_tag="heat_pump_outdoor_location"),
            field_note="WP Abstand 2.2m zum Nachbar",
        )
    )
    _assert_valid_offline_output(pv_only_out)
    assert not any(h.code == "HEAT_PUMP_CLEARANCE_OR_TANK" for h in pv_only_out.hazards)


def test_local_slm_source_conflict_and_closed_cover_sealed_vs_unsealed() -> None:
    conflict_out = deterministic_offline_audit(
        OfflineAuditInput(
            trades_in_scope=[TradeType.PV, TradeType.HEAT_PUMP],
            available_slots=ALL_TEST_SLOTS,
            photo_check=PhotoCheckInput(visual_tag="gas_boiler_with_tank"),
            field_note="Homeowner says only a small under-sink instantaneous heater",
        )
    )
    _assert_valid_offline_output(conflict_out)
    assert conflict_out.source_conflict.has_conflict is True
    assert conflict_out.source_conflict.detail

    unsealed_out = deterministic_offline_audit(
        OfflineAuditInput(
            trades_in_scope=[TradeType.PV],
            available_slots=ALL_TEST_SLOTS,
            photo_check=PhotoCheckInput(
                visual_tag="house_connection_box_closed_cover",
                is_sealed=False,
            ),
            field_note="HAK cover closed, no seal",
        )
    )
    _assert_valid_offline_output(unsealed_out)
    assert unsealed_out.photo_action == PhotoAction.OPEN_COVER_AND_RETAKE

    sealed_out = deterministic_offline_audit(
        OfflineAuditInput(
            trades_in_scope=[TradeType.PV],
            available_slots=ALL_TEST_SLOTS,
            photo_check=PhotoCheckInput(
                visual_tag="house_connection_box_closed_cover",
                is_sealed=True,
            ),
            field_note="HAK verplombt",
        )
    )
    _assert_valid_offline_output(sealed_out)
    assert sealed_out.photo_action == PhotoAction.ASK_MAIN_FUSE_RATING

    blur_out = deterministic_offline_audit(
        OfflineAuditInput(
            trades_in_scope=[TradeType.PV],
            available_slots=ALL_TEST_SLOTS,
            photo_check=PhotoCheckInput(blur_ok=False, visual_tag="meter_cabinet_modern_sls"),
            field_note="Blurry shot",
        )
    )
    _assert_valid_offline_output(blur_out)
    assert blur_out.photo_action == PhotoAction.RETAKE_PHOTO


def test_local_slm_payload_serialization_matches_4_key_distil_contract() -> None:
    open_payload = OfflineAuditInput(
        trades_in_scope=[TradeType.PV],
        available_slots=ALL_TEST_SLOTS,
        photo_check=PhotoCheckInput(
            blur_ok=True,
            glare_ok=True,
            brightness_ok=True,
            visual_tag="meter_cabinet_old_diazed_wood_backing",
            is_sealed=False,
        ),
        field_note="ZSK alt, Diazed, kein SLS",
    )
    open_serialized = json.loads(_serialize_slm_payload(open_payload))
    assert set(open_serialized["photo_check"].keys()) == {
        "blur_ok",
        "glare_ok",
        "brightness_ok",
        "visual_tag",
    }
    assert open_serialized["field_note"] == "ZSK alt, Diazed, kein SLS"

    sealed_payload = OfflineAuditInput(
        trades_in_scope=[TradeType.PV],
        available_slots=ALL_TEST_SLOTS,
        photo_check=PhotoCheckInput(
            visual_tag="house_connection_box_closed_cover",
            is_sealed=True,
        ),
        field_note="HAK cover closed",
    )
    sealed_serialized = json.loads(_serialize_slm_payload(sealed_payload))
    assert "is_sealed" not in sealed_serialized["photo_check"]
    assert "utility cover sealed" in sealed_serialized["field_note"].lower()


# ---------------------------------------------------------------------------
# 4. FastAPI Endpoints & Isolated Embedded ClickHouse Tests
# ---------------------------------------------------------------------------


@pytest.fixture(scope="session")
def isolated_chdb_store(tmp_path_factory: pytest.TempPathFactory):
    """Create a single process-wide temporary chdb store (chdb EmbeddedServer is a singleton)."""
    chdb_dir = tmp_path_factory.mktemp("fieldproof_chdb")
    store = ClickHouseEvalStore(data_dir=chdb_dir)
    yield store, chdb_dir
    if hasattr(store, "_sess") and hasattr(store._sess, "close"):
        store._sess.close()


@pytest.fixture()
def isolated_api(
    isolated_chdb_store: tuple[ClickHouseEvalStore, Path],
    monkeypatch: pytest.MonkeyPatch,
):
    """Provide a TestClient backed by the isolated tmp chdb store and offline keys."""
    store, chdb_dir = isolated_chdb_store
    store._sess.query("TRUNCATE TABLE IF EXISTS fieldproof.eval_runs")
    store._sess.query("TRUNCATE TABLE IF EXISTS fieldproof.override_diffs")

    monkeypatch.setattr(settings, "chdb_data_dir", str(chdb_dir))
    monkeypatch.setattr(settings, "reonic_data_dir", str(SAMPLE_DATA_DIR))
    monkeypatch.setattr(settings, "local_slm_url", "http://127.0.0.1:1/offline-test-disabled")
    monkeypatch.setattr(settings, "vision_backend", "heuristic")
    monkeypatch.setattr(settings, "gemini_api_key", "")
    monkeypatch.setattr(settings, "tavily_api_key", "")
    monkeypatch.setattr(settings, "gradium_api_key", "")
    monkeypatch.setattr(clickhouse_store, "_STORE", store)
    monkeypatch.setattr(visit_store, "_VISIT_STORE", VisitStore())

    from backend.app.main import app

    with TestClient(app) as client:
        yield client, store


def test_health_and_schema_endpoints(isolated_api) -> None:
    client, _ = isolated_api

    health = client.get("/health")
    assert health.status_code == 200
    body = health.json()
    assert body.get("status") in {"ok", "healthy"}

    schema_resp = client.get("/api/schema")
    assert schema_resp.status_code == 200
    parsed = ChecklistSchema.model_validate(schema_resp.json())
    assert parsed.schema_id == "reonic-default"
    assert len(parsed.blocks) >= 5


def test_offline_audit_and_audit_photo_endpoints(isolated_api) -> None:
    client, _ = isolated_api

    audit_payload = OfflineAuditInput(
        trades_in_scope=[TradeType.PV, TradeType.HEAT_PUMP],
        captured_slots=[],
        available_slots=ALL_TEST_SLOTS,
        photo_check=PhotoCheckInput(
            blur_ok=True,
            glare_ok=True,
            brightness_ok=True,
            visual_tag="meter_cabinet_old_diazed_wood_backing",
        ),
        field_note="Diazed fuses on wooden backing, no SLS",
    )
    resp = client.post("/api/offline/audit", json=audit_payload.model_dump(mode="json"))
    assert resp.status_code == 200
    envelope = OfflineAuditEnvelope.model_validate(resp.json())
    assert any(h.code == "METER_CABINET_REPLACEMENT" for h in envelope.audit.hazards)
    assert len(envelope.audit.spoken_prompt.split()) < 18

    # Blurry photo upload via multipart form
    blurry_bytes = (SAMPLE_IMAGES_DIR / "03_meter_cabinet_blurry.jpg").read_bytes()
    photo_resp = client.post(
        "/api/offline/audit-photo",
        files={"file": ("03_meter_cabinet_blurry.jpg", blurry_bytes, "image/jpeg")},
        data={"field_note": "Meter cabinet check"},
    )
    assert photo_resp.status_code == 200
    photo_env = OfflineAuditEnvelope.model_validate(photo_resp.json())
    assert photo_env.audit.photo_action == PhotoAction.RETAKE_PHOTO


@pytest.mark.parametrize(
    ("visit_id", "expected_flags", "expected_conflicts"),
    [
        ("visit_01", {"METER_CABINET_REPLACEMENT", "SOURCE_CONFLICT"}, {"hot_water_supply"}),
        ("visit_02", {"ASBESTOS_SUSPICION", "HEAT_PUMP_CLEARANCE_OR_TANK"}, set()),
        ("visit_03", set(), set()),
        ("visit_04", {"HEAT_PUMP_CLEARANCE_OR_TANK"}, set()),
        (
            "visit_05",
            {"METER_CABINET_REPLACEMENT", "ASBESTOS_SUSPICION", "HEAT_PUMP_CLEARANCE_OR_TANK"},
            set(),
        ),
    ],
)
def test_demo_visits_01_to_05_reconciliation(
    isolated_api,
    visit_id: str,
    expected_flags: set[str],
    expected_conflicts: set[str],
) -> None:
    client, _ = isolated_api

    resp = client.post(f"/api/visits/demo/{visit_id}")
    assert resp.status_code == 200
    result = VisitAuditResult.model_validate(resp.json())
    assert result.visit_id == visit_id

    # Signature MUST NEVER be auto-filled by AI
    sig = result.items["customer_signature"]
    assert sig.value is None
    assert sig.status == ItemStatus.NEEDS_HUMAN

    actual_flags = {f.code for f in result.flags}
    assert expected_flags.issubset(actual_flags)
    if not expected_flags:
        assert actual_flags == set()

    actual_conflicts = {
        k for k, item in result.items.items() if item.status == ItemStatus.CONFLICT
    }
    assert actual_conflicts == expected_conflicts

    if visit_id == "visit_01":
        assert result.items["meter_cabinet_replacement_needed"].value == "Yes"
        assert "photo_equipotential_bonding" in result.items
        assert result.items["photo_equipotential_bonding"].status == ItemStatus.MISSING
    if visit_id == "visit_04":
        assert result.items["distance_to_neighbors"].value == "<5 m"
        assert result.items["photos_meter_cabinet"].status == ItemStatus.MISSING
        assert result.items["photo_house_connection_box"].status == ItemStatus.MISSING


def test_patch_item_preserves_human_locked_and_records_override_diff(isolated_api) -> None:
    client, store = isolated_api

    demo_resp = client.post("/api/visits/demo/visit_01")
    assert demo_resp.status_code == 200

    patch_resp = client.patch(
        "/api/visits/visit_01/items/hot_water_supply",
        json={
            "value": ["Hot water tank"],
            "status": "filled",
            "note": "Confirmed 160L tank in basement photo",
            "lock_human": True,
            "editor": "senior-planner",
        },
    )
    assert patch_resp.status_code == 200
    updated = VisitAuditResult.model_validate(patch_resp.json())
    item = updated.items["hot_water_supply"]
    assert item.human_locked is True
    assert item.value == ["Hot water tank"]
    assert item.status == ItemStatus.FILLED

    # Patching another item must NOT overwrite the previously human_locked item.
    second_patch = client.patch(
        "/api/visits/visit_01/items/project_timeline",
        json={
            "value": "In 2-3 months",
            "status": "filled",
            "lock_human": True,
            "editor": "senior-planner",
        },
    )
    assert second_patch.status_code == 200
    after_second = VisitAuditResult.model_validate(second_patch.json())
    assert after_second.items["hot_water_supply"].human_locked is True
    assert after_second.items["hot_water_supply"].value == ["Hot water tank"]

    # Incremental photo upload must ALSO preserve previously human_locked items.
    photo_bytes = (SAMPLE_IMAGES_DIR / "07_gas_boiler_with_tank.jpg").read_bytes()
    upload_resp = client.post(
        "/api/visits/visit_01/photos",
        files={"file": ("07_gas_boiler_with_tank.jpg", photo_bytes, "image/jpeg")},
        data={"field_note": "Additional heating photo"},
    )
    assert upload_resp.status_code == 200
    after_upload = VisitAuditResult.model_validate(upload_resp.json())
    assert after_upload.items["hot_water_supply"].human_locked is True
    assert after_upload.items["hot_water_supply"].value == ["Hot water tank"]

    # Toggling meter_cabinet_replacement_needed to "No" hides photo_equipotential_bonding via show_if.
    toggle_resp = client.patch(
        "/api/visits/visit_01/items/meter_cabinet_replacement_needed",
        json={"value": "No", "status": "filled", "lock_human": True, "editor": "senior-planner"},
    )
    assert toggle_resp.status_code == 200
    after_toggle = VisitAuditResult.model_validate(toggle_resp.json())
    assert "photo_equipotential_bonding" not in after_toggle.items

    # Override diff must be persisted in isolated ClickHouse store and visible via API.
    diffs = store.list_override_diffs(limit=20)
    assert any(
        d["visit_id"] == "visit_01"
        and d["item_id"] == "hot_water_supply"
        and d["editor"] == "senior-planner"
        for d in diffs
    )

    overrides_resp = client.get("/api/evals/overrides")
    assert overrides_resp.status_code == 200
    overrides_body = overrides_resp.json()
    override_rows = (
        overrides_body
        if isinstance(overrides_body, list)
        else overrides_body.get("overrides", [])
    )
    assert any(row["item_id"] == "hot_water_supply" for row in override_rows)


def test_customer_link_verify_photo_check_and_submit_human_signature(isolated_api) -> None:
    client, _ = isolated_api

    demo_resp = client.post("/api/visits/demo/visit_01")
    assert demo_resp.status_code == 200

    link_resp = client.post("/api/visits/visit_01/customer-link")
    assert link_resp.status_code == 200
    link = CustomerCheckLinkResponse.model_validate(link_resp.json())
    assert link.token
    assert link.visit_id == "visit_01"
    assert link.requires_signature is True
    assert link.signed is False
    assert len(link.pending_items) > 0

    get_resp = client.get(f"/api/verify/{link.token}")
    assert get_resp.status_code == 200
    fetched = CustomerCheckLinkResponse.model_validate(get_resp.json())
    assert fetched.token == link.token
    assert fetched.visit_id == "visit_01"

    # Blurry photo check on Customer Check Link must request retake
    blurry_bytes = (SAMPLE_IMAGES_DIR / "03_meter_cabinet_blurry.jpg").read_bytes()
    blurry_check = client.post(
        f"/api/verify/{link.token}/photo-check",
        files={"file": ("03_meter_cabinet_blurry.jpg", blurry_bytes, "image/jpeg")},
        data={"slot_id": "photos_meter_cabinet"},
    )
    assert blurry_check.status_code == 200
    blurry_json = blurry_check.json()
    assert blurry_json["accepted"] is False
    assert blurry_json["audit"]["photo_action"] == PhotoAction.RETAKE_PHOTO.value

    # Sharp photo check on Customer Check Link must be accepted
    good_bytes = (SAMPLE_IMAGES_DIR / "02_meter_cabinet_modern_sls.jpg").read_bytes()
    check_resp = client.post(
        f"/api/verify/{link.token}/photo-check",
        files={"file": ("02_meter_cabinet_modern_sls.jpg", good_bytes, "image/jpeg")},
        data={"slot_id": "photo_house_connection_box"},
    )
    assert check_resp.status_code == 200
    check_json = check_resp.json()
    assert "audit" in check_json
    assert check_json["accepted"] is True

    # Submit homeowner answers + explicit human signature
    submit_resp = client.post(
        f"/api/verify/{link.token}/submit",
        json={
            "answers": {
                "hot_water_supply": ["Hot water tank"],
                "project_timeline": "ASAP",
            },
            "signature_name": "Markus Weber",
            "signature_data_url": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==",
        },
    )
    assert submit_resp.status_code == 200

    visit_resp = client.get("/api/visits/visit_01")
    assert visit_resp.status_code == 200
    visit_after = VisitAuditResult.model_validate(visit_resp.json())
    sig_item = visit_after.items["customer_signature"]
    assert sig_item.status == ItemStatus.FILLED
    assert sig_item.value is not None

    verify_after = client.get(f"/api/verify/{link.token}")
    assert verify_after.status_code == 200
    assert verify_after.json().get("signed") is True


def test_evals_summary_endpoint_reads_isolated_clickhouse(isolated_api) -> None:
    client, store = isolated_api

    store.insert_eval_run(
        EvalRunRecord(
            run_id="test-run-001",
            visit_id="visit_01",
            model_name="fieldproof-deterministic-v1",
            model_variant="rule_fallback",
            slot_accuracy=1.0,
            hazard_recall=1.0,
            conflict_recall=1.0,
            json_valid_rate=1.0,
            avg_latency_ms=4.2,
        )
    )

    resp = client.get("/api/evals/summary")
    assert resp.status_code == 200
    data = resp.json()
    assert data["engine"] == "clickhouse-chdb"
    assert len(data["by_model"]) == 1
    assert data["by_model"][0]["model_name"] == "fieldproof-deterministic-v1"
    assert len(data["recent_runs"]) == 1
    assert data["recent_runs"][0]["run_id"] == "test-run-001"


async def test_eval_runner_passes_all_ten_visits_in_isolated_chdb(isolated_api) -> None:
    _, store = isolated_api
    from evals.run_evals import DISTIL_HELDOUT_BENCHMARKS, run_all_evals

    summaries, passed, report = await run_all_evals(store=store)
    assert len(summaries) == 10
    assert passed is True
    assert "## FieldProof Evaluation Summary" in report
    assert all(s.slot_accuracy == 1.0 for s in summaries)
    assert all(s.json_valid_rate == 1.0 for s in summaries)
    assert all(s.hazard_recall == 1.0 for s in summaries)
    assert all(s.conflict_recall == 1.0 for s in summaries)

    summary = store.get_eval_summary()
    assert len(summary["recent_runs"]) == 10 + len(DISTIL_HELDOUT_BENCHMARKS)
    by_model = {row["model_name"]: row for row in summary["by_model"]}
    assert "Qwen3.5-0.8B (Base Zero-Shot)" in by_model
    assert "Qwen3.5-2B (Base Zero-Shot)" in by_model
    assert "Qwen3.5-4B (Base Zero-Shot)" in by_model
    assert "Qwen3.5-0.8B (Iter 1 SFT d29d43b7)" in by_model
    assert "Qwen3.5-2B (Iter 1 SFT f29c00d2)" in by_model
    assert "Qwen3.5-2B (Iter 2 SFT f609dded)" in by_model
    assert "Qwen3.5-0.8B (Iter 2 WINNER e4a6aafa)" in by_model
    assert "Qwen3.5-4B (Iter 2 CHAMPION 0f07dac5)" in by_model
    assert "zai.glm-5.3-low-thinking (Distil Teacher)" in by_model


def test_record_distil_benchmarks_idempotent_and_exposed_in_summary(isolated_api) -> None:
    client, store = isolated_api
    from evals.run_evals import record_distil_benchmarks

    first = record_distil_benchmarks(store=store)
    assert len(first) == 9

    # Calling a second time must be idempotent (0 duplicate rows inserted)
    second = record_distil_benchmarks(store=store)
    assert second == []

    resp = client.get("/api/evals/summary")
    assert resp.status_code == 200
    data = resp.json()
    by_model = {row["model_name"]: row for row in data["by_model"]}

    base_08b = by_model["Qwen3.5-0.8B (Base Zero-Shot)"]
    assert base_08b["model_variant"] == "base"
    assert base_08b["runs"] == 1
    assert base_08b["avg_slot_accuracy"] == pytest.approx(0.007, abs=0.001)

    base_2b = by_model["Qwen3.5-2B (Base Zero-Shot)"]
    assert base_2b["model_variant"] == "base"
    assert base_2b["runs"] == 1
    assert base_2b["avg_slot_accuracy"] == pytest.approx(0.037, abs=0.001)

    base_4b = by_model["Qwen3.5-4B (Base Zero-Shot)"]
    assert base_4b["model_variant"] == "base"
    assert base_4b["runs"] == 1
    assert base_4b["avg_slot_accuracy"] == pytest.approx(0.43, abs=0.001)

    iter1_08b = by_model["Qwen3.5-0.8B (Iter 1 SFT d29d43b7)"]
    assert iter1_08b["model_variant"] == "distilled"
    assert iter1_08b["runs"] == 1
    assert iter1_08b["avg_slot_accuracy"] == pytest.approx(0.556, abs=0.001)
    assert iter1_08b["avg_hazard_recall"] == pytest.approx(0.965, abs=0.001)
    assert iter1_08b["avg_conflict_recall"] == pytest.approx(0.92, abs=0.001)
    assert iter1_08b["avg_json_valid_rate"] == pytest.approx(1.0, abs=0.001)

    iter1_2b = by_model["Qwen3.5-2B (Iter 1 SFT f29c00d2)"]
    assert iter1_2b["model_variant"] == "distilled"
    assert iter1_2b["runs"] == 1
    assert iter1_2b["avg_slot_accuracy"] == pytest.approx(0.667, abs=0.001)

    iter2_2b = by_model["Qwen3.5-2B (Iter 2 SFT f609dded)"]
    assert iter2_2b["model_variant"] == "distilled"
    assert iter2_2b["runs"] == 1
    assert iter2_2b["avg_slot_accuracy"] == pytest.approx(0.689, abs=0.001)
    assert iter2_2b["avg_hazard_recall"] == pytest.approx(0.974, abs=0.001)
    assert iter2_2b["avg_conflict_recall"] == pytest.approx(0.92, abs=0.001)
    assert iter2_2b["avg_json_valid_rate"] == pytest.approx(1.0, abs=0.001)

    winner_08b = by_model["Qwen3.5-0.8B (Iter 2 WINNER e4a6aafa)"]
    assert winner_08b["model_variant"] == "distilled"
    assert winner_08b["runs"] == 1
    assert winner_08b["avg_slot_accuracy"] == pytest.approx(0.778, abs=0.001)
    assert winner_08b["avg_hazard_recall"] == pytest.approx(1.0, abs=0.001)
    assert winner_08b["avg_conflict_recall"] == pytest.approx(0.92, abs=0.001)
    assert winner_08b["avg_json_valid_rate"] == pytest.approx(1.0, abs=0.001)

    champion_4b = by_model["Qwen3.5-4B (Iter 2 CHAMPION 0f07dac5)"]
    assert champion_4b["model_variant"] == "distilled"
    assert champion_4b["runs"] == 1
    assert champion_4b["avg_slot_accuracy"] == pytest.approx(0.896, abs=0.001)
    assert champion_4b["avg_hazard_recall"] == pytest.approx(1.0, abs=0.001)
    assert champion_4b["avg_conflict_recall"] == pytest.approx(1.0, abs=0.001)
    assert champion_4b["avg_json_valid_rate"] == pytest.approx(1.0, abs=0.001)

    teacher_row = by_model["zai.glm-5.3-low-thinking (Distil Teacher)"]
    assert teacher_row["runs"] == 1
    assert teacher_row["avg_slot_accuracy"] == pytest.approx(0.796, abs=0.001)
    assert teacher_row["avg_hazard_recall"] == pytest.approx(0.996, abs=0.001)
    assert teacher_row["avg_conflict_recall"] == pytest.approx(1.0, abs=0.001)
    assert teacher_row["avg_json_valid_rate"] == pytest.approx(1.0, abs=0.001)


# ---------------------------------------------------------------------------
# 5. Real Reonic Challenge Pack Adapter (parts[], conditionalAction, Transcripts)
# ---------------------------------------------------------------------------


def test_real_reonic_schema_parts_options_and_multipart_images(tmp_path: Path) -> None:
    assert REAL_REONIC_DIR.is_dir()
    schema = load_schema_from_dir(REAL_REONIC_DIR)
    assert len(schema.blocks) == 4

    all_items = [
        item
        for block in schema.blocks
        for seg in block.segments
        for item in seg.items
    ]
    assert len(all_items) == 78

    choice_items = [it for it in all_items if it.type in {ItemType.RADIO, ItemType.CHECKBOX}]
    assert len(choice_items) == 23
    assert all(len(it.options) > 0 for it in choice_items)

    image_items = [it for it in all_items if it.type == ItemType.IMAGE]
    assert len(image_items) == 18
    assert sum(1 for it in image_items if it.required) >= 10

    sig_items = [it for it in all_items if it.type == ItemType.SIGNATURE]
    assert len(sig_items) == 7

    empty = build_empty_filled_items(schema, list(TradeType))
    for sig in sig_items:
        assert empty[sig.id].value is None
        assert empty[sig.id].status == ItemStatus.NEEDS_HUMAN

    # Fallback filename: directory containing only checklist.example.en.json loads cleanly
    fallback_dir = tmp_path / "reonic_fallback"
    (fallback_dir / "checklist").mkdir(parents=True)
    src = REAL_REONIC_DIR / "checklist" / "checklist.example.en.json"
    (fallback_dir / "checklist" / "checklist.example.en.json").write_text(
        src.read_text(encoding="utf-8"),
        encoding="utf-8",
    )
    loaded_fallback = load_schema_from_dir(fallback_dir)
    assert len(loaded_fallback.blocks) == 4


def test_reonic_conditional_action_show_hide_and_h360_installation_types() -> None:
    raw = {
        "type": "h360Installation",
        "blocks": [
            {
                "id": "b1",
                "title": "Installation",
                "segments": [
                    {
                        "id": "s1",
                        "title": "Controls",
                        "items": [
                            {
                                "id": "q_replace",
                                "title": "Replace cabinet?",
                                "type": "Radio",
                                "parts": [
                                    {"id": "p_yes", "text": "Yes"},
                                    {"id": "p_no", "text": "No"},
                                ],
                            },
                            {
                                "id": "shown_on_yes",
                                "title": "PAS Photo",
                                "type": "Image",
                                "conditionalAction": {
                                    "action": "show",
                                    "condition": {
                                        "type": "partFilled",
                                        "filled": True,
                                        "itemId": "q_replace",
                                        "partId": "p_yes",
                                    },
                                },
                            },
                            {
                                "id": "hidden_on_yes",
                                "title": "Legacy Note",
                                "type": "Freetext",
                                "conditionalAction": {
                                    "action": "hide",
                                    "condition": {
                                        "type": "partFilled",
                                        "filled": True,
                                        "itemId": "q_replace",
                                        "partId": "p_yes",
                                    },
                                },
                            },
                            {"id": "d_layout", "title": "Layout", "type": "PlannedLayout"},
                            {"id": "d_sheets", "title": "Sheets", "type": "Datasheets"},
                            {"id": "d_bom", "title": "BOM", "type": "ComponentList"},
                            {"id": "d_circuit", "title": "Circuit", "type": "CircuitPlan"},
                        ],
                    }
                ],
            }
        ],
    }
    schema = load_schema_from_dict(raw)

    when_no = {
        it.id
        for _, _, it in collect_active_items(schema, [TradeType.PV], {"q_replace": "No"})
    }
    assert "shown_on_yes" not in when_no
    assert "hidden_on_yes" in when_no

    when_yes = {
        it.id
        for _, _, it in collect_active_items(schema, [TradeType.PV], {"q_replace": "Yes"})
    }
    assert "shown_on_yes" in when_yes
    assert "hidden_on_yes" not in when_yes

    empty = build_empty_filled_items(schema, [TradeType.PV], {})
    for disp_id in ("d_layout", "d_sheets", "d_bom", "d_circuit"):
        assert empty[disp_id].type == ItemType.DESCRIPTION
        assert empty[disp_id].status == ItemStatus.UNTOUCHED


def test_real_reonic_transcripts_and_api_endpoints(isolated_api) -> None:
    client, _ = isolated_api

    # Direct loader check on all 3 real Reonic transcripts
    for idx in (1, 2, 3):
        tpath = REAL_REONIC_DIR / "transcripts" / f"transcript-{idx}.json"
        meeting_name, segs, trades = load_reonic_transcript(tpath)
        assert meeting_name
        assert len(segs) > 100
        assert len(trades) >= 1
        assert all(s.speaker in {"consultant", "homeowner"} for s in segs)

    pack_resp = client.get("/api/reonic/real-pack")
    assert pack_resp.status_code == 200
    pack = pack_resp.json()
    assert pack["available"] is True
    assert pack["photos_count"] == 48
    assert pack["image_slots_count"] == 18
    assert pack["signature_slots_count"] == 7
    assert len(pack["transcripts"]) == 3

    schema_resp = client.get("/api/reonic/real-pack/schema")
    assert schema_resp.status_code == 200
    real_schema = ChecklistSchema.model_validate(schema_resp.json())
    assert len(real_schema.blocks) == 4

    for idx in (1, 2, 3):
        visit_resp = client.post(f"/api/visits/reonic/{idx}?max_photos=3")
        assert visit_resp.status_code == 200
        visit = VisitAuditResult.model_validate(visit_resp.json())
        assert visit.visit_id == f"reonic_transcript_{idx}"
        assert visit.filled_count > 0

        sig_items = [it for it in visit.items.values() if it.type == ItemType.SIGNATURE]
        assert len(sig_items) == 7
        assert all(it.value is None and it.status == ItemStatus.NEEDS_HUMAN for it in sig_items)

    missing_resp = client.post("/api/visits/reonic/99")
    assert missing_resp.status_code == 404


def test_reonic_extended_trades_and_infrastructure_hazards() -> None:
    payload = OfflineAuditInput(
        trades_in_scope=[TradeType.PV, TradeType.HEMS, TradeType.GRID_REGISTRATION],
        captured_slots=[],
        available_slots=["wall_penetration_inside", "wall_penetration_outside", "photos_meter_cabinet"],
        photo_check=PhotoCheckInput(
            blur_ok=True,
            glare_ok=True,
            brightness_ok=True,
            visual_tag="wall_penetration_inside",
        ),
        field_note="Weisse Wanne basement, kein Leerrohr, kein WLAN near ZSK and existing balcony solar.",
    )
    out = deterministic_offline_audit(payload)
    codes = {h.code for h in out.hazards}
    rules = {h.rule for h in out.hazards}
    assert out.assigned_slot == "wall_penetration_inside"
    assert {"CABLE_ROUTING_PENETRATION", "INTERNET_CONTROL_BOX", "EXISTING_SYSTEM_CONFLICT"}.issubset(codes)
    assert {"DIN-18015", "ENWG-14A", "VDE-AR-N-4105"}.issubset(rules)
    assert "wall_penetration_inside" in out.missing_slots
    assert "wall_penetration_outside" in out.missing_slots


def test_reconcile_emits_cable_internet_and_existing_system_flags(isolated_api) -> None:
    client, _ = isolated_api
    resp = client.post(
        "/api/visits/reconcile",
        json={
            "visit_id": "test_infra_flags",
            "customer_name": "Infra Check",
            "address": "Kabelweg 4, Berlin",
            "trades_in_scope": ["PV", "HEMS", "GRID_REGISTRATION"],
            "photos": [],
            "transcript": [],
            "voice_notes": [
                "No empty conduit from roof to cellar, no LAN or Wi-Fi for Steuerbox, customer has balcony solar."
            ],
        },
    )
    assert resp.status_code == 200
    audit = VisitAuditResult.model_validate(resp.json())
    flag_codes = {f.code for f in audit.flags}
    assert {"CABLE_ROUTING_PENETRATION", "INTERNET_CONTROL_BOX", "EXISTING_SYSTEM_CONFLICT"}.issubset(flag_codes)
    for flag in audit.flags:
        if flag.code in {"CABLE_ROUTING_PENETRATION", "INTERNET_CONTROL_BOX", "EXISTING_SYSTEM_CONFLICT"}:
            assert len(flag.citations) >= 1


def _make_finger_lens_jpeg() -> bytes:
    im = Image.new("RGB", (480, 360), (43, 45, 52))
    d = ImageDraw.Draw(im)
    d.rectangle([60, 30, 420, 330], fill=(71, 85, 105), outline=(226, 232, 240), width=4)
    for x in range(100, 380, 28):
        d.line([(x, 80), (x, 280)], fill=(241, 245, 249), width=3)
    finger = Image.new("RGBA", (480, 360), (0, 0, 0, 0))
    df = ImageDraw.Draw(finger)
    df.ellipse([-40, -35, 165, 145], fill=(214, 152, 124, 255))
    finger = finger.filter(ImageFilter.GaussianBlur(radius=8))
    out = Image.alpha_composite(im.convert("RGBA"), finger).convert("RGB")
    buf = io.BytesIO()
    out.save(buf, format="JPEG", quality=92)
    return buf.getvalue()


def _make_plate_jpeg(blurred: bool) -> bytes:
    im = Image.new("RGB", (480, 360), (30, 41, 59))
    d = ImageDraw.Draw(im)
    d.rectangle([30, 24, 450, 336], fill=(51, 65, 85), outline=(248, 250, 252), width=5)
    plate = Image.new("RGB", (300, 160), (241, 245, 249))
    dp = ImageDraw.Draw(plate)
    for row_y in [14, 48, 82, 116]:
        for cx in range(18, 280, 14):
            dp.rectangle([cx, row_y, cx + 8, row_y + 22], fill=(15, 23, 42))
    if blurred:
        plate = plate.filter(ImageFilter.GaussianBlur(radius=3.5))
    im.paste(plate, (90, 95))
    buf = io.BytesIO()
    im.save(buf, format="JPEG", quality=92)
    return buf.getvalue()


def test_deterministic_finger_obstruction_and_blurred_plate_gates() -> None:
    finger_metrics = analyze_image_quality(_make_finger_lens_jpeg())
    assert finger_metrics.blur_ok is True
    assert finger_metrics.obstruction_ok is False
    assert finger_metrics.obstruction_score >= 0.72

    blurred_metrics = analyze_image_quality(_make_plate_jpeg(blurred=True))
    assert blurred_metrics.blur_ok is True
    assert blurred_metrics.text_legible_ok is False

    crisp_metrics = analyze_image_quality(_make_plate_jpeg(blurred=False))
    assert crisp_metrics.obstruction_ok is True
    assert crisp_metrics.text_legible_ok is True

    slot = ChecklistItem(id="photos_meter_cabinet", label="Meter Cabinet", type=ItemType.IMAGE)
    stage1_finger = _deterministic_stage1_photo(
        SiteVisitPhotoInput(
            filename="10_finger_on_lens.jpg",
            obstruction_ok=finger_metrics.obstruction_ok,
            text_legible_ok=finger_metrics.text_legible_ok,
        ),
        [slot],
    )
    assert stage1_finger.quality.usable is False
    assert "lens_obstruction" in stage1_finger.quality.issues

    stage1_blur = _deterministic_stage1_photo(
        SiteVisitPhotoInput(
            filename="11_blurred_serial_plate.jpg",
            obstruction_ok=blurred_metrics.obstruction_ok,
            text_legible_ok=blurred_metrics.text_legible_ok,
        ),
        [slot],
    )
    assert stage1_blur.quality.usable is False
    assert "blurry_text" in stage1_blur.quality.issues


async def test_local_slm_short_circuits_failed_quality_without_llm_call(monkeypatch: pytest.MonkeyPatch) -> None:
    import httpx

    async def fail_if_called(*args, **kwargs):
        raise AssertionError("llama-server HTTP call should not execute on failed photo quality")

    monkeypatch.setattr(httpx.AsyncClient, "post", fail_if_called)

    payload_finger = OfflineAuditInput(
        trades_in_scope=[TradeType.PV],
        available_slots=ALL_TEST_SLOTS,
        photo_check=PhotoCheckInput(
            blur_ok=True,
            glare_ok=True,
            brightness_ok=True,
            obstruction_ok=False,
            text_legible_ok=True,
            visual_tag="meter_cabinet_modern_sls",
        ),
        field_note="Meter cabinet shot",
    )
    serialized = json.loads(_serialize_slm_payload(payload_finger))
    assert set(serialized["photo_check"].keys()) == {"blur_ok", "glare_ok", "brightness_ok", "visual_tag"}

    env = await run_offline_audit(payload_finger)
    assert env.engine_mode == "rule_fallback"
    assert env.model_name == "fieldproof-deterministic-gate"
    assert env.audit.photo_action == PhotoAction.RETAKE_PHOTO
    assert "finger" in env.audit.spoken_prompt.lower()


def test_gradium_audio_mime_derivation_for_chrome_and_ios() -> None:
    assert resolve_audio_mime_type("field-note.webm") == "audio/webm"
    assert resolve_audio_mime_type("ios-safari.mp4") == "audio/mp4"
    assert resolve_audio_mime_type("capacitor.m4a") == "audio/mp4"
    assert resolve_audio_mime_type("voice.ogg") == "audio/ogg"
    assert resolve_audio_mime_type("clip.wav") == "audio/wav"


def test_hybrid_worker_photo_sync_and_end_of_visit_reconcile(isolated_api) -> None:
    client, _ = isolated_api
    raw = (SAMPLE_IMAGES_DIR / "01_meter_cabinet_old_diazed.jpg").read_bytes()

    sync_resp = client.post(
        "/api/visits/visit_01/photos?run_gemini=false",
        files={"file": ("01_meter_cabinet_old_diazed.jpg", raw, "image/jpeg")},
        data={"field_note": "ZSK alt, Diazed, kein SLS"},
    )
    assert sync_resp.status_code == 200
    synced = VisitAuditResult.model_validate(sync_resp.json())
    assert synced.visit_id == "visit_01"

    rec_resp = client.post(
        "/api/visits/visit_01/reconcile",
        json={
            "voice_notes": ["Bestands-PV vorhanden, kein LAN im Keller fuer Steuerbox."],
            "email_notes": ["Homeowner email: roof tiles may be pre-1990"],
        },
    )
    assert rec_resp.status_code == 200
    reconciled = VisitAuditResult.model_validate(rec_resp.json())
    assert reconciled.visit_id == "visit_01"
    codes = {f.code for f in reconciled.flags}
    assert "METER_CABINET_REPLACEMENT" in codes
    assert "EXISTING_SYSTEM_CONFLICT" in codes
    assert "INTERNET_CONTROL_BOX" in codes


# ---------------------------------------------------------------------------
# 6. Local Offline CLIP Pixel Vision, Smart Auto-File & Unrelated Photo Warning
# ---------------------------------------------------------------------------


def test_offline_audit_photo_smart_auto_refile_on_slot_mismatch(isolated_api) -> None:
    client, _ = isolated_api
    meter_bytes = (SAMPLE_IMAGES_DIR / "01_meter_cabinet_old_diazed.jpg").read_bytes()

    # Uploading a meter cabinet photo when consultant selected photos_roof_surfaces auto-refiles non-blockingly.
    mismatch_resp = client.post(
        "/api/offline/audit-photo",
        files={"file": ("01_meter_cabinet_old_diazed.jpg", meter_bytes, "image/jpeg")},
        data={
            "expected_slot": "photos_roof_surfaces",
            "trades_in_scope": "PV,HEAT_PUMP",
        },
    )
    assert mismatch_resp.status_code == 200
    env = OfflineAuditEnvelope.model_validate(mismatch_resp.json())
    assert env.expected_slot == "photos_roof_surfaces"
    assert env.slot_mismatch is True
    assert env.auto_refiled_to == "photos_meter_cabinet"
    assert env.audit.assigned_slot == "photos_meter_cabinet"
    assert env.unrelated_subject is False
    assert env.advisory_warning is not None
    assert "photos_meter_cabinet" in env.advisory_warning
    assert "photos_roof_surfaces" in env.advisory_warning

    # Uploading to the matching slot emits zero mismatch warning.
    match_resp = client.post(
        "/api/offline/audit-photo",
        files={"file": ("01_meter_cabinet_old_diazed.jpg", meter_bytes, "image/jpeg")},
        data={
            "expected_slot": "photos_meter_cabinet",
            "trades_in_scope": "PV,HEAT_PUMP",
        },
    )
    assert match_resp.status_code == 200
    matched_env = OfflineAuditEnvelope.model_validate(match_resp.json())
    assert matched_env.slot_mismatch is False
    assert matched_env.auto_refiled_to is None
    assert matched_env.advisory_warning is None


def test_offline_audit_photo_unrelated_subject_non_blocking_warning_and_note_override(
    isolated_api,
) -> None:
    client, _ = isolated_api
    img_bytes = (SAMPLE_IMAGES_DIR / "02_meter_cabinet_modern_sls.jpg").read_bytes()

    # Unrelated subject emits non-blocking advisory warning and resets assigned_slot to unknown.
    unrel_resp = client.post(
        "/api/offline/audit-photo",
        files={"file": ("office_desk_selfie.jpg", img_bytes, "image/jpeg")},
        data={
            "expected_slot": "photos_meter_cabinet",
            "trades_in_scope": "PV",
        },
    )
    assert unrel_resp.status_code == 200
    unrel = OfflineAuditEnvelope.model_validate(unrel_resp.json())
    assert unrel.unrelated_subject is True
    assert unrel.audit.assigned_slot == "unknown"
    assert unrel.slot_mismatch is False
    assert unrel.advisory_warning is not None
    assert "keep anyway" in unrel.advisory_warning.lower()

    # Explicit consultant domain note overrides unrelated subject flag.
    override_resp = client.post(
        "/api/offline/audit-photo",
        files={"file": ("office_desk_selfie.jpg", img_bytes, "image/jpeg")},
        data={
            "visual_tag": "unrelated_non_site_photo",
            "field_note": "ZSK Diazed meter cabinet check",
            "trades_in_scope": "PV",
        },
    )
    assert override_resp.status_code == 200
    overridden = OfflineAuditEnvelope.model_validate(override_resp.json())
    assert overridden.unrelated_subject is False


def test_local_clip_pixel_vision_on_real_reonic_images(
    isolated_api,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, _ = isolated_api
    monkeypatch.setattr(settings, "vision_backend", "clip")

    meter_path = REAL_REONIC_DIR / "images" / "Gemini_Generated_Image_dick59dick59dick.jpeg"
    resp = client.post(
        "/api/offline/audit-photo",
        files={"file": ("IMG_opaque_meter.jpg", meter_path.read_bytes(), "image/jpeg")},
        data={
            "expected_slot": "photos_roof_surfaces",
            "trades_in_scope": "PV,HEAT_PUMP",
        },
    )
    assert resp.status_code == 200
    env = OfflineAuditEnvelope.model_validate(resp.json())

    if env.vision_mode == "clip":
        # Running locally with optional [vision] extra: verify real pixel CLIP + Smart Auto-File!
        assert env.vision_confidence is not None and env.vision_confidence >= 0.4
        assert env.slot_mismatch is True
        assert env.auto_refiled_to == "photos_meter_cabinet"
        assert env.unrelated_subject is False

        # Verify CLIP rejects unrelated non-site smiley image with non-blocking warning
        img = Image.new("RGB", (400, 400), (245, 220, 180))
        draw = ImageDraw.Draw(img)
        draw.ellipse((110, 90, 290, 270), fill=(255, 210, 80), outline=(40, 30, 20), width=5)
        draw.ellipse((155, 145, 180, 170), fill=(30, 30, 30))
        draw.ellipse((220, 145, 245, 170), fill=(30, 30, 30))
        draw.arc((155, 180, 245, 240), 0, 180, fill=(30, 30, 30), width=5)
        buf = io.BytesIO()
        img.save(buf, format="JPEG")
        unrel_resp = client.post(
            "/api/offline/audit-photo",
            files={"file": ("IMG_random.jpg", buf.getvalue(), "image/jpeg")},
            data={"expected_slot": "photos_meter_cabinet", "trades_in_scope": "PV"},
        )
        assert unrel_resp.status_code == 200
        unrel_env = OfflineAuditEnvelope.model_validate(unrel_resp.json())
        assert unrel_env.vision_mode == "clip"
        assert unrel_env.unrelated_subject is True
        assert unrel_env.audit.assigned_slot == "unknown"
        assert unrel_env.advisory_warning is not None

        # Verify house exterior with pitched PV roof (1q04fs) classifies as photos_roof_surfaces,
        # while narrow side-yard boundary (5cq8xi) stays photo_heat_pump_location.
        pv_roof_path = REAL_REONIC_DIR / "images" / "Gemini_Generated_Image_1q04fs1q04fs1q04.jpeg"
        pv_roof_resp = client.post(
            "/api/offline/audit-photo",
            files={"file": ("IMG_pv_roof.jpg", pv_roof_path.read_bytes(), "image/jpeg")},
            data={"trades_in_scope": "PV,HEAT_PUMP"},
        )
        assert pv_roof_resp.status_code == 200
        pv_roof_env = OfflineAuditEnvelope.model_validate(pv_roof_resp.json())
        assert pv_roof_env.audit.assigned_slot == "photos_roof_surfaces"

        hp_yard_path = REAL_REONIC_DIR / "images" / "Gemini_Generated_Image_5cq8xi5cq8xi5cq8.jpeg"
        hp_yard_resp = client.post(
            "/api/offline/audit-photo",
            files={"file": ("IMG_hp_yard.jpg", hp_yard_path.read_bytes(), "image/jpeg")},
            data={"trades_in_scope": "PV,HEAT_PUMP"},
        )
        assert hp_yard_resp.status_code == 200
        hp_yard_env = OfflineAuditEnvelope.model_validate(hp_yard_resp.json())
        assert hp_yard_env.audit.assigned_slot == "photo_heat_pump_location"
    else:
        # CI without torch/transformers: verify graceful fallback to heuristic with zero errors.
        assert env.vision_mode == "heuristic"


def test_clickhouse_store_handles_chdb_lock_contention_without_500(
    isolated_api,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, store = isolated_api

    # Populate cached summary first
    first = client.get("/api/evals/summary")
    assert first.status_code == 200
    assert first.json()["engine"] == "clickhouse-chdb"

    # Simulate concurrent CLI evals/run_evals.py holding chdb's exclusive file lock
    def _locked_query(*_args, **_kwargs):
        raise RuntimeError("DB::Exception: Cannot lock file backend/data/chdb/status: Resource temporarily unavailable")

    monkeypatch.setattr(store, "_query_json", _locked_query)

    summary_resp = client.get("/api/evals/summary")
    assert summary_resp.status_code == 200
    body = summary_resp.json()
    assert body["engine"] == "clickhouse-chdb"
    assert body.get("lock_busy") is True

    overrides_resp = client.get("/api/evals/overrides")
    assert overrides_resp.status_code == 200
    assert isinstance(overrides_resp.json(), list)


# ---------------------------------------------------------------------------
# 7. Extended Visits 06-10 & All 6 Partner Integrations Verification
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("visit_id", "expected_flags", "expected_conflicts", "expected_missing"),
    [
        (
            "visit_06",
            {"CABLE_ROUTING_PENETRATION", "INTERNET_CONTROL_BOX"},
            set(),
            {"photo_house_connection_box"},
        ),
        (
            "visit_07",
            {"HEAT_PUMP_CLEARANCE_OR_TANK", "EXISTING_SYSTEM_CONFLICT"},
            set(),
            {"photo_house_connection_box"},
        ),
        (
            "visit_08",
            {"METER_CABINET_REPLACEMENT", "SOURCE_CONFLICT"},
            {"meter_cabinet_replacement_needed"},
            {"photo_house_connection_box", "photo_equipotential_bonding", "photo_wallbox_location"},
        ),
        (
            "visit_09",
            {"ASBESTOS_SUSPICION", "EXISTING_SYSTEM_CONFLICT", "SOURCE_CONFLICT"},
            {"roof_tile_type"},
            {"photos_meter_cabinet", "photo_roof_tile_closeup"},
        ),
        (
            "visit_10",
            {
                "METER_CABINET_REPLACEMENT",
                "HEAT_PUMP_CLEARANCE_OR_TANK",
                "CABLE_ROUTING_PENETRATION",
                "INTERNET_CONTROL_BOX",
                "EXISTING_SYSTEM_CONFLICT",
            },
            set(),
            {"photo_house_connection_box", "photo_equipotential_bonding", "photo_heat_pump_location"},
        ),
    ],
)
def test_demo_visits_06_to_10_reconciliation(
    isolated_api,
    visit_id: str,
    expected_flags: set[str],
    expected_conflicts: set[str],
    expected_missing: set[str],
) -> None:
    client, _ = isolated_api

    resp = client.post(f"/api/visits/demo/{visit_id}")
    assert resp.status_code == 200
    result = VisitAuditResult.model_validate(resp.json())
    assert result.visit_id == visit_id

    # Signature MUST NEVER be auto-filled by AI on any visit
    sig = result.items["customer_signature"]
    assert sig.value is None
    assert sig.status == ItemStatus.NEEDS_HUMAN

    actual_flags = {f.code for f in result.flags}
    assert expected_flags.issubset(actual_flags)

    actual_conflicts = {
        k for k, item in result.items.items() if item.status == ItemStatus.CONFLICT
    }
    assert actual_conflicts == expected_conflicts

    for slot_id in expected_missing:
        assert slot_id in result.items
        assert result.items[slot_id].status == ItemStatus.MISSING


def test_reonic_partner_schema_and_pack_contract(isolated_api) -> None:
    client, _ = isolated_api
    schema_resp = client.get("/api/reonic/real-pack/schema")
    assert schema_resp.status_code == 200
    schema = ChecklistSchema.model_validate(schema_resp.json())
    all_items = collect_active_items(schema, list(TradeType), {})
    fillable = list_fillable_slot_ids(schema, list(TradeType), {})
    assert len(all_items) == 78
    assert len(fillable) == 57

    pack_resp = client.get("/api/reonic/real-pack")
    assert pack_resp.status_code == 200
    pack = pack_resp.json()
    assert pack["available"] is True
    assert pack["photos_count"] == 48
    assert pack["image_slots_count"] == 18
    assert pack["signature_slots_count"] == 7
    assert len(pack["transcripts"]) == 3


async def test_distil_labs_verplombt_and_live_http_contract(monkeypatch: pytest.MonkeyPatch) -> None:
    import httpx

    v1_job = json.loads((REPO_ROOT / "distil" / "dataset-uploads" / "v1" / "job_description.json").read_text())
    v2_job = json.loads((REPO_ROOT / "distil" / "dataset-uploads" / "v2" / "job_description.json").read_text())
    assert "task_description" in v1_job and "HEMS" in v2_job["task_description"]

    verplombt_payload = OfflineAuditInput(
        trades_in_scope=[TradeType.PV, TradeType.HEMS],
        captured_slots=["photos_meter_cabinet"],
        available_slots=ALL_TEST_SLOTS,
        photo_check=PhotoCheckInput(
            blur_ok=True,
            glare_ok=True,
            brightness_ok=True,
            visual_tag="house_connection_box_closed_cover",
            is_sealed=False,
        ),
        field_note="HAK ist verplombt, darf nicht geoeffnet werden",
    )
    det_out = deterministic_offline_audit(verplombt_payload)
    assert det_out.photo_action == PhotoAction.ASK_MAIN_FUSE_RATING

    class _FakeResp:
        def __init__(self, status_code: int, payload: dict) -> None:
            self.status_code = status_code
            self._payload = payload

        def raise_for_status(self) -> None:
            if self.status_code >= 400:
                raise httpx.HTTPStatusError("err", request=None, response=None)  # type: ignore[arg-type]

        def json(self) -> dict:
            return self._payload

    async def fake_post_ok(*_args, **_kwargs):
        return _FakeResp(
            200,
            {
                "model": "fieldproof-qwen3.5-0.8b-iter2-q6_k.gguf",
                "choices": [
                    {
                        "message": {
                            "content": json.dumps(
                                {
                                    "assigned_slot": "photo_house_connection_box",
                                    "photo_action": "ASK_MAIN_FUSE_RATING",
                                    "hazards": [],
                                    "source_conflict": {"has_conflict": False, "detail": None},
                                    "missing_slots": [],
                                    "spoken_prompt": "Sealed HAK cover; ask homeowner for main fuse rating.",
                                }
                            )
                        }
                    }
                ],
            },
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post_ok)
    live_env = await run_offline_audit(verplombt_payload)
    assert live_env.engine_mode == "distil_slm"
    assert live_env.audit.photo_action == PhotoAction.ASK_MAIN_FUSE_RATING

    async def fake_post_bad_json(*_args, **_kwargs):
        return _FakeResp(200, {"choices": [{"message": {"content": "not-json"}}]})

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post_bad_json)
    fallback_env = await run_offline_audit(verplombt_payload)
    assert fallback_env.engine_mode == "rule_fallback"
    assert fallback_env.audit.photo_action == PhotoAction.ASK_MAIN_FUSE_RATING


def test_gemini_pipeline_live_mock_and_signature_human_lock_invariants(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from backend.app.services import gemini_pipeline
    from contracts.schemas import FilledChecklistItem, TranscriptSegment, VisitReconcileRequest

    monkeypatch.setattr(settings, "gemini_api_key", "fake-test-key")

    def fake_call(system_instruction: str, input_payload, response_schema: dict) -> str:
        if "PhotoStage1Result" in system_instruction:
            return json.dumps(
                {
                    "filename": "08_hp.jpg",
                    "quality": {"usable": True, "issues": []},
                    "matched_image_slots": ["photo_heat_pump_location"],
                    "visible_facts": [
                        {
                            "fact_key": "heat_pump_clearance",
                            "observed_value": "R290 unit within 0.7 m of basement light well",
                            "confidence": 0.91,
                        }
                    ],
                    "hazard_clues": ["R290 Schutzbereich 0.7 m from Lichtschacht"],
                }
            )
        if "Stage2TranscriptResult" in system_instruction:
            return json.dumps(
                {
                    "claims": [
                        {
                            "topic": "neighbor_distance",
                            "claim_value": "2.4 m",
                            "speaker": "consultant",
                            "segment": 1,
                            "quote": "R290 unit is 2.4 m from boundary and 0.7 m from Lichtschacht",
                            "certainty": "definite",
                        }
                    ]
                }
            )
        # Stage 3/4 mock maliciously tries to auto-fill customer_signature and overwrite locked item
        return json.dumps(
            {
                "items": [
                    {
                        "item_id": "customer_signature",
                        "value": "AI Signed",
                        "status": "filled",
                    },
                    {
                        "item_id": "project_timeline",
                        "value": "Later",
                        "status": "filled",
                    },
                    {
                        "item_id": "distance_to_neighbors",
                        "value": "<5 m",
                        "status": "filled",
                    },
                ],
                "hazard_codes": ["HEAT_PUMP_CLEARANCE_OR_TANK"],
            }
        )

    monkeypatch.setattr(gemini_pipeline, "_call_gemini_interaction", fake_call)
    schema = load_schema_from_dir(SAMPLE_DATA_DIR)
    locked_items = {
        "project_timeline": FilledChecklistItem(
            item_id="project_timeline",
            label="Timeline",
            type=ItemType.RADIO,
            block_id="general",
            segment_id="g0",
            value="ASAP",
            status=ItemStatus.FILLED,
            human_locked=True,
        )
    }
    req = VisitReconcileRequest(
        visit_id="gemini_mock_visit",
        trades_in_scope=[TradeType.PV, TradeType.HEAT_PUMP, TradeType.HEMS],
        photos=[SiteVisitPhotoInput(filename="08_hp.jpg", visual_tag="heat_pump_outdoor_location")],
        transcript=[
            TranscriptSegment(
                segment=1,
                speaker="consultant",
                text="R290 unit is 2.4 m from boundary and 0.7 m from Lichtschacht",
            )
        ],
        voice_notes=[],
    )
    res = gemini_pipeline.reconcile_visit(req, schema=schema, existing_items=locked_items, use_live_gemini=True)
    assert res.pipeline_mode == "gemini_live"
    assert res.items["customer_signature"].value is None
    assert res.items["customer_signature"].status == ItemStatus.NEEDS_HUMAN
    assert res.items["project_timeline"].value == "ASAP"
    assert res.items["project_timeline"].human_locked is True
    assert "HEAT_PUMP_CLEARANCE_OR_TANK" in {f.code for f in res.flags}


def test_gradium_stt_tts_and_ws_partner_contracts(
    isolated_api,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import httpx

    from backend.app.services import gradium_stream, gradium_voice

    client, _ = isolated_api

    # 1. Offline fallback STT + TTS via FastAPI endpoints
    stt_off = client.post(
        "/api/voice/transcribe",
        files={"file": ("note.wav", b"not-a-wav", "audio/wav")},
        data={"fallback_text": "ZSK alt, HAK verplombt"},
    )
    assert stt_off.status_code == 200
    assert stt_off.json()["mode"] == "offline_fallback"
    assert stt_off.json()["text"] == "ZSK alt, HAK verplombt"

    tts_off = client.post("/api/voice/speak", json={"text": "Retake photo clearly."})
    assert tts_off.status_code == 200
    assert tts_off.json()["mode"] == "browser_speech_fallback"

    # 2. Mocked live Gradium TTS response
    class _TtsResp:
        def __init__(self) -> None:
            self.status_code = 200
            self.content = b"RIFFdemo"
            self.headers = {"content-type": "audio/wav"}

    async def fake_tts_post(*_args, **_kwargs):
        return _TtsResp()

    monkeypatch.setattr(settings, "gradium_api_key", "fake-gradium-key")
    monkeypatch.setattr(httpx.AsyncClient, "post", fake_tts_post)
    tts_live = client.post("/api/voice/speak", json={"text": "Ask homeowner for main fuse rating."})
    assert tts_live.status_code == 200
    assert tts_live.json()["mode"] == "gradium_live"
    assert tts_live.json()["audio_base64"] is not None

    # 3. WebSocket URL contract
    monkeypatch.setattr(settings, "gradium_api_base", "https://api.gradium.ai/api")
    assert gradium_stream.stt_ws_url() == "wss://api.gradium.ai/api/speech/asr"
    assert gradium_voice.normalize_language("DE") == "de"


def test_clickhouse_partner_eval_and_override_escaping(isolated_api) -> None:
    from contracts.schemas import OverrideDiffRecord

    _, store = isolated_api
    store.insert_override_diff(
        OverrideDiffRecord(
            visit_id="visit_10",
            item_id="roof_build_year",
            previous_value="1986",
            new_value="1988 'verified' \\ note",
            previous_status="filled",
            new_status="filled",
            editor="planner-o'neill",
        )
    )
    diffs = store.list_override_diffs(limit=10)
    assert len(diffs) == 1
    assert "verified" in diffs[0]["new_value"]
    summary = store.get_eval_summary()
    assert summary["engine"] == "clickhouse-chdb"
    assert summary["total_override_diffs"] == 1


def test_tavily_partner_all_six_rules_live_mock_and_offline_grounding(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import sys
    import types

    from backend.app.services.tavily_rules import (
        OFFLINE_RULE_CITATIONS,
        get_rule_edge_cases,
        lookup_rule_citations,
    )

    expected_rules = {
        "VDE-AR-N-4100",
        "VDE-AR-N-4105",
        "TRGS-519",
        "TA-LAERM",
        "ENWG-14A",
        "DIN-18015",
    }
    assert set(OFFLINE_RULE_CITATIONS.keys()) == expected_rules
    for code in expected_rules:
        cites = lookup_rule_citations(code)
        assert len(cites) == 1
        assert cites[0].source_mode == "offline_reference"
        assert cites[0].url and cites[0].url.startswith("https://")
        assert len(get_rule_edge_cases(code)) >= 2

    assert "35 dB(A)" in OFFLINE_RULE_CITATIONS["TA-LAERM"].summary
    assert "R290" in OFFLINE_RULE_CITATIONS["TA-LAERM"].summary
    assert "Ringraumdichtung" in OFFLINE_RULE_CITATIONS["DIN-18015"].summary
    assert "4.2 kW" in OFFLINE_RULE_CITATIONS["ENWG-14A"].summary
    assert "50,000 EUR" in OFFLINE_RULE_CITATIONS["TRGS-519"].summary
    assert "Solarspitzengesetz" in OFFLINE_RULE_CITATIONS["VDE-AR-N-4105"].title

    # Mock live TavilyClient search & fallback on error
    class _OkClient:
        def __init__(self, api_key: str) -> None:
            self.api_key = api_key

        def search(self, query: str, max_results: int = 2, search_depth: str = "basic") -> dict:
            return {
                "results": [
                    {
                        "title": f"Live rule for {query[:24]}",
                        "content": "Verified § 14a EnWG EEBUS Steuerbox requirements.",
                        "url": "https://www.bundesnetzagentur.de/example",
                    }
                ]
            }

    fake_mod = types.SimpleNamespace(TavilyClient=_OkClient)
    monkeypatch.setitem(sys.modules, "tavily", fake_mod)
    monkeypatch.setattr(settings, "tavily_api_key", "tvly-mock-test")

    live_cites = lookup_rule_citations("ENWG-14A")
    assert len(live_cites) == 1
    assert live_cites[0].source_mode == "tavily_live"

    class _ErrClient:
        def __init__(self, api_key: str) -> None:
            pass

        def search(self, **_kwargs) -> dict:
            raise RuntimeError("network timeout")

    monkeypatch.setitem(sys.modules, "tavily", types.SimpleNamespace(TavilyClient=_ErrClient))
    fallback_cites = lookup_rule_citations("ENWG-14A")
    assert len(fallback_cites) == 1
    assert fallback_cites[0].source_mode == "offline_reference"





