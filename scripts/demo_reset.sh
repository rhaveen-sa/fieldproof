#!/usr/bin/env bash
set -euo pipefail

# FieldProof AI: One-command idempotent demo reset and pre-flight verifier
# Targets Sunday, Nov 29, 2026 (11:00 CET Pre-Flight / 12:00 CET Deadline / 14:30 CET Stage).

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${REPO_ROOT}"

if [[ -x "${REPO_ROOT}/.venv/bin/python" ]]; then
  RUN_PY=("${REPO_ROOT}/.venv/bin/python")
elif [[ -n "${VIRTUAL_ENV:-}" && -x "${VIRTUAL_ENV}/bin/python" ]]; then
  RUN_PY=("${VIRTUAL_ENV}/bin/python")
elif command -v uv >/dev/null 2>&1; then
  RUN_PY=(uv run python)
else
  RUN_PY=(python3)
fi

echo "============================================================"
echo " FieldProof AI: Demo Reset and Pre-Flight Check"
echo " Target: Sunday, Nov 29, 2026 (11:00 CET Pre-Flight / 12:00 CET Deadline / 14:30 CET Stage)"
echo "============================================================"

echo "[1/4] Verifying Reonic real data pack..."
"${RUN_PY[@]}" scripts/verify_reonic_pack.py

echo "[2/4] Re-seeding ClickHouse Eval Lab (5-visit benchmark + Distil Labs scores)..."
LOCAL_SLM_URL="" "${RUN_PY[@]}" evals/run_evals.py >/dev/null
echo "  OK: Embedded chdb seeded cleanly."

echo "[3/4] Checking local loopback services (127.0.0.1)..."
if curl -sf --max-time 2 http://127.0.0.1:8080/health >/dev/null 2>&1; then
  echo "  OK: llama-server (Distil Labs GGUF) is UP on http://127.0.0.1:8080"
else
  echo "  WARN: llama-server is NOT running on 127.0.0.1:8080."
  echo "        Start it with: ./distil/scripts/serve_local_slm.sh"
fi

if curl -sf --max-time 2 http://127.0.0.1:8000/health >/dev/null 2>&1; then
  echo "  OK: FastAPI backend is UP on http://127.0.0.1:8000"
  echo "      Pre-warming visit_01 and Reonic #1..."
  curl -sf -X POST http://127.0.0.1:8000/api/visits/demo/visit_01 >/dev/null
  curl -sf -X POST http://127.0.0.1:8000/api/visits/reonic/1 >/dev/null
  echo "      Pre-warmed visit_01 and reonic_transcript_1."
else
  echo "  WARN: FastAPI backend is NOT running on 127.0.0.1:8000."
  echo "        Start it with: uv run uvicorn backend.app.main:app --host 127.0.0.1 --port 8000"
fi

if curl -sf --max-time 2 http://127.0.0.1:5173/ >/dev/null 2>&1; then
  echo "  OK: Frontend Vite server is UP on http://127.0.0.1:5173"
else
  echo "  WARN: Frontend is NOT running on 127.0.0.1:5173."
  echo "        Start it with: cd frontend && VITE_API_BASE_URL=http://127.0.0.1:8000 npm run dev -- --host 127.0.0.1 --port 5173"
fi

echo "[4/4] Ready-to-open stage URLs (127.0.0.1 loopback):"
echo "  Split Stage View : http://127.0.0.1:5173/stage"
echo "  Worker Phone     : http://127.0.0.1:5173/worker"
echo "  Office Planner   : http://127.0.0.1:5173/planner"
echo "  GitHub Pages PWA : https://rhaveen-sa.github.io/fieldproof-ai/"
echo "============================================================"
