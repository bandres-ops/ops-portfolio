import { describe, expect, it } from 'vitest';
const { applyEmailTheme, wrapEmailHtml } = require('../../src/services/email/emailLayout');

describe('white-label email shell', () => {
  it('applies resolved theme tokens and brand asset without raw customer CSS', () => {
    const html = wrapEmailHtml({
      title: 'Confirmación',
      content: '<a class="btn" style="background-color:#22B982;color:#07110D">Continuar</a>',
      emailBrand: {
        logoUrl: 'https://events.example.com/logo.png',
        logoAlt: 'Evento Norte',
        theme: {
          interactive: { primary: '#123456', primaryText: '#FFFFFF' },
          surfaces: { background: '#101010', surface: '#202020' },
          foreground: { text: '#EEEEEE', muted: '#BBBBBB' },
          borders: { default: '#444444' },
        },
        showPlatformAttribution: true,
      },
    });

    expect(html).toContain('https://events.example.com/logo.png');
    expect(html).toContain('width:80px;height:80px;object-fit:cover;border-radius:50%');
    expect(html).toContain('width="88" height="88"');
    expect(html).not.toContain('width="180"');
    expect(html).toContain('background-color:#123456');
    expect(html).toContain('Powered by IdentifiKTe');
    expect(html).toContain('<style>');
  });

  it('supports a hidden public attribution footer without removing platform identity from the email provider', () => {
    const html = wrapEmailHtml({ content: 'contenido', emailBrand: { showPlatformAttribution: false } });

    expect(html).not.toContain('Powered by IdentifiKTe ·');
    expect(html).toContain('href="https://identifikte.app"');
  });

  it('keeps theme application limited to known safe palette tokens', () => {
    expect(applyEmailTheme('<p style="color:#22B982">OK</p>', { interactive: { primary: '#ABCDEF' } }))
      .toContain('#ABCDEF');
  });
});
