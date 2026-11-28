#!/usr/bin/env python3
"""Merge a Distil Labs LoRA adapter into its base model, convert to GGUF, and quantize.

Designed for Apple Silicon (M4) offline deployment following distil-hackathon.md:
- Loads vision-language base models (such as Qwen3.5) with AutoModelForImageTextToText
  and falls back cleanly to AutoModelForCausalLM so NoMatchingPeftModuleError never occurs.
- Preserves the Distil-trained tokenizer and chat_template.jinja in the merged output.
- Converts merged HF weights to f16 GGUF via llama.cpp convert_hf_to_gguf.py.
- Quantizes to the target GGUF quantization (default: Q8_0 for <1B, use Q4_K_M for 2B/4B).
- Cleans up bulky intermediate merged weights and f16 GGUF unless --keep-intermediates is set.
"""

from __future__ import annotations

import argparse
import gc
import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

import torch
from peft import PeftModel
from transformers import (
    AutoConfig,
    AutoModelForCausalLM,
    AutoModelForImageTextToText,
    AutoTokenizer,
)

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_ADAPTER_DIR = REPO_ROOT / "distil" / "models" / "qwen3.5-0.8b-iter2"
DEFAULT_OUTPUT_GGUF = (
    REPO_ROOT / "distil" / "models" / "fieldproof-qwen3.5-0.8b-iter2-q8_0.gguf"
)
DEFAULT_LLAMA_SRC = REPO_ROOT / "distil" / "tmp" / "llama.cpp-src"
DEFAULT_WORK_DIR = REPO_ROOT / "distil" / "tmp" / "merge-work"


def resolve_adapter_dir(path: Path) -> Path:
    """Resolve either a Distil download root or direct model-adapter directory."""
    if (path / "adapter_config.json").is_file():
        return path
    nested = path / "model-adapter"
    if (nested / "adapter_config.json").is_file():
        return nested
    raise FileNotFoundError(
        f"Could not find adapter_config.json in {path} or {nested}"
    )


def find_llama_quantize(explicit: Path | None) -> Path:
    """Locate the llama-quantize binary in distil/tmp/llama-bin or PATH."""
    if explicit is not None:
        if explicit.is_file():
            return explicit
        raise FileNotFoundError(f"llama-quantize not found at {explicit}")

    llama_bin_root = REPO_ROOT / "distil" / "tmp" / "llama-bin"
    candidates = sorted(llama_bin_root.glob("**/llama-quantize"), reverse=True)
    for candidate in candidates:
        if candidate.is_file():
            return candidate

    which = shutil.which("llama-quantize")
    if which:
        return Path(which)

    raise FileNotFoundError(
        "llama-quantize not found in distil/tmp/llama-bin/ or PATH. "
        "Download macOS arm64 binaries from ggml-org/llama.cpp releases first."
    )


def load_base_model(base_model_id: str, adapter_cfg: dict) -> torch.nn.Module:
    """Load Qwen3.5 / VLM base models with AutoModelForImageTextToText, else CausalLM."""
    config = AutoConfig.from_pretrained(base_model_id)
    architectures = getattr(config, "architectures", None) or []
    exclude_modules = str(adapter_cfg.get("exclude_modules") or "")

    prefer_vlm = (
        hasattr(config, "vision_config")
        or any("ConditionalGeneration" in arch for arch in architectures)
        or "language_model" in exclude_modules
    )

    loaders = (
        [AutoModelForImageTextToText, AutoModelForCausalLM]
        if prefer_vlm
        else [AutoModelForCausalLM, AutoModelForImageTextToText]
    )

    last_err: Exception | None = None
    for loader in loaders:
        try:
            print(f"[merge] Loading {base_model_id} with {loader.__name__} (bfloat16, CPU)...")
            return loader.from_pretrained(
                base_model_id,
                dtype=torch.bfloat16,
                device_map="cpu",
                low_cpu_mem_usage=True,
            )
        except Exception as exc:  # noqa: BLE001
            print(f"[merge] {loader.__name__} failed ({type(exc).__name__}: {exc}); trying fallback...")
            last_err = exc

    raise RuntimeError(f"Failed to load base model {base_model_id}") from last_err


def merge_lora(adapter_dir: Path, merged_dir: Path) -> str:
    """Merge the LoRA adapter into the base model and write merged HF weights + tokenizer."""
    adapter_cfg = json.loads((adapter_dir / "adapter_config.json").read_text(encoding="utf-8"))
    base_model_id = str(adapter_cfg["base_model_name_or_path"])

    if merged_dir.exists():
        shutil.rmtree(merged_dir)
    merged_dir.mkdir(parents=True, exist_ok=True)

    base_model = load_base_model(base_model_id, adapter_cfg)
    print(f"[merge] Applying LoRA adapter from {adapter_dir}...")
    peft_model = PeftModel.from_pretrained(base_model, str(adapter_dir))
    print("[merge] Running merge_and_unload()...")
    merged_model = peft_model.merge_and_unload()

    print(f"[merge] Saving merged HF weights to {merged_dir} (2GB shards for 16GB RAM safety)...")
    merged_model.save_pretrained(
        str(merged_dir),
        safe_serialization=True,
        max_shard_size="2GB",
    )

    try:
        tokenizer = AutoTokenizer.from_pretrained(str(adapter_dir))
    except Exception:  # noqa: BLE001
        tokenizer = AutoTokenizer.from_pretrained(base_model_id)
    tokenizer.save_pretrained(str(merged_dir))

    # Ensure Distil's exact chat_template.jinja is preserved in the merged directory.
    chat_tpl = adapter_dir / "chat_template.jinja"
    if chat_tpl.is_file():
        shutil.copy2(chat_tpl, merged_dir / "chat_template.jinja")

    del merged_model, peft_model, base_model
    gc.collect()
    return base_model_id


def run_step(cmd: list[str], label: str) -> None:
    """Run a subprocess command and stream its output directly."""
    print(f"[{label}] Running: {' '.join(cmd)}")
    subprocess.run(cmd, check=True)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Merge a Distil Labs LoRA adapter, convert to f16 GGUF, and quantize."
    )
    parser.add_argument(
        "--adapter-dir",
        type=Path,
        default=DEFAULT_ADAPTER_DIR,
        help="Path to downloaded Distil model directory or its model-adapter subdirectory.",
    )
    parser.add_argument(
        "--output-gguf",
        type=Path,
        default=DEFAULT_OUTPUT_GGUF,
        help="Destination path for the quantized GGUF file.",
    )
    parser.add_argument(
        "--quant",
        type=str,
        default="Q8_0",
        help="GGUF quantization type (e.g. Q8_0 for <1B, Q4_K_M for 2B/4B).",
    )
    parser.add_argument(
        "--llama-src",
        type=Path,
        default=DEFAULT_LLAMA_SRC,
        help="Path to llama.cpp source checkout containing convert_hf_to_gguf.py.",
    )
    parser.add_argument(
        "--llama-quantize",
        type=Path,
        default=None,
        help="Explicit path to llama-quantize binary (auto-detected if omitted).",
    )
    parser.add_argument(
        "--work-dir",
        type=Path,
        default=DEFAULT_WORK_DIR,
        help="Temporary working directory for intermediate merged weights and f16 GGUF.",
    )
    parser.add_argument(
        "--keep-intermediates",
        action="store_true",
        help="Keep intermediate merged HF directory and f16 GGUF after quantization.",
    )
    parser.add_argument(
        "--merge-only-dir",
        type=Path,
        default=None,
        help="Internal flag: run only the LoRA merge into this directory and exit (reclaims RSS).",
    )
    return parser.parse_args()


def main() -> int:
    t0 = time.perf_counter()
    args = parse_args()

    adapter_dir = resolve_adapter_dir(args.adapter_dir.resolve())

    if args.merge_only_dir is not None:
        merge_lora(adapter_dir, args.merge_only_dir.resolve())
        return 0

    output_gguf = args.output_gguf.resolve()
    output_gguf.parent.mkdir(parents=True, exist_ok=True)

    convert_script = args.llama_src.resolve() / "convert_hf_to_gguf.py"
    if not convert_script.is_file():
        raise FileNotFoundError(f"convert_hf_to_gguf.py not found at {convert_script}")

    llama_quantize_bin = find_llama_quantize(args.llama_quantize)

    work_dir = args.work_dir.resolve()
    work_dir.mkdir(parents=True, exist_ok=True)
    merged_dir = work_dir / f"{output_gguf.stem}-merged"
    f16_gguf = work_dir / f"{output_gguf.stem}-f16.gguf"

    adapter_cfg = json.loads((adapter_dir / "adapter_config.json").read_text(encoding="utf-8"))
    base_model_id = str(adapter_cfg["base_model_name_or_path"])

    # Run LoRA merge in a dedicated subprocess so the OS reclaims all CPU RAM
    # before convert_hf_to_gguf.py runs (critical on 16 GB Apple Silicon Macs).
    run_step(
        [
            sys.executable,
            str(Path(__file__).resolve()),
            "--adapter-dir",
            str(adapter_dir),
            "--merge-only-dir",
            str(merged_dir),
        ],
        label="merge-subproc",
    )

    run_step(
        [
            sys.executable,
            str(convert_script),
            str(merged_dir),
            "--outfile",
            str(f16_gguf),
            "--outtype",
            "f16",
        ],
        label="convert",
    )

    run_step(
        [
            str(llama_quantize_bin),
            str(f16_gguf),
            str(output_gguf),
            args.quant,
        ],
        label="quantize",
    )

    if not args.keep_intermediates:
        print(f"[cleanup] Removing intermediates: {merged_dir} and {f16_gguf}")
        if merged_dir.exists():
            shutil.rmtree(merged_dir)
        if f16_gguf.exists():
            f16_gguf.unlink()

    size_bytes = output_gguf.stat().st_size
    size_mb = size_bytes / (1024 * 1024)
    elapsed_s = time.perf_counter() - t0
    print(
        f"[done] base={base_model_id} quant={args.quant} "
        f"output={output_gguf} size={size_bytes} bytes ({size_mb:.2f} MiB) "
        f"elapsed={elapsed_s:.1f}s"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
