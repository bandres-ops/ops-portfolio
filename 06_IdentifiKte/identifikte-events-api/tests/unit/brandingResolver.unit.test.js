import { describe, expect, it } from 'vitest';

const { resolveEffectiveBranding } = require('../../src/services/brandingResolver');

describe('effective branding resolver', () => {
  it('uses event assets before organization and default assets last', () => {
    expect(resolveEffectiveBranding({ event: { name: 'Evento', settings: { logo_url: '/event.png' } }, organization: { name: 'Org', branding: { logo_url: '/org.png' } } }).logo).toBe('/event.png');
    expect(resolveEffectiveBranding({ event: { name: 'Evento' }, organization: { name: 'Org', branding: { logo_url: '/org.png' } } }).logo).toBe('/org.png');
    expect(resolveEffectiveBranding({ event: { name: 'Evento' }, organization: { name: 'Org' } }).source).toBe('IDENTIFIKTE');
  });

  it('prefers the canonical event settings logo over legacy nested branding', () => {
    expect(resolveEffectiveBranding({
      event: { settings: { logo_url: '/current-event.png', branding: { logo_url: '/legacy-event.png' } } },
      organization: { branding: { logo_url: '/organization.png' } },
    }).logo).toBe('/current-event.png');
  });

  it('merges inputs before deriving one safe theme and respects white label capability', () => {
    const enterprise = resolveEffectiveBranding({ event: { settings: { branding: { theme: { primary: '#FFFFFF', background: '#FFFFFF' } } } }, organization: { branding: { theme: { secondary: '#000000' } } }, capabilities: { whiteLabel: true } });
    expect(enterprise.theme.brand.primary).toBe('#FFFFFF');
    expect(enterprise.theme.brand.secondary).toBe('#000000');
    expect(enterprise.source).toBe('EVENT');
    const basic = resolveEffectiveBranding({ event: { settings: { branding: { theme: { primary: '#FFFFFF', background: '#FFFFFF' } } } }, organization: {}, capabilities: { whiteLabel: false } });
    expect(basic.theme.brand.primary).toBe('#FFFFFF');
    expect(basic.theme.surfaces.background).not.toBe('#FFFFFF');
  });

  it('ignores invalid legacy color values and falls back without breaking public branding', () => {
    const branding = resolveEffectiveBranding({
      event: { name: 'Evento seguro', settings: { branding: { theme: { primary: 'javascript:alert(1)', background: '#fff' } } } },
      organization: { name: 'Organización', branding: { theme: { secondary: '#123456' } } },
      capabilities: { whiteLabel: true },
    });

    expect(branding.theme.brand.primary).toBe('#00E887');
    expect(branding.theme.surfaces.background).toBe('#FFFFFF');
    expect(branding.favicon).toBe('/favicon.svg');
  });
});
