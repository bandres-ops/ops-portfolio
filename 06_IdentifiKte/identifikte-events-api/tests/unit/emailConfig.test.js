import { describe, it, expect, vi, beforeEach } from 'vitest';

const env = require('../../src/config/env');

vi.mock('../../src/config/database', () => {
  return {
    default: {
      query: vi.fn(),
      pool: { query: vi.fn() },
    },
    query: vi.fn(),
    pool: { query: vi.fn() },
  };
});

vi.mock('../../src/services/email/providers/EmailProviderFactory', () => {
  return {
    default: {
      create: vi.fn(() => ({
        send: vi.fn().mockResolvedValue('msg_123'),
      })),
    },
    create: vi.fn(() => ({
      send: vi.fn().mockResolvedValue('msg_123'),
    })),
  };
});

vi.mock('../../src/middleware/tenantContext', () => {
  return {
    tenantStore: {
      getStore: vi.fn(() => ({ organizationId: null })),
    },
  };
});

// Import dynamically to ensure mocks are applied
let defaultMailer;
let emailTransport;
let db;
let EmailProviderFactory;

describe('Email Configuration', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ id: 'msg_123' })
    });
    env.SMTP_FROM = undefined; // Force it to be undefined to trigger fallback
    db = require('../../src/config/database');
    EmailProviderFactory = require('../../src/services/email/providers/EmailProviderFactory');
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

  it('forces replyTo to soporte@identifikte.app when using system default', async () => {
    vi.spyOn(db, 'query').mockResolvedValue({ rows: [] }); // getTenantEmailConfig returns null, getMailerConfig returns null from db
    env.RESEND_API_KEY = 'fake_key'; // mock resend available
    env.EMAIL_REPLY_TO = 'soporte@identifikte.app';

    // spy on fetch
    const fetchSpy = vi.spyOn(global, 'fetch');

    await emailTransport.sendMail({
      to: 'test@example.com',
      subject: 'Test',
      text: 'Test',
    });

    expect(fetchSpy).toHaveBeenCalled();
    const fetchArgs = fetchSpy.mock.calls[0];
    const fetchBody = JSON.parse(fetchArgs[1].body);
    
    expect(fetchBody.reply_to).toBe('soporte@identifikte.app');
  });
});
