const fs = require('fs');
const path = require('path');

const directoryPath = path.join(__dirname, 'src');

const replacements = {
  // Hardcoded hex colors -> Semantic
  'bg-[#111]': 'bg-background',
  'bg-[#151719]': 'bg-background',
  'bg-[#0B0D0E]': 'bg-sidebar',
  'bg-[#000000]': 'bg-sidebar',
  'bg-[#191C1E]': 'bg-surface-elevated',
  'bg-[#1D2022]': 'bg-surface',
  'bg-[#25292B]': 'bg-input-background',
  'bg-[#102A25]': 'bg-header',
  
  'text-[#F4F6F5]': 'text-text-primary',
  'text-[#929A9D]': 'text-text-secondary',
  'text-[#687176]': 'text-text-muted',
  'text-[#0B0D0E]': 'text-text-on-brand',
  'text-[#00E887]': 'text-brand-primary',
  'text-[#12C981]': 'text-brand-primary',
  'text-[#E55353]': 'text-danger',
  'text-[#D99016]': 'text-warning',
  'text-[#4C8DFF]': 'text-info',

  'border-[#303538]': 'border-border',
  'border-[#25292B]': 'border-border-subtle',
  'border-[#00E887]': 'border-brand-primary',

  'from-[#00E887]': 'from-brand-primary',
  'to-[#00E887]': 'to-brand-primary',

  // Old tailwind tokens -> New tailwind tokens
  'bg-surface-base': 'bg-background',
  'bg-surface-overlay': 'bg-surface',
  'bg-surface-input': 'bg-input-background',
  'bg-brand-black': 'bg-sidebar',
  'bg-brand-petrol': 'bg-header',
  'bg-brand-green': 'bg-brand-primary',
  
  'text-text-inverse': 'text-text-on-brand',
  'text-text-tertiary': 'text-text-muted',
  'text-brand-green': 'text-brand-primary',
  
  'border-border-default': 'border-border',
  'border-border-input': 'border-border',
  'border-border-strong': 'border-border',
  
  'bg-semantic-error': 'bg-danger',
  'bg-semantic-warning': 'bg-warning',
  'bg-semantic-success': 'bg-success',
  'bg-semantic-info': 'bg-info',
  'text-semantic-error': 'text-danger',
  'text-semantic-warning': 'text-warning',
  'text-semantic-success': 'text-success',
  'text-semantic-info': 'text-info',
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
        // Simple regex to replace the exact word/class boundary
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
