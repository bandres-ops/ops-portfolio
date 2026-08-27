const HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const FOREGROUNDS = ['#FFFFFF', '#111111'];
const DEFAULT_INPUT = Object.freeze({ primary: '#00E887', secondary: '#00BEFF', accent: '#7C3AED', background: '#0F1112', surface: '#171B1D', text: '#F4F6F5' });
const SYSTEM = Object.freeze({ success: '#16A34A', warning: '#D97706', danger: '#DC2626', info: '#2563EB' });

const normalizeHex = (value, field = 'color') => {
  if (value === null || value === undefined || value === '') return null;
  const normalized = String(value).trim().toUpperCase();
  if (!HEX_RE.test(normalized)) { const error = new Error(`${field} must be a valid hex color.`); error.code = 'BRANDING_COLOR_INVALID'; throw error; }
  return normalized.length === 4 ? `#${normalized.slice(1).split('').map((char) => char + char).join('')}` : normalized;
};

const channel = (hex, offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255;
const linear = (value) => value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
const luminance = (hex) => 0.2126 * linear(channel(hex, 1)) + 0.7152 * linear(channel(hex, 3)) + 0.0722 * linear(channel(hex, 5));
const contrast = (a, b) => { const light = Math.max(luminance(a), luminance(b)); const dark = Math.min(luminance(a), luminance(b)); return (light + 0.05) / (dark + 0.05); };
const bestForeground = (background) => FOREGROUNDS.slice().sort((a, b) => contrast(b, background) - contrast(a, background))[0];
const mix = (a, b, amount) => { const result = [1, 3, 5].map((offset) => Math.round(parseInt(a.slice(offset, offset + 2), 16) * (1 - amount) + parseInt(b.slice(offset, offset + 2), 16) * amount).toString(16).padStart(2, '0')); return `#${result.join('')}`.toUpperCase(); };
const safeText = (requested, surface, fallback) => requested && contrast(requested, surface) >= 4.5 ? requested : fallback;

const resolveBrandTheme = (input = {}) => {
  const legacy = input?.brand_color || input?.primary_color || input?.secondary_color ? { primary: input.brand_color || input.primary_color, secondary: input.secondary_color } : {};
  const source = { ...DEFAULT_INPUT, ...legacy, ...(input || {}) };
  const brand = { primary: normalizeHex(source.primary, 'primary'), secondary: normalizeHex(source.secondary, 'secondary'), accent: normalizeHex(source.accent, 'accent') };
  const background = normalizeHex(source.background, 'background') || DEFAULT_INPUT.background;
  let surface = normalizeHex(source.surface, 'surface') || mix(background, bestForeground(background), 0.08);
  if (contrast(surface, background) < 1.15) surface = mix(background, bestForeground(background), 0.14);
  const textFallback = bestForeground(background);
  const text = safeText(normalizeHex(source.text, 'text'), background, textFallback);
  const muted = safeText(mix(text, background, 0.42), background, textFallback);
  const primaryText = bestForeground(brand.primary);
  const secondaryText = bestForeground(brand.secondary);
  const accentText = bestForeground(brand.accent);
  return {
    brand,
    surfaces: { background, surface, elevated: mix(surface, textFallback, 0.08) },
    foreground: { text, muted, subtle: safeText(mix(text, background, 0.62), background, muted) },
    interactive: { primary: brand.primary, primaryHover: mix(brand.primary, primaryText, 0.12), primaryActive: mix(brand.primary, primaryText, 0.22), primaryText, secondary: brand.secondary, secondaryHover: mix(brand.secondary, secondaryText, 0.12), accent: brand.accent, accentText, focus: contrast(brand.accent, surface) >= 3 ? brand.accent : primaryText },
    borders: { default: mix(background, textFallback, 0.2), strong: mix(background, textFallback, 0.36) },
    semantic: SYSTEM,
  };
};

const validateBrandThemeInput = (input = {}) => {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Brand theme must be an object.');
  const allowed = new Set(['primary', 'secondary', 'accent', 'background', 'surface', 'text']);
  const unknown = Object.keys(input).filter((key) => !allowed.has(key));
  if (unknown.length) { const error = new Error('Brand theme contains unsupported fields.'); error.code = 'BRANDING_THEME_INVALID'; throw error; }
  return Object.fromEntries(Object.entries(input).map(([key, value]) => [key, normalizeHex(value, key)]));
};

module.exports = { DEFAULT_INPUT, SYSTEM, contrast, normalizeHex, validateBrandThemeInput, resolveBrandTheme };
