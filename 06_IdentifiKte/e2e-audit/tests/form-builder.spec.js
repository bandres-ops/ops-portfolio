const { test, expect } = require('@playwright/test');

test.describe('Form Builder E2E', () => {
  test('debe permitir añadir un campo nuevo y guardar el esquema', async ({ page }) => {
    // 1. Interceptar peticiones para mockear la data sin depender del backend real
    const mockSchema = {
      slug: 'evento-test-e2e',
      registrationFormSchema: {
        version: 2,
        title: 'Formulario E2E',
        sections: [
          {
            id: 'sec-1',
            title: 'Sección 1',
            fields: []
          }
        ]
      }
    };

    await page.route('**/api/events/test-event-id/form-schema', async route => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: mockSchema })
        });
      } else if (route.request().method() === 'PUT') {
        // Validar que se guarde correctamente
        const postData = JSON.parse(route.request().postData());
        expect(postData.registrationFormSchema.sections[0].fields.length).toBeGreaterThan(0);
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true })
        });
      }
    });

    // 2. Navegar al Form Builder en el proyecto Admin
    await page.goto('/events/test-event-id/form');

    // 3. Esperar que cargue
    await expect(page.locator('text=Configurar Formulario')).toBeVisible();

    // 4. Hacer clic en "Añadir campo o texto"
    await page.click('button:has-text("Añadir campo o texto")');

    // 5. Interactuar con el modal de edición de campo
    await expect(page.locator('text=Configuración del Campo')).toBeVisible();
    
    // Cambiar la etiqueta del campo
    await page.fill('input[placeholder="Ej: Nombre completo, DNI, Talle..."]', 'Campo E2E Text');
    
    // Guardar el campo
    await page.click('button:has-text("Guardar Campo")');

    // 6. Verificar que el campo se refleje en la vista previa
    await expect(page.locator('text=Campo E2E Text')).toBeVisible();

    // 7. Guardar/Publicar el esquema
    await page.click('button:has-text("Publicar")');

    // 8. Verificar que aparezca el toast de éxito
    await expect(page.locator('text=Formulario guardado')).toBeVisible();
  });
});
