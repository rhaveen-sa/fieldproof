"""Gradium voice integration for on-site STT notes and spoken basement hazard alerts."""

from __future__ import annotations

import base64
import logging
from typing import Any

import httpx

from backend.app.config import settings

logger = logging.getLogger(__name__)


async def transcribe_voice_note(
    audio_bytes: bytes,
    filename: str = "note.webm",
    fallback_text: str = "",
) -> dict[str, Any]:
    """Transcribe field audio via Gradium STT when key is set, else return clean fallback."""
    if settings.gradium_api_key and audio_bytes:
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    f"{settings.gradium_api_base.rstrip('/')}/audio/transcriptions",
                    headers={"Authorization": f"Bearer {settings.gradium_api_key}"},
                    files={"file": (filename, audio_bytes, "audio/webm")},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    return {
                        "text": data.get("text", ""),
                        "mode": "gradium_live",
                        "provider": "gradium",
                    }
        except (httpx.HTTPError, ValueError) as exc:
            logger.warning("Gradium voice call failed; using offline fallback: %s", exc)

    return {
        "text": fallback_text or "ZSK alt, Diazed Schraubsicherungen, kein SLS, HAK noch nicht fotografiert.",
        "mode": "offline_fallback",
        "provider": "gradium-offline-fallback",
    }


async def synthesize_spoken_prompt(text: str) -> dict[str, Any]:
    """Generate spoken audio via Gradium TTS when key is set, else signal browser offline speech."""
    if settings.gradium_api_key and text.strip():
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    f"{settings.gradium_api_base.rstrip('/')}/audio/speech",
                    headers={
                        "Authorization": f"Bearer {settings.gradium_api_key}",
                        "Content-Type": "application/json",
                    },
                    json={"model": "phonon-31m", "input": text},
                )
                if resp.status_code == 200:
                    return {
                        "text": text,
                        "audio_base64": base64.b64encode(resp.content).decode("ascii"),
                        "mime_type": resp.headers.get("content-type", "audio/wav"),
                        "mode": "gradium_live",
                        "provider": "gradium-phonon",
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
