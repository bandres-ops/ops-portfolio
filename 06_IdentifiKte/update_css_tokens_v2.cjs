const fs = require('fs');
const path = require('path');

const cssVarsAdmin = `  /* ── Brand ── */
  --color-brand-primary: #22b982;
  --color-brand-hover: #1b9a6d;
  --color-brand-active: #157a57;
  --color-brand-soft: #ddf5ea;

  /* ── Surfaces ── */
  --color-background: #121416;
  --color-sidebar: #0b0d0e;
  --color-header-background: #121416;
  --color-header-subtle: #151d19;
  --color-surface: #1a1e1f;
  --color-surface-hover: #222729;
  --color-surface-elevated: #282e30;
  --color-input-background: #24292b;

  /* ── Text ── */
  --color-text-primary: #f5f7f6;
  --color-text-secondary: #a7afac;
  --color-text-muted: #747d79;
  --color-text-on-brand: #07110d;

  /* ── Borders ── */
  --color-border: #30383a;
  --color-border-subtle: #252b2d;`;

// Admin CSS Replacement
const adminCssPath = path.join(__dirname, 'identifikte-admin', 'src', 'index.css');
let adminCss = fs.readFileSync(adminCssPath, 'utf8');
adminCss = adminCss.replace(/\/\* ── Brand ── \*\/[\s\S]*?\/\* ── Borders ── \*\/[\s\S]*?--color-border-subtle:[^;]+;/m, cssVarsAdmin);
fs.writeFileSync(adminCssPath, adminCss, 'utf8');
console.log('Updated admin CSS');

const cssVarsWeb = `  /* ── Brand ── */
  --color-brand-primary: #22B982;
  --color-brand-hover: #1B9A6D;
  --color-brand-active: #157A57;
  --color-brand-soft: #DDF5EA;

  /* ── Surfaces ── */
  --color-background: #121416;
  --color-sidebar: #0B0D0E;
  --color-header-background: #121416;
  --color-header-subtle: #151D19;
  --color-surface: #1A1E1F;
  --color-surface-hover: #222729;
  --color-surface-elevated: #282E30;
  --color-input-background: #24292B;

  /* ── Borders ── */
  --color-border: #30383A;
  --color-border-subtle: #252B2D;

  /* ── Text ── */
  --color-text-primary: #F5F7F6;
  --color-text-secondary: #A7AFAC;
  --color-text-muted: #747D79;
  --color-text-onBrand: #07110D;`;

const webCssPath = path.join(__dirname, 'identifikte-attendee-web', 'src', 'index.css');
let webCss = fs.readFileSync(webCssPath, 'utf8');
webCss = webCss.replace(/\/\* ── Brand ── \*\/[\s\S]*?\/\* ── Text ── \*\/[\s\S]*?--color-text-onBrand:[^;]+;/m, cssVarsWeb);
fs.writeFileSync(webCssPath, webCss, 'utf8');
console.log('Updated web CSS');

const nativeThemePath = path.join(__dirname, 'identifikte-attendee', 'utils', 'theme.js');
let nativeTheme = fs.readFileSync(nativeThemePath, 'utf8');
nativeTheme = nativeTheme.replace(/colors: \{[\s\S]*?semantic:/, `colors: {
    brand: {
      primary: '#22B982',
      hover: '#1B9A6D',
      active: '#157A57',
      soft: '#DDF5EA',
    },
    background: {
      primary: '#121416',
      secondary: '#121416',
    },
    sidebar: '#0B0D0E',
    header: {
      background: '#121416',
      subtle: '#151D19',
    },
    surface: {
      primary: '#1A1E1F',
      hover: '#222729',
      elevated: '#282E30',
    },
    border: {
      primary: '#30383A',
      subtle: '#252B2D',
    },
    text: {
      primary: '#F5F7F6',
      secondary: '#A7AFAC',
      muted: '#747D79',
      onBrand: '#07110D',
    },
    semantic:`);
fs.writeFileSync(nativeThemePath, nativeTheme, 'utf8');
console.log('Updated native theme');
