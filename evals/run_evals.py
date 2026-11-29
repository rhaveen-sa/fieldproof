"""FieldProof end-to-end evaluation runner for synthetic visits and offline SLM edge audits."""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from pydantic import ValidationError

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from backend.app.config import settings
from backend.app.services.checklist_engine import list_image_slot_ids, load_schema_from_dir
from backend.app.services.clickhouse_store import ClickHouseEvalStore
from backend.app.services.gemini_pipeline import reconcile_visit
from backend.app.services.local_slm import run_offline_audit
from contracts.schemas import (
    ChecklistSchema,
    EvalRunRecord,
    ItemStatus,
    OfflineAuditInput,
    OfflineAuditOutput,
    PhotoAction,
    PhotoCheckInput,
    VisitAuditResult,
    VisitReconcileRequest,
)

SYNTHETIC_VISITS_DIR = REPO_ROOT / "evals" / "synthetic_visits"
SAMPLE_REONIC_DIR = REPO_ROOT / "data" / "sample-reonic-challenge"
DISTIL_HELDOUT_VISIT_ID = "distil-heldout-135"
EXPECTED_OFFLINE_KEYS = frozenset(
    {
        "assigned_slot",
        "photo_action",
        "hazards",
        "source_conflict",
        "missing_slots",
        "spoken_prompt",
    }
)

# Real measured Distil Labs held-out 135-row exam progression (dataset c00a8904,
# Iter 1 d29d43b7 & f29c00d2, Iter 2 f609dded, mobile winner e4a6aafa & 4B champion 0f07dac5,
# teacher runs 017009b7 + ad5c00ec). Logged in distil/run-log.md.
DISTIL_HELDOUT_BENCHMARKS: tuple[dict[str, Any], ...] = (
    {
        "run_id": "distil-heldout-135-base-0.8b",
        "visit_id": DISTIL_HELDOUT_VISIT_ID,
        "model_name": "Qwen3.5-0.8B (Base Zero-Shot)",
        "model_variant": "base",
        "slot_accuracy": 0.0074,
        "hazard_recall": 0.0074,
        "conflict_recall": 0.0074,
        "json_valid_rate": 0.0074,
        "avg_latency_ms": 0.0,
    },
    {
        "run_id": "distil-heldout-135-base-2b",
        "visit_id": DISTIL_HELDOUT_VISIT_ID,
        "model_name": "Qwen3.5-2B (Base Zero-Shot)",
        "model_variant": "base",
        "slot_accuracy": 0.037,
        "hazard_recall": 0.037,
        "conflict_recall": 0.037,
        "json_valid_rate": 0.037,
        "avg_latency_ms": 0.0,
    },
    {
        "run_id": "distil-heldout-135-base-4b",
        "visit_id": DISTIL_HELDOUT_VISIT_ID,
        "model_name": "Qwen3.5-4B (Base Zero-Shot)",
        "model_variant": "base",
        "slot_accuracy": 0.4296,
        "hazard_recall": 0.4296,
        "conflict_recall": 0.4296,
        "json_valid_rate": 0.4296,
        "avg_latency_ms": 0.0,
    },
    {
        "run_id": "distil-heldout-135-iter1-0.8b-d29d43b7",
        "visit_id": DISTIL_HELDOUT_VISIT_ID,
        "model_name": "Qwen3.5-0.8B (Iter 1 SFT d29d43b7)",
        "model_variant": "distilled",
        "slot_accuracy": 0.5556,
        "hazard_recall": 0.9652,
        "conflict_recall": 0.92,
        "json_valid_rate": 1.0,
        "avg_latency_ms": 0.0,
    },
    {
        "run_id": "distil-heldout-135-iter1-2b-f29c00d2",
        "visit_id": DISTIL_HELDOUT_VISIT_ID,
        "model_name": "Qwen3.5-2B (Iter 1 SFT f29c00d2)",
        "model_variant": "distilled",
        "slot_accuracy": 0.6667,
        "hazard_recall": 0.6667,
        "conflict_recall": 0.6667,
        "json_valid_rate": 0.6667,
        "avg_latency_ms": 0.0,
    },
    {
        "run_id": "distil-heldout-135-iter2-2b-f609dded",
        "visit_id": DISTIL_HELDOUT_VISIT_ID,
        "model_name": "Qwen3.5-2B (Iter 2 SFT f609dded)",
        "model_variant": "distilled",
        "slot_accuracy": 0.6889,
        "hazard_recall": 0.9739,
        "conflict_recall": 0.92,
        "json_valid_rate": 1.0,
        "avg_latency_ms": 0.0,
    },
    {
        "run_id": "distil-heldout-135-iter2-0.8b-e4a6aafa",
        "visit_id": DISTIL_HELDOUT_VISIT_ID,
        "model_name": "Qwen3.5-0.8B (Iter 2 WINNER e4a6aafa)",
        "model_variant": "distilled",
        "slot_accuracy": 0.7778,
        "hazard_recall": 1.0,
        "conflict_recall": 0.92,
        "json_valid_rate": 1.0,
        "avg_latency_ms": 0.0,
    },
    {
        "run_id": "distil-heldout-135-iter2-4b-0f07dac5",
        "visit_id": DISTIL_HELDOUT_VISIT_ID,
        "model_name": "Qwen3.5-4B (Iter 2 CHAMPION 0f07dac5)",
        "model_variant": "distilled",
        "slot_accuracy": 0.8963,
        "hazard_recall": 1.0,
        "conflict_recall": 1.0,
        "json_valid_rate": 1.0,
        "avg_latency_ms": 0.0,
    },
    {
        "run_id": "distil-heldout-135-teacher-glm53",
        "visit_id": DISTIL_HELDOUT_VISIT_ID,
        "model_name": "zai.glm-5.3-low-thinking (Distil Teacher)",
        "model_variant": "base",
        "slot_accuracy": 0.7963,
        "hazard_recall": 0.9957,
        "conflict_recall": 1.0,
        "json_valid_rate": 1.0,
        "avg_latency_ms": 0.0,
    },
)


def record_distil_benchmarks(
    store: ClickHouseEvalStore | None = None,
    chdb_dir: Path | None = None,
) -> list[EvalRunRecord]:
    """Idempotently persist real measured Distil Labs 135-row held-out benchmarks to ClickHouse."""
    owns_store = store is None
    active_store = store if store is not None else ClickHouseEvalStore(data_dir=chdb_dir)
    inserted: list[EvalRunRecord] = []
    canonical_ids = {str(entry["run_id"]) for entry in DISTIL_HELDOUT_BENCHMARKS}
    try:
        existing_rows = active_store._query_json(
            f"SELECT DISTINCT run_id FROM fieldproof.eval_runs "
            f"WHERE visit_id = '{DISTIL_HELDOUT_VISIT_ID}'"
        )
        existing_ids = {str(row["run_id"]) for row in existing_rows if "run_id" in row}

        # Prune any superseded benchmark run_ids from earlier iterations so Eval Lab stays clean.
        stale_ids = sorted(existing_ids - canonical_ids)
        if stale_ids:
            quoted = ", ".join(f"'{rid}'" for rid in stale_ids)
            active_store._sess.query(
                f"ALTER TABLE fieldproof.eval_runs DELETE "
                f"WHERE visit_id = '{DISTIL_HELDOUT_VISIT_ID}' AND run_id IN ({quoted}) "
                f"SETTINGS mutations_sync = 1"
            )

        for entry in DISTIL_HELDOUT_BENCHMARKS:
            if entry["run_id"] in existing_ids:
                continue
            record = EvalRunRecord(**entry)
            active_store.insert_eval_run(record)
            inserted.append(record)
    finally:
        if owns_store and hasattr(active_store, "_sess") and hasattr(active_store._sess, "close"):
            active_store._sess.close()
    return inserted


@dataclass
class VisitEvalSummary:
    visit_id: str
    title: str
    pipeline_mode: str
    offline_engine_mode: str
    model_name: str
    model_variant: str
    slot_accuracy: float
    hazard_recall: float
    conflict_recall: float
    json_valid_rate: float
    avg_latency_ms: float
    offline_checks: int
    diagnostics: list[str] = field(default_factory=list)


def load_synthetic_visits(visits_dir: Path = SYNTHETIC_VISITS_DIR) -> list[dict[str, Any]]:
    """Load visit_01.json .. visit_10.json in deterministic sorted order."""
    paths = sorted(visits_dir.glob("visit_*.json"))
    if not paths:
        raise FileNotFoundError(f"No synthetic visit fixtures found in {visits_dir}")
    return [json.loads(p.read_text(encoding="utf-8")) for p in paths]


def _normalize_text(value: Any) -> str:
    return " ".join(str(value).strip().lower().split())


def _value_matches(actual: Any, expected: Any) -> bool:
    """Compare a reconciled checklist item value against ground truth."""
    if isinstance(expected, list):
        if not isinstance(actual, list):
            return False
        actual_norm = {_normalize_text(v) for v in actual}
        expected_norm = {_normalize_text(v) for v in expected}
        return expected_norm == actual_norm
    if actual is None:
        return False
    return _normalize_text(actual) == _normalize_text(expected)


def _build_offline_field_note(request: VisitReconcileRequest) -> str:
    """Build a compact realistic field note from voice notes and key transcript lines."""
    parts: list[str] = []
    for note in request.voice_notes:
        cleaned = note.strip()
        if cleaned:
            parts.append(cleaned)
    for seg in request.transcript:
        if seg.speaker == "homeowner":
            parts.append(seg.text.strip())
    return " | ".join(parts)


async def _run_offline_capture_audits(
    request: VisitReconcileRequest,
    schema: ChecklistSchema,
) -> tuple[list[tuple[bool, float, str, str]], list[str]]:
    """Audit each visit photo capture through the offline edge SLM / rule engine."""
    # Include all active image slots plus conditional PAS slot so slot matching is realistic.
    available_slots = list_image_slot_ids(
        schema,
        request.trades_in_scope,
        current_values={"meter_cabinet_replacement_needed": "Yes"},
    )
    field_note = _build_offline_field_note(request)
    captured_slots: list[str] = []
    outcomes: list[tuple[bool, float, str, str]] = []
    diagnostics: list[str] = []

    for photo in request.photos:
        combined_text = f"{photo.filename} {photo.visual_tag or ''} {field_note}".lower()
        is_sealed = any(tok in combined_text for tok in ("sealed", "verplombt", "plombe"))
        offline_input = OfflineAuditInput(
            trades_in_scope=request.trades_in_scope,
            captured_slots=list(captured_slots),
            available_slots=available_slots,
            photo_check=PhotoCheckInput(
                blur_ok=photo.blur_ok,
                glare_ok=photo.glare_ok,
                brightness_ok=photo.brightness_ok,
                obstruction_ok=photo.obstruction_ok,
                text_legible_ok=photo.text_legible_ok,
                visual_tag=photo.visual_tag or "unknown",
                is_sealed=is_sealed,
            ),
            field_note=field_note,
        )

        t0 = time.perf_counter()
        envelope = await run_offline_audit(offline_input)
        elapsed_ms = max(envelope.latency_ms, round((time.perf_counter() - t0) * 1000.0, 2))

        is_valid = False
        try:
            raw_json = envelope.audit.model_dump_json()
            parsed_dict = json.loads(raw_json)
            validated = OfflineAuditOutput.model_validate_json(raw_json)
            word_count = len(validated.spoken_prompt.split())
            if set(parsed_dict.keys()) == EXPECTED_OFFLINE_KEYS and word_count > 0:
                is_valid = True
                if word_count >= 18:
                    diagnostics.append(
                        f"offline capture {photo.filename}: spoken_prompt length advisory "
                        f"word_count={word_count} (>=18)"
                    )
                if (
                    validated.photo_action == PhotoAction.ACCEPT
                    and validated.assigned_slot != "unknown"
                    and validated.assigned_slot not in captured_slots
                ):
                    captured_slots.append(validated.assigned_slot)
            else:
                diagnostics.append(
                    f"offline capture {photo.filename}: invalid keys or empty spoken_prompt"
                )
        except (ValueError, json.JSONDecodeError, ValidationError) as exc:
            diagnostics.append(f"offline capture {photo.filename}: JSON validation failed ({exc})")

        outcomes.append((is_valid, elapsed_ms, envelope.engine_mode, envelope.model_name))

    return outcomes, diagnostics


def score_visit(
    visit_fixture: dict[str, Any],
    result: VisitAuditResult,
    pipeline_latency_ms: float,
    offline_outcomes: list[tuple[bool, float, str, str]],
    offline_diagnostics: list[str],
) -> VisitEvalSummary:
    """Score reconciled visit result and offline edge audits against ground truth."""
    expected = visit_fixture.get("expected", {})
    expected_values: dict[str, Any] = expected.get("expected_values", {})
    expected_missing: list[str] = expected.get("expected_missing_slots", [])
    expected_flags: set[str] = set(expected.get("expected_flags", []))
    expected_conflicts: set[str] = set(expected.get("expected_conflicts", []))

    diagnostics = list(offline_diagnostics)

    # 1. Slot accuracy (expected_values + expected_missing_slots)
    slot_hits = 0
    slot_total = len(expected_values) + len(expected_missing)

    for item_id, exp_val in expected_values.items():
        item = result.items.get(item_id)
        if item is not None and _value_matches(item.value, exp_val):
            slot_hits += 1
        else:
            actual_val = item.value if item is not None else "<not active>"
            diagnostics.append(
                f"value miss {item_id}: expected={exp_val!r}, actual={actual_val!r}"
            )

    for slot_id in expected_missing:
        item = result.items.get(slot_id)
        if item is not None and item.status == ItemStatus.MISSING:
            slot_hits += 1
        else:
            actual_status = item.status.value if item is not None else "<not active>"
            diagnostics.append(
                f"missing-slot miss {slot_id}: expected='missing', actual={actual_status!r}"
            )

    slot_accuracy = round(slot_hits / slot_total, 4) if slot_total > 0 else 1.0

    # 2. Hazard recall (expected_flags)
    actual_flags = {flag.code for flag in result.flags}
    if expected_flags:
        matched_flags = expected_flags & actual_flags
        hazard_recall = round(len(matched_flags) / len(expected_flags), 4)
        missing_flags = sorted(expected_flags - actual_flags)
        if missing_flags:
            diagnostics.append(f"missed flags: {missing_flags} (actual={sorted(actual_flags)})")
    else:
        hazard_recall = 1.0 if not actual_flags else 0.0
        if actual_flags:
            diagnostics.append(f"unexpected flags on clean visit: {sorted(actual_flags)}")

    # 3. Conflict recall (expected_conflicts)
    actual_conflicts = {
        item_id for item_id, item in result.items.items() if item.status == ItemStatus.CONFLICT
    }
    if expected_conflicts:
        matched_conflicts = expected_conflicts & actual_conflicts
        conflict_recall = round(len(matched_conflicts) / len(expected_conflicts), 4)
        missing_conflicts = sorted(expected_conflicts - actual_conflicts)
        if missing_conflicts:
            diagnostics.append(
                f"missed conflicts: {missing_conflicts} (actual={sorted(actual_conflicts)})"
            )
    else:
        conflict_recall = 1.0 if not actual_conflicts else 0.0
        if actual_conflicts:
            diagnostics.append(f"unexpected conflicts: {sorted(actual_conflicts)}")

    # 4. Offline SLM JSON validity rate & latency
    if offline_outcomes:
        valid_count = sum(1 for valid, _, _, _ in offline_outcomes if valid)
        json_valid_rate = round(valid_count / len(offline_outcomes), 4)
        offline_engine_mode = offline_outcomes[0][2]
        offline_model_name = offline_outcomes[0][3]
        latencies = [pipeline_latency_ms] + [lat for _, lat, _, _ in offline_outcomes]
    else:
        json_valid_rate = 1.0
        offline_engine_mode = "rule_fallback"
        offline_model_name = "fieldproof-deterministic-v1"
        latencies = [pipeline_latency_ms]

    avg_latency_ms = round(sum(latencies) / len(latencies), 2)

    if result.pipeline_mode == "gemini_live":
        model_variant = "gemini_live"
        model_name = settings.gemini_model
    elif offline_engine_mode == "distil_slm":
        model_variant = "distilled"
        model_name = offline_model_name
    else:
        model_variant = "rule_fallback"
        model_name = offline_model_name

    return VisitEvalSummary(
        visit_id=str(visit_fixture["visit_id"]),
        title=str(visit_fixture.get("title", visit_fixture["visit_id"])),
        pipeline_mode=result.pipeline_mode,
        offline_engine_mode=offline_engine_mode,
        model_name=model_name,
        model_variant=model_variant,
        slot_accuracy=slot_accuracy,
        hazard_recall=hazard_recall,
        conflict_recall=conflict_recall,
        json_valid_rate=json_valid_rate,
        avg_latency_ms=avg_latency_ms,
        offline_checks=len(offline_outcomes),
        diagnostics=diagnostics,
    )


def format_markdown_table(
    summaries: list[VisitEvalSummary],
    run_id: str,
    overall_slot: float,
    overall_hazard: float,
    overall_conflict: float,
    overall_json: float,
    overall_latency: float,
    passed: bool,
) -> str:
    """Format evaluation metrics as a GitHub-flavored Markdown summary table."""
    header = (
        "| Visit ID | Scenario | Mode | Slot Acc | Hazard Recall | Conflict Recall "
        "| JSON Valid | Offline Checks | Avg Latency (ms) |"
    )
    lines = [
        f"## FieldProof Evaluation Summary (`{run_id}`)",
        "",
        header,
        "| :--- | :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for s in summaries:
        mode_label = f"{s.pipeline_mode}/{s.offline_engine_mode}"
        lines.append(
            f"| `{s.visit_id}` | {s.title} | `{mode_label}` "
            f"| {s.slot_accuracy:.2%} | {s.hazard_recall:.2%} | {s.conflict_recall:.2%} "
            f"| {s.json_valid_rate:.2%} | {s.offline_checks} | {s.avg_latency_ms:.2f} |"
        )
    total_offline = sum(s.offline_checks for s in summaries)
    lines.append(
        f"| **OVERALL** | **{len(summaries)} visits** | — "
        f"| **{overall_slot:.2%}** | **{overall_hazard:.2%}** | **{overall_conflict:.2%}** "
        f"| **{overall_json:.2%}** | **{total_offline}** | **{overall_latency:.2f}** |"
    )
    lines.append("")
    status_label = "PASS" if passed else "FAIL"
    lines.append(
        f"**Gate ({status_label}):** "
        f"hazard_recall={overall_hazard:.2%} (>= 90.00%), "
        f"conflict_recall={overall_conflict:.2%} (>= 90.00%), "
        f"json_valid_rate={overall_json:.2%} (== 100.00%)"
    )

    any_diag = any(s.diagnostics for s in summaries)
    if any_diag:
        lines.append("")
        lines.append("### Diagnostics")
        for s in summaries:
            for msg in s.diagnostics:
                lines.append(f"- `{s.visit_id}`: {msg}")

    lines.extend(
        [
            "",
            "### Distil Labs Cloud Held-Out 135-Row Exam Benchmarks (ClickHouse Eval Lab)",
            "",
            "_Note: Cloud exam rows reflect offline batch evaluation (`avg_latency_ms = 0.0` placeholder); live Apple M4 Metal `llama-server` latency is measured in the synthetic visit table above (~1.0-2.5 s per photo capture)._",
            "",
            "| Model | Variant | Judge / Primary | Hazard Recall | Conflict Recall | JSON Valid |",
            "| :--- | :--- | ---: | ---: | ---: | ---: |",
        ]
    )
    for b in DISTIL_HELDOUT_BENCHMARKS:
        lines.append(
            f"| {b['model_name']} | `{b['model_variant']}` "
            f"| {b['slot_accuracy']:.2%} | {b['hazard_recall']:.2%} "
            f"| {b['conflict_recall']:.2%} | {b['json_valid_rate']:.2%} |"
        )

    return "\n".join(lines)


async def run_all_evals(
    visits_dir: Path = SYNTHETIC_VISITS_DIR,
    chdb_dir: Path | None = None,
    store: ClickHouseEvalStore | None = None,
    include_distil_benchmarks: bool = True,
    schema_dir: Path = SAMPLE_REONIC_DIR,
) -> tuple[list[VisitEvalSummary], bool, str]:
    """Run all synthetic visits through online + offline pipelines and log to ClickHouse."""
    schema = load_schema_from_dir(schema_dir)
    visits = load_synthetic_visits(visits_dir)
    run_id = f"eval-{uuid.uuid4().hex[:8]}"
    owns_store = store is None
    active_store = store if store is not None else ClickHouseEvalStore(data_dir=chdb_dir)

    summaries: list[VisitEvalSummary] = []
    try:
        for fixture in visits:
            request = VisitReconcileRequest.model_validate(fixture["request"])

            t0 = time.perf_counter()
            reconcile_out = reconcile_visit(request, schema=schema)
            if asyncio.iscoroutine(reconcile_out):
                result: VisitAuditResult = await reconcile_out
            else:
                result = reconcile_out
            pipeline_latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)

            offline_outcomes, offline_diags = await _run_offline_capture_audits(request, schema)
            summary = score_visit(
                visit_fixture=fixture,
                result=result,
                pipeline_latency_ms=pipeline_latency_ms,
                offline_outcomes=offline_outcomes,
                offline_diagnostics=offline_diags,
            )
            summaries.append(summary)

            record = EvalRunRecord(
                run_id=run_id,
                visit_id=summary.visit_id,
                model_name=summary.model_name,
                model_variant=summary.model_variant,  # type: ignore[arg-type]
                slot_accuracy=summary.slot_accuracy,
                hazard_recall=summary.hazard_recall,
                conflict_recall=summary.conflict_recall,
                json_valid_rate=summary.json_valid_rate,
                avg_latency_ms=summary.avg_latency_ms,
            )
            active_store.insert_eval_run(record)

        if include_distil_benchmarks:
            record_distil_benchmarks(store=active_store)
    finally:
        if owns_store and hasattr(active_store, "_sess") and hasattr(active_store._sess, "close"):
            active_store._sess.close()

    n = len(summaries)
    overall_slot = sum(s.slot_accuracy for s in summaries) / n
    overall_hazard = sum(s.hazard_recall for s in summaries) / n
    overall_conflict = sum(s.conflict_recall for s in summaries) / n
    overall_json = sum(s.json_valid_rate for s in summaries) / n
    overall_latency = sum(s.avg_latency_ms for s in summaries) / n

    passed = (
        overall_hazard >= 0.90
        and overall_conflict >= 0.90
        and overall_json == 1.0
    )
    table = format_markdown_table(
        summaries=summaries,
        run_id=run_id,
        overall_slot=overall_slot,
        overall_hazard=overall_hazard,
        overall_conflict=overall_conflict,
        overall_json=overall_json,
        overall_latency=overall_latency,
        passed=passed,
    )
    return summaries, passed, table


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run FieldProof synthetic visit evaluations.")
    parser.add_argument(
        "--visits-dir",
        type=Path,
        default=SYNTHETIC_VISITS_DIR,
        help="Directory containing visit_01.json..visit_10.json",
    )
    parser.add_argument(
        "--chdb-dir",
        type=Path,
        default=None,
        help="Optional custom embedded ClickHouse (chdb) directory.",
    )
    args = parser.parse_args(argv)

    summaries, passed, markdown_report = asyncio.run(
        run_all_evals(visits_dir=args.visits_dir, chdb_dir=args.chdb_dir)
    )
    print(markdown_report)
    print(
        f"\nPersisted {len(summaries)} EvalRunRecord rows to embedded ClickHouse "
        f"({args.chdb_dir or settings.resolved_chdb_dir})."
    )
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
