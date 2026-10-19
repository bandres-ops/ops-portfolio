import { describe, expect, it } from 'vitest';
const { toPublicEventSettings, toAdminEventSettings, toPublicBranding } = require('../../src/dtos/eventSettingsDto');

const settingsWithSecrets = {
  capacity: 100,
  price: 2500,
  sender_name: 'Fixture Sender',
  email_sender: 'reply@example.test',
  custom_email_message: 'Fixture message',
  qr_secret: 'qr-secret-fixture',
  stripe: { secret_key: 'stripe-secret-fixture' },
  payment_methods: {
    mercado_pago: {
      enabled: true,
      public_key: 'public-fixture',
      access_token: 'secret-fixture',
      refresh_token: 'refresh-fixture',
      webhook_secret: 'webhook-fixture',
    },
    manual: {
      enabled: true,
      alias: 'fixture.alias',
      cbu: '0000000000000000000000',
      owner: 'Fixture Owner',
      instructions: 'Transferencia de prueba',
      private_key: 'manual-private-fixture',
    },
  },
  branding: { theme: { primary: '#00E887', webhook_secret: 'branding-secret-fixture' }, provider_credentials: { token: 'branding-token-fixture' } },
};

describe('event settings response DTOs', () => {
  it('publishes only the explicit public event and payment fields', () => {
    const dto = toPublicEventSettings(settingsWithSecrets);
    expect(dto).toEqual({
      branding: { theme: { primary: '#00E887' } },
      payment_methods: {
        mercado_pago: { enabled: true, public_key: 'public-fixture' },
        manual: {
          enabled: true,
          alias: 'fixture.alias',
          cbu: '0000000000000000000000',
          owner: 'Fixture Owner',
          instructions: 'Transferencia de prueba',
        },
      },
    });
    expect(JSON.stringify(dto)).not.toMatch(/secret-fixture|refresh-fixture|webhook-fixture|qr-secret-fixture|private-fixture|token-fixture/);
  });

  it('returns non-sensitive admin settings and only payment configuration status', () => {
    const dto = toAdminEventSettings(settingsWithSecrets, { canManagePayments: true });
    expect(dto).toMatchObject({
      capacity: 100,
      price: 2500,
      sender_name: 'Fixture Sender',
      email_sender: 'reply@example.test',
      custom_email_message: 'Fixture message',
    });
    expect(dto.payment_methods.mercado_pago).toEqual({
      enabled: true,
      public_key: 'public-fixture',
      access_token_configured: true,
    });
    expect(dto.payment_methods.manual.alias).toBe('fixture.alias');
    expect(JSON.stringify(dto)).not.toMatch(/secret-fixture|refresh-fixture|webhook-fixture|qr-secret-fixture|private-fixture|token-fixture/);
    expect(dto).not.toHaveProperty('stripe');
    expect(dto).not.toHaveProperty('provider_credentials');
    expect(dto).not.toHaveProperty('qr_secret');
    expect(dto.payment_methods.mercado_pago).not.toHaveProperty('access_token');
    expect(dto.payment_methods.mercado_pago).not.toHaveProperty('refresh_token');
    expect(dto.payment_methods.mercado_pago).not.toHaveProperty('webhook_secret');
  });

  it('keeps administrative fields but never exposes payment status or secrets to other roles', () => {
    const dto = toAdminEventSettings(settingsWithSecrets);
    expect(dto).toMatchObject({ price: 2500, sender_name: 'Fixture Sender', custom_email_message: 'Fixture message' });
    expect(dto).not.toHaveProperty('payment_methods');
    expect(JSON.stringify(dto)).not.toMatch(/secret-fixture|refresh-fixture|webhook-fixture|qr-secret-fixture|private-fixture|token-fixture/);
  });

  it('omits payment settings from roles that cannot administer payments', () => {
    expect(toAdminEventSettings(settingsWithSecrets, { canManagePayments: false })).not.toHaveProperty('payment_methods');
  });

  it('projects only configured safe official organization channel URLs to public branding', () => {
    expect(toPublicBranding({ social_links: {
      instagram: 'https://instagram.com/organization',
      website: 'https://organization.example',
      admin_portal: 'https://private.example',
      facebook: 'javascript:alert(1)',
    } })).toEqual({ social_links: {
      instagram: 'https://instagram.com/organization',
      website: 'https://organization.example/',
    } });
  });
});
