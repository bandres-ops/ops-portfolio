const { getCardArtwork, artworkToSvg } = require('../../../shared/cardArtwork.cjs');
const QRCode = require('qrcode');
const PDFDocument = require('pdfkit');
const SVGtoPDF = require('svg-to-pdfkit');
const { PassThrough } = require('stream');
const { cardTemplateLayoutSchema } = require('../validation/cardTemplateSchemas');
const { getVisibleElements, getCardFrame, getTextLayout, getElementGeometry, resolveElementValue } = require('../../../shared/cardLayoutGeometry.cjs');

const FONT_FAMILY = Object.freeze({ INTER: 'Manrope', ARIAL: 'Manrope', SANS: 'Manrope', SERIF: 'serif' });
const xml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]);
const transform = (geometry) => geometry.transform
  ? ` transform="${geometry.transform}"`
  : '';

const qrInner = async (payload) => {
  const svg = await QRCode.toString(payload, { type: 'svg', errorCorrectionLevel: 'H', margin: 4, color: { dark: '#000000', light: '#ffffff' } });
  const viewBox = svg.match(/viewBox="([^"]+)"/)?.[1];
  const paths = [...svg.matchAll(/<path\b[^>]*\/?>(?:<\/path>)?/g)].map((match) => match[0]);
  if (!viewBox || !paths.length) throw new Error('QR vector output is unavailable');
  return `<svg x="${0}" y="${0}" width="100%" height="100%" viewBox="${viewBox}" shape-rendering="crispEdges">${paths.join('')}</svg>`;
};

const renderCardSvg = async ({ layout, sideName = 'front', data }) => {
  const parsed = cardTemplateLayoutSchema.parse(layout);
  const side = parsed[sideName];
  if (!side) throw new Error('Requested card side is unavailable');
  const { bleed, totalWidth, totalHeight, viewBox } = getCardFrame(parsed);
  const rendered = [];
  for (const element of getVisibleElements(side, data)) {
    const geometry = getElementGeometry(element);
    const { x, y, width: w, height: h } = geometry;
    const rotate = transform(geometry);
    if (element.type === 'TEXT' || element.type === 'DYNAMIC_TEXT') {
      const value = resolveElementValue(element, data);
      const style = element.style; const text = getTextLayout(element, value);
      rendered.push(`<text x="${text.textX}" y="${text.textY}" text-anchor="${text.anchor}" dominant-baseline="alphabetic" font-family="${FONT_FAMILY[style.font_family]}" font-size="${text.fontSize}" font-weight="${Number(style.font_weight) >= 600 ? 'bold' : 'normal'}" letter-spacing="${text.letterSpacing}" fill="${style.color}"${rotate}>${text.lines.map((line, index) => `<tspan x="${text.textX}" y="${text.textY + index * text.lineStep}">${xml(line)}</tspan>`).join('')}</text>`);
    } else if (element.type === 'IMAGE') {
      // Only a server-provided data URI is embedded. Remote URLs are deliberately never fetched by Chromium.
      const logo = typeof data.organization.logo === 'string' && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(data.organization.logo) ? data.organization.logo : null;
      if (logo) {
        const radius = Math.min(w, h) / 2;
        const frameWidth = Math.min(element.style.frame_width_mm || 0, radius);
        const centerX = x + w / 2; const centerY = y + h / 2;
        const clipId = `organization-logo-${element.id}`;
        rendered.push(`<g${rotate}><circle cx="${centerX}" cy="${centerY}" r="${Math.max(0, radius - frameWidth / 2)}" fill="${element.style.frame_background_color || '#ffffff'}" stroke="${element.style.frame_color}" stroke-width="${frameWidth}"/><defs><clipPath id="${clipId}"><circle cx="${centerX}" cy="${centerY}" r="${Math.max(0, radius - frameWidth)}"/></clipPath></defs><image href="${logo}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="${element.style.fit === 'contain' ? 'xMidYMid meet' : 'xMidYMid slice'}" clip-path="url(#${clipId})"/></g>`);
      }
    } else if (element.type === 'QR') {
      if (!data.credential.qr) throw new Error('Credential material missing');
      const qr = (await qrInner(data.credential.qr)).replace('x="0" y="0"', `x="${x}" y="${y}"`);
      rendered.push(`<g${rotate}><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"/>${qr.replace('width="100%" height="100%"', `width="${w}" height="${h}"`)}</g>`);
    } else if (element.type === 'SHAPE') {
      const artwork = getCardArtwork(element, data);
      if (artwork) { rendered.push(`<g data-card-artwork="${element.data.shape}"${rotate}>${artworkToSvg(artwork)}</g>`); continue; }
      const fill = element.style.fill || 'none'; const stroke = element.style.stroke || 'none'; const sw = element.style.stroke_width_mm;
      if (element.data.shape === 'LINE') rendered.push(`<line x1="${x}" y1="${y + h / 2}" x2="${x + w}" y2="${y + h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${rotate}/>`);
      else if (element.data.shape === 'CIRCLE') rendered.push(`<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${rotate}/>`);
      else if (element.data.shape === 'DIAGONAL_PANEL') rendered.push(`<path d="M${x},${y} L${x + w * 0.82},${y} L${x + w * 0.38},${y + h} L${x},${y + h} Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${rotate}/>`);
      else if (element.data.shape === 'DIAGONAL_LINE') rendered.push(`<path d="M${x + w},${y} L${x},${y + h}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"${rotate}/>`);
      else if (element.data.shape === 'RINGS') rendered.push(`<g fill="none" stroke="${stroke}" stroke-width="${sw}"${rotate}><ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w * 0.5}" ry="${h * 0.5}"/><ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w * 0.39}" ry="${h * 0.39}"/><ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w * 0.28}" ry="${h * 0.28}"/></g>`);
      else if (element.data.shape === 'DOT_GRID') {
        const columns = Math.max(2, Math.floor(w / 2.7)); const rows = Math.max(2, Math.floor(h / 2.5)); const radius = Math.min(w / columns, h / rows) * 0.16;
        const dots = Array.from({ length: rows }, (_, row) => Array.from({ length: columns }, (_, column) => `<circle cx="${x + (w * column) / (columns - 1)}" cy="${y + (h * row) / (rows - 1)}" r="${radius}" opacity="${0.44 + (0.56 * (column + row)) / (columns + rows - 2)}"/>`).join('')).join('');
        rendered.push(`<g fill="${fill}"${rotate}>${dots}</g>`);
      } else if (element.data.shape === 'CONTOUR_LINES') {
        const count = Math.max(3, Math.floor(h / 1.65)); const lines = Array.from({ length: count }, (_, index) => { const lineY = y + 0.8 + (h - 1.6) * index / (count - 1); return `<path d="M${x},${lineY} C${x + w * 0.22},${lineY - 1.15} ${x + w * 0.31},${lineY + 1.15} ${x + w * 0.52},${lineY} S${x + w * 0.82},${lineY - 1.15} ${x + w},${lineY}"/>`; }).join('');
        rendered.push(`<g fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"${rotate}>${lines}</g>`);
      } else if (element.data.shape === 'CONCENTRIC_ARCS') {
        const arcs = Array.from({ length: 7 }, (_, index) => `<ellipse cx="${x + w * 0.16}" cy="${y + h / 2}" rx="${w * 0.43 + index * 2.1}" ry="${h * 0.37 + index * 2.4}"/>`).join('');
        rendered.push(`<g fill="none" stroke="${stroke}" stroke-width="${sw}"${rotate}>${arcs}</g>`);
      }
      else if (element.data.shape === 'IDENTIFIKTE_MARK') rendered.push(`<g transform="${geometry.transform ? `${geometry.transform} ` : ''}translate(${x} ${y}) scale(${w / 260} ${h / 300})" fill="${stroke}"><circle cx="130" cy="67" r="27"/><rect x="108" y="105" width="44" height="126" rx="22"/><path d="M28 81c0-9 10-14 18-9l52 31v125l-52 31c-8 5-18-1-18-10V81Z"/><path d="M232 81c0-9-10-14-18-9l-52 31v125l52 31c8 5 18-1 18-10V81Z"/></g>`);
      else if (element.data.shape === 'WAVE') rendered.push(`<path d="M${x},${y + h * 0.42} C${x + w * 0.26},${y + h * 0.14} ${x + w * 0.42},${y + h * 0.28} ${x + w * 0.55},${y + h * 0.56} C${x + w * 0.7},${y + h * 0.88} ${x + w * 0.84},${y + h * 0.82} ${x + w},${y + h * 0.73} L${x + w},${y + h} L${x},${y + h} Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${rotate}/>`);
      else rendered.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(Number(element.style.corner_radius_mm || 0), w / 2, h / 2)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${rotate}/>`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}mm" height="${totalHeight}mm" viewBox="${viewBox}"><defs><clipPath id="card-edge"><rect x="${-bleed}" y="${-bleed}" width="${totalWidth}" height="${totalHeight}" rx="2.4"/></clipPath></defs><g clip-path="url(#card-edge)"><rect x="${-bleed}" y="${-bleed}" width="${totalWidth}" height="${totalHeight}" fill="${side.background.color}"/>${rendered.join('')}</g></svg>`;
};

const FONT_PATH = require('path').resolve(__dirname, '../assets/card-fonts');
const mmToPt = (millimeters) => millimeters * 72 / 25.4;
const pdfFromSvgs = async (svgs, { widthMm, heightMm }) => {
  const width = mmToPt(widthMm); const height = mmToPt(heightMm);
  const output = new PassThrough(); const chunks = [];
  const document = new PDFDocument({ autoFirstPage: false, compress: true, margin: 0 });
  document.registerFont('Manrope-Regular', require('path').join(FONT_PATH, 'manrope-regular.ttf'));
  document.registerFont('Manrope-Bold', require('path').join(FONT_PATH, 'manrope-bold.ttf'));
  document.pipe(output);
  const bufferPromise = new Promise((resolve, reject) => {
    output.on('data', (chunk) => chunks.push(chunk));
    output.on('end', () => resolve(Buffer.concat(chunks)));
    output.on('error', reject);
    document.on('error', reject);
  });
  try {
    for (const svg of svgs) {
      document.addPage({ size: [width, height], margin: 0 });
      SVGtoPDF(document, svg, 0, 0, {
        width, height, precision: 5,
        fontCallback: (family, bold) => family === 'serif' ? (bold ? 'Times-Bold' : 'Times-Roman') : (bold ? 'Manrope-Bold' : 'Manrope-Regular'),
      });
    }
    document.end();
    return await bufferPromise;
  } catch {
    document.destroy(); output.destroy();
    const error = new Error('Card PDF rendering failed'); error.code = 'CARD_PRINT_RENDER_FAILED'; throw error;
  }
};

module.exports = { renderCardSvg, pdfFromSvgs, xml };
