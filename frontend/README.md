# FieldProof AI — Frontend (`Vite + React + TypeScript + Tailwind`)

Cowork quickstart for **@simonlampertcreativellc** (zero Python, zero API keys, zero backend required).

## 1. Run Locally (2 Commands)

```bash
cd frontend && npm install && npm run dev
```

Open **`http://localhost:5173/design-preview`** (live GitHub Pages preview: `https://rhaveen-sa.github.io/fieldproof-ai/design-preview`).

## 2. Files You Own (Branch: `design/ui-system`)

Create or checkout your branch:

```bash
git checkout -b design/ui-system
```

Restyle freely inside these files — every feature screen inherits your tokens and components automatically:

- `src/design-system/tokens.css` — Light (`[data-surface="light"]`) & Basement Dark (`[data-surface="dark"]`) CSS custom properties (`--fp-*`). Keep variable names intact.
- `src/design-system/StatusBadge.tsx` — Semantic pill badge (`filled`, `missing`, `conflict`, `needs_human`, `hazard`, `ok`, `offline`, `live`).
- `src/design-system/EvidenceCard.tsx` — Evidence tile (`photo`, `transcript`, `rule`) with optional thumbnail, confidence, and citation link.
- `src/design-system/CaptureButton.tsx` — Primary / secondary / danger touch button with `busy` & `disabled` states.
- `src/design-system/SurfaceShell.tsx` — Top navigation chrome, surface toggle (`light` / `dark`), and page container.
- `src/design-system/index.ts` — Barrel exports (keep existing exported names and prop interfaces backwards-compatible).
- `src/routes/DesignPreview.tsx` — Sandbox gallery showing all components and domain states side by side.

## 3. Build Check

```bash
npm run build
```

All feature screens live under `src/features/` and are owned by the engineering track, so PRs on `design/ui-system` stay conflict-free.

## 4. Offline PWA & Native Mobile Packaging (Capacitor — TestFlight / Play Store)

FieldProof AI ships as an installable **Offline iOS/Android PWA** (`vite-plugin-pwa` Workbox precache, PNG `apple-touch-icon.png` + `pwa-192.png` + `pwa-512.png`, memory-safe downscaled HTML5 Canvas QA, and IndexedDB capture queue in `src/lib/offlineQueue.ts`) so `/worker` runs instantly in Standalone Mobile / Airplane Mode with zero backend required.

`@capacitor/core`, `@capacitor/cli`, `@capacitor/ios`, and `@capacitor/android` are pre-installed (`capacitor.config.ts`, App ID `ai.fieldproof.app`). Once Xcode (macOS) or Android Studio is installed, package the native app directly:

```bash
# 1. Build production bundle (incl. Workbox offline assets)
cd frontend && npm run build

# 2. Generate & open the native iOS or Android project
npx cap add ios && npx cap open ios
# or Android:
npx cap add android && npx cap open android

# 3. After future web edits, re-sync dist/ into native shells
npm run cap:sync
```

### Required Native Permissions (Camera, Photo Library, Voice Notes)

- **iOS (`ios/App/App/Info.plist`):**
  - `NSCameraUsageDescription`: `"FieldProof AI captures site-visit photos of meter cabinets, roofs, and heating rooms for on-device quality checks."`
  - `NSPhotoLibraryUsageDescription`: `"FieldProof AI lets consultants select existing site photos from the Photo Library."`
  - `NSMicrophoneUsageDescription`: `"FieldProof AI records spoken field notes during site visits."`
  - `NSSpeechRecognitionUsageDescription`: `"FieldProof AI transcribes on-site consultant voice notes into checklist entries."`
- **Android (`android/app/src/main/AndroidManifest.xml`):**
  - `android.permission.CAMERA`
  - `android.permission.RECORD_AUDIO`
  - `android.permission.READ_MEDIA_IMAGES` (API 33+) / `android.permission.READ_EXTERNAL_STORAGE` (API <= 32)
