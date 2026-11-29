"""Live Gradium STT: relay phone PCM to Gradium's streaming WebSocket while the visit is recorded.

The phone streams 24 kHz mono 16-bit PCM to our backend; we re-frame it into Gradium's
1920-sample (80 ms) frames and forward it. Gradium sessions are capped at 300 s, so we
rotate to a fresh session after ROTATE_MIN_S of audio at the next pause (VAD), or hard at
ROTATE_MAX_S. Segment timestamps are offset so they stay continuous across sessions.
"""

from __future__ import annotations

import asyncio
import base64
import contextlib
import json
import logging
from collections.abc import Awaitable, Callable
from typing import Any

from websockets.asyncio.client import ClientConnection, connect

from backend.app.config import settings
from backend.app.services.gradium_voice import finalize_transcript, normalize_language

logger = logging.getLogger(__name__)

SAMPLE_RATE = 24000
FRAME_SAMPLES = 1920
FRAME_BYTES = FRAME_SAMPLES * 2
ROTATE_MIN_S = 240.0
ROTATE_MAX_S = 280.0
PAUSE_PROB = 0.6
FINISH_TIMEOUT_S = 20.0

SegmentCallback = Callable[[dict[str, Any]], Awaitable[None]]
Connector = Callable[[], Awaitable[ClientConnection]]


def stt_ws_url() -> str:
    base = settings.gradium_api_base.rstrip("/")
    if base.startswith("http"):
        base = "ws" + base[4:]
    if not base.endswith("/api"):
        base = "wss://api.gradium.ai/api"
    return f"{base}/speech/asr"


async def default_connector() -> ClientConnection:
    return await connect(
        stt_ws_url(),
        additional_headers={"x-api-key": settings.gradium_api_key},
        max_size=None,
        open_timeout=10,
    )


class GradiumSession:
    """One Gradium STT WebSocket session (<= 300 s of audio)."""

    def __init__(self, ws: ClientConnection, offset_s: float, owner: LiveTranscriber) -> None:
        self.ws = ws
        self.offset_s = offset_s
        self.owner = owner
        self.samples_sent = 0
        self.paused = False
        self.reader: asyncio.Task[None] | None = None

    @property
    def duration_s(self) -> float:
        return self.samples_sent / SAMPLE_RATE

    async def send_frame(self, frame: bytes) -> None:
        await self.ws.send(json.dumps({"type": "audio", "audio": base64.b64encode(frame).decode()}))
        self.samples_sent += len(frame) // 2

    async def read_loop(self) -> None:
        try:
            async for raw in self.ws:
                msg = json.loads(raw)
                kind = msg.get("type")
                if kind == "text":
                    await self.owner.add_segment(
                        {
                            "text": msg.get("text", ""),
                            "start_s": round(self.offset_s + float(msg.get("start_s", 0.0)), 2),
                            "stop_s": None,
                        }
                    )
                elif kind == "end_text":
                    self.owner.close_segment(round(self.offset_s + float(msg.get("stop_s", 0.0)), 2))
                elif kind == "step":
                    vad = msg.get("vad") or []
                    if vad:
                        self.paused = float(vad[0].get("inactivity_prob", 0.0)) >= PAUSE_PROB
                elif kind == "error":
                    self.owner.error = f"Gradium: {msg.get('message')} ({msg.get('code')})"
                    logger.warning("Gradium STT stream error: %s", msg)
                    break
                elif kind == "end_of_stream":
                    break
        except Exception as exc:  # noqa: BLE001 — network errors end this session only
            self.owner.error = self.owner.error or f"Gradium connection lost: {exc}"
            logger.warning("Gradium STT stream failed: %s", exc)
        finally:
            with contextlib.suppress(Exception):
                await self.ws.close()

    async def end(self) -> None:
        with contextlib.suppress(Exception):
            await self.ws.send(json.dumps({"type": "end_of_stream"}))


class LiveTranscriber:
    def __init__(
        self,
        language: str = "any",
        on_segment: SegmentCallback | None = None,
        connector: Connector | None = None,
    ) -> None:
        self.language = normalize_language(language)
        self.on_segment = on_segment
        self.connector = connector
        self.segments: list[dict[str, Any]] = []
        self.error: str | None = None
        self.sessions: list[GradiumSession] = []
        self.current: GradiumSession | None = None
        self.total_samples = 0
        self._buffer = bytearray()

    async def _open_session(self) -> None:
        ws = await (self.connector or default_connector)()
        await ws.send(
            json.dumps(
                {
                    "type": "setup",
                    "model_name": "default",
                    "input_format": "pcm",
                    "json_config": {"language": self.language},
                }
            )
        )
        session = GradiumSession(ws, self.total_samples / SAMPLE_RATE, self)
        session.reader = asyncio.create_task(session.read_loop())
        self.sessions.append(session)
        self.current = session

    async def start(self) -> None:
        await self._open_session()

    async def add_segment(self, seg: dict[str, Any]) -> None:
        self.segments.append(seg)
        if self.on_segment:
            await self.on_segment(seg)

    def close_segment(self, stop_s: float) -> None:
        for seg in reversed(self.segments):
            if seg["stop_s"] is None:
                seg["stop_s"] = stop_s
                break

    @property
    def failed(self) -> bool:
        return self.error is not None

    async def _rotate(self) -> None:
        old = self.current
        if old is not None:
            await old.end()  # old reader keeps draining its final text in the background
        await self._open_session()

    async def send_audio(self, pcm: bytes) -> None:
        if self.failed or self.current is None:
            return
        self._buffer.extend(pcm)
        while len(self._buffer) >= FRAME_BYTES:
            frame = bytes(self._buffer[:FRAME_BYTES])
            del self._buffer[:FRAME_BYTES]
            cur = self.current
            if cur.reader is not None and cur.reader.done():
                self.error = self.error or "Gradium session closed unexpectedly"
                return
            dur = cur.duration_s
            if dur >= ROTATE_MAX_S or (dur >= ROTATE_MIN_S and cur.paused):
                await self._rotate()
                cur = self.current
            await cur.send_frame(frame)
            self.total_samples += FRAME_SAMPLES

    async def finish(self) -> dict[str, Any]:
        if self.current is not None and not self.failed:
            if self._buffer:
                pad = bytes(self._buffer) + b"\x00" * (FRAME_BYTES - len(self._buffer))
                self._buffer.clear()
                with contextlib.suppress(Exception):
                    await self.current.send_frame(pad)
            await self.current.end()
        readers = [s.reader for s in self.sessions if s.reader is not None]
        if readers:
            _, pending = await asyncio.wait(readers, timeout=FINISH_TIMEOUT_S)
            for task in pending:
                task.cancel()
            if pending:
                self.error = self.error or "Timed out waiting for Gradium final text"
        return {
            **finalize_transcript(self.segments, self.language),
            "chunks": len(self.sessions),
            "duration_s": round(self.total_samples / SAMPLE_RATE, 2),
            "mode": "gradium_live" if not self.failed else "offline_fallback",
            "complete": not self.failed,
            "provider": "gradium-stream",
            "error": self.error,
        }
