const fs = require('fs');
const path = require('path');

const cssVarsAdmin = `  /* ── Brand ── */
  --color-brand-primary: #12c981;
  --color-brand-hover: #0e9f68;
  --color-brand-active: #0b8457;
  --color-brand-dark: #102a23;

  /* ── Surfaces ── */
  --color-background: #111714;
  --color-sidebar: #0b0f0d;
  --color-header-background: #111714;
  --color-header-subtle: #151d19;
  --color-surface: #1b211e;
  --color-surface-hover: #232b27;
  --color-surface-elevated: #28302c;
  --color-input-background: #252b28;

  /* ── Text ── */
  --color-text-primary: #ffffff;
  --color-text-secondary: #aab5af;
  --color-text-muted: #748079;
  --color-text-on-brand: #07110d;

  /* ── Borders ── */
  --color-border: #34403a;
  --color-border-subtle: #28312d;`;

// Admin CSS Replacement
const adminCssPath = path.join(__dirname, 'identifikte-admin', 'src', 'index.css');
let adminCss = fs.readFileSync(adminCssPath, 'utf8');
// Naive replace of the theme block contents
adminCss = adminCss.replace(/\/\* ── Brand ── \*\/[\s\S]*?\/\* ── Borders ── \*\/[\s\S]*?--color-border-subtle:[^;]+;/m, cssVarsAdmin);
fs.writeFileSync(adminCssPath, adminCss, 'utf8');
console.log('Updated admin CSS');

const cssVarsWeb = `  /* ── Brand ── */
  --color-brand-primary: #12C981;
  --color-brand-hover: #0E9F68;
  --color-brand-active: #0B8457;
  --color-brand-dark: #102A23;

  /* ── Surfaces ── */
  --color-background: #111714;
  --color-sidebar: #0B0F0D;
  --color-header-background: #111714;
  --color-header-subtle: #151D19;
  --color-surface: #1B211E;
  --color-surface-hover: #232B27;
  --color-surface-elevated: #28302C;
  --color-input-background: #252B28;

  /* ── Borders ── */
  --color-border: #34403A;
  --color-border-subtle: #28312D;

  /* ── Text ── */
  --color-text-primary: #FFFFFF;
  --color-text-secondary: #AAB5AF;
  --color-text-muted: #748079;
  --color-text-onBrand: #111714;`;

const webCssPath = path.join(__dirname, 'identifikte-attendee-web', 'src', 'index.css');
let webCss = fs.readFileSync(webCssPath, 'utf8');
webCss = webCss.replace(/\/\* ── Brand ── \*\/[\s\S]*?\/\* ── Text ── \*\/[\s\S]*?--color-text-onBrand:[^;]+;/m, cssVarsWeb);
fs.writeFileSync(webCssPath, webCss, 'utf8');
console.log('Updated web CSS');

const webTokensPath = path.join(__dirname, 'identifikte-attendee-web', 'src', 'tokens', 'colors.ts');
let webTokens = fs.readFileSync(webTokensPath, 'utf8');
webTokens = webTokens.replace(/brand: \{[\s\S]*?\},[\s\S]*?background: \{[\s\S]*?\},/, `brand: {
    primary: "var(--color-brand-primary)",
    hover: "var(--color-brand-hover)",
    active: "var(--color-brand-active)",
    dark: "var(--color-brand-dark)",
  },
  background: {
    primary: "var(--color-background)",
    secondary: "var(--color-background)",
  },
  sidebar: "var(--color-sidebar)",
  header: {
    background: "var(--color-header-background)",
    subtle: "var(--color-header-subtle)",
  },`);
fs.writeFileSync(webTokensPath, webTokens, 'utf8');
console.log('Updated web tokens');

const nativeThemePath = path.join(__dirname, 'identifikte-attendee', 'utils', 'theme.js');
let nativeTheme = fs.readFileSync(nativeThemePath, 'utf8');
nativeTheme = nativeTheme.replace(/colors: \{[\s\S]*?semantic:/, `colors: {
    brand: {
      primary: '#12C981',
      hover: '#0E9F68',
      active: '#0B8457',
      dark: '#102A23',
    },
    background: {
      primary: '#111714',
      secondary: '#111714',
    },
    sidebar: '#0B0F0D',
    header: {
      background: '#111714',
      subtle: '#151D19',
    },
    surface: {
      primary: '#1B211E',
      hover: '#232B27',
      elevated: '#28302C',
    },
    border: {
      primary: '#34403A',
      subtle: '#28312D',
    },
    text: {
      primary: '#FFFFFF',
      secondary: '#AAB5AF',
      muted: '#748079',
      onBrand: '#111714',
    },
    semantic:`);
fs.writeFileSync(nativeThemePath, nativeTheme, 'utf8');
console.log('Updated native theme');
