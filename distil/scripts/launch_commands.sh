#!/usr/bin/env bash
# Ready-to-run Distil Labs CLI commands for FieldProof.
# DO NOT RUN until user approves the weekend Distil budget cap.
set -euo pipefail

DATASET_DIR="distil/dataset-uploads/v1"

echo "1. Validate local bundle (free)"
uv run python distil/scripts/validate_dataset.py

echo "2. Upload root Dataset (free)"
echo "   distil dataset create --data ${DATASET_DIR}"

echo "3. Price 120-row held-out test set generation before running (--dry-run)"
echo "   distil dataset generate-synthetic-data-test <ROOT_DATASET_ID> --dry-run"

echo "4. Run 2x parallel teacher checks on held-out test set"
echo "   distil teacher-evaluation create <TEST_DATASET_ID> --dry-run"

echo "5. Smoke 128 training rows, inspect, then expand to 1,500 rows"
echo "   distil dataset generate-synthetic-data-train <TEST_DATASET_ID> --smoke --dry-run"
echo "   distil dataset generate-synthetic-data-train <TEST_DATASET_ID> --dry-run"

echo "6. Train Qwen3.5-2B and Qwen3.5-0.8B in parallel"
echo "   distil slm create <TRAIN_DATASET_ID> --dry-run"
echo "   distil slm create <TRAIN_DATASET_ID> --config-override base.student_model_name=Qwen3.5-0.8B --dry-run"
