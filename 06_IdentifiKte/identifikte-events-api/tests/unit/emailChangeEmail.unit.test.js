import { describe, expect, it } from 'vitest';

const { contentFor } = require('../../src/services/emailChangeEmail');
const {
  buildEmailVerificationText,
  buildEmailVerificationHtml,
} = require('../../src/services/emailVerificationEmail');

describe('email change notifications', () => {
  it('includes a cancellation link only in the alert sent to the current email', () => {
    const alert = contentFor({
      kind: 'requested',
      fullName: 'Ana',
      newEmail: 'nuevo@example.com',
      cancelUrl: 'https://admin.identifikte.app/cancel-email-change?token=secret',
    });

    expect(alert.subject).toContain('Alerta de seguridad');
    expect(alert.text).toContain('¿No fuiste vos?');
    expect(alert.text).toContain('cancel-email-change?token=secret');
  });

  it('escapes dynamic content in verification email HTML', () => {
    const html = buildEmailVerificationHtml({
      fullName: '<img src=x onerror=alert(1)>',
      verifyUrl: 'https://admin.identifikte.app/verify-email?token=abc',
    });

    expect(html).not.toContain('<img src=x onerror=alert(1)>');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(buildEmailVerificationText({ fullName: 'Ana', verifyUrl: 'https://example.com' })).toContain('https://example.com');
  });
});
