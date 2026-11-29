"""Gradium STT adapter: WAV chunking under the 300 s cap and NDJSON segment parsing."""

from __future__ import annotations

import asyncio
import io
import json
import wave

import httpx

from backend.app.config import settings
from backend.app.services import gradium_voice


def _silent_wav(seconds: float, rate: int = 24000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(b"\x00\x00" * int(seconds * rate))
    return buf.getvalue()


def test_split_wav_respects_chunk_limit() -> None:
    chunks = gradium_voice.split_wav(_silent_wav(10, rate=8000), max_seconds=4)
    assert [round(offset, 2) for _, offset in chunks] == [0.0, 4.0, 8.0]
    for data, _ in chunks:
        with wave.open(io.BytesIO(data), "rb") as w:
            assert w.getnframes() / w.getframerate() <= 4


def test_transcribe_parses_ndjson_and_offsets_chunks(monkeypatch, tmp_path) -> None:
    calls: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        n = len(calls)
        lines = [
            {"type": "text", "text": f"Satz {n}", "start_s": 0.5, "stream_id": 0},
            {"type": "end_text", "stop_s": 1.5, "stream_id": 0},
        ]
        return httpx.Response(200, text="\n".join(json.dumps(line) for line in lines) + "\n")

    real_client = httpx.AsyncClient
    monkeypatch.setattr(
        gradium_voice.httpx,
        "AsyncClient",
        lambda **kw: real_client(transport=httpx.MockTransport(handler), **kw),
    )
    monkeypatch.setattr(gradium_voice, "STT_CHUNK_SECONDS", 4)
    monkeypatch.setattr(gradium_voice, "TRANSCRIPT_DIR", tmp_path)
    monkeypatch.setattr(gradium_voice, "REPO_ROOT", tmp_path)
    monkeypatch.setattr(settings, "gradium_api_key", "test-key")
    monkeypatch.setattr(settings, "gradium_api_base", "https://api.gradium.ai/api")

    result = asyncio.run(
        gradium_voice.transcribe_voice_note(_silent_wav(6, rate=8000), "site-visit.wav", visit_id="v1")
    )

    assert result["mode"] == "gradium_live"
    assert result["text"] == "Satz 1 Satz 2"
    assert result["words"] == [
        {"text": "Satz 1", "start_s": 0.5, "stop_s": 1.5},
        {"text": "Satz 2", "start_s": 4.5, "stop_s": 5.5},
    ]
    assert len(calls) == 2
    assert str(calls[0].url).startswith("https://api.gradium.ai/api/speech/asr")
    assert calls[0].headers["x-api-key"] == "test-key"
    assert calls[0].headers["content-type"] == "audio/wav"
    assert json.loads(calls[0].url.params["json_config"]) == {"language": "any"}
    assert result["log_path"] and list(tmp_path.glob("v1-*.json"))


def test_transcribe_falls_back_without_key(monkeypatch) -> None:
    monkeypatch.setattr(settings, "gradium_api_key", "")
    result = asyncio.run(gradium_voice.transcribe_voice_note(_silent_wav(1), "a.wav", fallback_text="x"))
    assert result["mode"] == "offline_fallback"
    assert result["text"] == "x"
    assert result["error"] == "GRADIUM_API_KEY not set"


def test_transcribe_rejects_webm(monkeypatch) -> None:
    monkeypatch.setattr(settings, "gradium_api_key", "k")
    result = asyncio.run(gradium_voice.transcribe_voice_note(b"\x1aE\xdf\xa3webm", "a.webm"))
    assert result["mode"] == "offline_fallback"
    assert "Unsupported audio format" in result["error"]


def test_group_segments_into_sentences() -> None:
    words = [
        {"text": "der", "start_s": 0.0, "stop_s": 0.4},
        {"text": "Zählerschrank ist", "start_s": 0.4, "stop_s": 1.1},
        {"text": "alt.", "start_s": 1.1, "stop_s": 1.7},
        {"text": "kein", "start_s": 1.8, "stop_s": 2.0},
        {"text": "SLS", "start_s": 2.0, "stop_s": 2.4},
        {"text": "HAK", "start_s": 5.0, "stop_s": 5.4},
    ]
    lines = gradium_voice.group_segments(words)
    assert [(line["text"], line["start_s"], line["stop_s"]) for line in lines] == [
        ("Der Zählerschrank ist alt.", 0.0, 1.7),
        ("Kein SLS", 1.8, 2.4),
        ("HAK", 5.0, 5.4),
    ]


def test_detect_language() -> None:
    de = gradium_voice.detect_language("Der Zählerschrank ist alt, kein SLS-Schalter, der HAK ist verplombt.")
    en = gradium_voice.detect_language("The meter cabinet is old and there is no main switch.")
    assert de["code"] == "de"
    assert en["code"] == "en"
    assert gradium_voice.detect_language("SLS")["code"] == "unknown"
    assert gradium_voice.normalize_language("DE") == "de"
    assert gradium_voice.normalize_language("klingon") == "any"
