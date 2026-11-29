"""Gradium voice integration for on-site STT notes and spoken basement hazard alerts."""

from __future__ import annotations

import base64
import io
import json
import logging
import mimetypes
import re
import time
import wave
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx

from backend.app.config import REPO_ROOT, settings

logger = logging.getLogger(__name__)

AUDIO_MIME_BY_EXT: dict[str, str] = {
    ".webm": "audio/webm",
    ".mp4": "audio/mp4",
    ".m4a": "audio/mp4",
    ".aac": "audio/aac",
    ".ogg": "audio/ogg",
    ".opus": "audio/ogg",
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
}


def resolve_audio_mime_type(filename: str) -> str:
    """Deterministically derive audio MIME type from filename for Chrome, iOS Safari and Capacitor."""
    ext = Path(filename or "").suffix.lower()
    if ext in AUDIO_MIME_BY_EXT:
        return AUDIO_MIME_BY_EXT[ext]
    guessed, _ = mimetypes.guess_type(filename or "")
    if guessed and guessed.startswith("audio/"):
        return guessed
    return "audio/webm"

# Gradium STT sessions are capped at 300 s; stay well below with some headroom.
STT_CHUNK_SECONDS = 240
STT_ENDPOINT = "https://api.gradium.ai/api/speech/asr"
TRANSCRIPT_DIR = REPO_ROOT / "backend" / "data" / "transcripts"

_CONTENT_TYPES = {"wav": "audio/wav", "pcm": "audio/pcm", "opus": "audio/ogg"}


def _detect_format(audio_bytes: bytes, filename: str) -> str:
    if audio_bytes[:4] == b"RIFF" and audio_bytes[8:12] == b"WAVE":
        return "wav"
    if audio_bytes[:4] == b"OggS":
        return "opus"
    if filename.lower().endswith(".pcm"):
        return "pcm"
    return "unsupported"


def split_wav(audio_bytes: bytes, max_seconds: int | None = None) -> list[tuple[bytes, float]]:
    """Split a PCM WAV into <= max_seconds WAV chunks. Returns (wav_bytes, offset_s) pairs."""
    max_seconds = max_seconds or STT_CHUNK_SECONDS
    with wave.open(io.BytesIO(audio_bytes), "rb") as src:
        params = src.getparams()
        rate = src.getframerate()
        frames_per_chunk = rate * max_seconds
        chunks: list[tuple[bytes, float]] = []
        offset_frames = 0
        while True:
            frames = src.readframes(frames_per_chunk)
            if not frames:
                break
            buf = io.BytesIO()
            with wave.open(buf, "wb") as dst:
                # Set fields one by one: streamed WAVs carry a 0xFFFFFFFF frame count.
                dst.setnchannels(params.nchannels)
                dst.setsampwidth(params.sampwidth)
                dst.setframerate(params.framerate)
                dst.writeframes(frames)
            chunks.append((buf.getvalue(), offset_frames / rate))
            offset_frames += len(frames) // (params.sampwidth * params.nchannels)
    return chunks


def _stt_url() -> str:
    base = settings.gradium_api_base.rstrip("/")
    # Accept either the API root (".../api") or a legacy value; always hit /speech/asr.
    if base.endswith("/api"):
        return f"{base}/speech/asr"
    return STT_ENDPOINT


async def _gradium_stt_chunk(
    client: httpx.AsyncClient, audio: bytes, fmt: str, language: str, offset_s: float
) -> list[dict[str, Any]]:
    """POST one chunk to Gradium and parse its NDJSON stream into timed segments."""
    segments: list[dict[str, Any]] = []
    async with client.stream(
        "POST",
        _stt_url(),
        params={"json_config": json.dumps({"language": language})},
        headers={"x-api-key": settings.gradium_api_key, "Content-Type": _CONTENT_TYPES[fmt]},
        content=audio,
    ) as resp:
        if resp.status_code != 200:
            body = (await resp.aread()).decode("utf-8", "replace").strip()
            detail = "" if body.startswith("<") else f": {body[:200]}"
            raise RuntimeError(f"Gradium STT HTTP {resp.status_code}{detail}")
        async for line in resp.aiter_lines():
            if not line.strip():
                continue
            msg = json.loads(line)
            kind = msg.get("type")
            if kind == "text":
                segments.append(
                    {
                        "text": msg.get("text", ""),
                        "start_s": round(offset_s + float(msg.get("start_s", 0.0)), 2),
                        "stop_s": None,
                    }
                )
            elif kind == "end_text" and segments and segments[-1]["stop_s"] is None:
                segments[-1]["stop_s"] = round(offset_s + float(msg.get("stop_s", 0.0)), 2)
            elif kind == "error":
                raise RuntimeError(f"Gradium STT error: {msg.get('message')}")
    return segments


# Gradium STT supports these; "any" lets the model pick per utterance.
SUPPORTED_LANGUAGES = {"en", "de", "fr", "es", "pt"}

_STOPWORDS: dict[str, set[str]] = {
    "de": {"der", "die", "das", "und", "ist", "nicht", "kein", "keine", "ein", "eine", "mit", "auf",
           "im", "zu", "den", "dem", "es", "ich", "wir", "auch", "noch", "hier", "vom", "für", "sind"},
    "en": {"the", "and", "is", "not", "no", "a", "an", "with", "on", "in", "to", "of", "it", "we",
           "there", "this", "that", "are", "has", "have", "for", "from", "be"},
    "fr": {"le", "la", "les", "et", "est", "pas", "un", "une", "avec", "sur", "dans", "de", "des",
           "du", "il", "nous", "ce", "qui", "que", "pour", "sont"},
    "es": {"el", "la", "los", "las", "y", "es", "no", "un", "una", "con", "en", "de", "del", "que",
           "hay", "por", "para", "está", "son", "se"},
    "pt": {"o", "a", "os", "as", "e", "é", "não", "um", "uma", "com", "em", "de", "do", "da", "que",
           "tem", "para", "por", "são", "está"},
}


def detect_language(text: str) -> dict[str, Any]:
    """Cheap stopword vote over Gradium's supported languages. Returns code + share per language."""
    words = [w.strip(".,;:!?\"'()").lower() for w in text.split()]
    words = [w for w in words if w]
    scores = {lang: sum(w in stop for w in words) for lang, stop in _STOPWORDS.items()}
    total = sum(scores.values())
    if total < 2:
        return {"code": "unknown", "confidence": 0.0, "scores": {}}
    best = max(scores, key=lambda k: scores[k])
    shares = {k: round(v / total, 2) for k, v in scores.items() if v}
    return {"code": best, "confidence": shares[best], "scores": shares}


def group_segments(words: list[dict[str, Any]], max_gap_s: float = 1.0) -> list[dict[str, Any]]:
    """Merge Gradium's word-level segments into sentence lines (split on . ? ! or pauses)."""
    lines: list[dict[str, Any]] = []
    current: dict[str, Any] | None = None
    for w in sorted(words, key=lambda s: s["start_s"]):
        text = w["text"].strip()
        if not text:
            continue
        gap = (
            current is not None
            and current["stop_s"] is not None
            and w["start_s"] - current["stop_s"] > max_gap_s
        )
        if current is None or gap:
            if current is not None:
                lines.append(current)
            current = {"text": text, "start_s": w["start_s"], "stop_s": w["stop_s"]}
        else:
            current["text"] = f"{current['text']} {text}"
            current["stop_s"] = w["stop_s"] if w["stop_s"] is not None else current["stop_s"]
        if text[-1] in ".?!":
            lines.append(current)
            current = None
    if current is not None:
        lines.append(current)
    for line in lines:
        line["text"] = line["text"][0].upper() + line["text"][1:]
    return lines


def finalize_transcript(words: list[dict[str, Any]], requested_language: str) -> dict[str, Any]:
    """Shared shape for POST and streaming results: sentence lines, raw words, detected language."""
    lines = group_segments(words)
    text = " ".join(line["text"] for line in lines)
    return {
        "text": text,
        "segments": lines,
        "words": sorted((w for w in words if w["text"].strip()), key=lambda s: s["start_s"]),
        "language": requested_language,
        "detected_language": detect_language(text),
    }


def normalize_language(language: str | None) -> str:
    lang = (language or "any").strip().lower()
    return lang if lang in SUPPORTED_LANGUAGES or lang == "any" else "any"


def _safe_file_stem(value: Any) -> str:
    """Keep only letters, digits, '-' and '_' so a client value can never become a path."""
    stem = re.sub(r"[^A-Za-z0-9_-]", "_", str(value or "visit"))[:64].strip("_")
    return stem or "visit"


def save_transcript(record: dict[str, Any]) -> str | None:
    try:
        TRANSCRIPT_DIR.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
        name = f"{_safe_file_stem(record.get('visit_id'))}-{stamp}.json"
        path = (TRANSCRIPT_DIR / name).resolve()
        if path.parent != TRANSCRIPT_DIR.resolve():
            raise OSError(f"Refusing to write outside {TRANSCRIPT_DIR}")
        path.write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
        return str(path.relative_to(REPO_ROOT))
    except OSError as exc:
        logger.warning("Could not save transcript log: %s", exc)
        return None


async def transcribe_voice_note(
    audio_bytes: bytes,
    filename: str = "note.wav",
    fallback_text: str = "",
    language: str = "any",
    visit_id: str | None = None,
) -> dict[str, Any]:
    """Transcribe site-visit audio via Gradium STT (WAV/PCM/Ogg-Opus), chunked under the 300 s cap.

    Every successful transcript is also written to backend/data/transcripts/ as JSON.
    Without a key (or on failure) returns the fallback text so the workflow stays runnable.
    """
    language = normalize_language(language)
    filename = Path(filename or "note.wav").name
    fmt = _detect_format(audio_bytes, filename) if audio_bytes else "none"
    error: str | None = None

    if settings.gradium_api_key and fmt in _CONTENT_TYPES:
        started = time.perf_counter()
        try:
            chunks = split_wav(audio_bytes) if fmt == "wav" else [(audio_bytes, 0.0)]
            segments: list[dict[str, Any]] = []
            async with httpx.AsyncClient(timeout=httpx.Timeout(180.0, connect=10.0)) as client:
                for chunk, offset in chunks:
                    segments.extend(await _gradium_stt_chunk(client, chunk, fmt, language, offset))
            result: dict[str, Any] = {
                **finalize_transcript(segments, language),
                "chunks": len(chunks),
                "latency_ms": int((time.perf_counter() - started) * 1000),
                "mode": "gradium_live",
                "provider": "gradium",
            }
            result["log_path"] = save_transcript({**result, "visit_id": visit_id, "audio_bytes": len(audio_bytes)})
            return result
        except (httpx.HTTPError, ValueError, RuntimeError, wave.Error) as exc:
            error = str(exc)
            logger.warning("Gradium STT failed; using offline fallback: %s", exc)
    elif not settings.gradium_api_key:
        error = "GRADIUM_API_KEY not set"
    elif audio_bytes:
        error = f"Unsupported audio format for Gradium ({filename}); send WAV, PCM or Ogg/Opus"

    return {
        "text": fallback_text,
        "segments": [],
        "language": language,
        "mode": "offline_fallback",
        "provider": "gradium-offline-fallback",
        "error": error,
    }


async def synthesize_spoken_prompt(text: str) -> dict[str, Any]:
    """Generate spoken audio via Gradium TTS when key is set, else signal browser offline speech."""
    if settings.gradium_api_key and text.strip():
        try:
            base = settings.gradium_api_base.rstrip("/")
            if not base.endswith("/api"):
                base = "https://api.gradium.ai/api"
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    f"{base}/speech/tts",
                    headers={
                        "x-api-key": settings.gradium_api_key,
                        "Content-Type": "application/json",
                    },
                    json={
                        "text": text,
                        "voice_id": settings.gradium_voice_id,
                        "model_name": "default",
                        "output_format": "wav",
                        "only_audio": True,
                    },
                )
                if resp.status_code != 200:
                    logger.warning("Gradium TTS HTTP %s: %s", resp.status_code, resp.text[:200])
                if resp.status_code == 200:
                    return {
                        "text": text,
                        "audio_base64": base64.b64encode(resp.content).decode("ascii"),
                        "mime_type": resp.headers.get("content-type", "audio/wav"),
                        "mode": "gradium_live",
                        "provider": "gradium-tts",
                    }
        except (httpx.HTTPError, ValueError) as exc:
            logger.warning("Gradium voice call failed; using offline fallback: %s", exc)

    return {
        "text": text,
        "audio_base64": None,
        "mime_type": None,
        "mode": "browser_speech_fallback",
        "provider": "offline-phonon-fallback",
    }
