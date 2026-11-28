# FieldProof Build Plan

**Stack:** Vite + React + TypeScript, wrapped with Capacitor for iOS / Android (see `docs/STACK.md`).
**Design:** `DESIGN.md`.
**Deadline:** Sunday 2026-11-29, 14:00 (working demo + code + README + pitch deck).

Build order: **1. Mobile worker app (offline)** → **2. Customer web app (homeowner verify)** → **3. Office / CRM reporting web app (planner + push to Reonic)**.

---

## Where we start from

Already on `main`:

| Piece | Location | Status |
| :--- | :--- | :--- |
| Worker / Planner / Verify / Stage screens | `frontend/src/features/*` | Web prototypes, wired to the API |
| Photo quality check (blur, glare, brightness) | `frontend/src/lib/canvasQuality.ts` | Runs in the browser, same thresholds as the backend |
| Design-system primitives | `frontend/src/design-system/` | Neutral placeholders, to restyle per `DESIGN.md` |
| FastAPI backend | `backend/app/main.py` | Offline audit, visits, photos, customer link, verify, voice, evals |
| Contracts | `contracts/schemas.py` | 6-key `OfflineAuditOutput`, checklist schema, visit and verify models |
| Reonic checklist schema | `data/sample-reonic-challenge/checklist/schema.json` | Provided by Reonic |
| On-device model | `distil/models/fieldproof-qwen3.5-0.8b-q8_0.gguf` (774 MB, gitignored) | Qwen3.5-0.8B fine-tune, ref-free score 0.609 (teacher 0.74) |

---

## Phase 1 — Mobile worker app (offline-first)

**Goal:** an installer captures photos and notes in a basement with no signal, gets an instant audit per photo, and the visit syncs automatically when signal returns.

### 1.0 Capacitor shell (~1 h)
- `npx cap init` in `frontend/`, add `ios` and `android` platforms, `webDir: dist`.
- App launches straight into `/worker`. Browser routes stay unchanged.
- Build and run on one physical phone (Android first: sideload APK; iOS via Xcode with a free Apple ID).
- **Done when:** the existing worker screen runs as an installed app on a phone.

### 1.1 Platform adapters (~1 h)
One interface per native capability, with a browser fallback, so the same React code runs everywhere:

| Adapter | Native (Capacitor) | Browser fallback |
| :--- | :--- | :--- |
| `AuditEngine.audit(input) → OfflineAuditOutput` | llama.cpp plugin | `POST /api/offline/audit` |
| `Store` | SQLite plugin | IndexedDB / in-memory |
| `Camera` | Capacitor Camera | `<input type="file" capture>` |
| `Connectivity` | Capacitor Network | `navigator.onLine` |
| `Speech` (spoken prompt) | Device text-to-speech (offline) | Web Speech API |

- **Done when:** `WorkerView` only talks to adapters, never to `fetch` directly.

### 1.2 Local data + bundled checklist (~1.5 h)
- SQLite tables: `visits`, `captures` (photo path, field note, photo_check, slot), `audits` (6-key output), `outbox`.
- All IDs are client-generated UUIDs.
- Bundle `schema.json` in the app so the checklist is available offline.
- **Done when:** a visit with photos survives an app restart in airplane mode.

### 1.3 Capture + on-device photo check (~1 h)
- Camera → save file → run `canvasQuality.ts` inside the WebView (3–15 ms) → `blur_ok`, `glare_ok`, `brightness_ok`.
- `visual_tag`: worker picks from quick chips per slot (e.g. `old_meter_cabinet`, `eternit_roof`), prefilled by heuristic. An on-device image classifier is a later upgrade.
- **Done when:** a blurry photo shows `RETAKE` before any model call.

### 1.4 Offline audit engine (~3 h, highest risk)
- Native Capacitor plugin (Swift + Kotlin) wrapping llama.cpp: `loadModel(path)`, `audit(json) → json`.
- JSON-schema grammar so the output always matches the 6-key contract.
- Model file: copied over USB for the demo; download-after-install with checksum later.
- TypeScript port of the backend's deterministic rule engine as the fallback (same output shape).
- **Timebox:** if the plugin isn't working by Sunday 08:00, ship the TS rule engine on-device and show the model running on the laptop `llama-server` as a separate demo beat.
- **Done when:** airplane mode + photo → audit result in < 3 s on the demo phone.

### 1.5 Worker UI per `DESIGN.md` (~3 h, parallel to 1.4)
- Dark basement surface, numbered slot list (`01`–`n`), large current-slot title, one orange capture button pinned at the bottom.
- Per-photo result: `ACCEPT` / `RETAKE` / `OPEN COVER` / `ASK FUSE RATING`, hazard chips with stripes, `SAID ≠ SHOWS` conflict card, missing-slots list.
- Spoken prompt read aloud via the `Speech` adapter.
- Status bar: `OFFLINE` / `LIVE` chip and outbox count (`3 PENDING`).

### 1.6 Sync (~2 h)
- Outbox flush triggers: connectivity regained, app foregrounded, manual "Sync now".
- Order: create or upsert visit → upload photos (`POST /api/visits/{id}/photos`) → reconcile (`POST /api/visits/reconcile`).
- Backend change: accept the client visit UUID and dedupe repeated uploads (idempotency key per capture).
- **Done when:** a visit captured offline appears in the planner after turning airplane mode off, with no duplicates after a retry.

**Phase 1 demo script:** airplane mode on → walk through 4 slots (one blurry retake, one asbestos hazard, one homeowner conflict) → readiness climbs → airplane mode off → visit appears in the planner.

---

## Phase 2 — Customer web app (homeowner verify)

**Goal:** after the visit, the homeowner gets a link, confirms facts, adds missing photos and signs — in a mobile browser, no install.

Backend already has `POST /api/visits/{id}/customer-link`, `GET /api/verify/{token}`, `POST /api/verify/{token}/photo-check`, `POST /api/verify/{token}/submit`.

1. Restyle `VerifyView` per `DESIGN.md` (light surface, friendly copy, no jargon).
2. Flow: open link → short list of "please confirm" items → retake or add a missing photo (reuses `canvasQuality.ts`) → signature pad → submit.
3. Worker or planner triggers the link; show it as a QR code on the worker phone at the end of the visit. Optional: send by SMS via Vonage (side challenge).
4. Submitted answers flow back into the visit as new evidence (`source: homeowner`).

**Done when:** the planner sees homeowner confirmations and the signature on the visit.

---

## Phase 3 — Office / CRM reporting web app (planner)

**Goal:** the office planner reviews the AI-filled checklist, resolves flags, and pushes the final checklist to Reonic.

1. Restyle `PlannerView` per `DESIGN.md`: 12-column grid, ruled 3-pane layout (slots · checklist · evidence), Site Readiness hero number.
2. Every answer shows its evidence (photo / transcript / rule citation via Tavily). Conflicts shown side by side. Planner overrides are logged (feeds the ClickHouse Eval Lab).
3. **Push to Reonic:** new endpoint `POST /api/visits/{id}/export` producing the filled checklist in Reonic's `schema.json` format.
   - Reonic CRM API access is unknown → **ask the Reonic experts on site**. Until then, export as JSON + PDF report and a mocked "Sent to Reonic" receipt.
4. Eval Lab panel stays as-is (5 synthetic visits, override diffs).

**Done when:** one click produces a Reonic-format checklist for a synced visit.

---

## Phase 4 — Demo & submission (Sunday 11:00–14:00)

- `README.md`: architecture diagram, how to run web + app, partner tech used (Gemini, Gradium, Tavily, ClickHouse, Distil Labs).
- Pitch deck (5–7 slides): problem → offline worker → homeowner verify → planner + Reonic → eval results → business impact.
- Record a backup demo video in case of live-demo failure.
- `/stage` split view (worker + planner side by side) for the live demo.

---

## Timeline (suggested)

| When | Mobile (Phase 1) | Web (Phases 2–3) |
| :--- | :--- | :--- |
| Sat 22:00 – 01:00 | 1.0 shell, 1.1 adapters, 1.2 storage | Tokens + design-system restyle per `DESIGN.md` |
| Sun 01:00 – 08:00 | 1.3 capture, 1.4 model plugin (timebox), 1.5 worker UI | — |
| Sun 08:00 – 10:00 | 1.6 sync, airplane-mode test | Phase 2 verify flow |
| Sun 10:00 – 12:00 | Bug fixes on device | Phase 3 planner + export |
| Sun 12:00 – 14:00 | Demo rehearsal, video, README, deck | |

## Risks

| Risk | Mitigation |
| :--- | :--- |
| llama.cpp Capacitor plugin takes too long | TS rule engine on device; model shown via laptop `llama-server` |
| 774 MB model too slow on demo phone | Try Q4_K_M quantization (~0.5 GB); limit context; keep the rule fallback |
| iOS signing / build issues | Demo on Android |
| No Reonic API access | Export in Reonic schema format + mocked push |
| Model quality (0.61 vs teacher 0.74) | Grammar-constrained output, rule-engine overrides for hazards, planner review |

## Open questions

1. Who owns what: mobile plugin + sync (backend dev?) vs UI + design system (designer)?
2. Android or iPhone as the demo device?
3. Does Reonic expose an API or import format for checklists at the hackathon?
