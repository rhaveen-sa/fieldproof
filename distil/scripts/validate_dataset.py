"""Local pre-upload validator for Distil Labs Dataset bundle."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import yaml

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT))

from contracts.schemas import OfflineAuditInput, OfflineAuditOutput  # noqa: E402

DATASET_DIR = REPO_ROOT / "distil" / "dataset-uploads" / "v1"
REQUIRED_KEYS = {
    "assigned_slot",
    "photo_action",
    "hazards",
    "source_conflict",
    "missing_slots",
    "spoken_prompt",
}


def validate() -> int:
    errors: list[str] = []

    job_path = DATASET_DIR / "job_description.json"
    cfg_path = DATASET_DIR / "config.yaml"
    train_path = DATASET_DIR / "train.jsonl"

    for path in (job_path, cfg_path, train_path):
        if not path.exists():
            errors.append(f"Missing required file: {path}")
            return _report(errors)

    job = json.loads(job_path.read_text(encoding="utf-8"))
    for key in (
        "task_description",
        "synthetic_data_generation_instructions",
        "llm_as_a_judge_instructions",
    ):
        if not job.get(key) or not isinstance(job[key], str):
            errors.append(f"job_description.json missing non-empty string key: {key}")

    cfg = yaml.safe_load(cfg_path.read_text(encoding="utf-8"))
    if cfg.get("base", {}).get("task") != "question-answering":
        errors.append("config.yaml base.task must be 'question-answering'")
    if cfg.get("synthgen", {}).get("output_is_json") is not True:
        errors.append("config.yaml synthgen.output_is_json must be true")
    temp = cfg.get("synthgen", {}).get("teacher_temperature", 0.7)
    if not (0.5 <= float(temp) <= 0.7):
        errors.append(f"synthgen.teacher_temperature {temp} outside [0.5, 0.7]")

    lines = [
        line.strip()
        for line in train_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    if len(lines) != 3:
        errors.append(f"Expected 3 seed rows in train.jsonl, found {len(lines)}")

    seen_users: set[str] = set()
    for idx, line in enumerate(lines, start=1):
        try:
            row = json.loads(line)
        except json.JSONDecodeError as exc:
            errors.append(f"Row {idx} invalid JSONL: {exc}")
            continue

        msgs = row.get("messages")
        if not isinstance(msgs, list) or len(msgs) != 2:
            errors.append(f"Row {idx} must have exactly 2 messages [user, assistant]")
            continue

        user_msg, asst_msg = msgs[0], msgs[1]
        if user_msg.get("role") != "user" or asst_msg.get("role") != "assistant":
            errors.append(f"Row {idx} roles must be user then assistant")
            continue

        user_text = user_msg.get("content", "")
        asst_text = asst_msg.get("content", "")
        if "```" in asst_text:
            errors.append(f"Row {idx} assistant output contains markdown code fences")

        if user_text in seen_users:
            errors.append(f"Row {idx} duplicates an earlier user message")
        seen_users.add(user_text)

        try:
            parsed_in = OfflineAuditInput.model_validate_json(user_text)
        except Exception as exc:
            errors.append(f"Row {idx} user content fails OfflineAuditInput schema: {exc}")
            continue

        try:
            raw_out = json.loads(asst_text)
        except json.JSONDecodeError as exc:
            errors.append(f"Row {idx} assistant content is not valid JSON: {exc}")
            continue

        if set(raw_out.keys()) != REQUIRED_KEYS:
            errors.append(
                f"Row {idx} keys mismatch: got {sorted(raw_out.keys())}, expected {sorted(REQUIRED_KEYS)}"
            )

        try:
            parsed_out = OfflineAuditOutput.model_validate(raw_out)
        except Exception as exc:
            errors.append(f"Row {idx} assistant content fails OfflineAuditOutput schema: {exc}")
            continue

        if (
            parsed_out.assigned_slot != "unknown"
            and parsed_out.assigned_slot not in parsed_in.available_slots
        ):
            errors.append(
                f"Row {idx} assigned_slot '{parsed_out.assigned_slot}' not in available_slots"
            )

        overlap = set(parsed_out.missing_slots) & set(parsed_in.captured_slots)
        if overlap:
            errors.append(f"Row {idx} missing_slots overlaps captured_slots: {overlap}")

        words = parsed_out.spoken_prompt.split()
        if len(words) >= 18:
            errors.append(
                f"Row {idx} spoken_prompt has {len(words)} words (must be under 18)"
            )

        total_len = len(job["task_description"]) + len(user_text) + len(asst_text)
        if total_len > 30000:
            errors.append(f"Row {idx} total length {total_len} exceeds 30000 chars")

    return _report(errors, len(lines))


def _report(errors: list[str], row_count: int = 0) -> int:
    if errors:
        print("VALIDATION FAILED:")
        for err in errors:
            print(f"  - {err}")
        return 1
    print(f"VALIDATION PASSED: {row_count} seed rows, config.yaml and job_description.json valid.")
    return 0


if __name__ == "__main__":
    raise SystemExit(validate())
