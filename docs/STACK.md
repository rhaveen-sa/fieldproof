# FieldProof Stack Decision

**Status:** Locked (2026-11-28)

## Decision

One codebase: **Vite + React + TypeScript**, shipped as a web app and wrapped as native iOS and Android apps with **Capacitor**.

| Layer | Choice |
| :--- | :--- |
| UI | React 18 + TypeScript, built with Vite |
| Styling | Tailwind CSS + shadcn/ui primitives, tokens from `DESIGN.md` (`frontend/src/design-system/tokens.css`) |
| Routing | `react-router-dom` |
| Native shell (iOS / Android) | Capacitor (`webDir: frontend/dist`) |
| On-device model | Distil Labs fine-tuned Qwen3.5 (0.8B preferred, 2B optional) as GGUF, run with **llama.cpp inside a native Capacitor plugin** (Swift / Kotlin), not in the WebView |
| Local storage | SQLite via a Capacitor SQLite plugin (visits, slots, photo references, outbox) |
| Photos | Capacitor Camera + Filesystem (files on device, paths in SQLite) |
| Connectivity & sync | Capacitor Network status + outbox pattern; Capacitor Background Runner where the OS allows |
| Backend | FastAPI (`backend/`), unchanged. The app syncs to the backend; the backend pushes to Reonic CRM. |

## Surfaces

| Surface | Where it runs | Online? |
| :--- | :--- | :--- |
| `/worker` (capture + offline audit) | Capacitor app on the installer's phone | Works fully offline |
| `/planner`, Eval Lab | Browser (desktop) | Online |
| `/verify/:id` (homeowner sign-off) | Browser (mobile) | Online |
| `/stage`, `/design-preview` | Browser | Online / local dev |

Same React code for all of them. Native-only features (model, SQLite, background sync) sit behind a thin adapter so the browser build falls back to the FastAPI backend and its rule engine.

## Why Capacitor

- Keeps the existing Vite app as-is; Capacitor wraps the built `dist/`.
- Mature mobile plugins for exactly what the worker flow needs: camera, filesystem, SQLite, network status, background tasks.
- Native plugins run outside the WebView, so the model avoids browser memory limits and storage eviction.

## Why not the alternatives

- **Tauri 2:** viable (Rust core can host llama.cpp), but its mobile plugin ecosystem is younger and it adds a Rust toolchain on top of Xcode and Android Studio. Revisit if we also want a desktop app with a shared Rust core.
- **PWA only:** iOS Safari limits tab memory (~1–1.5 GB), can evict stored model files, and has no background sync, so it cannot guarantee offline audits.
- **React Native / Flutter / fully native:** would mean a second UI codebase next to the Vite app.

## Rules

1. The model never runs in the WebView. Inference goes through the native plugin: `audit(input) → 6-key JSON` (contract in `contracts/schemas.py`), with JSON-schema-constrained output.
2. Every visit and capture gets a client-generated UUID so sync retries are idempotent.
3. Reonic CRM credentials live only on the backend, never in the app.
4. The model file (0.5–1.5 GB) is downloaded after install over Wi-Fi and checksum-verified, not bundled in the app binary.
5. Until the Distil GGUF export is ready, the native plugin falls back to the deterministic rule engine with the same 6-key output.

## Open questions

- On-device source for `photo_check.visual_tag` (small on-device image classifier vs manual tag vs tag after sync).
- Pick the final model size (0.8B vs 2B) after on-device latency tests.
