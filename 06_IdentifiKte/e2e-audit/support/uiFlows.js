const { expect } = require('@playwright/test');

// These are newly created, disposable test accounts with no prior consent.
const acceptTestTerms = async (page, { dismissWelcome = false } = {}) => {
  const heading = page.getByRole('heading', { name: 'Actualización de Políticas', exact: true });
  await expect(heading).toBeVisible();
  await page.getByText('Acepto los Términos y Condiciones', { exact: true }).click();
  await page.getByText('Acepto la Política de Privacidad', { exact: true }).click();
  await page.getByRole('button', { name: 'Aceptar y Continuar', exact: true }).click();
  await expect(heading).toBeHidden();
  if (dismissWelcome) {
    const welcome = page.getByRole('heading', { name: '¡Bienvenido a Identifikte!', exact: true });
    await expect(welcome).toBeVisible();
    const saved = page.waitForResponse(response => response.url().endsWith('/api/auth/onboarding')
      && response.request().method() === 'PATCH');
    await page.getByRole('button', { name: 'No volver a mostrar', exact: true }).click();
    expect((await saved).ok()).toBeTruthy();
    await expect(welcome).toBeHidden();
  }
};

module.exports = { acceptTestTerms };
