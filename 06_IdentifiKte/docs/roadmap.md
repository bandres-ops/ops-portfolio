# Roadmap (Próximos Pasos) 🗺️

Si bien IdentifiKte ya ostenta una arquitectura sólida (Docker, Redis, PostgreSQL 16, Sockets, PWA, Playwright), siempre buscamos mejorar la mantenibilidad y extender las bondades comerciales.

## Hitos Pendientes (Q3 - Q4)

### 1. Migración Gradual a TypeScript 🔵
- **Objetivo**: Elevar la Developer Experience y la solidez estática.
- **Acción**: Renombrar progresivamente archivos `.js` y `.jsx` a `.ts` y `.tsx`. Empezar definiendo fuertemente los contratos de Zod en el backend, compartiendo inferencias con los frontends.

### 2. Microservicios Sensibles (Extraction) ⚙️
- **Objetivo**: Escalar independientemente el flujo de cobros.
- **Acción**: Separar el `Webhook Handler` de MercadoPago a un servicio (ej. Go o Serverless Node) que solo consuma mensajes y hable directo por RabbitMQ/Redis a la DB, evitando ahogar la API principal ante miles de IPNs en una venta masiva simultánea.

### 3. Apple Wallet & Google Pay Integration 💳
- **Objetivo**: Alternativas a la PWA.
- **Acción**: Firmar pases `.pkpass` para integrarlos nativamente en las billeteras del Sistema Operativo de iOS y Android.

### 4. Dashboards de Business Intelligence Avanzados 📈
- **Objetivo**: Proveer insights al Organizador (Admin).
- **Acción**: Gráficos cruzando mapas de calor (desde la geolocalización de Staff) con horarios pico de entrada para optimizar las colas en la próxima edición.

### 5. Multi-Moneda y Pasarelas Internacionales 🌍
- **Objetivo**: Soporte fuera de LATAM.
- **Acción**: Abstraer la capa de `MercadoPagoService` para que cumpla con un contrato de Interfaz que acepte inyecciones de `Stripe` o `PayPal`.
