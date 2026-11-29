#!/usr/bin/env bash
set -euo pipefail

# FieldProof AI: Demo pre-flight verifier (read-only during demo freeze)
# Targets Sunday, Nov 29, 2026 (11:00 CET Pre-Flight / 12:00 CET Deadline / 14:30 CET Stage).

ALLOW_RESEED="false"
for arg in "$@"; do
  case "${arg}" in
    --allow-reseed)
      ALLOW_RESEED="true"
      ;;
    -h|--help)
      echo "Usage: ./scripts/demo_reset.sh [--allow-reseed]"
      echo "Default mode is read-only during the demo freeze."
      echo "It verifies the Reonic pack, cache files and loopback health without resetting anything."
      echo "Pass --allow-reseed only after the pitch to re-seed embedded ClickHouse evals."
      exit 0
      ;;
    *)
      echo "REFUSED: Unsupported or destructive flag '${arg}'." >&2
      echo "DEMO FREEZE: Do not restart the backend. The 3 Reonic visits are cached and open instantly." >&2
      echo "This script never restarts uvicorn, never calls ?refresh=true and never clears backend/data/reonic_cache/." >&2
      exit 1
      ;;
  esac
done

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
echo " DEMO FREEZE: Do not restart the backend. The 3 Reonic visits are cached and open instantly."
echo " Do not stop uvicorn, do not call ?refresh=true and do not clear backend/data/reonic_cache/."
echo "============================================================"
echo " FieldProof AI: Demo Pre-Flight Check (Read-Only)"
echo " Target: Sunday, Nov 29, 2026 (11:00 CET Pre-Flight / 12:00 CET Deadline / 14:30 CET Stage)"
echo "============================================================"

echo "[1/4] Verifying Reonic real data pack..."
"${RUN_PY[@]}" scripts/verify_reonic_pack.py

echo "[2/4] Checking Reonic cache files (read-only) and ClickHouse guard..."
CACHE_DIR="${REPO_ROOT}/backend/data/reonic_cache"
for visit_num in 1 2 3; do
  cache_file="${CACHE_DIR}/visit-${visit_num}-photos-6.json"
  if [[ -s "${cache_file}" ]]; then
    echo "  OK: Cached visit ${visit_num} exists (${cache_file})"
  else
    echo "  WARN: Cached visit ${visit_num} not found at ${cache_file} (read-only check; cache not modified)"
  fi
done

if [[ "${ALLOW_RESEED}" == "true" ]]; then
  echo "  Re-seeding ClickHouse Eval Lab (--allow-reseed set; backend/data/reonic_cache/ untouched)..."
  LOCAL_SLM_URL="" "${RUN_PY[@]}" evals/run_evals.py >/dev/null
  echo "  OK: Embedded chdb seeded cleanly."
else
  echo "  SKIP: ClickHouse Eval Lab re-seed skipped during demo freeze (pass --allow-reseed only after the pitch)."
fi

echo "[3/4] Checking local loopback services (127.0.0.1)..."
if curl -sf --max-time 2 http://127.0.0.1:8080/health >/dev/null 2>&1; then
  echo "  OK: llama-server (Distil Labs GGUF) is UP on http://127.0.0.1:8080"
else
  echo "  WARN: llama-server is NOT running on 127.0.0.1:8080."
  echo "        Start it with: ./distil/scripts/serve_local_slm.sh"
fi

if curl -sf --max-time 2 http://127.0.0.1:8000/health >/dev/null 2>&1; then
  echo "  OK: FastAPI backend is UP on http://127.0.0.1:8000"
  echo "      Demo freeze active: backend left running and cache untouched (no reset or refresh calls)."
else
  echo "  WARN: FastAPI backend is NOT running on 127.0.0.1:8000."
  echo "        Start it only if completely down: uv run uvicorn backend.app.main:app --host 127.0.0.1 --port 8000"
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
