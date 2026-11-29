# Vision: FieldProof

## What we are building
FieldProof is a field inspection copilot built for the Reonic track at Big Berlin Hack 2026 (submission deadline: Sunday, Nov 29, 2026 at 12:00 CET).

## The problem in plain words
Before an energy company installs solar panels, a battery or a heat pump, a worker visits the home.
The worker takes ~40 photos and talks to the homeowner.
Later, someone in the office uses those photos and notes to fill out a long Reonic checklist.

Three problems happen on almost every visit:
1. Basements have concrete walls and zero cell signal. Cloud AI apps stop working right when the worker looks at the fuse box.
2. Junior workers take blurry photos, forget critical shots (like the house connection box) or miss expensive problems (old screw-fuse cabinets or asbestos roofs).
3. Homeowners guess wrong about their own equipment (for example saying they have a small sink heater when a full gas water tank sits in the basement).

One missed photo forces a second drive (EUR 100+ lost).
One missed fuse-cabinet replacement causes a EUR 2,500 surprise on installation day.

## Our 3-screen product
1. **Worker phone view (`/worker`, offline in the basement):** Checks every photo right away for blur, glare and brightness. Runs a fine-tuned Distil Labs model locally on the laptop edge service (~200 ms, zero internet) to spot hazards and warn the worker which photo is still missing before they leave.
2. **Office planner screen (`/planner`, online on desktop):** Sorts all messy photos into any Reonic `schema.json` checklist, links photo or transcript proof to every answer, flags "Homeowner Said vs Photo Shows" mismatches side by side and tracks Site Readiness (0 to 100%).
3. **Customer check link (`/verify/[token]`, homeowner phone):** When a photo is missing or an answer conflicts, the planner sends one link. The homeowner answers plain questions, uploads a photo that passes an instant blur/glare/brightness check and signs the human `Signature` box.

## Team isolation
- **Designer colleague lane (`frontend/src/design-system/`):** Owns colors, typography, cards, badges and the `/design-preview` sandbox route running on mock data with zero backend or API keys needed.
- **Engineering lanes (`contracts/`, `distil/`, `backend/`, `evals/`, `frontend/src/features/`):** Build the offline Distil Labs model, Python backend, dynamic checklist engine and tests on separate feature branches.
