const { test, expect } = require('@playwright/test');

// Note: To run this test properly, the backend and frontend must be running.
// This test simulates actions that create audit logs, then navigates to the audit page to verify.

test.describe('Audit Logs E2E - Diffs and Rendering', () => {

  // We mock the API responses for the audit logs to test the frontend rendering perfectly
  // without needing to actually mutate the database and risk side effects in testing.

  test.beforeEach(async ({ page }) => {
    // Navigate to the audit page (assuming a mock or authenticated state)
    // Here we will use page.route to mock the API response for the audit logs
  });

  const mockLogs = (page, logs) => {
    return page.route('**/api/superadmin/audit*', async route => {
      const json = {
        success: true,
        data: {
          logs: logs,
          pagination: { total: logs.length, page: 1, limit: 50, pages: 1 }
        }
      };
      await route.fulfill({ json });
    });
  };

  const baseLog = {
    id: 'log-1',
    timestamp: new Date().toISOString(),
    user_name: 'Test Admin',
    user_email: 'admin@test.com',
    role: 'owner',
    entity_id: 'evt-1',
    ip: '127.0.0.1',
    user_agent: 'Playwright Test'
  };

  test('1. Editar nombre de evento genera diff correcto', async ({ page }) => {
    await mockLogs(page, [{
      ...baseLog,
      action: 'edit_event',
      entity: 'event',
      details: {
        changed_fields: [
          { field: 'name', label: 'Nombre', before: 'Evento anterior', after: 'Evento actualizado' }
        ]
      }
    }]);

    await page.goto('http://localhost:5173/superadmin/audit'); // Adjust port as needed
    
    // Click the first row to open the drawer
    await page.locator('tbody tr').first().click();

    // Verify the drawer is open
    await expect(page.locator('h2:has-text("Editar evento")')).toBeVisible();

    // Verify the diff is rendered
    await expect(page.locator('text=Nombre').first()).toBeVisible();
    await expect(page.locator('text=Evento anterior')).toBeVisible();
    await expect(page.locator('text=Evento actualizado')).toBeVisible();

    // Verify "vacío -> vacío" does not exist
    await expect(page.locator('text=vacío')).toHaveCount(0);
  });

  test('2. Editar varios campos a la vez', async ({ page }) => {
    await mockLogs(page, [{
      ...baseLog,
      action: 'edit_event',
      entity: 'event',
      details: {
        changed_fields: [
          { field: 'start_date', label: 'Fecha de inicio', before: '2026-08-10', after: '2026-08-15' },
          { field: 'location', label: 'Ubicación', before: 'Salón viejo', after: 'Salón principal' },
          { field: 'settings', label: 'Configuración', before: 'Sin valor', after: '{"capacity": 100}' }
        ]
      }
    }]);

    await page.goto('http://localhost:5173/superadmin/audit');
    await page.locator('tbody tr').first().click();

    await expect(page.locator('text=Fecha de inicio')).toBeVisible();
    await expect(page.locator('text=2026-08-15')).toBeVisible();
    
    await expect(page.locator('text=Ubicación')).toBeVisible();
    await expect(page.locator('text=Salón principal')).toBeVisible();

    await expect(page.locator('text=vacío')).toHaveCount(0);
  });

  test('3. Editar sin cambios muestra fallback (No vacio -> vacio)', async ({ page }) => {
    await mockLogs(page, [{
      ...baseLog,
      action: 'edit_event',
      entity: 'event',
      details: {
        changed_fields: [] // Empty changes
      }
    }]);

    await page.goto('http://localhost:5173/superadmin/audit');
    await page.locator('tbody tr').first().click();

    await expect(page.locator('text=No se registraron cambios detallados para esta acción.')).toBeVisible();
    await expect(page.locator('text=vacío')).toHaveCount(0);
  });

  test('4. Crear evento no muestra falsos diffs', async ({ page }) => {
    await mockLogs(page, [{
      ...baseLog,
      action: 'create_event',
      entity: 'event',
      details: { name: 'Nuevo Evento Creado' } // No changed_fields
    }]);

    await page.goto('http://localhost:5173/superadmin/audit');
    await page.locator('tbody tr').first().click();

    await expect(page.locator('h2:has-text("Crear evento")')).toBeVisible();
    await expect(page.locator('text=No se registraron cambios detallados para esta acción.')).toBeVisible();
    await expect(page.locator('text=vacío')).toHaveCount(0);
  });

  test('5. Eliminar evento no muestra falsos diffs', async ({ page }) => {
    await mockLogs(page, [{
      ...baseLog,
      action: 'archive_event',
      entity: 'event',
      details: { status: 'archived' }
    }]);

    await page.goto('http://localhost:5173/superadmin/audit');
    await page.locator('tbody tr').first().click();

    await expect(page.locator('h2:has-text("Archivar evento")')).toBeVisible();
    await expect(page.locator('text=No se registraron cambios detallados para esta acción.')).toBeVisible();
    await expect(page.locator('text=vacío')).toHaveCount(0);
  });

  test('6. Actualizar onboarding muestra pasos completados', async ({ page }) => {
    await mockLogs(page, [{
      ...baseLog,
      action: 'update_onboarding',
      entity: 'auth',
      details: {
        changed_fields: [
          { field: 'onboarding_current_step', label: 'Paso Actual', before: '1', after: '2' },
          { field: 'onboarding_completed_steps', label: 'Pasos Completados', before: '["1"]', after: '["1","2"]' }
        ]
      }
    }]);

    await page.goto('http://localhost:5173/superadmin/audit');
    await page.locator('tbody tr').first().click();

    await expect(page.locator('h2:has-text("Actualizar Onboarding")')).toBeVisible();
    await expect(page.locator('text=Paso Actual')).toBeVisible();
    await expect(page.locator('text=Pasos Completados')).toBeVisible();
    await expect(page.locator('text=vacío')).toHaveCount(0);
  });

  test('7. Auditoría sin datos históricos o string antiguo maneja fallback correctamente', async ({ page }) => {
    // This simulates logs created before this patch where changed_fields was just ['name', 'status']
    await mockLogs(page, [{
      ...baseLog,
      action: 'edit_event',
      entity: 'event',
      details: {
        changed_fields: ['name', 'status'] // Old format
      }
    }]);

    await page.goto('http://localhost:5173/superadmin/audit');
    await page.locator('tbody tr').first().click();

    // Because typeof changedFields[0] is 'string', it should trigger the fallback
    await expect(page.locator('text=No se registraron cambios detallados para esta acción.')).toBeVisible();
    await expect(page.locator('text=vacío')).toHaveCount(0);
  });

});
