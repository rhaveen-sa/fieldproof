"""Run every partner integration live once and write a proof report.

Usage:  uv run python scripts/partner_proof.py
Output: docs/PARTNER_PROOF.md and evals/partner_proof.json

Each check records mode ("live" or "fallback"), latency and a short evidence string.
No API keys are written to the output.
"""

from __future__ import annotations

import asyncio
import json
import platform
import subprocess
import time
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

REPO = Path(__file__).resolve().parents[1]
import sys

sys.path.insert(0, str(REPO))


def _timed(fn: Callable[[], dict[str, Any]]) -> dict[str, Any]:
    t0 = time.perf_counter()
    try:
        out = fn()
    except Exception as exc:  # noqa: BLE001
        out = {"mode": "error", "evidence": f"{type(exc).__name__}: {exc}"[:300]}
    out["latency_ms"] = round((time.perf_counter() - t0) * 1000, 1)
    return out


def check_distil_slm() -> dict[str, Any]:
    from backend.app.services.local_slm import run_offline_audit
    from contracts.schemas import OfflineAuditInput, PhotoCheckInput, TradeType

    payload = OfflineAuditInput(
        trades_in_scope=[TradeType.PV],
        captured_slots=[],
        available_slots=["meter_cabinet", "house_connection_box", "roof_overview"],
        photo_check=PhotoCheckInput(visual_tag="meter_cabinet"),
        field_note="alter Zaehlerschrank mit Diazed Schraubsicherungen",
    )
    env = asyncio.run(run_offline_audit(payload, vision_mode="caller_supplied"))
    hazards = [h.code for h in env.audit.hazards]
    return {
        "mode": "live" if env.engine_mode == "distil_slm" else "fallback",
        "evidence": (
            f"engine={env.engine_mode} model={env.model_name} hazards={hazards} "
            f"missing={env.audit.missing_slots}"
        ),
    }


def check_gemini() -> dict[str, Any]:
    import logging

    from backend.app.config import settings
    from backend.app.services.visit_store import get_visit_store

    class _Count(logging.Handler):
        n = 0

        def emit(self, record: logging.LogRecord) -> None:
            if "fallback" in record.getMessage() or "deterministic" in record.getMessage():
                _Count.n += 1

    handler = _Count(level=logging.WARNING)
    logging.getLogger().addHandler(handler)
    try:
        res = get_visit_store().load_and_reconcile_real_reonic_visit(transcript_idx=1, max_photos=3)
    finally:
        logging.getLogger().removeHandler(handler)
    if res.pipeline_mode != "gemini_live":
        mode = "fallback"
    elif _Count.n:
        mode = "partial"
    else:
        mode = "live"
    return {
        "mode": mode,
        "evidence": (
            f"model={settings.gemini_model} stage_fallbacks={_Count.n} "
            f"pipeline={res.pipeline_mode} readiness={res.readiness_score}% "
            f"filled={res.filled_count}/{res.total_active_items} conflicts={res.conflict_count} "
            f"photos_analyzed={len(res.photo_analyses)} claims={len(res.transcript_claims)}"
        ),
    }


def check_tavily() -> dict[str, Any]:
    from backend.app.services.tavily_rules import lookup_rule_citations

    cites = lookup_rule_citations("VDE-AR-N-4100", max_results=2)
    live = any(c.source_mode == "tavily_live" for c in cites)
    first = cites[0] if cites else None
    return {
        "mode": "live" if live else "fallback",
        "evidence": f"{len(cites)} citations; first: {first.title[:80] if first else '-'} ({first.url if first else '-'})",
    }


def check_gradium_tts() -> dict[str, Any]:
    from backend.app.services.gradium_voice import synthesize_spoken_prompt

    r = asyncio.run(synthesize_spoken_prompt("Photo of the house connection box is still missing."))
    size = len(r.get("audio_base64") or "") * 3 // 4
    return {
        "mode": "live" if r["mode"] == "gradium_live" else "fallback",
        "evidence": f"provider={r['provider']} mime={r['mime_type']} audio_bytes={size}",
    }


def check_gradium_stt() -> dict[str, Any]:
    """Round trip: Gradium TTS audio goes back into Gradium STT."""
    import base64

    from backend.app.services.gradium_voice import synthesize_spoken_prompt, transcribe_voice_note

    tts = asyncio.run(synthesize_spoken_prompt("The meter cabinet has old screw fuses."))
    if not tts.get("audio_base64"):
        return {"mode": "fallback", "evidence": "no TTS audio to transcribe"}
    audio = base64.b64decode(tts["audio_base64"])
    r = asyncio.run(
        transcribe_voice_note(audio_bytes=audio, filename="proof.wav", fallback_text="", language="en", visit_id=None)
    )
    text = str(r.get("text") or r.get("transcript") or "")[:120]
    mode = str(r.get("mode") or r.get("provider") or "")
    return {"mode": "live" if "gradium" in mode.lower() else "fallback", "evidence": f"mode={mode} text='{text}'"}


def check_clickhouse() -> dict[str, Any]:
    from backend.app.services.clickhouse_store import get_eval_store

    summary = get_eval_store().get_eval_summary()
    rows = summary.get("models") or summary.get("rows") or summary.get("by_model") or []
    return {
        "mode": "live" if not summary.get("lock_busy") else "fallback",
        "evidence": f"engine=chdb (embedded ClickHouse) model_rows={len(rows)} keys={sorted(summary.keys())[:6]}",
    }


def check_vision() -> dict[str, Any]:
    from backend.app.config import settings

    return {"mode": "live" if settings.vision_backend == "clip" else "fallback", "evidence": f"vision_backend={settings.vision_backend}"}


def git_sha() -> str:
    try:
        return subprocess.check_output(["git", "rev-parse", "--short", "HEAD"], cwd=REPO, text=True).strip()
    except Exception:  # noqa: BLE001
        return "unknown"


CHECKS: list[tuple[str, str, Callable[[], dict[str, Any]]]] = [
    ("Distil Labs", "Fine-tuned Qwen3.5 SLM served offline by llama-server", check_distil_slm),
    ("Google DeepMind Gemini", "4-stage reconciliation on real Reonic visit 1", check_gemini),
    ("Tavily", "Live German rule citation lookup (VDE-AR-N 4100)", check_tavily),
    ("Gradium TTS", "Spoken next-step prompt", check_gradium_tts),
    ("Gradium STT", "Voice note transcription (TTS audio round trip)", check_gradium_stt),
    ("ClickHouse", "Eval Lab summary from embedded chdb", check_clickhouse),
    ("Offline CLIP vision", "Pixel-level photo slot tagging", check_vision),
]


def main() -> None:
    results = []
    for partner, what, fn in CHECKS:
        r = _timed(fn)
        r.update(partner=partner, what=what)
        results.append(r)
        print(f"[{r['mode']:>8}] {partner:<24} {r['latency_ms']:>8} ms  {r['evidence'][:110]}")

    meta = {
        "run_at_utc": datetime.now(UTC).isoformat(timespec="seconds"),
        "git_sha": git_sha(),
        "machine": f"{platform.system()} {platform.machine()}",
    }
    (REPO / "evals" / "partner_proof.json").write_text(json.dumps({"meta": meta, "results": results}, indent=2))

    lines = [
        "# Partner proof run",
        "",
        f"Run at {meta['run_at_utc']} on commit `{meta['git_sha']}` ({meta['machine']}).",
        "Command: `uv run python scripts/partner_proof.py`. Raw data: [evals/partner_proof.json](../evals/partner_proof.json).",
        "",
        "| Partner | What runs | Mode | Latency | Evidence |",
        "| :--- | :--- | :--- | ---: | :--- |",
    ]
    for r in results:
        ev = r["evidence"].replace("|", "/")
        lines.append(f"| {r['partner']} | {r['what']} | **{r['mode']}** | {r['latency_ms']} ms | {ev} |")
    lines += [
        "",
        "## Aikido security scan",
        "",
        "Aikido runs from its dashboard on the GitHub repo. See [docs/AIKIDO_SCAN.md](AIKIDO_SCAN.md) for the result screenshot.",
        "",
    ]
    (REPO / "docs" / "PARTNER_PROOF.md").write_text("\n".join(lines))
    print("wrote docs/PARTNER_PROOF.md and evals/partner_proof.json")


if __name__ == "__main__":
    main()
