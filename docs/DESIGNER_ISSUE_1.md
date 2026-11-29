# Issue #1: Build FieldProof AI Design System & `/design-preview` Sandbox

**Product:** **FieldProof AI** — *Offline Site-Visit Audit Agent*  
**Owner:** `@simonlampertcreativellc`  
**Branch:** `design/ui-system`  
**Stack:** Vite + React + TypeScript + Tailwind CSS + shadcn/ui (`components.json`, `clsx`, `tailwind-merge`, `class-variance-authority`, `src/lib/utils.ts`) + Lucide icons (`lucide-react`) + `react-signature-canvas`  
**Live Preview (GitHub Pages):** https://rhaveen-sa.github.io/fieldproof-ai/design-preview  
**Zero Python / backend / API-key setup required:** Runs locally with Node + npm only (`cd frontend && npm install && npm run dev`) at `http://localhost:5173/design-preview`.

---

## Quick Start (2 minutes, zero Python, backend, or API keys)

```bash
git clone https://github.com/rhaveen-sa/fieldproof-ai.git
cd fieldproof-ai
git checkout -b design/ui-system
cd frontend
npm install
npm run dev
```

Open **`http://localhost:5173/design-preview`** to edit tokens, Tailwind styles, shadcn/ui primitives, and design-system components live with built-in German/English solar PV & heat-pump mock data.

You can also inspect the current deployed sandbox online at **https://rhaveen-sa.github.io/fieldproof-ai/design-preview**, or click through all product modes locally in the top bar (every view falls back cleanly to realistic local mock data when the FastAPI backend is not running):

- `http://localhost:5173/design-preview` — Isolated Design System Sandbox (your primary workbench)
- `http://localhost:5173/worker` — Worker Mobile Field Action Queue (dark basement surface)
- `http://localhost:5173/planner` — Office Planner 3-Pane Cockpit + ClickHouse Eval Lab
- `http://localhost:5173/verify/demo` — Homeowner Mobile Check Pass + Signature Pad
- `http://localhost:5173/stage` — 1-Click Split Stage (Worker + Planner side by side)

---

## Owned Files (zero Git conflicts with backend or feature branches)

You own everything inside these areas:

### 1. `frontend/src/design-system/`
Clean, unopinionated starter primitives are already scaffolded here so you can freely restyle, introduce shadcn/ui components, and refine typography, spacing, and dual-surface tokens without breaking any feature screen:

- `frontend/src/design-system/tokens.css` — CSS custom properties (`--fp-*`) for `[data-surface="light"]` (daylight planner) and `[data-surface="dark"]` (basement worker), semantic status palettes (`filled`, `missing`, `conflict`, `human`, `hazard`, `ok`, `offline`, `live`), spacing, radii, and typography (mapped in `frontend/tailwind.config.ts`).
- `frontend/src/design-system/StatusBadge.tsx`
- `frontend/src/design-system/EvidenceCard.tsx`
- `frontend/src/design-system/CaptureButton.tsx`
- `frontend/src/design-system/SurfaceShell.tsx`
- `frontend/src/design-system/index.ts` — Barrel export imported by all feature screens via `@/design-system`.

### 2. `frontend/src/routes/DesignPreview.tsx` (`/design-preview`)
Self-contained interactive sandbox displaying every component state, realistic German/English solar PV & heat-pump site-visit examples, dark basement vs. daylight planner surface toggle, blurry-photo quality warning + exit gate, and the "Homeowner Said vs Photo Shows" conflict comparison card — zero backend dependency.

### 3. `frontend/src/components/ui/` (optional)
`frontend/components.json` is preconfigured for shadcn/ui (`@/components/ui`, `@/lib/utils`, `lucide-react`), so you can add shadcn/ui primitives here and compose them inside `frontend/src/design-system/`.

---

## Exported TypeScript Prop Contracts (keep backward compatible)

Feature screens inside `frontend/src/features/` import exclusively from `@/design-system` (`frontend/src/design-system/index.ts`). Keep every exported type and prop signature below backward compatible (you may add new optional props freely):

```ts
import type { ReactNode } from "react";

// StatusBadge.tsx
export type StatusBadgeStatus =
  | "filled"
  | "missing"
  | "conflict"
  | "needs_human"
  | "hazard"
  | "ok"
  | "offline"
  | "live";

export interface StatusBadgeProps {
  status: StatusBadgeStatus;
  label?: string;
  className?: string;
}

// EvidenceCard.tsx
export type EvidenceSourceType = "photo" | "transcript" | "rule";

export interface EvidenceCardProps {
  sourceType: EvidenceSourceType;
  title: string;
  detail: string;
  confidence?: number;
  thumbnailUrl?: string;
  citationUrl?: string;
  className?: string;
}

// CaptureButton.tsx
export type CaptureButtonVariant = "primary" | "danger" | "secondary";

export interface CaptureButtonProps {
  label: string;
  disabled?: boolean;
  busy?: boolean;
  variant?: CaptureButtonVariant;
  onClick?: () => void;
  type?: "button" | "submit" | "reset";
  className?: string;
}

// SurfaceShell.tsx
export type SurfaceMode = "worker" | "planner" | "verify" | "stage" | "design-preview";

export interface SurfaceShellProps {
  mode: SurfaceMode;
  title?: string;
  subtitle?: string;
  status?: StatusBadgeStatus;
  statusLabel?: string;
  headerActions?: ReactNode;
  surfaceOverride?: "light" | "dark";
  children: ReactNode;
  className?: string;
}
```

Barrel exports in `frontend/src/design-system/index.ts`:
- Components: `StatusBadge`, `EvidenceCard`, `CaptureButton`, `SurfaceShell`
- Types: `StatusBadgeProps`, `StatusBadgeStatus`, `EvidenceCardProps`, `EvidenceSourceType`, `CaptureButtonProps`, `CaptureButtonVariant`, `SurfaceMode`, `SurfaceShellProps`

---

## Rules to Keep Integration Smooth

1. Keep all exported TypeScript prop signatures in `frontend/src/design-system/` and the existing `--fp-*` CSS custom property names in `tokens.css` backward compatible so `frontend/src/features/` imports and Tailwind utility classes never break.
2. You are welcome to add shadcn/ui primitives (via Tailwind + `cn()` from `@/lib/utils` + `class-variance-authority` + `lucide-react`) inside `frontend/src/design-system/` or `frontend/src/components/ui/`.
3. Do not edit files inside `backend/`, `contracts/`, `distil/`, `evals/`, `scripts/`, or `frontend/src/features/`.
4. Open a Pull Request from `design/ui-system` into `main` with before/after screenshots.

---

## Acceptance Criteria

- `http://localhost:5173/design-preview` (and the GitHub Pages build at `https://rhaveen-sa.github.io/fieldproof-ai/design-preview`) renders cleanly with zero Python backend or API keys and showcases:
  - All 8 `StatusBadge` states: `filled`, `missing`, `conflict`, `needs_human`, `hazard`, `ok`, `offline`, `live`
  - All 3 `EvidenceCard` variants: `photo`, `transcript`, `rule` (with confidence, thumbnail, and citation link)
  - All `CaptureButton` variants & states: `primary`, `secondary`, `danger`, `busy`, `disabled`
  - Blurry / glare / brightness photo quality warning & Basement Exit Gate card
  - "Homeowner Said vs Photo Shows" conflict comparison card
  - `SurfaceShell` dark basement (`[data-surface="dark"]`) vs. daylight planner (`[data-surface="light"]`) mode switcher
- `cd frontend && npm run build` passes with zero TypeScript or Vite build errors.
