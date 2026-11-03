# IdentifiKte 🚀

IdentifiKte es una plataforma SaaS B2B Multi-Tenant integral de gestión de eventos, venta de tickets, y control de acceso offline/online. Está diseñada con arquitectura *Event-Driven* y capacidades *Offline-First* (PWA) para garantizar resiliencia en entornos de alta concurrencia y conectividad degradada (como estadios o recintos feriales).

---

## 🏗️ Ecosistema (Monorepo)

El proyecto está estructurado como un monorepo que alberga la API y tres clientes especializados:

1. **`identifikte-events-api`** (Backend)
   - Node.js + Express + PostgreSQL + Redis
   - Arquitectura basada en sockets, Sentry APM, Telemetría Prometheus y colas eficientes.
2. **`identifikte-admin`** (Frontend Dashboard)
   - React + Vite + Tailwind (Opcional/Custom)
   - Panel de control para Organizers (Admin) y Root (SuperAdmin). Form Builder, métricas en tiempo real y exportación.
3. **`identifikte-attendee`** (Frontend Asistentes - PWA)
   - React + Vite
   - Experiencia de compra fluida (MercadoPago), visualización de entradas (Wallet QR) y caché local.
4. **`staff-mobile`** (Frontend Control de Acceso - PWA)
   - React + Vite
   - Herramienta ultra-optimizada para escaneo de QRs. Máquina de estados offline, geofencing, y sincronización resiliente con WebSockets.
5. **`e2e-audit`** (Testing)
   - Playwright Framework
   - Suite E2E multiplataforma cubriendo flujos críticos (Compra de tickets, Auth, Form Builder).

---

## 📚 Documentación

La documentación completa se encuentra en el directorio [`docs/`](docs/). Por favor refiérete a los siguientes documentos según tu rol:

### ✅ Release
- **[Estado único de release](docs/RELEASE_STATUS.md)** — única fuente autorizada para el SHA evaluado, evidencias, riesgos aceptados y decisión GO/NO-GO.

### ⚙️ Ingeniería e Infraestructura
- **[Despliegue y Orquestación (Docker)](docs/deployment.md)**
- **[Variables de Entorno (Centralizadas)](docs/environment-variables.md)**
- **[Arquitectura y Patrones](docs/architecture.md)**
- **[Backups y Retención](docs/backups.md)**
- **[Disaster Recovery](docs/disaster-recovery.md)**
- **[Troubleshooting (Resolución de Problemas)](docs/troubleshooting.md)**

### 📖 Manuales de Usuario
- **[Manual del SuperAdmin](docs/manuals/superadmin.md)** (Gestión de tenants y plataforma)
- **[Manual del Admin / Organizer](docs/manuals/admin.md)** (Creación de eventos, formularios y ventas)
- **[Manual del Staff / Control de Accesos](docs/manuals/staff.md)** (Operación de escáner offline y geofencing)
- **[Manual del Asistente (Attendee)](docs/manuals/attendee.md)** (Flujo de compra y billetera QR)

### 🗺️ Futuro
- **[Roadmap del Proyecto](docs/roadmap.md)**

---

## 🚀 Inicio Rápido (Local Development)

### 1. Requisitos Previos
- Node.js 20+
- Docker & Docker Compose (Para Base de Datos y Redis)
- Git

### 2. Levantar Infraestructura Base
```bash
docker compose up -d
```
*(Puedes usar tu propio PostgreSQL/Redis si prefieres)*

### 3. Configurar Entornos
Copia las variables de entorno de ejemplo de cada proyecto a un archivo `.env`:
- `identifikte-events-api/.env.example` -> `identifikte-events-api/.env`
- `identifikte-admin/.env.example` -> `identifikte-admin/.env`
- `identifikte-attendee/.env.example` -> `identifikte-attendee/.env`
- `staff-mobile/.env.example` -> `staff-mobile/.env`

> **Importante:** Lee la guía de [Variables de Entorno](docs/environment-variables.md) para configurar credenciales requeridas como JWT y MercadoPago.

### 4. Instalación
Desde la raíz del proyecto, puedes instalar las dependencias de cada aplicación (o automatizarlo con un script global).
```bash
cd identifikte-events-api && npm install
cd ../identifikte-admin && npm install
cd ../identifikte-attendee && npm install
cd ../staff-mobile && npm install
```

### 5. Ejecutar la API
```bash
cd identifikte-events-api
npm run dev
```
Para inicializar la base de datos por primera vez (semilla del SuperAdmin):
```bash
npm run create-superadmin
```

### 6. Ejecutar los Clientes
En terminales separadas:
```bash
cd identifikte-admin && npm run dev
cd identifikte-attendee && npm run dev
cd staff-mobile && npm run dev
```

---

## 🧪 Pruebas y CI/CD

El proyecto cuenta con un pipeline riguroso configurado en `.github/workflows/ci.yml`.

Para ejecutar pruebas locales:
- **Backend (Unit / Integration):** `npm run test` y `npm run test:integration` en `identifikte-events-api`.
- **E2E (Playwright):**
  ```bash
  cd e2e-audit
  npm install
  npx playwright test
  ```

---

## 🛡️ Licencia y Seguridad
Este es un repositorio privado diseñado para producción bajo altos estándares de auditoría (OWASP, PCI-DSS compliance delegates, etc.). El código de JWT, Rate Limiting y Sentry debe ser tratado con confidencialidad.
