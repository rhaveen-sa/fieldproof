# Design and UX Suggestions for `@simonlampertcreativellc`

> [!IMPORTANT]
> **Demo freeze:** Do not restart the backend or reset the demo stack before the presentation. The 3 Reonic visits are cached and open instantly.

These notes share concrete visual and UX polish ideas observed across the current prototype.
You own `frontend/src/design-system/` and `/design-preview`, so you have the final call on every change.
Engineering did not touch any file inside `frontend/src/design-system/` or `frontend/src/routes/DesignPreview.tsx`.

---

## 1. Basement High-Contrast Surface and Hazard Strips

- **Where:** `WorkerView.tsx` (lines 996 to 1004 `fp-hazard-stripes` and line 1406 `surfaceOverride="light"`).
- **Observation:** `WorkerView.tsx` renders `SurfaceShell` with `surfaceOverride="light"`. However, `DESIGN.md` defines `[data-surface="dark"]` (`#0A0A0A` paper, `#F5F4F0` ink) for dark basements. Also, the CLIP mismatch banner (`WorkerView.tsx` line 935) uses `bg-amber-500` instead of a `--fp-*` token.
- **Suggestion:** Consider adding a 1-tap `Light / Basement` surface toggle in the worker header or honoring `[data-surface="dark"]` inside `SurfaceShell`. Replace `bg-amber-500` on the CLIP advisory bar with a `--fp-*` token or a dashed `--fp-border` rule so warning styling stays aligned with `tokens.css`.

## 2. Offline Sync Badge and Queue Clarity

- **Where:** `SurfaceShell.tsx` (`StatusBadge` in top-right header) and `WorkerView.tsx` (lines 1265 to 1280 inside `More options +`).
- **Observation:** `queued.length` and the `Sync N now` action sit collapsed inside `More options +`. In Airplane Mode, a consultant may not notice how many captures wait in `offlineQueue.ts` or whether `local_slm` vs `rule_fallback` ran.
- **Suggestion:** Surface a compact mono chip beside the header `StatusBadge` (`○ OFFLINE · 3 QUEUED`) whenever `queued.length > 0`. Keep it clickable to trigger `handleSyncQueue()` once signal returns.

## 3. Planner Conflict Diff Polish (`Said != Shows`)

- **Where:** `PlannerView.tsx` (lines 495 to 550) and `DESIGN.md` Signature Patterns (line 190).
- **Observation:** The conflict card currently renders two `EvidenceCard` boxes inside `sm:grid-cols-2` with a standard gap. `DESIGN.md` specifies two equal columns divided by a `2px` ink rule, `≠` in a red square on the divider and mono `SAID` / `SHOWS` headers.
- **Suggestion:** Add a dedicated `ConflictDiff` pattern or divider layout inside `PlannerView.tsx` (or `design-system/`) with the `2px` center rule and centered `≠` square (`--fp-status-conflict`). Pair `Use Photo` and `Ask Owner` directly below the divider so desktop planners scan mismatches in one glance.

## 4. Non-Blocking `ReonicHqExportBar` and Corner Radii Alignment

- **Where:** `ReonicHqExportBar.tsx` (lines 117 to 160) and `PlannerView.tsx` (lines 395 to 490).
- **Observation:** Feature panels use `rounded-fp`, `rounded-fp-lg` and `rounded-full` pills (`--fp-radius-*` is `0` in `tokens.css`). By contrast, `DESIGN.md` calls for square `0px` corners, `1px` ink rules and `12-column` alignment. Also, `ReonicHqExportBar.tsx` displays `1 -> 2 -> 3` step pills that repeat the top `SurfaceShell` nav on desktop.
- **Suggestion:** Flatten feature panel borders to `0px` square rules (`border-border`) so `PlannerView`, `VerifyView` and `SplitStageView` match `DESIGN.md` cleanly. On desktop, simplify the `ReonicHqExportBar` header to the readiness readout plus **Send Report to Reonic HQ** CTA.

## 5. Mobile Pitch View (`/pitch` and `docs/pitch.html`)

- **Where:** `frontend/public/pitch.html` and `docs/pitch.html`.
- **Observation:** The HTML deck follows `DESIGN.md` colors and typography well on desktop (`16:9` stage). On narrow mobile screens (`390px`), headlines and metric tables can force awkward scrolling inside a slide.
- **Suggestion:** Review `pitch.html` at `390x844` (iPhone 15). Stack 2-column metric grids into a vertical mono list below `640px`. Hide keyboard shortcut hints (`F`, `N`, `G`) on touch devices.

## 6. Homeowner Verify Pass (`/verify/:token`) Signature Clarity

- **Where:** `VerifyView.tsx` (lines 160 to 340).
- **Observation:** Homeowners open `/verify/:token` once with zero training. Right now, technical metric readouts (`Blur 52.1 • Glare 0.0% • Bright 121.4`) appear directly on the homeowner photo card.
- **Suggestion:** Keep the plain status badge (`✓ Photo looks sharp` or `≠ Too blurry, please retake`) visible for the homeowner. Tuck raw Laplacian blur and glare numbers behind a `Details` toggle so the page stays calm.
