# Modelo Financiero y Proyección SaaS — IdentifiKte

**Rol:** Chief Financial Officer (CFO)  
**Fecha:** 02 de Julio de 2026  
**Objetivo:** Proyectar la viabilidad financiera, estructura de costos fijos/variables, y estrategias de monetización para el lanzamiento de IdentifiKte B2B SaaS.

---

## 1. Supuestos del Modelo (Unidad Económica)

Para realizar proyecciones realistas, asumiremos el siguiente "Cliente Promedio" (Organizador de Eventos):
* **Frecuencia:** 1 evento mensual.
* **Volumen de Asistentes:** 500 tickets vendidos por evento.
* **Emails enviados:** 1,500 correos/mes (Tickets QR, Invitaciones de Staff, Reseteo de passwords).
* **Almacenamiento (S3/R2):** 2 GB/mes (Logos de eventos, flyers, comprobantes).

### 1.1 Modelo de Ingresos Propuesto (Pricing Híbrido)
Para SaaS B2B en Latinoamérica, un modelo híbrido de suscripción fija + comisión transaccional (Fee) resulta ser el más escalable y rentable:

* **Plan Starter:** $0 USD / mes + 8% por ticket vendido (1 evento, 2 staff).
* **Plan Pro:** $19 USD / mes + 5% por ticket vendido (3 eventos, 7 staff).
* **Plan Business:** $49 USD / mes + 3% por ticket vendido (10 eventos, 15 staff).
* **Plan Enterprise:** A medida (Volumen alto, comisiones preferenciales).

*Nota 1:* Las comisiones transaccionales de **MercadoPago** son absorbidas por el cliente (Organizador) o trasladadas al Asistente final, **no están incluidas en la comisión de IdentifiKte**.
*Nota 2:* Los eventos gratuitos no generan ninguna comisión para IdentifiKte, sirviendo como herramienta de adquisición de usuarios (PLG).

---

## 2. Estructura de Costos de Infraestructura (Cloud)

La arquitectura de IdentifiKte (Node.js + PostgreSQL + Redis + React) en Docker permite una escalabilidad altamente eficiente.

### Costos Base Fijos (Tier Inicial):
* **Dominio (.com):** $1.00 USD / mes ($12 anual).
* **SSL:** $0.00 (Let's Encrypt automatizado).
* **Cloudflare (DNS & CDN Base):** $0.00 (Plan Gratuito).
* **Servidor VPS (API + DB + Redis):** $24.00 USD / mes (DigitalOcean 4GB RAM / 2 vCores).
* **Backups (S3/R2 Cold Storage):** $1.00 USD / mes.
* **Resend (Emails - Primeros 3k gratis):** $0.00.
**Total Costo Fijo Mensual:** **$26.00 USD**

---

## 3. Escalamiento de Costos por Volumen de Clientes

A medida que sumamos clientes, la infraestructura debe crecer (Managed DBs, más nodos VPS, pago de emails en Resend).

| Ítem / Volumen Clientes | 10 Clientes | 50 Clientes | 100 Clientes | 500 Clientes | 1000 Clientes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Tickets Procesados** | 5,000 / mes | 25,000 / mes | 50,000 / mes | 250,000 / mes | 500,000 / mes |
| **Emails (Resend)** | 15k ($20) | 75k ($20) | 150k ($40) | 750k ($160) | 1.5M ($300) |
| **VPS (Compute)** | $24 (1 nodo) | $48 (2 nodos) | $96 (4 nodos) | $240 (10 nodos)| $480 (20 nodos) |
| **PostgreSQL (DB)** | Incluido | $60 (Managed) | $120 (Managed)| $300 (Managed)| $600 (High-Av) |
| **Redis (Cache)** | Incluido | $15 (Managed) | $30 (Managed) | $90 (Managed) | $180 (High-Av)|
| **Cloudflare R2/CDN**| $0.00 | $2.00 | $5.00 | $25.00 | $50.00 |
| **Dominio + Misc** | $5.00 | $5.00 | $15.00 | $25.00 | $50.00 |
| **Costo Total (OPEX)**| **$49 USD** | **$150 USD**| **$306 USD** | **$840 USD** | **$1,660 USD** |
| **Costo Unitario/Cliente**| $4.90 USD | $3.00 USD | $3.06 USD | $1.68 USD | $1.66 USD |

*Nota CFO:* La economía de escala es brutal. El costo marginal de servir a un cliente nuevo cae por debajo de los **$1.70 USD** al llegar a 500 clientes gracias al patrón multi-tenant en bases de datos (PgBouncer).

---

## 4. Estado de Resultados (P&L) y Margen Bruto

Basado en la suscripción de **$49 USD / mes**. (Ignoramos el Upsell de $0.15 por ticket extra para ser conservadores).

| Métrica | 10 Clientes | 50 Clientes | 100 Clientes | 500 Clientes | 1000 Clientes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **MRR (Ingreso Mensual)** | $490 USD | $2,450 USD | $4,900 USD | $24,500 USD | $49,000 USD |
| **COGS (Costos Cloud)** | $49 USD | $150 USD | $306 USD | $840 USD | $1,660 USD |
| **Margen Bruto (%)** | **90.0%** | **93.8%** | **93.7%** | **96.5%** | **96.6%** |
| **Utilidad Bruta** | **$441 USD** | **$2,300 USD**| **$4,594 USD**| **$23,660 USD**| **$47,340 USD**|

### Análisis de Rentabilidad
El **Margen Bruto SaaS es extraordinario (>90%)**. Esto significa que por cada dólar nuevo que entra en la compañía, 90 centavos pueden destinarse a CAC (Costo de Adquisición de Clientes), Sueldos de Ingeniería, Marketing, o Ganancia Neta.

---

## 5. Cálculo del Punto de Equilibrio (Break-Even)

Para alcanzar la rentabilidad real de la empresa, debemos cubrir los costos de infraestructura básicos más los gastos de operación (Sueldos básicos del fundador/equipo, licencias legales).

**Escenario Startup Inicial:**
* Costos Cloud Fijos: $26 USD
* Herramientas Dev (Github, Sentry, Notion): $50 USD
* Honorarios / Retiros Mínimos Fundador: $1,500 USD
* **Burn Rate Mensual (Base):** ~$1,576 USD

**Punto de Equilibrio (Break-Even):**
Formula: `Burn Rate / (Precio Mensual - Costo Unitario Cloud)`
`$1,576 / ($49 - $3.00) = ~34 Clientes.`

IdentifiKte SaaS alcanza su **Punto de Equilibrio Corporativo (Default Alive) consiguiendo tan solo 34 Organizadores de Eventos recurrentes.** Todo cliente posterior al #35 es utilidad casi pura.

---

## 6. Recomendaciones Estratégicas del CFO

1. **Precios de Introducción (Go-To-Market):** Para los primeros 10 clientes, el objetivo no es facturar, es probar la tracción. Se recomienda ofrecer IdentifiKte a un precio de penetración de **$29 USD/mes** o un **"Tier Gratuito + Fee alto por ticket"** (El cliente no paga fijo mensual, pero IdentifiKte cobra $0.50 USD fijos al comprador final). Esta última estrategia elimina el riesgo para el Organizador.
2. **Absorción de Resend:** El costo de los correos electrónicos se vuelve el ítem de infraestructura más caro a escala masiva. En la fase de 500 clientes, será financieramente viable desplegar un servidor SMTP propio (Ej. AWS SES, mucho más barato que Resend) ahorrando miles de dólares.
3. **Flujo de Caja Inmediato:** El modelo de negocio permite que MercadoPago libere los fondos de tickets directamente al Organizador. Esto exime a IdentifiKte de responsabilidades bancarias y retenciones millonarias en AFIP (Sujeto Obligado). Nuestro negocio es vender el Software, no intermediar fondos de terceros.
