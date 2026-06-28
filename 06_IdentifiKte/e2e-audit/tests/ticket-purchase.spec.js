const { test, expect } = require('@playwright/test');

test.describe('Ticket Purchase E2E', () => {
  test('debe permitir a un usuario público completar el registro', async ({ page }) => {
    // 1. Mock de la data pública del evento y su esquema
    const mockEvent = {
      event: {
        slug: 'evento-test',
        name: 'Concierto E2E',
        description: 'Evento de prueba para compra de tickets',
        startDate: new Date().toISOString(),
        capacity: 100,
        registrationFormSchema: {
          version: 2,
          title: 'Registro de Asistentes',
          sections: [
            {
              id: 'sec-1',
              fields: [
                { id: 'f1', type: 'text', key: 'full_name', label: 'Nombre Completo', required: true }
              ],
              navigation: { default: 'submit' }
            }
          ]
        }
      }
    };

    await page.route('**/api/public/events/evento-test', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: { data: mockEvent } })
      });
    });

    // 2. Mock del endpoint de POST registration
    await page.route('**/api/public/events/evento-test/registrations', async route => {
      const postData = JSON.parse(route.request().postData());
      expect(postData.full_name).toBe('Comprador E2E');
      
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          data: { message: '¡Tu inscripción ha sido confirmada E2E!' }
        })
      });
    });

    // 3. Navegar a la página pública
    await page.goto('/public/event/evento-test');

    // 4. Verificar que cargue la info del evento
    await expect(page.locator('text=Concierto E2E')).toBeVisible();

    // 5. Rellenar formulario
    // Asumimos que RegistrationField usa inputs estándar
    await page.fill('input[name="full_name"]', 'Comprador E2E');

    // 6. Hacer submit
    await page.click('button:has-text("Completar registro")');

    // 7. Esperar y validar el mensaje de éxito
    await expect(page.locator('text=¡Inscripción Exitosa!')).toBeVisible();
    await expect(page.locator('text=¡Tu inscripción ha sido confirmada E2E!')).toBeVisible();
  });
});
