#!/usr/bin/env bash
set -euo pipefail

# Serve a quantized FieldProof Distil Labs GGUF model locally on Apple Silicon (Metal)
# via llama-server with an OpenAI-compatible endpoint for backend.app.services.local_slm.
#
# Usage:
#   ./distil/scripts/serve_local_slm.sh [path/to/model.gguf] [extra llama-server args...]
#
# Environment overrides:
#   SLM_GGUF          Path to GGUF file (default: distil/models/fieldproof-qwen3.5-0.8b-iter2-q8_0.gguf)
#   LLAMA_SERVER_BIN  Explicit path to llama-server binary
#   SLM_HOST          Bind host (default: 127.0.0.1)
#   SLM_PORT          Bind port (default: 8080)
#   SLM_CTX_SIZE      Context window tokens (default: 2048)
#   SLM_GPU_LAYERS    Metal offload layers (default: 99; auto-capped to 20 for *4b* on <=16 GB macOS)
#   SLM_PARALLEL      Server slot count (default: 1 for minimal SSM/KV overhead on M4)
#   SLM_ALLOW_MULTI   Set to 1 to allow starting when another llama-server is already running (default: 0)

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

DEFAULT_GGUF="${REPO_ROOT}/distil/models/fieldproof-qwen3.5-0.8b-iter2-q8_0.gguf"
if [[ ! -f "${DEFAULT_GGUF}" && -f "${REPO_ROOT}/distil/models/fieldproof-qwen3.5-0.8b-iter1-q8_0.gguf" ]]; then
  DEFAULT_GGUF="${REPO_ROOT}/distil/models/fieldproof-qwen3.5-0.8b-iter1-q8_0.gguf"
fi
MODEL_PATH="${SLM_GGUF:-$DEFAULT_GGUF}"
if [[ $# -gt 0 && "${1}" != -* ]]; then
  MODEL_PATH="$1"
  shift
fi

HOST="${SLM_HOST:-127.0.0.1}"
PORT="${SLM_PORT:-8080}"
CTX_SIZE="${SLM_CTX_SIZE:-2048}"
GPU_LAYERS="${SLM_GPU_LAYERS:-99}"
PARALLEL="${SLM_PARALLEL:-1}"

if [[ "${SLM_ALLOW_MULTI:-0}" != "1" ]]; then
  EXISTING_PIDS="$(pgrep -x llama-server 2>/dev/null || true)"
  if [[ -n "${EXISTING_PIDS}" ]]; then
    PID_LIST="$(printf '%s\n' "${EXISTING_PIDS}" | tr '\n' ' ' | sed 's/ $//')"
    echo "ERROR: Another llama-server process is already running (PID: ${PID_LIST})." >&2
    echo "Refusing to stack two Metal models concurrently." >&2
    echo "Stop the existing instance first:" >&2
    echo "  kill ${PID_LIST}" >&2
    echo "To override this guard, re-run with SLM_ALLOW_MULTI=1." >&2
    exit 1
  fi
fi

# 16 GB Apple Silicon Metal memory guard: cap *4b* models to 20 GPU layers when SLM_GPU_LAYERS is unset.
if [[ -z "${SLM_GPU_LAYERS:-}" && "$(uname -s)" == "Darwin" ]] && command -v sysctl >/dev/null 2>&1; then
  MEM_BYTES="$(sysctl -n hw.memsize 2>/dev/null || echo 0)"
  MODEL_BASENAME_LOWER="$(basename "${MODEL_PATH}" | tr '[:upper:]' '[:lower:]')"
  # 16 GiB = 17179869184 bytes
  if [[ "${MEM_BYTES}" =~ ^[0-9]+$ ]] && (( MEM_BYTES > 0 && MEM_BYTES <= 17179869184 )) && [[ "${MODEL_BASENAME_LOWER}" == *4b* ]]; then
    GPU_LAYERS="20"
    cat >&2 <<'EOF'
========================================================================
WARNING: 16 GB Apple Silicon Metal Guard Activated
  Detected <= 16 GB unified memory with a 4B GGUF model.
  Capping GPU_LAYERS=20 to avoid Metal swap pressure and WindowServer
  watchdog panics.
  Recommended models for 16 GB Macs: 0.8B or 2B GGUF.
  Set SLM_GPU_LAYERS explicitly to override this cap.
========================================================================
EOF
  fi
fi

if [[ ! -f "${MODEL_PATH}" ]]; then
  echo "ERROR: GGUF model not found at ${MODEL_PATH}" >&2
  echo "Build it first with:" >&2
  echo "  ${REPO_ROOT}/distil/tmp/merge-venv/bin/python ${REPO_ROOT}/distil/scripts/merge_and_quantize.py" >&2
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

echo "[serve_local_slm] binary : ${LLAMA_SERVER}"
echo "[serve_local_slm] model  : ${MODEL_PATH}"
echo "[serve_local_slm] config : ctx=${CTX_SIZE} ngl=${GPU_LAYERS} np=${PARALLEL}"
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
