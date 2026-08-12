const fs = require('fs');
const path = require('path');
const pagesDir = path.join(process.cwd(), 'src', 'pages');
const files = fs.readdirSync(pagesDir).filter(f => f.endsWith('.jsx'));
let changed = 0;
for (const file of files) {
  const filePath = path.join(pagesDir, file);
  let content = fs.readFileSync(filePath, 'utf-8');
  if (content.includes('flex-1 min-w-0 p-5 md:p-8 overflow-y-auto"')) {
    content = content.replace('flex-1 min-w-0 p-5 md:p-8 overflow-y-auto"', 'flex-1 min-w-0 p-5 md:p-8 overflow-y-auto relative z-10 custom-scrollbar"');
    fs.writeFileSync(filePath, content, 'utf-8');
    console.log('Fixed ' + file);
    changed++;
  } else if (content.includes('flex-1 min-w-0 p-5 md:p-8 overflow-y-auto ') && !content.includes('relative z-10')) {
    content = content.replace('flex-1 min-w-0 p-5 md:p-8 overflow-y-auto ', 'flex-1 min-w-0 p-5 md:p-8 overflow-y-auto relative z-10 custom-scrollbar ');
    fs.writeFileSync(filePath, content, 'utf-8');
    console.log('Fixed (space) ' + file);
    changed++;
  }
}
console.log('Total fixed: ' + changed);
