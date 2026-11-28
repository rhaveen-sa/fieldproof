# FieldProof Design Guidelines

**Direction:** Industrial Swiss. Strong safety orange on white paper, dark ink, visible grids, expressive Helvetica.
**References:** `Design Identity/` (moodboard only — borrow the language, never copy marks, layouts or names).
**Implements:** `frontend/src/design-system/tokens.css` (keep the existing `--fp-*` variable names).

---

## 1. Principles

1. **The grid is visible.** Structure is part of the aesthetic. Hairline column rules, registration marks and ruled tables show the system instead of hiding it — in the spirit of Josef Müller-Brockmann's *Grid Systems in Graphic Design*.
2. **Type does the heavy lifting.** Few colors, few shapes, no illustration. Hierarchy comes from scale contrast: very large headlines next to very small mono labels.
3. **Orange means act or attention.** Orange is the brand and the signal. Use it for the primary action and for hazards. Never use it as decoration that competes with those two jobs.
4. **Field-readable first.** Workers use this in dark basements, with gloves, under glare. Contrast, tap size and status shape always beat style.
5. **Data looks like data.** Statuses, IDs, measurements and logs are set in mono caps like equipment labels: `SLOT: METER_CABINET`, `CONF 94%`, `[FP-01]`.

---

## 2. Color

A restrained palette: paper, ink, one orange. Status colors are functional, not decorative.

### Core

| Token | Value | Use |
| :--- | :--- | :--- |
| `--fp-surface` | `#FFFFFF` | Page background (paper) |
| `--fp-surface-muted` | `#F2F1EE` | Secondary panels, table stripes |
| `--fp-surface-elevated` | `#FFFFFF` | Cards (separated by rules, not shadows) |
| `--fp-ink` | `#0A0A0A` | Primary text, rules, icons |
| `--fp-ink-muted` | `#5C5C5C` | Secondary text, metadata |
| `--fp-border` | `#0A0A0A` | Structural rules (1px) |
| `--fp-border-subtle` | `#D9D7D2` | Grid hairlines, inner table rules |
| `--fp-accent` | `#FF4F00` | Safety orange: primary action, brand blocks |
| `--fp-accent-fg` | `#0A0A0A` | Text on orange — **always dark ink** |
| `--fp-accent-text` | `#C73E00` | Orange used *as text* on white |

### Contrast rules

- `#0A0A0A` on `#FF4F00` ≈ 6:1 → passes for all sizes. **Put ink on orange, not white on orange.**
- `#FF4F00` on white ≈ 3.3:1 → only for large type (≥ 24px), bars, blocks and icons.
- Orange body text on white uses `--fp-accent-text` (`#C73E00`, ≈ 5:1).

### Dark "basement" surface (`[data-surface="dark"]`)

| Token | Value |
| :--- | :--- |
| `--fp-surface` | `#0A0A0A` |
| `--fp-surface-muted` | `#161616` |
| `--fp-surface-elevated` | `#1F1F1F` |
| `--fp-ink` | `#F5F4F0` |
| `--fp-ink-muted` | `#9A9A9A` |
| `--fp-border` | `#F5F4F0` |
| `--fp-border-subtle` | `#2E2E2E` |
| `--fp-accent` | `#FF4F00` (unchanged) |

### Status palette

Status must never depend on color alone: every status has a **label + shape** and works in grayscale.

| Status | Color | Shape / treatment |
| :--- | :--- | :--- |
| `filled` | `#0F7B3F` green | Solid square ■ + label |
| `missing` | ink | Dashed outline □, empty fill |
| `conflict` | `#D7141A` red | Solid red block, white label, `≠` glyph |
| `needs_human` | ink | Inverted chip (ink fill, paper text) |
| `hazard` | `#FF4F00` orange | Orange + black hazard stripes, `▲` glyph |
| `ok` | `#0F7B3F` green | Outline chip + `✓` |
| `offline` | `#5C5C5C` grey | Outline chip, hollow dot ○ |
| `live` | `#0050D8` blue | Pulsing filled dot ● — the only use of blue |

Red (conflict) and orange (hazard) are close in hue, so they must always be told apart by their stripe pattern and glyph, not by color.

---

## 3. Typography

### Typefaces

| Role | Stack |
| :--- | :--- |
| Display & text | `"Helvetica Neue", Helvetica, "Inter Tight", Arial, sans-serif` |
| Mono / labels / data | `"JetBrains Mono", "IBM Plex Mono", ui-monospace, Menlo, monospace` |

Helvetica Neue ships on Apple devices. For consistent rendering on Android and Windows, self-host **Inter Tight** as the web fallback (Helvetica itself needs a paid web license).

### Scale

A modular scale with large jumps. Sizes are on the 8px baseline.

| Token | Size / line | Weight | Tracking | Use |
| :--- | :--- | :--- | :--- | :--- |
| `display-xl` | 160 / 144px | 700 | −0.05em | Planner hero words, wordmarks |
| `display` | 96 / 88px | 700 | −0.04em | Screen titles (desktop) |
| `h1` | 56 / 56px | 700 | −0.03em | Section titles, readiness % |
| `h2` | 32 / 32px | 600 | −0.02em | Card titles |
| `h3` | 20 / 24px | 600 | −0.01em | Sub-heads |
| `body` | 16 / 24px | 400 | 0 | Running text |
| `small` | 14 / 20px | 400 | 0 | Secondary text |
| `label` | 12 / 16px | 500 mono | +0.08em, UPPERCASE | Statuses, metadata, table headers |
| `micro` | 10 / 16px | 500 mono | +0.1em, UPPERCASE | Grid annotations, coordinates |

### Rules

- **Flush left, ragged right.** No centered or justified paragraphs.
- Headlines are tight (negative tracking, line-height ≤ 1). Labels are loose (positive tracking, caps).
- Put large type next to small type. A 96px number beside a 12px mono label is the signature move.
- Numbers use tabular figures (`font-variant-numeric: tabular-nums`).
- Brackets mark IDs and system objects: `[VISIT-0412]`, `[SLOT 07]`.
- Max line length: 65 characters for body copy.

---

## 4. Grid & layout

### The grid

| Breakpoint | Columns | Gutter | Margin |
| :--- | :--- | :--- | :--- |
| Mobile (< 640px) | 4 | 16px | 16px |
| Tablet (640–1024px) | 8 | 16px | 24px |
| Desktop (≥ 1024px) | 12 | 24px | 48px |

- **Baseline:** 8px. All vertical spacing, line heights and component heights are multiples of 8 (4 is allowed inside components).
- **Field grid:** on desktop, content snaps to fields of rows × columns. Panels span whole fields, never fractions.
- **Asymmetry:** prefer 4 + 8 or 3 + 9 splits over 6 + 6. Text column left, evidence or image right.
- **Visible structure:** column hairlines (`--fp-border-subtle`) may show in empty areas and backgrounds. Panels are separated by full-bleed 1px ink rules, not by gaps and shadows.

### Graphic devices

Use sparingly — one or two per screen.

- **Registration marks:** `+` crosses at panel corners (12px, 1px stroke).
- **Crop brackets:** `⌐ ¬` corner brackets around the active capture or focused item.
- **Hazard stripes:** 45° ink and orange stripes, only on hazard states and destructive actions.
- **Vertical labels:** mono `micro` text rotated 90° along panel edges (`FIELD VERIFIED`, `OFFLINE MODE`).
- **Index numbers:** large step numbers (`01`–`05`) for flows such as the capture checklist.
- **Ruled tables:** spec-sheet style, ink header bar, 1px rules, mono values.

### Space scale

`--fp-space-1` 4px · `-2` 8px · `-3` 16px · `-4` 24px · `-5` 32px · `-6` 48px · `-7` 64px · `-8` 96px

---

## 5. Shape, line & depth

- **Radius:** `0` by default. `--fp-radius-sm: 2px` is the maximum for inputs; `--fp-radius-full` only for status dots.
- **Lines:** 1px ink for structure, 2px ink for emphasis or the active state, 1px `--fp-border-subtle` for grid hairlines.
- **Depth:** no drop shadows. Use flat surfaces, rules and color blocks. An offset solid block (4px ink offset) is allowed for the single primary CTA.
- **Texture:** an optional subtle film grain (≤ 4% opacity) on large orange blocks. Never on text areas.

---

## 6. Components

These follow the prop contracts in Issue #1. Only the visual treatment is defined here.

### `CaptureButton`

- `primary`: orange fill, ink label in `label` style (UPPERCASE mono) or `h3` Helvetica, square corners, 56px minimum height (64px on the worker screen).
- `secondary`: white fill, 1px ink border, ink label.
- `danger`: ink fill with hazard-stripe left edge (8px), paper label.
- `busy`: label is replaced by a mono progress line `PROCESSING ▮▮▮▯▯`. Width stays fixed.
- `disabled`: `--fp-border-subtle` border, muted ink, no fill.
- Pressed state: inverts (ink fill, orange label). No scale animation.

### `StatusBadge`

- 24px tall, 0 radius, mono `label` text, 8px horizontal padding.
- Glyph + label, e.g. `▲ HAZARD`, `≠ CONFLICT`, `□ MISSING`, `■ FILLED`.
- Treatments are defined in the status table above.

### `EvidenceCard`

- Spec-sheet layout: a top bar holding the mono source type (`PHOTO` / `TRANSCRIPT` / `RULE`) and the confidence score aligned right (`CONF 94%`).
- Title in `h3` Helvetica, detail in `small`.
- Thumbnail is full-bleed in the card, square crop, with crop brackets when it is the active one.
- Confidence is also shown as a thin bar (2px) on the bottom edge: ink fill, orange marker at the acceptance threshold.
- Citation link is mono, underlined, with `↗`.

### `SurfaceShell`

- **Worker (dark):** black surface, orange primary action pinned at the bottom with a full width, large `display` slot name, minimal chrome.
- **Planner (light):** white paper, 12-column visible grid, ruled 3-pane layout, header with mono metadata row (`VISIT [0412] · PV + BATTERY · READINESS 72%`).
- **Header:** wordmark left, mono status chips right, 1px ink rule below.

### Signature patterns

- **Homeowner Said vs Photo Shows:** two equal columns divided by a 2px ink rule, `≠` in a red square on the divider, mono headers `SAID` / `SHOWS`.
- **Site Readiness:** huge number (`display-xl`, `72%`) with a segmented 10-step bar, filled segments in ink and the current one in orange.
- **Photo quality warning:** orange crop brackets around the thumbnail plus a mono reason line: `BLUR 0.62 · RETAKE`.

---

## 7. Iconography

- Use Lucide, 1.5px stroke, square caps, at 16/20/24px.
- Prefer typographic glyphs (`▲ ■ □ ≠ ✓ ↗ →`) over icons for statuses.
- No filled or multicolor icons.

## 8. Motion

- Motion is mechanical: short, linear or `cubic-bezier(0.2, 0, 0, 1)`, 120–200ms.
- No bounces and no springs. Things snap into place.
- `live` dot pulse at 1.2s. Busy states use a stepped progress (`steps()`), not a smooth spinner.
- Respect `prefers-reduced-motion`.

## 9. Accessibility (non-negotiable)

- Text contrast ≥ 4.5:1 (body) and ≥ 3:1 (≥ 24px or bold ≥ 19px).
- Touch targets ≥ 48px, and ≥ 56px for primary worker actions.
- Status is always conveyed with a glyph + text, never by color alone.
- Visible focus ring: 2px orange outline + 2px offset.

## 10. Don'ts

- No gradients, glassmorphism or soft shadows.
- No rounded "friendly SaaS" cards.
- No white text on orange.
- No more than one orange CTA per view.
- No centered body text.
- No decorative use of the hazard stripe.
