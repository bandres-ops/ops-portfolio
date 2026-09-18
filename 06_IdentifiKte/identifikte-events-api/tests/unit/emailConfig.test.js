import { describe, it, expect, vi, beforeEach } from 'vitest';

const env = require('../../src/config/env');
const db = require('../../src/config/database');
const EmailProviderFactory = require('../../src/services/email/providers/EmailProviderFactory');

// Import dynamically to ensure mocks are applied
let defaultMailer;
let emailTransport;
let providerSend;

describe('Email Configuration', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ id: 'msg_123' })
    });
    env.SMTP_FROM = undefined; // Force it to be undefined to trigger fallback
    vi.spyOn(db, 'query').mockResolvedValue({ rows: [] });
    providerSend = vi.fn().mockResolvedValue('msg_123');
    vi.spyOn(EmailProviderFactory, 'create').mockReturnValue({ send: providerSend });
    defaultMailer = require('../../src/services/email/defaultMailer');
    emailTransport = require('../../src/services/emailTransport');
  });

  it('no uses notificaciones@identifikte.app as default from email', () => {
    expect(env.SMTP_FROM || '').not.toContain('notificaciones@identifikte.app');
  });

  it('uses hola@identifikte.app as default from email in global mailer config', async () => {
    vi.spyOn(db, 'query').mockResolvedValueOnce({ rows: [] }); // global_email not in db
    env.RESEND_API_KEY = 'fake_key'; // to trigger resend default
    const config = await defaultMailer.getMailerConfig();
    expect(config.from_email).toContain('hola@identifikte.app');
    expect(config.from_email).not.toContain('notificaciones@identifikte.app');
  });

  it('prioritizes the deployment Resend key over a stored global email configuration', async () => {
    env.RESEND_API_KEY = 'active_render_resend_key';
    vi.spyOn(db, 'query').mockResolvedValueOnce({
      rows: [{
        value: {
          enabled: true,
          provider: 'smtp',
          from_email: 'old@example.com',
          credentials: { ciphertext: 'legacy-config' },
        },
      }],
    });

    const config = await defaultMailer.getMailerConfig();

    expect(config).toMatchObject({
      provider: 'resend',
    });
    expect(config.credentials.api_key).toBeTruthy();
    expect(db.query).not.toHaveBeenCalled();
  });

  it('forces replyTo to soporte@identifikte.app when using system default', async () => {
    vi.spyOn(db, 'query').mockResolvedValue({ rows: [] }); // getTenantEmailConfig returns null, getMailerConfig returns null from db
    env.RESEND_API_KEY = 'fake_key'; // mock resend available
    env.EMAIL_REPLY_TO = 'soporte@identifikte.app';

    await emailTransport.sendMail({
      to: 'test@example.com',
      subject: 'Test',
      text: 'Test',
    });

    expect(providerSend).toHaveBeenCalledWith(expect.objectContaining({
      to: 'test@example.com',
      replyTo: 'soporte@identifikte.app',
    }));
  });

  it('rejects header injection in reply-to', async () => {
    await expect(emailTransport.sendMail({
      to: 'test@example.com',
      replyTo: 'safe@example.com\r\nBcc:evil@example.com',
      subject: 'Safe',
      text: 'Safe',
    })).rejects.toMatchObject({ code: 'EMAIL_HEADER_INVALID' });
  });

  it('rejects malformed recipients before invoking a provider', async () => {
    await expect(emailTransport.sendMail({
      to: 'not-an-email',
      subject: 'Safe',
      text: 'Safe',
    })).rejects.toMatchObject({ code: 'EMAIL_RECIPIENT_INVALID' });

    expect(providerSend).not.toHaveBeenCalled();
  });

  it('does not allow a caller to override the sender address', async () => {
    vi.spyOn(db, 'query').mockResolvedValue({ rows: [] });
    env.RESEND_API_KEY = 'fake_key';
    await emailTransport.sendMail({
      to: 'test@example.com',
      fromEmail: 'attacker@external.example',
      subject: 'Safe',
      text: 'Safe',
    });

    expect(providerSend).toHaveBeenCalledWith(expect.not.objectContaining({ fromEmail: 'attacker@external.example' }));
  });
});
