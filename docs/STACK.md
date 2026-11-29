# FieldProof Stack Decision

**Status:** Shipped (`2026-11-29`)

## Decision

One codebase (**Vite + React 18 + TypeScript**) ships as an offline PWA (`vite-plugin-pwa`) and wraps iOS and Android apps via **Capacitor** (`ai.fieldproof.app`).
One **FastAPI + embedded ClickHouse (`chdb`)** backend serves online reconciliation, voice streaming, compliance citations and local edge inference.

| Layer | Shipped Choice |
| :--- | :--- |
| UI | React 18 + TypeScript (`^18.3.1`), built with Vite (`^6.1.0`) |
| Styling | Tailwind CSS + Industrial Swiss design tokens (`DESIGN.md`, `frontend/src/design-system/tokens.css`) |
| Routing | `react-router-dom` (`^6.29.0`) across `/`, `/worker`, `/planner`, `/stage`, `/checklist-preview`, `/verify/:token`, `/pitch`, `/design-preview` |
| Native shell (iOS / Android) | Capacitor (`^8.6.3`, `webDir: dist`) with `@capgo/capacitor-speech-recognition` (`^8.6.0`) |
| Pixel QA (Tier 0) | `frontend/src/lib/canvasQuality.ts` + `backend/app/services/vision_tagger.py` (`320x240` blur, glare, dark, 4-corner obstruction, `24x24` text acutance in `4` to `18 ms`) |
| Local vision tagger (Tier 1a) | Offline `openai/clip-vit-base-patch32` on Apple MPS (`~30 ms/photo`, `14` labels) with deterministic `_heuristic_visual_tag` fallback |
| Edge SLM (Tier 1b) | Distil Labs `Qwen3.5-0.8B` Iter 2 `Q6_K` (shipped local model: `77.78%` vs `79.63%` teacher, `600.57 MiB`, `1.3` to `1.5 s` per photo) on `llama-server` (`127.0.0.1:8080`, `--flash-attn on`, `--cache-ram 256`); `Qwen3.5-4B Q4_K_M` (`89.63%`, `2,583.32 MiB`, `-ngl 20`) is a research build only and not on the demo laptop or pitch deck |
| Voice STT and TTS | Gradium live WebSocket (`/api/voice/stream`, `24 kHz` PCM, `240 s`/`280 s` rotation) + batch `/api/voice/transcribe` + `/api/voice/speak` (`phonon-31m`) + Web Speech fallback |
| Offline storage | IndexedDB (`fieldproof-offline-db`, `1500 ms` timeout) with `localStorage` (`5 MB` quota guard) via `frontend/src/lib/offlineQueue.ts` |
| Online verifier (Tier 2) | FastAPI (`backend/app/main.py`) + `gemini-4-neon` 4-stage pipeline (`google-genai` Interactions API) + Tavily saved citations (`tavily_rules.py`, live search when `TAVILY_API_KEY` is set) |
| Analytics and evals | Embedded ClickHouse (`chdb` in `backend/app/services/clickhouse_store.py`) with lock-retry and cached summary fallback |

## Surfaces

| Surface | Where It Runs | Network Mode |
| :--- | :--- | :--- |
| `/` and `/worker` | Mobile browser PWA, GitHub Pages, or Capacitor shell | Works offline (`offlineQueue.ts` + `canvasQuality.ts` + local SLM) |
| `/planner`, `/checklist-preview` | Desktop browser | Online for `gemini-4-neon` / Tavily; works offline via deterministic fallback |
| `/verify/:token` | Homeowner mobile browser (zero install) | Online upload + browser pixel QA + human `react-signature-canvas` |
| `/stage`, `/pitch`, `/design-preview` | Desktop or mobile demo views | Online or offline PWA |

## Why This Stack

- **One React codebase:** `frontend/` serves workers, office planners and homeowners without maintaining separate Swift, Kotlin or Next.js trees.
- **No WebView model bloat:** The fine-tuned GGUF runs in `llama-server` (`127.0.0.1:8080`) on Apple M4 Metal. It stays outside Safari's `~1` to `1.5 GB` tab limit.
- **Native Capacitor path:** `frontend/capacitor.config.ts` wraps `frontend/dist` (`ai.fieldproof.app`). Shipped inference uses `llama-server` plus browser/Capacitor adapters (`offlineQueue.ts` + `@capgo/capacitor-speech-recognition`). Future native Swift and Kotlin `llama.cpp` plugins will move GGUF inference onto the phone.
- **Single-process backend:** FastAPI + `chdb` runs from `uv run uvicorn backend.app.main:app` with zero separate database container.

## Why Not the Alternatives

- **Next.js SSR:** Requires a Node runtime for server rendering and adds friction to static GitHub Pages PWA and Capacitor `webDir: dist` packaging. Vite builds static assets directly.
- **PWA only:** iOS Safari enforces strict tab memory caps and can evict IndexedDB data after inactivity. Capacitor + `localStorage` fallback protects field captures.
- **React Native or Flutter:** Would split UI components away from `@simonlampertcreativellc`'s Tailwind design system (`frontend/src/design-system/`).

## Operational Guardrails

1. **Pre-SLM gate:** Failed Tier 0 photos stop in `0 ms` inside `local_slm.py` without invoking `llama-server`.
2. **Exact 4-key SLM prompt:** `_serialize_slm_payload` strips `obstruction_ok`, `text_legible_ok` and `is_sealed` so live GGUF inputs match Distil Labs training data.
3. **16 GB Apple Silicon safety:** `distil/scripts/serve_local_slm.sh` enforces `-c 2048`, `-np 1`, `pgrep` single-instance lock and `-ngl 20` cap for the research-build `4B`.
4. **Human-only signatures:** `Signature` items stay `needs_human` until signed by a person on site or via `/verify/:token`.
5. **Zero secrets in client:** `GEMINI_API_KEY`, `TAVILY_API_KEY` and `GRADIUM_API_KEY` stay on the backend only.
