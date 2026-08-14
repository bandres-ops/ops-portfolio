const fs = require('fs');
const path = require('path');

const apps = [
  path.join(__dirname, 'identifikte-admin', 'src'),
  path.join(__dirname, 'identifikte-attendee-web', 'src'),
  path.join(__dirname, 'identifikte-attendee')
];

function replaceInFile(filePath, replacements) {
  let content = fs.readFileSync(filePath, 'utf8');
  let original = content;
  for (const [key, value] of Object.entries(replacements)) {
    // using split/join for global replace of plain strings
    content = content.split(key).join(value);
  }
  if (content !== original) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`Updated: ${filePath}`);
  }
}

function walkDir(dir, extFilter, callback) {
  if (!fs.existsSync(dir)) return;
  const files = fs.readdirSync(dir);
  for (const file of files) {
    if (file === 'node_modules' || file === 'dist' || file === '.next' || file === 'android' || file === 'ios') continue;
    const filePath = path.join(dir, file);
    if (fs.statSync(filePath).isDirectory()) {
      walkDir(filePath, extFilter, callback);
    } else if (extFilter.some(ext => filePath.endsWith(ext))) {
      callback(filePath);
    }
  }
}

// 1. Update identifying CSS tokens where applicable
const replacements = {
  // We want to replace 'bg-header' with 'bg-header-background' since header is now just #111714
  // However, there's also cases where we want header-subtle. Let's default to bg-header-background.
  "bg-header": "bg-header-background",
  "bg-[#102A23]": "bg-brand-dark",
  "bg-[#102a23]": "bg-brand-dark",
  "bg-[#102A25]": "bg-brand-dark",
  
  // Revert the green header in PublicEventPage and FormBuilder
  "bg-brand-primary shadow-md": "bg-header-background border-b border-border-subtle",
  "bg-brand-primary p-3 flex justify-center": "bg-header-subtle p-3 flex justify-center border-b border-border-subtle",
};

apps.forEach(app => {
  walkDir(app, ['.jsx', '.tsx', '.js', '.ts'], (filePath) => {
    replaceInFile(filePath, replacements);
  });
});

console.log('Global JSX replace done.');
