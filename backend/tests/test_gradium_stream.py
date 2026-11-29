"""Live Gradium STT relay: framing, session rotation, timestamp offsets, endpoint protocol."""

from __future__ import annotations

import asyncio
import base64
import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

from backend.app.config import settings
from backend.app.services import gradium_stream, gradium_voice
from backend.app.services.gradium_stream import FRAME_BYTES, SAMPLE_RATE, LiveTranscriber


class FakeGradiumWS:
    """Answers each session's end_of_stream with one timed text segment."""

    def __init__(self, index: int, fail: bool = False) -> None:
        self.index = index
        self.fail = fail
        self.sent: list[dict[str, Any]] = []
        self.inbox: asyncio.Queue[str | None] = asyncio.Queue()

    async def send(self, raw: str) -> None:
        msg = json.loads(raw)
        self.sent.append(msg)
        if msg["type"] == "audio" and self.fail:
            await self.inbox.put(json.dumps({"type": "error", "message": "boom", "code": 1011}))
        if msg["type"] == "end_of_stream":
            for out in (
                {"type": "text", "text": f"Teil {self.index}", "start_s": 1.0},
                {"type": "end_text", "stop_s": 2.0},
                {"type": "end_of_stream"},
            ):
                await self.inbox.put(json.dumps(out))

    def __aiter__(self) -> FakeGradiumWS:
        return self

    async def __anext__(self) -> str:
        item = await self.inbox.get()
        if item is None:
            raise StopAsyncIteration
        return item

    async def close(self) -> None:
        await self.inbox.put(None)


def make_connector(store: list[FakeGradiumWS], fail: bool = False):
    async def connector() -> FakeGradiumWS:
        ws = FakeGradiumWS(len(store) + 1, fail=fail)
        store.append(ws)
        return ws

    return connector


def test_frames_rotation_and_offsets(monkeypatch) -> None:
    monkeypatch.setattr(gradium_stream, "ROTATE_MIN_S", 1.0)
    monkeypatch.setattr(gradium_stream, "ROTATE_MAX_S", 2.0)
    sockets: list[FakeGradiumWS] = []

    async def run() -> dict[str, Any]:
        live = LiveTranscriber(language="de", connector=make_connector(sockets))
        await live.start()
        # 5 s of audio in odd-sized pieces -> re-framed into 1920-sample frames.
        pcm = b"\x01\x00" * (SAMPLE_RATE * 5)
        for i in range(0, len(pcm), 5000):
            await live.send_audio(pcm[i : i + 5000])
        return await live.finish()

    result = asyncio.run(run())

    assert sockets[0].sent[0] == {
        "type": "setup",
        "model_name": "default",
        "input_format": "pcm",
        "json_config": {"language": "de"},
    }
    audio_msgs = [m for ws in sockets for m in ws.sent if m["type"] == "audio"]
    assert all(len(base64.b64decode(m["audio"])) == FRAME_BYTES for m in audio_msgs)
    # Hard cap 2 s per session -> 5 s of audio needs 3 sessions.
    assert len(sockets) == 3
    assert result["complete"] is True
    assert result["text"] == "Teil 1 Teil 2 Teil 3"
    starts = [w["start_s"] for w in result["words"]]
    assert starts[0] == 1.0 and starts[1] == pytest.approx(3.0, abs=0.1) and starts[2] == pytest.approx(5.0, abs=0.1)
    assert all(w["stop_s"] is not None for w in result["words"])


def test_gradium_error_marks_incomplete() -> None:
    sockets: list[FakeGradiumWS] = []

    async def run() -> dict[str, Any]:
        live = LiveTranscriber(connector=make_connector(sockets, fail=True))
        await live.start()
        await live.send_audio(b"\x00" * FRAME_BYTES * 3)
        await asyncio.sleep(0.05)
        await live.send_audio(b"\x00" * FRAME_BYTES * 3)
        return await live.finish()

    result = asyncio.run(run())
    assert result["complete"] is False
    assert "boom" in result["error"]


def test_stream_endpoint_protocol(monkeypatch, tmp_path) -> None:
    sockets: list[FakeGradiumWS] = []
    monkeypatch.setattr(settings, "gradium_api_key", "k")
    monkeypatch.setattr(gradium_stream, "default_connector", make_connector(sockets))
    monkeypatch.setattr(gradium_voice, "TRANSCRIPT_DIR", tmp_path)
    monkeypatch.setattr(gradium_voice, "REPO_ROOT", tmp_path)

    from backend.app.main import app

    with TestClient(app) as client, client.websocket_connect("/api/voice/stream?language=de&visit_id=v9") as ws:
        assert ws.receive_json() == {"type": "ready"}
        ws.send_bytes(b"\x00\x00" * SAMPLE_RATE)
        ws.send_text(json.dumps({"type": "stop"}))
        msgs = []
        while True:
            m = ws.receive_json()
            msgs.append(m)
            if m["type"] == "final":
                break
    final = msgs[-1]
    assert final["complete"] is True
    assert final["text"] == "Teil 1"
    assert any(m["type"] == "segment" for m in msgs)
    assert list(tmp_path.glob("v9-*.json"))


def test_stream_endpoint_without_key(monkeypatch) -> None:
    monkeypatch.setattr(settings, "gradium_api_key", "")
    from backend.app.main import app

    with TestClient(app) as client, client.websocket_connect("/api/voice/stream") as ws:
        assert ws.receive_json()["type"] == "error"
