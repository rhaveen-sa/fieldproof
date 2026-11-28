#!/usr/bin/env bash
set -euo pipefail

# Serve a quantized FieldProof Distil Labs GGUF model locally on Apple Silicon (Metal)
# via llama-server with an OpenAI-compatible endpoint for backend.app.services.local_slm.
#
# 16 GB Apple Silicon safety defaults:
#   - Safe default tier is 0.8b (fieldproof-qwen3.5-0.8b-iter2-q8_0.gguf, 774 MiB, 100% hazard recall).
#   - Explicit opt-in SLM_TIER=4b serves fieldproof-qwen3.5-4b-iter2-q4_k_m.gguf with
#     GPU offload strictly capped at -ngl 20 to prevent Metal watchdog panics on 16 GB Macs.
#   - Refuses to start a second llama-server if one is already running.
#
# Usage:
#   ./distil/scripts/serve_local_slm.sh [path/to/model.gguf] [extra llama-server args...]
#   SLM_TIER=4b ./distil/scripts/serve_local_slm.sh
#
# Environment overrides:
#   SLM_TIER          Model tier: "0.8b" (safe default) or "4b" (capped at -ngl 20)
#   SLM_GGUF          Explicit path to GGUF file (overrides SLM_TIER default)
#   LLAMA_SERVER_BIN  Explicit path to llama-server binary
#   SLM_HOST          Bind host (default: 127.0.0.1)
#   SLM_PORT          Bind port (default: 8080)
#   SLM_CTX_SIZE      Context window tokens (default: 2048 for 16 GB RAM safety)
#   SLM_GPU_LAYERS    Metal offload layers (default: 99 for 0.8b; strictly capped at 20 for 4b)
#   SLM_PARALLEL      Server slot count (default: 1 for minimal SSM/KV overhead on M4)

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

TIER="${SLM_TIER:-0.8b}"
case "${TIER}" in
  0.8b|0.8B)
    TIER="0.8b"
    DEFAULT_GGUF="${REPO_ROOT}/distil/models/fieldproof-qwen3.5-0.8b-iter2-q8_0.gguf"
    if [[ ! -f "${DEFAULT_GGUF}" && -f "${REPO_ROOT}/distil/models/fieldproof-qwen3.5-0.8b-iter1-q8_0.gguf" ]]; then
      DEFAULT_GGUF="${REPO_ROOT}/distil/models/fieldproof-qwen3.5-0.8b-iter1-q8_0.gguf"
    fi
    DEFAULT_GPU_LAYERS=99
    ;;
  4b|4B)
    TIER="4b"
    DEFAULT_GGUF="${REPO_ROOT}/distil/models/fieldproof-qwen3.5-4b-iter2-q4_k_m.gguf"
    DEFAULT_GPU_LAYERS=20
    ;;
  *)
    echo "ERROR: Unknown SLM_TIER='${TIER}'. Expected '0.8b' (default) or '4b'." >&2
    exit 1
    ;;
esac

MODEL_PATH="${SLM_GGUF:-$DEFAULT_GGUF}"
if [[ $# -gt 0 && "${1}" != -* ]]; then
  MODEL_PATH="$1"
  shift
fi

HOST="${SLM_HOST:-127.0.0.1}"
PORT="${SLM_PORT:-8080}"
CTX_SIZE="${SLM_CTX_SIZE:-2048}"
PARALLEL="${SLM_PARALLEL:-1}"
GPU_LAYERS="${SLM_GPU_LAYERS:-$DEFAULT_GPU_LAYERS}"

# Strictly cap GPU offload layers to 20 for 4B tier/weights on 16 GB Macs.
MODEL_BASENAME_LOWER="$(basename "${MODEL_PATH}" | tr '[:upper:]' '[:lower:]')"
if [[ "${TIER}" == "4b" || "${MODEL_BASENAME_LOWER}" == *4b* ]]; then
  if [[ "${GPU_LAYERS}" -gt 20 ]]; then
    echo "[serve_local_slm] WARN: Capping SLM_GPU_LAYERS=${GPU_LAYERS} -> 20 for 4B 16 GB Metal safety." >&2
    GPU_LAYERS=20
  fi
fi

# Prevent two llama-server instances from running concurrently on a 16 GB Mac.
EXISTING_PIDS="$(pgrep -f '[l]lama-server' || true)"
if [[ -n "${EXISTING_PIDS}" ]]; then
  echo "ERROR: Another llama-server instance is already running (PIDs: ${EXISTING_PIDS//$'\n'/ })." >&2
  echo "Stop it first ('pkill -f llama-server') to prevent 16 GB Metal OOM/watchdog panics." >&2
  exit 1
fi

if [[ ! -f "${MODEL_PATH}" ]]; then
  echo "ERROR: GGUF model not found at ${MODEL_PATH}" >&2
  echo "Build it first with:" >&2
  if [[ "${TIER}" == "4b" ]]; then
    echo "  ${REPO_ROOT}/distil/tmp/merge-venv/bin/python ${REPO_ROOT}/distil/scripts/merge_and_quantize.py --adapter-dir distil/models/qwen3.5-4b-iter2 --output-gguf distil/models/fieldproof-qwen3.5-4b-iter2-q4_k_m.gguf --quant Q4_K_M" >&2
  else
    echo "  ${REPO_ROOT}/distil/tmp/merge-venv/bin/python ${REPO_ROOT}/distil/scripts/merge_and_quantize.py" >&2
  fi
  exit 1
fi

find_llama_server() {
  if [[ -n "${LLAMA_SERVER_BIN:-}" && -x "${LLAMA_SERVER_BIN}" ]]; then
    echo "${LLAMA_SERVER_BIN}"
    return 0
  fi
  local candidate
  for candidate in "${REPO_ROOT}"/distil/tmp/llama-bin/llama-*/llama-server "${REPO_ROOT}"/distil/tmp/llama-bin/llama-server; do
    if [[ -x "${candidate}" ]]; then
      echo "${candidate}"
      return 0
    fi
  done
  if command -v llama-server >/dev/null 2>&1; then
    command -v llama-server
    return 0
  fi
  return 1
}

LLAMA_SERVER="$(find_llama_server)" || {
  echo "ERROR: llama-server not found in distil/tmp/llama-bin/ or PATH." >&2
  exit 1
}

echo "[serve_local_slm] tier   : ${TIER} (ctx=${CTX_SIZE}, np=${PARALLEL}, ngl=${GPU_LAYERS})"
echo "[serve_local_slm] binary : ${LLAMA_SERVER}"
echo "[serve_local_slm] model  : ${MODEL_PATH}"
echo "[serve_local_slm] listen : http://${HOST}:${PORT}/v1/chat/completions"

exec "${LLAMA_SERVER}" \
  -m "${MODEL_PATH}" \
  --jinja \
  --host "${HOST}" \
  --port "${PORT}" \
  -ngl "${GPU_LAYERS}" \
  -c "${CTX_SIZE}" \
  -np "${PARALLEL}" \
  --ctx-checkpoints 0 \
  --cache-ram 0 \
  --chat-template-kwargs '{"enable_thinking": false}' \
  "$@"
