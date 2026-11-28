# Distil Labs Run Log: FieldProof

## Status
- **Backend:** `distil` CLI (`v0.43.0`)
- **Account balance before start:** `$200.00`
- **Weekend budget cap:** Pending user confirmation (proposed `$60.00`)
- **Credits spent so far:** `$0.00`
- **Phase 0 (Start):** Local bundle ready in `distil/dataset-uploads/v1/` (not uploaded yet, waiting for approval)
- **Phase 1 (Define the task):** Frozen draft in `distil/dataset-uploads/v1/job_description.json`
- **Phase 2 (Plan the build):** Pending user sign-off on `$60` cap
- **Phase 3 (Test set):** Pending (`120` synthetic test rows planned)
- **Phase 4 (Model iterations):** Pending (`Qwen3.5-2B` + `Qwen3.5-0.8B` parallel)
- **Phase 5 (Deploy locally):** Pending (`llama-server` on `127.0.0.1:8080`)

## Hackathon speed skips (per `distil-hackathon.md`)
- Planned skip 1: Blind subagent review of 128-row smoke (inspect rows directly with user instead).
- Planned skip 2: Memory smoke before training (4x4 batch size fits 2B and 0.8B cleanly).

## Dataset and job ledger
| Timestamp | Step | Entity ID | Cost (Dry-run / Actual) | Notes |
| :--- | :--- | :--- | :--- | :--- |
| 2026-11-28 | Prepare v1 root bundle | local only | `$0.00` | 3 seed rows validated by `distil/scripts/validate_dataset.py` |
