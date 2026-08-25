# Auditoría de gates comerciales por nombre de plan

## Matriz de acceso

| Archivo | Feature | Gating anterior | Entitlement canónico | Acción |
|---|---|---|---|---|
| `identifikte-admin/src/pages/settings/OrgDomainSection.jsx` | Dominio personalizado y remitente avanzado | `subscription.plan_name === Enterprise` | `ADVANCED_BRANDING` | Reemplazado por entitlement de organización |
| `identifikte-admin/src/pages/ConfigurationPage.jsx` | Comunicaciones personalizadas del evento | `subscription.plan_name === Standard` | `ADVANCED_BRANDING` | Reemplazado por `useFeatureEntitlement` |
| `identifikte-admin/src/utils/access.js` | Visibilidad cashless | `orgPlanName` en `pro/enterprise` | `OPERATION_GROUPS` | La visibilidad ahora depende de RBAC; el acceso comercial lo decide el gate/API |
| `identifikte-admin/src/components/staff/StaffModal.jsx` | Mostrar permiso `cashless.access` | Oculto si el plan no era Enterprise | `OPERATION_GROUPS` en la feature; RBAC para el permiso | El permiso ya no se oculta por nombre de plan |

## Entitlements de organización

Se agregó `GET /api/organization/feature-entitlements`, que devuelve los límites efectivos resueltos por el servicio central de entitlements, incluyendo overrides custom. No se agregaron columnas ni migraciones.

## Usos legítimos conservados

- `OrgBillingSection` y las pantallas SaaS muestran nombres/códigos de planes, precios y límites comerciales.
- `SaaSSuperAdminPage` diferencia planes para presentar pricing y configuración administrativa.
- `OnboardingContext` y el layout de settings usan el nombre del plan como dato de presentación/estado, no como autorización.
- Resolución de suscripciones, facturación, compatibilidad legacy y migraciones siguen usando códigos históricos donde corresponde.

## Resultado

- Feature access basado indebidamente en nombre de plan restante: **0** en runtime frontend auditado.
- Usos legítimos de nombre de plan restantes: **3 áreas** (presentación de billing/pricing, onboarding/layout y compatibilidad/resolución interna).
- Casos sin entitlement canónico: **0** para los gates encontrados.

El backend mantiene sus validaciones basadas en `hasFeature`/`checkPlanFeature`; no se modificaron subscriptions, planes históricos, eventos, registrations, pagos ni migraciones.
