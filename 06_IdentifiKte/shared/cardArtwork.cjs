'use strict';
const artworkShapes = ['ICON_PHONE','ICON_MAIL','ICON_POLICE','ICON_MEDICAL','ICON_FIRE','VERTICAL_LINE','TOP_SWEEP','FOOTER_SWEEP','USEFUL_PHONE_TABLE'];
const path = (d, attrs = {}) => ({ tag: 'path', attrs: { d, ...attrs } });
const iconPaths = {
  ICON_PHONE: [path('M22 16.92v3a2 2 0 0 1-2.18 2A19.79 19.79 0 0 1 11.19 18a19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.09 3.18 2 2 0 0 1 4.08 1h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.69 2.79a2 2 0 0 1-.45 2.11L8.05 8.89a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.89.33 1.83.56 2.79.69A2 2 0 0 1 22 16.92Z')],
  ICON_MAIL: [path('M3 5h18v14H3Z M3 5l9 7 9-7')],
  ICON_POLICE: [path('M12 2 20 5 19 15 12 22 5 15 4 5Z M12 7l1.5 3 3.3.5-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.5Z', { fillRule: 'evenodd', filled: true })],
  ICON_MEDICAL: [path('M9 1h6v6l5.2-3 3 5.2-5.2 3 5.2 3-3 5.2-5.2-3v6H9v-6l-5.2 3-3-5.2 5.2-3-5.2-3 3-5.2L9 7Z', { filled: true })],
  ICON_FIRE: [path('M3 17c1-2 2-2 3-2V9a6 6 0 0 1 12 0v6c2 0 3 1 4 2v2H2v-2Z M10 3v10 M14 3v10 M6 15h12 M8 19v3h10l3-3')],
};
const icon = (kind, x, y, size, color, strokeWidth = 0.25) => ({ tag: 'g', attrs: { 'data-card-icon': kind, transform: 'translate(' + x + ' ' + y + ') scale(' + size / 24 + ')', fill: 'none', stroke: color, strokeWidth: strokeWidth * 24 / size, strokeLinecap: 'round', strokeLinejoin: 'round' }, children: (iconPaths[kind] || iconPaths.ICON_PHONE).map(part => { const { filled, ...attrs } = part.attrs; return { ...part, attrs: { ...attrs, ...(filled ? { fill: color, stroke: 'none' } : {}) } }; }) });
const getCardArtwork = (element, data = {}) => {
  const kind = element.data.shape;
  if (!artworkShapes.includes(kind)) return null;
  const { x_mm: x, y_mm: y, width_mm: width, height_mm: height, style } = element;
  const color = style.stroke || style.fill || '#07513f';
  if (iconPaths[kind]) return [icon(kind, x, y, Math.min(width, height), color, style.stroke_width_mm || 0.25)];
  if (kind === 'VERTICAL_LINE') return [{ tag: 'line', attrs: { x1: x + width / 2, y1: y, x2: x + width / 2, y2: y + height, stroke: color, strokeWidth: style.stroke_width_mm || 0.15 } }];
  if (kind === 'TOP_SWEEP') return [path('M' + x + ',' + y + ' H' + (x + width) + ' C' + (x + width * .68) + ',' + (y + height * .35) + ' ' + (x + width * .35) + ',' + (y + height * .93) + ' ' + x + ',' + (y + height) + ' Z', { fill: style.fill || 'none', stroke: style.stroke || 'none', strokeWidth: style.stroke_width_mm })];
  if (kind === 'FOOTER_SWEEP') return [path('M' + x + ',' + (y + height * .18) + ' C' + (x + width * .29) + ',' + (y - height * .05) + ' ' + (x + width * .44) + ',' + (y + height * .92) + ' ' + (x + width * .67) + ',' + (y + height * .53) + ' S' + (x + width * .9) + ',' + (y + height * .02) + ' ' + (x + width) + ',' + y + ' V' + (y + height) + ' H' + x + ' Z', { fill: style.fill || 'none', stroke: style.stroke || 'none', strokeWidth: style.stroke_width_mm })];
  const { resolveCardSettings } = require('./cardData.cjs');
  const rows = resolveCardSettings(data.organization?.branding || {}).useful_phones || [];
  const rowHeight = height / Math.max(rows.length, 1);
  const nodes = [{ tag: 'rect', attrs: { x, y, width, height, rx: 1.8, fill: style.fill || 'none', stroke: style.stroke || '#d9ccb2', strokeWidth: style.stroke_width_mm || .12 } }];
  rows.forEach((row, index) => {
    const rowY = y + index * rowHeight;
    const size = Math.min(3.7, rowHeight * .6);
    const fontSize = Math.min(style.font_size_mm || 2.5, rowHeight * .48, (width - size - 7) / (Math.max(String(row.label).length + String(row.number).length, 15) * .6));
    const role = /polic/i.test(row.label) ? 'ICON_POLICE' : /same|m[eé]dic|salud|ambul/i.test(row.label) ? 'ICON_MEDICAL' : /bomber|fuego|fire/i.test(row.label) ? 'ICON_FIRE' : 'ICON_PHONE';
    nodes.push(icon(role, x + 2, rowY + (rowHeight - size) / 2, size, style.text_color || '#07513f'));
    nodes.push({ tag: 'text', attrs: { x: x + size + 4, y: rowY + (rowHeight + fontSize) / 2 - .3, fontFamily: 'Manrope', fontSize, fill: style.text_color || '#123e34' }, text: String(row.label) });
    nodes.push({ tag: 'text', attrs: { x: x + width - 2.5, y: rowY + (rowHeight + fontSize) / 2 - .3, fontFamily: 'Manrope', fontSize, fontWeight: '600', textAnchor: 'end', fill: style.text_color || '#123e34' }, text: String(row.number) });
    if (index < rows.length - 1) nodes.push({ tag: 'line', attrs: { x1: x + size + 4, x2: x + width - 2.5, y1: rowY + rowHeight, y2: rowY + rowHeight, stroke: style.stroke || '#d9ccb2', strokeWidth: .12 } });
  });
  return nodes;
};
const escapeXml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]);
const artworkToSvg = nodes => nodes.map(node => '<' + node.tag + ' ' + Object.entries(node.attrs || {}).map(([key, value]) => key.replace(/[A-Z]/g, char => '-' + char.toLowerCase()) + '="' + escapeXml(value) + '"').join(' ') + '>' + (node.children ? artworkToSvg(node.children) : escapeXml(node.text || '')) + '</' + node.tag + '>').join('');
module.exports = { artworkShapes, getCardArtwork, artworkToSvg };
