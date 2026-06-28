# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: ticket-purchase.spec.js >> Ticket Purchase E2E >> debe permitir a un usuario público completar el registro
- Location: tests\ticket-purchase.spec.js:4:3

# Error details

```
Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5173/public/event/evento-test
Call log:
  - navigating to "http://localhost:5173/public/event/evento-test", waiting until "load"

```

# Test source

```ts
  1  | const { test, expect } = require('@playwright/test');
  2  | 
  3  | test.describe('Ticket Purchase E2E', () => {
  4  |   test('debe permitir a un usuario público completar el registro', async ({ page }) => {
  5  |     // 1. Mock de la data pública del evento y su esquema
  6  |     const mockEvent = {
  7  |       event: {
  8  |         slug: 'evento-test',
  9  |         name: 'Concierto E2E',
  10 |         description: 'Evento de prueba para compra de tickets',
  11 |         startDate: new Date().toISOString(),
  12 |         capacity: 100,
  13 |         registrationFormSchema: {
  14 |           version: 2,
  15 |           title: 'Registro de Asistentes',
  16 |           sections: [
  17 |             {
  18 |               id: 'sec-1',
  19 |               fields: [
  20 |                 { id: 'f1', type: 'text', key: 'full_name', label: 'Nombre Completo', required: true }
  21 |               ],
  22 |               navigation: { default: 'submit' }
  23 |             }
  24 |           ]
  25 |         }
  26 |       }
  27 |     };
  28 | 
  29 |     await page.route('**/api/public/events/evento-test', async route => {
  30 |       await route.fulfill({
  31 |         status: 200,
  32 |         contentType: 'application/json',
  33 |         body: JSON.stringify({ data: { data: mockEvent } })
  34 |       });
  35 |     });
  36 | 
  37 |     // 2. Mock del endpoint de POST registration
  38 |     await page.route('**/api/public/events/evento-test/registrations', async route => {
  39 |       const postData = JSON.parse(route.request().postData());
  40 |       expect(postData.full_name).toBe('Comprador E2E');
  41 |       
  42 |       await route.fulfill({
  43 |         status: 201,
  44 |         contentType: 'application/json',
  45 |         body: JSON.stringify({
  46 |           data: { message: '¡Tu inscripción ha sido confirmada E2E!' }
  47 |         })
  48 |       });
  49 |     });
  50 | 
  51 |     // 3. Navegar a la página pública
> 52 |     await page.goto('/public/event/evento-test');
     |                ^ Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5173/public/event/evento-test
  53 | 
  54 |     // 4. Verificar que cargue la info del evento
  55 |     await expect(page.locator('text=Concierto E2E')).toBeVisible();
  56 | 
  57 |     // 5. Rellenar formulario
  58 |     // Asumimos que RegistrationField usa inputs estándar
  59 |     await page.fill('input[name="full_name"]', 'Comprador E2E');
  60 | 
  61 |     // 6. Hacer submit
  62 |     await page.click('button:has-text("Completar registro")');
  63 | 
  64 |     // 7. Esperar y validar el mensaje de éxito
  65 |     await expect(page.locator('text=¡Inscripción Exitosa!')).toBeVisible();
  66 |     await expect(page.locator('text=¡Tu inscripción ha sido confirmada E2E!')).toBeVisible();
  67 |   });
  68 | });
  69 | 
```