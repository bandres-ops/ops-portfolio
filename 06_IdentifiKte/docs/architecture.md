# Arquitectura de IdentifiKte 🏛️

IdentifiKte está diseñado para soportar entornos hostiles: estadios sin cobertura de celular fiable, picos masivos de venta de entradas, y requerimientos de auditoría fiscal en tiempo real.

## 🏗️ Topología General

El sistema se rige bajo un modelo Monolítico Modular (con vista a Microservicios en un futuro) apoyado por Single Page Applications (SPAs) convertidas a Progressive Web Apps (PWAs).

```mermaid
graph TD
    User(Asistentes / Staff) -->|HTTPS/WSS| LB(Load Balancer / Nginx)
    LB --> API[Node.js Events API]
    API -->|Pool| DB[(PostgreSQL 16)]
    API -->|Adapter| Cache[(Redis 7)]
    
    API -->|IPN Webhooks| MP[MercadoPago]
    API -->|Sentry APM| Sentry[Sentry Telemetry]
    
    Admin(Administradores) -->|HTTPS| LB
```

## 🔌 Componentes Clave

### 1. PostgreSQL (Single Source of Truth)
Usamos PostgreSQL 16 con índices GIN para búsquedas de texto rápido y `jsonb` para los esquemas dinámicos del **Form Builder**. El sistema utiliza Row-Level Security (emulado a nivel aplicativo) mediante la tabla pivote de Roles para aislar Tenant A de Tenant B.

### 2. Redis (Caché y Sockets)
IdentifiKte aprovecha Redis para:
- **Rate Limiting Distribuido**: Evitando ataques DDoS en los Webhooks públicos y Endpoints de autenticación (brute force).
- **Socket.IO Adapter**: En el `staff-mobile`, los operarios de los molinetes mantienen conexiones abiertas. Si escalamos el backend horizontalmente (2+ instancias), el adaptador de Redis se encarga de emitir los broadcasts de "Alerta de Geofence" a todas las instancias.

### 3. Progressive Web Apps (PWAs) y Estrategia Offline-First
Tanto `staff-mobile` como `identifikte-attendee` están configuradas como PWAs. 
El `staff-mobile` implementa una máquina de estados para el escaneo:
- Si hay internet: Valida directo a la API.
- Si se cae la red: Cae en gracia validando las firmas de los QRs contra una caché local y encola los escaneos (`SyncQueue`) para mandarlos en batch cuando vuelva la conexión.

### 4. Seguridad (RBAC y Hardening)
- Autenticación JWT Stateless firmada con algoritmos asimétricos o HMAC ultra-fuertes (HS256).
- Doble token: Access Token (corta vida) y Refresh Token (larga vida, stateful, almacenable en DB).
- Hardening en Express a través de Helmet (CSP, HSTS) y validación extrema de inputs con Zod.

### 5. Telemetría y Observabilidad SRE
- Logs estructurados con **Pino**.
- Prometheus Metrics exportables vía `/metrics`.
- **Sentry**: Integración profunda con Profiling, Tracing, e interceptores HTTP para garantizar un 100% de captura de Unhandled Rejections.
