import { describe, expect, it } from 'vitest';

const { contrast, normalizeHex, resolveBrandTheme, validateBrandThemeInput } = require('../../src/utils/brandTheme');

describe('brand theme resolver', () => {
  it('normalizes short and lowercase hex values', () => {
    expect(normalizeHex('#abc')).toBe('#AABBCC');
    expect(normalizeHex('#00e887')).toBe('#00E887');
  });

  it('chooses readable foregrounds for light and dark brand colors', () => {
    const light = resolveBrandTheme({ primary: '#FFFFFF' });
    const dark = resolveBrandTheme({ primary: '#000000' });
    expect(contrast(light.interactive.primaryText, light.brand.primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(dark.interactive.primaryText, dark.brand.primary)).toBeGreaterThanOrEqual(4.5);
  });

  it('rejects CSS injection and unsupported keys', () => {
    expect(() => validateBrandThemeInput({ primary: 'red; background:url(x)' })).toThrow();
    expect(() => validateBrandThemeInput({ custom: '#fff' })).toThrow();
  });

  it('returns deterministic semantic tokens and readable text', () => {
    const input = { primary: '#F5C400', secondary: '#1E293B', accent: '#2563EB' };
    expect(resolveBrandTheme(input)).toEqual(resolveBrandTheme(input));
    const theme = resolveBrandTheme({ ...input, background: '#FFFFFF', text: '#FDFDFD' });
    expect(contrast(theme.foreground.text, theme.surfaces.background)).toBeGreaterThanOrEqual(4.5);
    expect(theme.semantic.danger).toBe('#DC2626');
  });
});
