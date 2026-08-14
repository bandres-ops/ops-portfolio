const fs = require('fs');
const path = require('path');

const directoryPath = path.join(__dirname, 'src');

const replacements = {
  // Hardcoded hex
  'bg-[#0a0a0a]': 'bg-sidebar',
  'bg-[#0A0A0A]': 'bg-sidebar',
  'bg-[#111827]': 'bg-surface-elevated',
  'bg-[#1F2937]': 'bg-surface-hover',
  'bg-[#374151]': 'bg-border',
  'bg-[#00E676]': 'bg-brand-primary',
  'bg-[#00E887]': 'bg-brand-primary',
  'bg-[#050505]': 'bg-background',
  
  'text-[#00E676]': 'text-brand-primary',
  'text-[#00E887]': 'text-brand-primary',
  'text-[#00c2ff]': 'text-info',
  'text-[#FFFFFF]': 'text-text-primary',
  'text-[#D1D5DB]': 'text-text-secondary',
  'text-[#9ca3af]': 'text-text-secondary',
  'text-[#6B7280]': 'text-text-muted',

  'border-[#374151]': 'border-border',
  'border-[#1F2937]': 'border-border-subtle',
  'border-[#00E676]': 'border-brand-primary',
  'border-[#00c2ff]': 'border-info',

  // Old tailwind tokens
  'bg-surface-base': 'bg-background',
  'bg-surface-overlay': 'bg-surface',
  'bg-brand-black': 'bg-sidebar',
  'bg-brand-black-deep': 'bg-sidebar',
  'bg-brand-green': 'bg-brand-primary',
  
  'text-brand-green': 'text-brand-primary',
  'text-text-tertiary': 'text-text-muted',
  
  'border-border-default': 'border-border',
  
  'bg-semantic-success': 'bg-success',
  'bg-semantic-warning': 'bg-warning',
  'bg-semantic-error': 'bg-danger',
  'bg-semantic-info': 'bg-info',
  
  'text-semantic-success': 'text-success',
  'text-semantic-warning': 'text-warning',
  'text-semantic-error': 'text-danger',
  'text-semantic-info': 'text-info',
  
  'bg-neutral-900': 'bg-surface',
  'bg-neutral-950': 'bg-background',
  'border-neutral-800': 'border-border',
  'text-neutral-400': 'text-text-secondary'
};

function walkDir(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      walkDir(filePath);
    } else if (filePath.endsWith('.jsx') || filePath.endsWith('.js') || filePath.endsWith('.tsx') || filePath.endsWith('.ts')) {
      let content = fs.readFileSync(filePath, 'utf8');
      let original = content;
      
      for (const [key, value] of Object.entries(replacements)) {
        const regex = new RegExp(`(?<=[\\s"'\\\`])(${key.replace(/\[/g, '\\[').replace(/\]/g, '\\]')})(?=[\\s"'\\\`])`, 'g');
        content = content.replace(regex, value);
      }

      if (content !== original) {
        fs.writeFileSync(filePath, content, 'utf8');
        console.log(`Updated: ${filePath}`);
      }
    }
  }
}

walkDir(directoryPath);
console.log("Done");
