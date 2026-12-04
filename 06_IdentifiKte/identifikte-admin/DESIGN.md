<!-- impeccable:design-schema 1 -->
# Design — IdentifiKte Admin

The visual system for the **organizer platform** (`identifikte-admin`). This is the
rebrand contract: it records the locked visual direction so every screen — the
53 pages and every new one — reads as one coherent, professional product.

> **Mode: Operate.** The organizer comes here to *complete a task* (configure an
> event, review inscriptions, print carnet batches, run live operations). Brand
> lives in precise details; scanability, consistency and native expectations
> outrank expression. The world lends type, palette, density and **one signature
> move** — never a costume.

## Direction — «Plano operativo»

The panel reads like the **operations plan of a venue**: zones, checkpoints and
capacity legible at a glance, governed by a visible structural grid. Chosen by
the user over an Acreditación (credential) pick and three challengers
(split-flap board, ticket wallet, star atlas). The decision hand was presented
as local Impeccable sketches (under `.impeccable/`, which is git-ignored runtime
state, so not part of the repo).

Disciplines raised into the direction:

- **Visible structural grid** (from Crouwel grid-specimen) — the cure for the
  cramped, stacked, overlapping feel the old admin had. Layout sits on a grid
  with honest, consistent rhythm; nothing floats.
- **Committed color-by-region** (from the zoo guide-map) — each zone owns one
  color (`--color-zone-a…d`), carried the same across plano, carnets and
  operación.

**Honest risk:** if the grid rhythm is not respected the plano reads decorative
and the cramming returns. Density is earned by alignment, not by packing.

## Non-negotiable constraints (do not break)

- **Preserve all functions and data.** The rebrand changes how the product
  *looks and reads*, never what it does. No event, QR, participant, carnet or
  flow is removed or altered. QR generation and the carnet/credential output
  stay byte-identical.
- **Spanish UI and current terminology** (inscripciones, carnets, lotes,
  participantes, operación, checkpoints, acreditación).
- **Dark theme** is the base. **Integrations** (MercadoPago/Stripe, QR scanner,
  Socket.IO, email) stay working.

## Brand

- **Wordmark:** `identifikte` — **all lowercase, a single color, no accent on
  any letter.** No green, no blue. The old blue-"k" (`--brand-k-blue`,
  `#00AEEF`) is retired and removed; `.brand-k` is now a no-op (`color:
  inherit`). Rendered by `.brand-wordmark` / `<BrandLogo>`; also used in
  `AuthShell` and the Sidebar.

## Palette (preserved — colors unchanged)

The official IdentifiKte palette is kept exactly; only its *application* is
tightened. Source of truth: `src/index.css` `@theme`.

- **Brand green** `#22b982` (`brand-primary`) + hover `#1b9a6d`, active
  `#157a57`, soft `#ddf5ea`, text `#68d8aa`.
- **Dark surfaces:** background `#121416`, sidebar `#0b0d0e`, surface `#1a1e1f`,
  elevated `#282e30`, input `#24292b`.
- **Text:** primary `#f5f7f6`, secondary `#a7afac`, muted `#8b9591`.
- **Semantic:** success `#12c981`, info `#5b9cf6`, warning `#f0a51b`, danger
  `#ef5b5b`.
- **Zones (new tokens, drawn from the existing palette):** A = green `#22b982`,
  B = info blue `#5b9cf6`, C = warning amber `#f0a51b`, D = purple `#9b6df2`.

## Type system

Three voices, each with a Manrope/system fallback so a blocked or offline font
never breaks layout:

- **Display — Archivo** (`--font-display`, 700/800): the industrial-grotesque
  voice. `h1`, `h2`, the wordmark, page titles. Tight tracking (−0.02…−0.03em).
- **Body/UI — Manrope** (`--font-sans`, self-hosted): the workhorse for all
  running text, labels, controls. Unchanged from before.
- **Mono — Spline Sans Mono** (`--font-mono`): the **signature move**. Every
  metric, figure and tabular value, and every eyebrow/kicker label, speaks in
  mono with `tabular-nums`. This is what reads as a professional operations
  platform. Applied automatically via `.financial-value` / `.table-number`.

Fonts load via one Google Fonts `@import` at the top of `src/index.css`.

## Signature utilities (`src/index.css`)

- `.financial-value`, `.table-number` — mono + tabular numerals (metrics).
- `.eyebrow` — mono, uppercase, letter-spaced micro-label above titles and on
  section heads and stat labels.
- `.plano-grid` — the faint operations-plan grid background (34px cells).
- `.zone-a…d` — region accent colors.

## Shared components (where the rebrand cascades)

Restyling these updates every page; prefer them over one-off markup.

- `ui/BrandLogo` — the wordmark.
- `ui/PageHeader` — title (display) + optional **eyebrow kicker** (mono green
  with a short rule) + subtitle + right-aligned actions. Use on every page.
- `ui/StatStrip` — KPI row; eyebrow labels, mono values.
- `ui/Card` (+ `CardHeader`/`CardTitle`/`CardContent`), `ui/Button`,
  `ui/Badge` — surfaces, actions, status pills.
- `layout/Sidebar`, `layout/Header`, `auth/AuthShell` — the shell.

## Applying the direction to a screen

1. Lead with a `PageHeader`: an **eyebrow kicker** naming the section, then the
   title in display type. No generic filled pill.
2. Metrics go through `StatStrip` (or carry `.financial-value`) so figures read
   mono and tabular.
3. Keep the layout on a consistent grid with generous, equal gutters — never
   pack. When the surface is an operations plan or map, the `.plano-grid`
   background and zone colors make the cartography legible.
4. Status (carnet lote, payment, incident) uses `Badge` with the semantic
   variant; zones use the zone colors consistently.
5. Standard web controls stay standard. No tool-costume chrome.

## Status

- **Done & verified:** foundation (tokens, type, wordmark fix), the shared
  primitives, and the auth/login screens (verified in-browser at mobile and
  1440px).
- **Cascaded, pending per-page visual review:** the 52 authenticated pages
  inherit the system through the shared components. Visual polish of individual
  high-traffic screens (Panel, Inscripciones, Carnets y lotes, Operación en
  vivo, Finanzas) is the next iteration and needs the API running / a test
  login to verify.
