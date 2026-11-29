# FieldProof AI Architecture and Design Decisions

FieldProof AI is an offline-first site-visit copilot for residential solar PV, battery, heat pump, wallbox, HEMS and grid registration surveys.
This document describes the shipped system, verified metrics, key technical choices and extension roadmap.

---

## 1. System Overview and Data Flow

FieldProof AI splits inference into three latency and cost tiers.
Every tier protects the consultant from basement dead zones and rigid form lockouts.

```mermaid
flowchart TD
    W["Worker Mobile / PWA (/worker)"] --> T0["Tier 0: Deterministic Pixel QA (canvasQuality.ts + vision_tagger.py, 4 to 18 ms, 0 tokens)"]
    T0 -->|"blur, glare, dark, corner finger, or blurry plate"| GATE["0 ms Pre-SLM Short-Circuit -> RETAKE_PHOTO (or Keep photo anyway)"]
    T0 -->|"Clean photo"| CLIP["Tier 1a: Local CLIP (openai/clip-vit-base-patch32, ~30 ms MPS) or Heuristic Tag"]
    VOICE["Gradium Live WS (/api/voice/stream) / Batch STT + Offline Dictation"] --> SLM
    CLIP -->|"14-label visual_tag + confidence"| SLM["Tier 1b: Local Distil Qwen3.5 GGUF on llama-server (127.0.0.1:8080) or Rule Fallback"]
    SLM -->|"6-key OfflineAuditOutput JSON + <18-word spoken_prompt"| TTS["Gradium TTS (/api/voice/speak) / Web Speech Alert"]
    SLM --> QUEUE["Offline Queue (offlineQueue.ts: IndexedDB + localStorage fallback)"]
    QUEUE -->|"Online sync: POST /api/visits/{id}/photos?run_gemini=false"| STORE["FastAPI VisitStore + Reonic Schema Engine"]
    STORE -->|"End-of-visit 1-call trigger: POST /api/visits/{id}/reconcile"| GEM["Tier 2: Gemini 4-Stage Pipeline (gemini-4-neon, ThreadPoolExecutor Stage 1+2, Stage 3+4)"]
    GEM --> TAV["Tavily Compliance Citations (tavily_rules.py: 6 rules + offline fallback)"]
    GEM --> CH["Embedded ClickHouse chdb (clickhouse_store.py: eval_runs + override_diffs)"]
    GEM --> PLN["Office Planner Cockpit (/planner)"]
    PLN -->|"Non-blocking export anytime"| HQ["Reonic HQ JSON (reonic-h360-site-visit-report-v1)"]
    PLN -->|"Optional follow-up"| VER["Customer Check Link (/verify/:token) + Human Signature Pad"]
    VER -->|"source: customer_check"| STORE
```

### Three-Tier Execution Summary

| Tier | Where It Runs | Core Modules | Input and Output | Measured Cost and Latency |
| :--- | :--- | :--- | :--- | :--- |
| **Tier 0** | Browser `<canvas>` and Python NumPy | `frontend/src/lib/canvasQuality.ts`, `backend/app/services/vision_tagger.py` | Photo bytes -> 5 quality booleans (`blur_ok`, `glare_ok`, `brightness_ok`, `obstruction_ok`, `text_legible_ok`) | `4` to `18 ms` in browser, `0` AI tokens |
| **Tier 1** | Local Apple Silicon edge (`127.0.0.1:8080` + `:8000`) | `vision_tagger.py`, `local_slm.py`, `gradium_stream.py`, `gradium_voice.py` | 14-label CLIP `visual_tag` + 5-field `OfflineAuditInput` -> 6-key `OfflineAuditOutput` | CLIP `~30 ms` on MPS; `0.8B Q6_K` `1,474.8 ms` warm avg (`703 ms` min); `0 ms` on failed QA |
| **Tier 2** | Online FastAPI end-of-visit pass | `gemini_pipeline.py`, `tavily_rules.py`, `clickhouse_store.py` | All visit photos + transcripts + voice notes + `schema.json` -> `VisitAuditResult` | `1` reconcile pass per visit (`gemini-4-neon` Interactions API) |

---

## 2. Why Fine-Tuned SLM (`Qwen3.5` via Distil Labs) Instead of a Normal Classifier

A standard multi-class image classifier outputs one fixed label from one image.
FieldProof AI needs four capabilities that a fixed classifier cannot provide offline.

### 2.1 Dynamic Schema Conditioning (`available_slots` and `captured_slots`)

Reonic checklists vary by trade scope and partner tenant.
`OfflineAuditInput` (`contracts/schemas.py`) passes `trades_in_scope`, `captured_slots` and `available_slots` from the active `schema.json` on every request.
The fine-tuned `Qwen3.5` SLM maps a capture to `assigned_slot` strictly inside `available_slots` or returns `"unknown"`.
When Reonic adds a new checklist template or changes active trades, the model adapts from the JSON input with zero retraining.

### 2.2 Cross-Modal English and German Contradiction Reasoning

Installers dictate field notes in German, English or electrician shorthand (`HAK`, `SLS`, `APZ`, `ZSK`, `PAS`, `WP`, `BWWP`, `Eternit`).
The SLM compares `field_note` against `photo_check.visual_tag` to detect `SourceConflict` (`has_conflict`, `detail`).
For example, the homeowner says they only have an under-sink `Durchlauferhitzer` while `visual_tag` shows `gas_boiler_with_tank`.
An image-only classifier never reads the spoken contradiction in `field_note`.

### 2.3 Coupled Dependent `missing_slots` Inference

Hazards create follow-up photo requirements that depend on what the crew already captured.
The SLM reads `captured_slots` and computes `missing_slots` with zero overlap:

- If the SLM flags `METER_CABINET_REPLACEMENT`, it adds `photo_house_connection_box` and `photo_equipotential_bonding` to `missing_slots` when missing from `captured_slots`.
- If the SLM flags `ASBESTOS_SUSPICION`, it adds `photo_roof_tile_closeup` and `roof_build_year` when missing from `captured_slots`.

### 2.4 Spoken Guidance Under 18 Words Inside Strict 6-Key JSON

`OfflineAuditOutput` enforces six exact keys: `assigned_slot`, `photo_action`, `hazards`, `source_conflict`, `missing_slots` and `spoken_prompt`.
The model generates one plain-English `spoken_prompt` under 18 words for Gradium TTS (`phonon-31m`) or device speech.
Short guidance lets the installer keep eyes on stairs, ladders and live fuse boxes.

### 2.5 Measured Distil Labs Training Proof (135-Row Held-Out Exam)

We evaluated base models, Iter 1 models (`1,503` rows) and Iter 2 models (`2,085` rows) on the held-out `135`-row exam (`c00a8904`).
Judge `zai.glm-5.3-low-thinking` scored `llm-as-a-judge-reference-free` against a two-run teacher mean of `0.7963` (`±0.0074`).

| Model | Run / Dataset | `ref-free` Score | Gap Closed | JSON / Pydantic | Hazard Recall / Prec | Conflict Recall |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| Teacher (`zai.glm-5.3-low-thinking`) | `017009b7` / `ad5c00ec` | `79.63%` (`0.7963`) | Target | `100.0%` | `99.57%` recall | `100.0%` |
| Base `Qwen3.5-0.8B` | Zero-shot | `0.74%` (`1/135`) | `0.0%` | `0.74%` | `0.74%` | `0.74%` |
| Base `Qwen3.5-2B` | Zero-shot | `3.70%` (`5/135`) | `0.0%` | `3.70%` | `3.70%` | `3.70%` |
| Base `Qwen3.5-4B` | Zero-shot | `42.96%` (`58/135`) | `0.0%` | `42.96%` | `42.96%` | `42.96%` |
| Iter 1 `Qwen3.5-0.8B` | `d29d43b7` (`1,503` rows) | `55.56%` (`75/135`) | `69.5%` | `100.0%` / `98.5%` | `96.5%` / `99.1%` | `92.0%` |
| Iter 1 `Qwen3.5-2B` | `f29c00d2` (`1,503` rows) | `66.67%` (`90/135`) | `83.1%` | `66.67%` | `66.67%` | `66.67%` |
| Iter 2 `Qwen3.5-2B` | `f609dded` (`2,085` rows) | `68.89%` (`93/135`) | `85.9%` | `100.0%` / `98.5%` | `97.4%` / `98.2%` | `92.0%` |
| **Iter 2 `Qwen3.5-0.8B` (Shipped default)** | `e4a6aafa` (`2,085` rows) | **`77.78%` (`105/135`)** | **`97.7%`** | **`100.0%` / `100.0%`** | **`100.0%` (`115/115`) / `98.3%`** | **`92.0%`** |
| Iter 2 `Qwen3.5-4B` (Research build, not on deck) | `0f07dac5` (`2,085` rows) | `89.63%` (`121/135`) | `127.3%` | `100.0%` / `100.0%` | `100.0%` (`115/115`) / `100.0%` | `100.0%` (`25/25`) |

Key takeaways from `distil/run-log.md`:

- **Shipped local model (`Qwen3.5-0.8B`):** Fine-tuning lifts `Qwen3.5-0.8B` from `0.74%` to `77.78%` against the `79.63%` teacher with `100.0%` hazard recall (`115/115`).
- **Research build only (`Qwen3.5-4B`):** Iter 2 `Qwen3.5-4B` scores `89.63%` (`121/135`) on the held-out exam. It is too large for a 16 GB laptop by default and does not ship on the demo laptop or pitch deck.

### 2.6 Why Pixel CV and CLIP Sit in Front of the SLM

Running raw multi-megapixel images directly inside a local VLM blows through edge RAM and latency budgets.
Instead, FieldProof AI uses a fast two-stage visual front end before the SLM runs:

1. **Pixel CV (`analyze_image_quality` and `analyzePhotoQualityInBrowser`):** Checks `320x240` luma frames for blur, glare, dark basements and corner fingers (`44x56` patches). It also checks `24x24` inner nameplate sharpness in `4` to `18 ms`. Bad shots return `RETAKE_PHOTO` immediately without spending SLM tokens.
2. **Offline CLIP (`openai/clip-vit-base-patch32`):** Runs on Apple MPS (`~30 ms` per photo) with cached text embeddings across `14` domain labels plus `_EXTRA_DOMAIN_PROMPTS` and `_EXTRA_UNRELATED_PROMPTS`. It maps raw pixels into one compact `visual_tag` (or falls back to `_heuristic_visual_tag` when `torch` is absent in slim CI).

This split keeps the SLM prompt compact (`2048` context tokens) and keeps `0.8B Q6_K` at `600.57 MiB` and `~1.47 s` average latency.

---

## 3. Why Vite + React + Offline PWA + Capacitor + FastAPI + `chdb`

### 3.1 One Codebase for Three Distinct Field Personas

| Persona | Route | Network Reality | Hardware and UX Needs |
| :--- | :--- | :--- | :--- |
| **Basement Worker** | `/`, `/worker` | Zero signal behind concrete walls | Large tap targets (`>= 56 px`), `<50 ms` async capture, offline queue, voice notes |
| **Office Planner** | `/planner`, `/stage`, `/checklist-preview` | Desktop broadband | 12-column 3-pane review, side-by-side `Said != Shows` diffs, Tavily links, HQ export |
| **Homeowner** | `/verify/:token` | Mobile browser, zero app install | Plain questions, photo quality check before upload, human `SignatureCanvas` |

One Vite + React 18 + TypeScript codebase serves all three personas (`frontend/src/App.tsx`).
The PWA (`vite-plugin-pwa`, `workbox`) installs cleanly on mobile browsers and runs standalone on GitHub Pages (`https://rhaveen-sa.github.io/fieldproof-ai/`).

### 3.2 Avoiding iOS Safari Eviction via Capacitor and Safe Queuing

Mobile Safari limits WebView memory (`~1` to `1.5 GB`) and can evict IndexedDB data or cached files after inactivity.
FieldProof AI protects field data in two ways:

1. **Capacitor Native Wrapper (`frontend/capacitor.config.ts`):** Wraps `frontend/dist` under `ai.fieldproof.app` for `@capacitor/ios` and `@capacitor/android` (`8.6.3`) with `@capgo/capacitor-speech-recognition` for offline device dictation. Native plugins sit outside the WebView so future native storage and on-device model runners avoid browser limits.
2. **Resilient Browser Queue (`frontend/src/lib/offlineQueue.ts`):** Uses IndexedDB (`fieldproof-offline-db`) with a `1500 ms` open timeout. On timeout or error, it falls back to `localStorage` (`fieldproof_offline_queue_v1`) with `6` compact thumbnails (`<= 42,000` chars). That cap respects Safari's `5 MB` quota. Images downscale to `320x240` via `createImageBitmap` (`canvasQuality.ts`) so 12MP to 48MP photos never crash WebKit.

### 3.3 16 GB Apple Silicon Safety Caps (`serve_local_slm.sh` and `merge_and_quantize.py`)

Running unguarded LLMs on a `16 GB` Mac causes Metal watchdog panics during live demos.
`distil/scripts/serve_local_slm.sh` and `distil/scripts/merge_and_quantize.py` enforce strict memory bounds:

- **Default `0.8B Q6_K` (`600.57 MiB`):** Benchmarked on a 20-row held-out set plus 3 live cases (`distil/run-log.md`). With `--flash-attn on` and `--cache-ram 256`, `Q6_K` cuts warm latency by `29.0%` (`2,078.5 ms` -> `1,474.8 ms`, min `703 ms`). It raises decode speed by `+22%` (`77.1` -> `94.2 tok/s`) and cuts prefill `4x` (`421.7 ms` -> `105.5 ms`). It keeps `100%` parity (`20/20` JSON valid, `1.000` Hazard F1, `3/3` live pass).
- **Context and Concurrency Caps:** Enforces `-c 2048` (`SLM_CTX_SIZE=2048`) and `-np 1` (`SLM_PARALLEL=1`) to bound KV/SSM buffers.
- **Research-Build `4B` GPU Cap (Not Shipped):** `SLM_TIER=4b` is an opt-in research build only (`fieldproof-qwen3.5-4b-iter2-q4_k_m.gguf`, `2,583.32 MiB`) with `-ngl 20` (`~1,800 MiB` VRAM cap) instead of full offload. It does not ship on the demo laptop or pitch deck.
- **Single-Instance Guard:** `pgrep -f '[l]lama-server'` blocks launching a second server process.
- **Subprocess-Isolated Merging:** `merge_and_quantize.py` shards merged weights at `2 GB` in a child process so macOS reclaims RSS before GGUF conversion.

### 3.4 FastAPI + Embedded ClickHouse (`chdb`)

One Python 3.12 FastAPI service (`backend/app/main.py`) handles photo audits, visit state, Reonic schema parsing, Gradium relays, Gemini reconciliation and ClickHouse analytics.
Using `chdb` (`backend/app/services/clickhouse_store.py`) removes the need to run a separate database daemon on the edge laptop.
`ClickHouseEvalStore` opens the local database behind a thread lock (`_LOCK`). It retries file-lock errors up to `3` times (`_run_with_retry`). If a CLI eval holds the lock, it returns cached summaries (`lock_busy: true`).

---

## 4. Key Technical and UX Decisions

| Decision | Implementation | Why It Matters |
| :--- | :--- | :--- |
| **Deterministic `0 ms` Pre-SLM Gate** | `local_slm.py` short-circuits failed `PhotoCheckInput` before calling `llama-server` and strips `obstruction_ok` / `text_legible_ok` via `_serialize_slm_payload` | Saves `~1.5 s` per bad photo and preserves the exact 4-key `photo_check` contract that Distil Labs trained on |
| **1-Call End-of-Visit Gemini Reconcile** | `POST /api/visits/{visit_id}/photos?run_gemini=false` stores shots during the visit; `POST /api/visits/{visit_id}/reconcile` runs `reconcile_visit` once at the end (`ThreadPoolExecutor` for Stage 1+2) | Eliminates cloud cost and dead-zone failure per shot while giving Gemini full cross-photo and transcript context |
| **Non-Blocking Advisory Submit** | `ReonicHqExportBar.tsx` + `WorkerView.tsx` allow **Keep photo anyway** and **Send Report to Reonic HQ** anytime (`submission_mode: "complete" \| "submitted_with_warnings"`, `open_warnings`) | Rigid gates force field workers back onto paper; advisory warnings keep HQ informed without trapping the crew |
| **Human-Only `Signature` Guard** | `gemini_pipeline.py` locks `ItemType.SIGNATURE` to `value = None`, `status = ItemStatus.NEEDS_HUMAN` until signed by a person on site or via `/verify/:token` | Prevents AI from fabricating legally binding homeowner signatures |
| **Persistent Keep-Alive SLM Client** | `_get_slm_client()` in `local_slm.py` reuses one `httpx.AsyncClient(timeout=8.0)` with `cache_prompt: true` and `max_tokens: 256` | Avoids per-photo TCP handshake overhead and caps decode length safely |
| **`CODEOWNERS` Lane Isolation** | `.github/CODEOWNERS` assigns `frontend/src/design-system/` and `/frontend/src/app/design-preview/` to `@simonlampertcreativellc`; engineering owns `contracts/`, `distil/`, `backend/`, `evals/`, `frontend/src/features/` | Enables parallel UI and backend shipping with zero merge conflicts |

---

## 5. Complete Product Features

### 5.1 Supported Trades (6 of 6)

Defined in `contracts/schemas.py` (`TradeType`) and `frontend/src/lib/tradeHazardMeta.ts`:

1. `PV`: Photovoltaic roof array, inverter and electrical cabinet.
2. `BATTERY`: Home battery storage and installation clearance.
3. `HEAT_PUMP`: Air-to-water heat pump, heating room and outdoor clearance.
4. `WALLBOX`: EV charger location and load cabling.
5. `HEMS`: Home Energy Management System and `§ 14a EnWG` `Steuerbox`.
6. `GRID_REGISTRATION`: Grid operator (`VNB`) registration, smart meter and feed-in compliance.

### 5.2 Supported German Compliance Rules (6 of 6) + Conflict Rule

| Hazard Code | Rule Code | Risk (EUR) | Trigger Condition | Dependent Slots / Action |
| :--- | :--- | :---: | :--- | :--- |
| `METER_CABINET_REPLACEMENT` | `VDE-AR-N-4100` | `2,500` | `Diazed` / `Neozed` screw fuses, wooden backing, missing `SLS` or `APZ` | Requires `photo_house_connection_box` and `photo_equipotential_bonding` |
| `ASBESTOS_SUSPICION` | `TRGS-519` | `3,500` | `Eternit` or corrugated fibre-cement roof panels (especially pre-1993) | Requires `photo_roof_tile_closeup` and `roof_build_year` |
| `HEAT_PUMP_CLEARANCE_OR_TANK` | `TA-LAERM` | `1,800` | `HEAT_PUMP` neighbor distance `< 3.0 m`, cellar door `< 0.8 m` or instantaneous heater with no tank space | Flags acoustic / access / storage blocker |
| `CABLE_ROUTING_PENETRATION` | `DIN-18015` | `1,200` | Missing empty conduit (`Leerrohr`), waterproof basement (`Weisse Wanne`) or core-drill need | Requires `wall_penetration_inside` / `wall_penetration_outside` slots |
| `INTERNET_CONTROL_BOX` | `ENWG-14A` | `450` | Missing basement LAN / Wi-Fi / signal (`Funkloch`) blocking `Steuerbox` or HEMS | Flags connectivity and `§ 14a EnWG` gap |
| `EXISTING_SYSTEM_CONFLICT` | `VDE-AR-N-4105` | `900` | Existing PV, balcony solar (`Balkonkraftwerk`) or solar thermal (`Solarthermie`) | Flags grid-feed and roof layout check |
| `SOURCE_CONFLICT` | `SOURCE_CONFLICT` | `0` | Homeowner speech contradicts photo evidence (`Said != Shows`) | Surfaces side-by-side cards in `/planner` and `/worker` |

### 5.3 Implemented End-to-End Capabilities

- **Dynamic Reonic Schema Engine (`checklist_engine.py`):** Parses any Reonic `Block -> Segment -> Item` `schema.json`. It supports native `parts[].text`, `conditionalAction` (`partFilled`) and `show_if` visibility loops. Verified on `data/reonic-challenge/`: `78` items, `18` `Image` slots, `48` photos and `3` transcripts.
- **Async Serial Capture and Filmstrip (`WorkerView.tsx`):** Supports rear camera (`Take photo`), multi-select `Library` and `8` synthetic test photos. Each shot runs `< 30 ms` Canvas QA immediately. A serial queue drains `POST /api/offline/audit-photo` safely for `SLM_PARALLEL=1` and keeps `40` thumbnails.
- **Smart Auto-File and Unrelated Subject Guard (`vision_tagger.py`, `local_slm.py`):** CLIP routes photos to matching checklist slots (`slot_mismatch`, `auto_refiled_to`). It flags non-site photos (`unrelated_non_site_photo`) with a non-blocking **Keep in slot anyway** or **Keep photo anyway** button.
- **Multilingual Voice Pipeline (`gradium_stream.py`, `gradium_voice.py`):** Streams `24 kHz` PCM audio over WebSocket with `240 s` VAD rotation (`280 s` hard cap). It also provides batch WAV/PCM/Ogg upload, `phonon-31m` TTS alerts, `@capgo/capacitor-speech-recognition` dictation and Web Speech fallback.
- **All 8 Frontend Routes (`frontend/src/App.tsx`):** Serves `/`, `/worker`, `/planner`, `/stage` and `/checklist-preview`. It also serves `/verify/:token`, `/pitch` and `/design-preview`.

---

## 6. Future Scope and Extension Roadmap

| Horizon | Milestone | Concrete Engineering Scope |
| :--- | :--- | :--- |
| **Phase A (Near-Term Mobile)** | **Native Swift / Kotlin `llama.cpp` Capacitor Bridge** | Move `fieldproof-qwen3.5-0.8b-iter2-q6_k.gguf` (`600.57 MiB`) and CoreML/ONNX CLIP directly into a Capacitor native plugin (`audit(json) -> 6-key JSON`) so phones run full AI inference with zero laptop hotspot |
| **Phase B (Active Learning)** | **ClickHouse Override Loop to Distil Labs** | Export `fieldproof.override_diffs` and `v2` extended-trade cases (`5b4b723f`) back into Distil Labs SFT cycles so real planner corrections continuously improve `0.8B` and `4B` accuracy |
| **Phase C (CRM Integration)** | **Live Reonic CRM Webhook and OAuth Sync** | Replace JSON file download/preview in `ReonicHqExportBar.tsx` with authenticated Reonic API push, idempotent client UUID sync and webhook status updates |
| **Phase D (Rich Field Sensing)** | **Thermal / LiDAR Capture and Schematic OCR** | Add ARKit/ARCore clearance measurement (auto-populating `neighbor_distance_m` and `indoor_access_width_m`) plus high-res nameplate and single-line diagram OCR |
| **Phase E (Fleet Scale)** | **Multi-Tenant ClickHouse Cloud Analytics** | Replicate local `chdb` telemetry to ClickHouse Cloud to track branch-level revisit rates, regional hazard frequencies and model latency across installer fleets |
