import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const baseDir = path.join(__dirname, '..', 'icons');
const sizes = [24, 20, 16];

const icons = [
  {
    name: 'home',
    cap: 'square',
    content: `<path d="M4 10 L12 4 L20 10 V20 H4 Z" />\n<path d="M10 20 V14 H14 V20" />`
  },
  {
    name: 'ticket',
    cap: 'square',
    content: `<path d="M4 8 H20 V16 H4 Z" />\n<path d="M4 10 C5.1 10 6 10.9 6 12 C6 13.1 5.1 14 4 14" />\n<path d="M20 10 C18.9 10 18 10.9 18 12 C18 13.1 18.9 14 20 14" />\n<line x1="12" y1="8" x2="12" y2="16" stroke-dasharray="2 2" />`
  },
  {
    name: 'qr-code',
    cap: 'square',
    content: `<rect x="4" y="4" width="6" height="6" />\n<rect x="14" y="4" width="6" height="6" />\n<rect x="4" y="14" width="6" height="6" />\n<rect x="14" y="14" width="2" height="2" />\n<rect x="18" y="18" width="2" height="2" />\n<rect x="14" y="18" width="2" height="2" />`
  },
  {
    name: 'calendar',
    cap: 'square',
    content: `<rect x="4" y="6" width="16" height="14" />\n<line x1="4" y1="10" x2="20" y2="10" />\n<line x1="8" y1="4" x2="8" y2="8" />\n<line x1="16" y1="4" x2="16" y2="8" />`
  },
  {
    name: 'map',
    cap: 'square',
    content: `<path d="M4 6 L10 4 L14 6 L20 4 V18 L14 20 L10 18 L4 20 Z" />\n<line x1="10" y1="4" x2="10" y2="18" />\n<line x1="14" y1="6" x2="14" y2="20" />`
  },
  {
    name: 'user',
    cap: 'round',
    content: `<circle cx="12" cy="8" r="4" />\n<path d="M4 20 C4 16 7.5817 14 12 14 C16.4183 14 20 16 20 20" />`
  },
  {
    name: 'wallet',
    cap: 'square',
    content: `<rect x="4" y="6" width="16" height="12" />\n<path d="M16 10 H20 V14 H16 Z" />\n<line x1="18" y1="12" x2="18" y2="12" />`
  },
  {
    name: 'bell',
    cap: 'round',
    content: `<path d="M18 16 C18 16 19 18 20 18 H4 C5 18 6 16 6 16 V10 C6 6.686 8.686 4 12 4 C15.314 4 18 6.686 18 10 V16 Z" />\n<path d="M10 18 C10 19.105 10.895 20 12 20 C13.105 20 14 19.105 14 18" />`
  },
  {
    name: 'settings',
    cap: 'square',
    content: `<circle cx="12" cy="12" r="3" />\n<path d="M12 4 V6 M12 18 V20 M4 12 H6 M18 12 H20 M6.343 6.343 L7.757 7.757 M16.243 16.243 L17.657 17.657 M6.343 17.657 L7.757 16.243 M16.243 7.757 L17.657 6.343" />`
  },
  {
    name: 'search',
    cap: 'round',
    content: `<circle cx="10" cy="10" r="6" />\n<line x1="14.243" y1="14.243" x2="20" y2="20" />`
  },
  {
    name: 'close',
    cap: 'round',
    content: `<line x1="6" y1="6" x2="18" y2="18" />\n<line x1="18" y1="6" x2="6" y2="18" />`
  },
  {
    name: 'check',
    cap: 'round',
    content: `<path d="M4 12 L10 18 L20 6" />`
  },
  {
    name: 'chevron-right',
    cap: 'round',
    content: `<path d="M10 6 L16 12 L10 18" />`
  },
  {
    name: 'menu',
    cap: 'round',
    content: `<line x1="4" y1="6" x2="20" y2="6" />\n<line x1="4" y1="12" x2="20" y2="12" />\n<line x1="4" y1="18" x2="20" y2="18" />`
  }
];

sizes.forEach(size => {
  const sizeDir = path.join(baseDir, String(size));
  if (!fs.existsSync(sizeDir)) {
    fs.mkdirSync(sizeDir, { recursive: true });
  }

  icons.forEach(icon => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="' + icon.cap + '" stroke-linejoin="miter">\n' +
      '  ' + icon.content + '\n' +
      '</svg>';
    fs.writeFileSync(path.join(sizeDir, icon.name + '.svg'), svg);
  });
});

console.log('Icons generated successfully.');
