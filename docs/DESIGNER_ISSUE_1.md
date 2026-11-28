# Issue #1: Build FieldProof design system and `/design-preview` sandbox

**Owner:** `@simonlampertcreativellc`  
**Branch:** `design/ui-system`  
**Zero backend setup required:** Runs locally with `cd frontend && npm install && npm run dev`.

## Owned files (zero Git conflicts with backend or feature branches)
You own everything inside these two folders:
- `frontend/src/design-system/`
  - `tokens.css` (colors, spacing, radii, typography, shadow tokens)
  - `StatusBadge.tsx` (props: `status: "filled" | "missing" | "conflict" | "needs_human" | "hazard" | "ok" | "offline" | "live"`, `label?: string`)
  - `EvidenceCard.tsx` (props: `sourceType: "photo" | "transcript" | "rule"`, `title: string`, `detail: string`, `confidence?: number`, `thumbnailUrl?: string`, `citationUrl?: string`)
  - `CaptureButton.tsx` (props: `label: string`, `disabled?: boolean`, `busy?: boolean`, `variant?: "primary" | "danger" | "secondary"`, `onClick?: () => void`)
  - `SurfaceShell.tsx` (layout shell switching cleanly between mobile basement view and desktop planner view)
  - `index.ts` (barrel export)
- `frontend/src/app/design-preview/page.tsx` (interactive mock gallery showing all component states with realistic solar/heat-pump data)

## Rules to keep integration smooth
1. Keep the exported TypeScript prop signatures in `frontend/src/design-system/` backward compatible so `frontend/src/features/` imports never break.
2. Do not edit files inside `backend/`, `contracts/`, `distil/` or `frontend/src/features/`.
3. Open a Pull Request from `design/ui-system` into `main` with before and after screenshots.

## Acceptance criteria
- `http://localhost:3000/design-preview` renders all states: `filled`, `missing`, `conflict`, `needs_human`, `hazard`, blurry photo warning, Homeowner Said vs Photo Shows comparison card and mobile basement capture bar.
- `npm run build` passes with zero TypeScript errors.
