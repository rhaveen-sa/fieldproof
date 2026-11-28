# FieldProof AI — Frontend (`Vite + React + TypeScript + Tailwind`)

Cowork quickstart for **@simonlampertcreativellc** (zero Python, zero API keys, zero backend required).

## 1. Run Locally (2 Commands)

```bash
cd frontend && npm install && npm run dev
```

Open **`http://localhost:5173/design-preview`** (live GitHub Pages preview: `https://rhaveen-sa.github.io/fieldproof/design-preview`).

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
