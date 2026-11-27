const { expect } = require('@playwright/test');

// These are newly created, disposable test accounts with no prior consent.
const acceptTestTerms = async (page) => {
  const heading = page.getByRole('heading', { name: 'Actualización de Políticas', exact: true });
  await expect(heading).toBeVisible();
  await page.getByText('Acepto los Términos y Condiciones', { exact: true }).click();
  await page.getByText('Acepto la Política de Privacidad', { exact: true }).click();
  await page.getByRole('button', { name: 'Aceptar y Continuar', exact: true }).click();
  await expect(heading).toBeHidden();
};

module.exports = { acceptTestTerms };
