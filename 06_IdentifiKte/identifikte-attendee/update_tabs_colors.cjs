const fs = require('fs');
const path = require('path');

const directoryPath = path.join(__dirname, 'app', '(tabs)');

const replacements = {
  // Common light theme hexes to Dark Theme semantic tokens
  "'#F8FAFC'": 'theme.colors.background.primary', // bg-slate-50
  "'#0F172A'": 'theme.colors.text.primary',       // text-slate-900 -> white
  "'#64748B'": 'theme.colors.text.muted',         // text-slate-500
  "'#FFFFFF'": 'theme.colors.text.primary',
  "'#000000'": 'theme.colors.text.onBrand',
  "'#000'": 'theme.colors.text.onBrand',
  "'#E2E8F0'": 'theme.colors.border.subtle',      // border-slate-200
  "'#F1F5F9'": 'theme.colors.surface.elevated',   // bg-slate-100
  "'#DCFCE7'": 'theme.colors.brand.soft',         // bg-green-100
  "'#166534'": 'theme.colors.brand.active',       // text-green-800
  "'#22c55e'": 'theme.colors.brand.primary',      // green-500
  "'#334155'": 'theme.colors.text.secondary',     // text-slate-700
  "'#475569'": 'theme.colors.text.muted',         // text-slate-600
  "'#CBD5E1'": 'theme.colors.border.primary',     // border-slate-300
  "'#94A3B8'": 'theme.colors.text.muted',
  // backgroundColor specific to pure white panels -> surface
  "backgroundColor: '#FFFFFF'": "backgroundColor: theme.colors.surface.primary",
  "backgroundColor: '#000000'": "backgroundColor: theme.colors.brand.primary",
  "color=\"#0F172A\"": "color={theme.colors.text.primary}",
  "color=\"#CBD5E1\"": "color={theme.colors.border.primary}",
  "color=\"#22c55e\"": "color={theme.colors.brand.primary}",
  "color=\"#FFFFFF\"": "color={theme.colors.text.primary}",
  "color=\"#000000\"": "color={theme.colors.text.onBrand}",
  "color=\"#64748B\"": "color={theme.colors.text.muted}",
};

function walkDir(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const filePath = path.join(dir, file);
    if (filePath.endsWith('.js') && file !== '_layout.js') {
      let content = fs.readFileSync(filePath, 'utf8');
      let original = content;
      
      // Inject import if not present
      if (!content.includes("import { theme } from '../../utils/theme';")) {
        content = content.replace("import React", "import { theme } from '../../utils/theme';\nimport React");
      }
      
      for (const [key, value] of Object.entries(replacements)) {
        // use basic string replacement (split/join) to avoid regex escaping hell for quotes
        content = content.split(key).join(value);
      }
      
      // Fix background white
      content = content.split("backgroundColor: theme.colors.text.primary").join("backgroundColor: theme.colors.surface.primary");

      if (content !== original) {
        fs.writeFileSync(filePath, content, 'utf8');
        console.log(`Updated: ${filePath}`);
      }
    }
  }
}

walkDir(directoryPath);
console.log("Done");
