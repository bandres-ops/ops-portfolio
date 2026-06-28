# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: form-builder.spec.js >> Form Builder E2E >> debe permitir añadir un campo nuevo y guardar el esquema
- Location: tests\form-builder.spec.js:4:3

# Error details

```
Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5173/events/test-event-id/form
Call log:
  - navigating to "http://localhost:5173/events/test-event-id/form", waiting until "load"

```

# Test source

```ts
  1  | const { test, expect } = require('@playwright/test');
  2  | 
  3  | test.describe('Form Builder E2E', () => {
  4  |   test('debe permitir añadir un campo nuevo y guardar el esquema', async ({ page }) => {
  5  |     // 1. Interceptar peticiones para mockear la data sin depender del backend real
  6  |     const mockSchema = {
  7  |       slug: 'evento-test-e2e',
  8  |       registrationFormSchema: {
  9  |         version: 2,
  10 |         title: 'Formulario E2E',
  11 |         sections: [
  12 |           {
  13 |             id: 'sec-1',
  14 |             title: 'Sección 1',
  15 |             fields: []
  16 |           }
  17 |         ]
  18 |       }
  19 |     };
  20 | 
  21 |     await page.route('**/api/events/test-event-id/form-schema', async route => {
  22 |       if (route.request().method() === 'GET') {
  23 |         await route.fulfill({
  24 |           status: 200,
  25 |           contentType: 'application/json',
  26 |           body: JSON.stringify({ data: mockSchema })
  27 |         });
  28 |       } else if (route.request().method() === 'PUT') {
  29 |         // Validar que se guarde correctamente
  30 |         const postData = JSON.parse(route.request().postData());
  31 |         expect(postData.registrationFormSchema.sections[0].fields.length).toBeGreaterThan(0);
  32 |         await route.fulfill({
  33 |           status: 200,
  34 |           contentType: 'application/json',
  35 |           body: JSON.stringify({ success: true })
  36 |         });
  37 |       }
  38 |     });
  39 | 
  40 |     // 2. Navegar al Form Builder en el proyecto Admin
> 41 |     await page.goto('/events/test-event-id/form');
     |                ^ Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5173/events/test-event-id/form
  42 | 
  43 |     // 3. Esperar que cargue
  44 |     await expect(page.locator('text=Configurar Formulario')).toBeVisible();
  45 | 
  46 |     // 4. Hacer clic en "Añadir campo o texto"
  47 |     await page.click('button:has-text("Añadir campo o texto")');
  48 | 
  49 |     // 5. Interactuar con el modal de edición de campo
  50 |     await expect(page.locator('text=Configuración del Campo')).toBeVisible();
  51 |     
  52 |     // Cambiar la etiqueta del campo
  53 |     await page.fill('input[placeholder="Ej: Nombre completo, DNI, Talle..."]', 'Campo E2E Text');
  54 |     
  55 |     // Guardar el campo
  56 |     await page.click('button:has-text("Guardar Campo")');
  57 | 
  58 |     // 6. Verificar que el campo se refleje en la vista previa
  59 |     await expect(page.locator('text=Campo E2E Text')).toBeVisible();
  60 | 
  61 |     // 7. Guardar/Publicar el esquema
  62 |     await page.click('button:has-text("Publicar")');
  63 | 
  64 |     // 8. Verificar que aparezca el toast de éxito
  65 |     await expect(page.locator('text=Formulario guardado')).toBeVisible();
  66 |   });
  67 | });
  68 | 
```