# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: admin-dashboard.spec.js >> Dashboard Admin y Botones >> Crear un nuevo evento y recorrer su dashboard
- Location: tests\admin-dashboard.spec.js:14:3

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: page.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for locator('.admin-option:has-text("auditadmin")')

```

# Page snapshot

```yaml
- generic [ref=e3]:
  - complementary [ref=e4]:
    - generic [ref=e5]:
      - generic [ref=e6]: K
      - generic [ref=e7]: IdentifiKte
    - generic [ref=e8]:
      - generic [ref=e9]: S
      - generic [ref=e10]:
        - generic [ref=e11]: Super Admin
        - generic [ref=e12]: superadmin
    - navigation [ref=e13]:
      - link "Dashboard" [ref=e14] [cursor=pointer]:
        - /url: /dashboard
        - img [ref=e15]
        - generic [ref=e20]: Dashboard
      - link "Administradores" [ref=e21] [cursor=pointer]:
        - /url: /superadmin/users
        - img [ref=e22]
        - generic [ref=e34]: Administradores
      - link "Reportes" [ref=e35] [cursor=pointer]:
        - /url: /superadmin/reports
        - img [ref=e36]
        - generic [ref=e38]: Reportes
      - link "Auditoría" [ref=e39] [cursor=pointer]:
        - /url: /superadmin/audit
        - img [ref=e40]
        - generic [ref=e44]: Auditoría
    - button "Cerrar sesion" [ref=e45] [cursor=pointer]:
      - img [ref=e46]
      - generic [ref=e49]: Cerrar sesion
  - main [ref=e50]:
    - generic [ref=e51]:
      - generic [ref=e52]:
        - heading "Dashboard" [level=1] [ref=e53]
        - paragraph [ref=e54]: Resumen global de todos los eventos
      - button "Crear Evento" [ref=e55] [cursor=pointer]:
        - img [ref=e56]
        - text: Crear Evento
    - generic [ref=e57]:
      - generic [ref=e58]:
        - img [ref=e60]
        - generic [ref=e62]:
          - generic [ref=e63]: "3"
          - generic [ref=e64]: Eventos activos
      - generic [ref=e65]:
        - img [ref=e67]
        - generic [ref=e72]:
          - generic [ref=e73]: "1"
          - generic [ref=e74]: Total asistentes
      - generic [ref=e75]:
        - img [ref=e77]
        - generic [ref=e79]:
          - generic [ref=e80]: US$ 0,00
          - generic [ref=e81]: Ingresos este mes
      - generic [ref=e82]:
        - img [ref=e84]
        - generic [ref=e87]:
          - generic [ref=e88]: 100.0%
          - generic [ref=e89]: Tasa de pago
    - generic [ref=e90]:
      - generic [ref=e91]:
        - heading "Mis Eventos" [level=2] [ref=e92]
        - generic [ref=e93]:
          - img
          - textbox "Buscar eventos..." [ref=e94]
      - generic [ref=e95]:
        - generic [ref=e96]:
          - generic [ref=e97]:
            - heading "Agosto 2026" [level=3] [ref=e98]
            - generic [ref=e99]: Activo
          - generic [ref=e100]:
            - generic [ref=e101]: 8/10/2026
            - generic [ref=e102]: Romina Laime
          - generic [ref=e103]:
            - generic [ref=e104]:
              - generic [ref=e105]: "0"
              - generic [ref=e106]: Inscriptos
            - generic [ref=e107]:
              - generic [ref=e108]: 0%
              - generic [ref=e109]: Pagado
            - generic [ref=e110]:
              - generic [ref=e111]: US$ 0,00
              - generic [ref=e112]: Ingresos
          - generic [ref=e113]:
            - button "Editar" [ref=e114] [cursor=pointer]
            - button "Gestionar →" [ref=e115] [cursor=pointer]
        - generic [ref=e116]:
          - generic [ref=e117]:
            - heading "prueba" [level=3] [ref=e118]
            - generic [ref=e119]: Finalizado
          - generic [ref=e120]:
            - generic [ref=e121]: 9/5/2026
            - generic [ref=e122]: Romina Laime
          - generic [ref=e123]:
            - generic [ref=e124]:
              - generic [ref=e125]: "1"
              - generic [ref=e126]: Inscriptos
            - generic [ref=e127]:
              - generic [ref=e128]: 100%
              - generic [ref=e129]: Pagado
            - generic [ref=e130]:
              - generic [ref=e131]: US$ 0,00
              - generic [ref=e132]: Ingresos
          - generic [ref=e133]:
            - button "Editar" [ref=e134] [cursor=pointer]
            - button "Gestionar →" [ref=e135] [cursor=pointer]
        - generic [ref=e136]:
          - generic [ref=e137]:
            - heading "Pere Octubre 26" [level=3] [ref=e138]
            - generic [ref=e139]: Finalizado
          - generic [ref=e140]:
            - generic [ref=e141]: 10/9/2026
            - generic [ref=e142]: Romina Laime
          - generic [ref=e143]:
            - generic [ref=e144]:
              - generic [ref=e145]: "0"
              - generic [ref=e146]: Inscriptos
            - generic [ref=e147]:
              - generic [ref=e148]: 0%
              - generic [ref=e149]: Pagado
            - generic [ref=e150]:
              - generic [ref=e151]: US$ 0,00
              - generic [ref=e152]: Ingresos
          - generic [ref=e153]:
            - button "Editar" [ref=e154] [cursor=pointer]
            - button "Gestionar →" [ref=e155] [cursor=pointer]
    - dialog "Crear Evento" [ref=e157]:
      - generic [ref=e158]:
        - generic [ref=e159]:
          - heading "Crear Evento" [level=2] [ref=e160]
          - paragraph [ref=e161]: Completa los datos para publicar un nuevo evento desde SuperAdmin.
        - button "Cerrar modal" [ref=e162] [cursor=pointer]:
          - img [ref=e163]
      - generic [ref=e166]:
        - generic [ref=e167]:
          - generic [ref=e168]:
            - generic [ref=e169]: Nombre
            - textbox "Nombre" [ref=e170]:
              - /placeholder: Nombre del evento
              - text: Evento E2E Playwright
          - generic [ref=e171]:
            - generic [ref=e172]: Descripcion
            - textbox "Descripcion" [ref=e173]:
              - /placeholder: Breve descripcion del evento
          - generic [ref=e174]:
            - generic [ref=e175]: Fecha inicio
            - textbox "Fecha inicio" [ref=e176]: 2026-10-10T10:00
          - generic [ref=e177]:
            - generic [ref=e178]: Fecha fin
            - textbox "Fecha fin" [ref=e179]: 2026-10-11T10:00
          - generic [ref=e180]:
            - generic [ref=e181]: Ubicacion
            - textbox "Ubicacion" [ref=e182]:
              - /placeholder: Direccion, ciudad o lugar
              - text: Obelisco
          - generic [ref=e183]:
            - generic [ref=e184]: Capacidad
            - spinbutton "Capacidad" [ref=e185]: "100"
          - generic [ref=e186]:
            - generic [ref=e187]: Precio
            - spinbutton "Precio" [ref=e188]: "2000"
          - generic [ref=e189]:
            - generic [ref=e190]: Estado
            - combobox "Estado" [ref=e191]:
              - option "Borrador" [selected]
              - option "Activo"
              - option "Finalizado"
              - option "Archivado"
          - generic [ref=e192]:
            - generic [ref=e193]: Administrador responsable
            - generic [ref=e194]:
              - generic [ref=e195]:
                - img
                - textbox "Administrador responsable" [active] [ref=e196]:
                  - /placeholder: Buscar por nombre o email
                  - text: auditadmin
                - button "Ocultar lista" [ref=e197] [cursor=pointer]:
                  - img [ref=e198]
              - generic [ref=e200]:
                - generic [ref=e201]: "Seleccionado:"
                - generic [ref=e202]: Romina Laime (jarkov@krutt.org)
              - listbox "Lista de administradores" [ref=e203]:
                - generic [ref=e204]:
                  - img [ref=e205]
                  - generic [ref=e207]: No se encontraron administradores.
        - generic [ref=e208]:
          - button "Cancelar" [ref=e209] [cursor=pointer]
          - button "Crear evento" [ref=e210] [cursor=pointer]
```

# Test source

```ts
  1  | const { test, expect } = require('@playwright/test');
  2  | 
  3  | test.describe('Dashboard Admin y Botones', () => {
  4  |   
  5  |   test.beforeEach(async ({ page }) => {
  6  |     // Login
  7  |     await page.goto('/login');
  8  |     await page.fill('#email', 'guzman.brian@proton.me');
  9  |     await page.fill('#password', 'Arepill0#');
  10 |     await page.click('button[type="submit"]');
  11 |     await page.waitForURL('/dashboard');
  12 |   });
  13 | 
  14 |   test('Crear un nuevo evento y recorrer su dashboard', async ({ page }) => {
  15 |     // Click on "Nuevo evento"
  16 |     await page.click('#btn-create-event');
  17 | 
  18 |     // Fill form (Assuming it opens a modal)
  19 |     await expect(page.locator('h2:has-text("Crear Evento")')).toBeVisible();
  20 |     await page.fill('input[id="event-name"]', 'Evento E2E Playwright');
  21 |     await page.fill('input[id="event-start"]', '2026-10-10T10:00');
  22 |     await page.fill('input[id="event-end"]', '2026-10-11T10:00');
  23 |     await page.fill('input[id="event-location"]', 'Obelisco');
  24 |     await page.fill('input[id="event-capacity"]', '100');
  25 |     await page.fill('input[id="event-price"]', '2000');
  26 |     
  27 |     // Select admin
  28 |     await page.fill('input[id="admin-search"]', 'auditadmin');
> 29 |     await page.click('.admin-option:has-text("auditadmin")');
     |                ^ Error: page.click: Test timeout of 30000ms exceeded.
  30 | 
  31 |     // Save
  32 |     await page.click('button[type="submit"]');
  33 | 
  34 |     // Wait for the modal to close and the new event to appear
  35 |     await expect(page.locator('h2:has-text("Crear Evento")')).toBeHidden();
  36 |     
  37 |     // Find the new event in the list
  38 |     const newEventCard = page.locator('.event-card', { hasText: 'Evento E2E Playwright' }).first();
  39 |     await expect(newEventCard).toBeVisible();
  40 | 
  41 |     // Go to dashboard
  42 |     await newEventCard.locator('.event-manage-btn').first().click();
  43 |     await expect(page).toHaveURL(/\/events\/[^\/]+\/dashboard/);
  44 | 
  45 |     // Test buttons in dashboard
  46 |     await expect(page.locator('#btn-export-registrations-csv')).toBeVisible();
  47 |     await page.click('#filter-paid');
  48 |   });
  49 | });
  50 | 
```