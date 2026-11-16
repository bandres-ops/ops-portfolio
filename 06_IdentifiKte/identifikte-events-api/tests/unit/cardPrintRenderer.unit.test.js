import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { renderCardSvg, pdfFromSvgs } = require('../../src/services/cardPrintRenderer.js');
const layout = {
  width_mm: 85.6, height_mm: 53.98, orientation: 'LANDSCAPE', bleed_mm: 1, safe_margin_mm: 3,
  front: { background: { color: '#ffffff' }, elements: [
    { id: '00000000-0000-4000-8000-000000000001', type: 'DYNAMIC_TEXT', x_mm: 4, y_mm: 5, width_mm: 40, height_mm: 8, rotation_deg: 0, z_index: 1, visible: true, style: { font_family: 'INTER', font_size_mm: 4, font_weight: '600', align: 'start', color: '#17202a', line_height: 1.2 }, data: { field: 'participant.full_name' } },
    { id: '00000000-0000-4000-8000-000000000002', type: 'DYNAMIC_TEXT', x_mm: 4, y_mm: 15, width_mm: 40, height_mm: 8, rotation_deg: 0, z_index: 2, visible: true, style: { font_family: 'INTER', font_size_mm: 4, font_weight: '600', align: 'start', color: '#17202a', line_height: 1.2 }, data: { field: 'card.card_number' } },
    { id: '00000000-0000-4000-8000-000000000003', type: 'QR', x_mm: 55, y_mm: 14, width_mm: 25, height_mm: 25, rotation_deg: 0, z_index: 3, visible: true, style: {}, data: { field: 'credential.qr' } },
  ] }, back: null,
};

describe('server card SVG/PDF renderer', () => {
  it('renders the organization logo inside a round crop with a configurable frame', async () => {
    const logoLayout = { ...layout, front: { background: { color: '#10201f' }, elements: [{
      id: '00000000-0000-4000-8000-000000000004', type: 'IMAGE', x_mm: 5, y_mm: 5,
      width_mm: 16, height_mm: 16, rotation_deg: 0, z_index: 1, visible: true,
      style: { fit: 'cover', frame_color: '#00a86b', frame_background_color: '#f4f0e6', frame_width_mm: 1 }, data: { source: 'organization.logo' },
    }] } };
    const svg = await renderCardSvg({ layout: logoLayout, data: { organization: { name: 'Org', logo: 'data:image/png;base64,AAAA' }, participant: {}, card: {}, credential: {} } });
    expect(svg).toContain('<clipPath id="organization-logo-00000000-0000-4000-8000-000000000004">');
    expect(svg).toContain('stroke="#00a86b" stroke-width="1"');
    expect(svg).toContain('fill="#f4f0e6"');
    expect(svg).toContain('clip-path="url(#organization-logo-00000000-0000-4000-8000-000000000004)"');
  });

  it('prints waves, concentric medallions, Identifikte mark and rounded corners as vector shapes', async () => {
    const shapedLayout = { ...layout, front: { background: { color: '#f4f0e6' }, elements: [
      { id: '00000000-0000-4000-8000-000000000005', type: 'SHAPE', x_mm: 0, y_mm: 38, width_mm: 85.6, height_mm: 15.98, rotation_deg: 0, z_index: 1, visible: true, style: { fill: '#123f30', stroke: null, stroke_width_mm: 0, corner_radius_mm: 0 }, data: { shape: 'WAVE' } },
      { id: '00000000-0000-4000-8000-000000000006', type: 'SHAPE', x_mm: 6, y_mm: 38, width_mm: 31, height_mm: 7, rotation_deg: 0, z_index: 2, visible: true, style: { fill: '#126044', stroke: null, stroke_width_mm: 0, corner_radius_mm: 2.5 }, data: { shape: 'RECTANGLE' } },
      { id: '00000000-0000-4000-8000-000000000007', type: 'SHAPE', x_mm: 1, y_mm: 12, width_mm: 24, height_mm: 25, rotation_deg: 0, z_index: 3, visible: true, style: { fill: null, stroke: '#13c981', stroke_width_mm: 0.3, corner_radius_mm: 0 }, data: { shape: 'RINGS' } },
      { id: '00000000-0000-4000-8000-000000000008', type: 'SHAPE', x_mm: 28, y_mm: 6, width_mm: 5, height_mm: 6, rotation_deg: 0, z_index: 4, visible: true, style: { fill: null, stroke: '#13c981', stroke_width_mm: 0, corner_radius_mm: 0 }, data: { shape: 'IDENTIFIKTE_MARK' } },
      { id: '00000000-0000-4000-8000-000000000009', type: 'TEXT', x_mm: 4, y_mm: 5, width_mm: 28, height_mm: 7, rotation_deg: 0, z_index: 5, visible: true, style: { font_family: 'SERIF', font_size_mm: 5, font_weight: '500', align: 'start', color: '#153d32', line_height: 1.2, letter_spacing_mm: 0 }, data: { content: 'Laura Torres' } },
      { id: '00000000-0000-4000-8000-000000000010', type: 'SHAPE', x_mm: 0, y_mm: 0, width_mm: 24, height_mm: 53, rotation_deg: 0, z_index: 0, visible: true, style: { fill: '#123f30', stroke: null, stroke_width_mm: 0, corner_radius_mm: 0 }, data: { shape: 'DIAGONAL_PANEL' } },
      { id: '00000000-0000-4000-8000-000000000011', type: 'SHAPE', x_mm: 10, y_mm: 0, width_mm: 15, height_mm: 53.98, rotation_deg: 0, z_index: 1, visible: true, style: { fill: null, stroke: '#b58d43', stroke_width_mm: 0.32, corner_radius_mm: 0 }, data: { shape: 'DIAGONAL_LINE' } },
      { id: '00000000-0000-4000-8000-000000000012', type: 'SHAPE', x_mm: 62, y_mm: 1, width_mm: 20, height_mm: 10, rotation_deg: 0, z_index: 2, visible: true, style: { fill: '#13c981', stroke: null, stroke_width_mm: 0, corner_radius_mm: 0 }, data: { shape: 'DOT_GRID' } },
      { id: '00000000-0000-4000-8000-000000000013', type: 'SHAPE', x_mm: 50, y_mm: 1, width_mm: 30, height_mm: 12, rotation_deg: 0, z_index: 3, visible: true, style: { fill: null, stroke: '#d8cdb4', stroke_width_mm: 0.16, corner_radius_mm: 0 }, data: { shape: 'CONTOUR_LINES' } },
      { id: '00000000-0000-4000-8000-000000000014', type: 'SHAPE', x_mm: 0, y_mm: 0, width_mm: 27, height_mm: 53.98, rotation_deg: 0, z_index: 4, visible: true, style: { fill: null, stroke: '#d8cdb4', stroke_width_mm: 0.18, corner_radius_mm: 0 }, data: { shape: 'CONCENTRIC_ARCS' } },
    ] } };
    const svg = await renderCardSvg({ layout: shapedLayout, data: { organization: {}, participant: {}, card: {}, credential: {} } });
    expect(svg).toContain('<path d="M0,44.7116');
    expect(svg).toContain('rx="2.5"');
    expect(svg).toContain('<ellipse cx="13" cy="24.5"');
    expect(svg).toContain('scale(0.019230769230769232 0.02)');
    expect(svg).toContain('L9.120000000000001,53 L0,53 Z');
    expect(svg).toContain('stroke-linecap="round"');
    expect(svg).toContain('opacity="0.44"');
    expect(svg).toContain('<ellipse cx="4.32" cy="26.99"');
    expect(svg).toContain('<clipPath id="card-edge">');
    const pdf = await pdfFromSvgs([svg], { widthMm: 85.6, heightMm: 53.98 });
    expect(pdf.toString('latin1')).toContain('Times-Roman');
    expect(svg).toContain('font-family="serif"');
  });

  it('renders allowlisted DTO fields, physical mm, quiet-zone QR and excludes unrelated PII', async () => {
    const token = `identifikte:idk:p1:${'d'.repeat(64)}`;
    const svg = await renderCardSvg({ layout, data: { organization: { name: 'Club & Org', logo: null }, participant: { fullName: 'Ada <Lovelace>', email: 'private@example.test', phone: '555' }, card: { cardNumber: '000123', document: 'sensitive' }, credential: { qr: token } } });
    expect(svg).toContain('width="87.6mm"'); expect(svg).toContain('height="55.98mm"');
    expect(svg).toContain('Ada &lt;Lovelace&gt;'); expect(svg).toContain('000123');
    expect(svg).not.toContain(token); expect(svg).not.toContain('private@example.test'); expect(svg).not.toContain('sensitive');
    expect(svg).toContain('shape-rendering="crispEdges"');
    expect((svg.match(/<path/g) || []).length).toBeGreaterThanOrEqual(2);
  });

  it('creates a vector PDF with exact physical page size and front/back page ordering', async () => {
    const front = await renderCardSvg({ layout, data: { organization: { name: 'Org', logo: null }, participant: { fullName: 'Sample' }, card: { cardNumber: '000001' }, credential: { qr: 'idk:p1:sample' } } });
    const backLayout = { ...layout, back: { background: { color: '#eeeeee' }, elements: [] } };
    const back = await renderCardSvg({ layout: backLayout, sideName: 'back', data: { organization: { name: 'Org', logo: null }, participant: { fullName: 'Sample' }, card: { cardNumber: '000001' }, credential: { qr: 'idk:p1:sample' } } });
    const pdf = await pdfFromSvgs([front, back, front], { widthMm: 87.6, heightMm: 55.98 });
    const text = pdf.toString('latin1');
    expect(text.startsWith('%PDF-')).toBe(true);
    expect((text.match(/\/Type\s*\/Page\b/g) || []).length).toBe(3);
    expect(text).toMatch(/\/MediaBox \[0 0 248\.314\d+ 158\.683\d+\]/);
    expect(text).toContain('/FontFile2'); expect(text).toContain('Manrope-Bold');
    expect(text).not.toContain('idk:p1:sample');
  }, 60000);

  it('benchmarks the 25 card maximum as 50 vector pages for duplex templates', async () => {
    const front = await renderCardSvg({ layout, data: { organization: { name: 'Org', logo: null }, participant: { fullName: 'Sample' }, card: { cardNumber: '000001' }, credential: { qr: 'idk:p1:sample' } } });
    const backLayout = { ...layout, back: { background: { color: '#eeeeee' }, elements: [] } };
    const back = await renderCardSvg({ layout: backLayout, sideName: 'back', data: { organization: { name: 'Org', logo: null }, participant: { fullName: 'Sample' }, card: { cardNumber: '000001' }, credential: { qr: 'idk:p1:sample' } } });
    const started = Date.now();
    const pdf = await pdfFromSvgs(Array.from({ length: 25 }, () => [front, back]).flat(), { widthMm: 85.6, heightMm: 53.98 });
    const elapsedMs = Date.now() - started;
    expect((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length).toBe(50);
    expect(pdf.byteLength).toBeLessThan(5 * 1024 * 1024);
    console.info(`PDF benchmark: 25 cards, 50 pages, ${elapsedMs}ms, ${pdf.byteLength} bytes`);
  }, 60000);
  it('prints the same vector contact icons, ruled useful-phone table and editable role as the preview', async () => {
    const table = { id: '00000000-0000-4000-8000-000000000091', type: 'SHAPE', x_mm: 5, y_mm: 20, width_mm: 45, height_mm: 20, rotation_deg: 0, z_index: 1, visible: true, data: { shape: 'USEFUL_PHONE_TABLE' }, style: { fill: null, stroke: '#d8c8a8', stroke_width_mm: .13, corner_radius_mm: 1.8, text_color: '#073f35', font_size_mm: 2.5 } };
    const role = { ...layout.front.elements[0], data: { field: 'participant.credential_role', role_label: 'VOLUNTARIO' } };
    const svg = await renderCardSvg({ layout: { ...layout, front: { background: { color: '#f4f0e6' }, elements: [table, role] } }, data: { organization: {}, participant: {}, card: {}, credential: {} } });
    for (const icon of ['ICON_POLICE', 'ICON_MEDICAL', 'ICON_FIRE']) expect(svg).toContain('data-card-icon="' + icon + '"');
    expect(svg).toContain('Policía'); expect(svg).toContain('911'); expect(svg).toContain('VOLUNTARIO');
    expect((svg.match(/<line /g) || [])).toHaveLength(2);
    const pdf = await pdfFromSvgs([svg], { widthMm: 85.6, heightMm: 53.98 });
    expect(pdf.toString('latin1')).toContain('%PDF-');
  });

});
