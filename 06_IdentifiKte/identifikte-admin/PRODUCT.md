# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: **the event organizer** — the `owner` and `admin` of an organization (tenant) who runs events end to end. They work in **two scenes**:

- **Desktop, planning/setup** (pre-event, office, large screen): data-dense configuration and review.
- **Mobile/tablet, live operation** (during the event, on-site): fast, interruptible, under pressure.

Other roles in the same product: `saas_owner` (platform owner), `superadmin` (global administration), and `staff` (operational check-in / scanning users).

## Product Purpose

IdentifiKte is a multi-tenant SaaS for **end-to-end event management**. It takes an organizer from registration through credentialing (carnets + QR), live operation (check-in, staff, incidents), and finances — in one platform. Success = the organizer runs a professional event without juggling separate tools, and trusts the platform during the high-pressure live moment.

## Positioning

**All-in-one, de punta a punta:** inscripción, carnets/QR, operación en vivo y finanzas in a single platform. The differentiator the design must make legible at a glance is **breadth made coherent** — a point tool (ticketing only, or check-in only) cannot credibly own the whole event lifecycle in one place.

## Operating Context

- **Two usage modes:** desktop planning (data-dense) and on-site mobile/tablet live operation (fast, interruptible). The design is responsive across both, not desktop-only.
- **Multi-tenant:** each organization's data is isolated via PostgreSQL Row-Level Security.
- **Core workflow:** crear evento → configurar inscripción (form builder) → inscripciones / participantes → carnets/QR (lotes, impresión, historial) → operación en vivo (check-in / scanner, staff, incidentes, checkpoints) → finanzas / pagos → auditoría.
- **Integrations:** MercadoPago and Stripe (payments), QR scanning, Socket.IO real-time operations, email (Resend / SMTP).
- **Physical artifacts:** printed carnets and emailed QR codes already exist in the field; the QR generation and carnet/credential output must stay byte-identical.

## Capabilities and Constraints

- **Capabilities:** event lifecycle management, custom registration form builder, participant management, QR credential/carnet generation + batch print history, live operations (scanning, incidents, staff, vehicles/checkpoints), payments & finance, audit logs, automations, roles/permissions.
- **Terminology (Spanish, binding):** inscripciones, carnets, lotes, participantes, eventos, operaciones, incidentes, checkpoints, staff, acreditación.
- **Constraints (binding):** preserve all functions and data (events, QRs, participants); do not alter QR generation or the carnet/credential flow; keep MercadoPago/Stripe and QR-scanner integrations working unchanged; Spanish UI and current terminology; dark theme as the product's base.

## Brand Commitments

- **Name / wordmark:** `identifikte`, **all lowercase and a single color — no green, no blue, no accent on any letter** (an older build colored the "k" blue; that is retired, and the word carries no color highlight at all).
- **Palette preserved:** brand green `#22b982` (with hover/active/soft/text variants) over a layered **dark** surface system; **Manrope** typeface.
- **Voice:** professional, in Spanish.

## Evidence on Hand

- A real, working product: the incumbent admin at `06_IdentifiKte/identifikte-admin`, with live deploys on Cloudflare Pages (admin, marketing). No testimonials, metrics, or customer claims are on hand — none are to be invented.

## Product Principles

1. **One platform, whole lifecycle.** Breadth must feel like a single coherent product, never scattered modules.
2. **Two scenes, one product.** Calm clarity on-site (mobile, fast); ordered density at the desk (desktop).
3. **Trust under pressure.** The live moment — scan, check-in, incident — must be legible and reliable at a glance.
4. **Evolve the look, not the mechanics.** Preserve terminology, flows, and data; the rebrand changes how it looks and reads, not what it does.
