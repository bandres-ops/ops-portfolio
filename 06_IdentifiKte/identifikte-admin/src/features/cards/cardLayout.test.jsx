import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import CardLayoutRenderer from './CardLayoutRenderer';
import { basicCardLayout, cardLayoutSchema, premiumDarkCardLayout, premiumLightCardLayout, resolveDynamicField } from './cardLayout';

describe('card layout schema and SVG renderer', () => {
  it('keeps physical dimensions in millimeters and renders the same front layout', () => {
    const layout = basicCardLayout();
    expect(cardLayoutSchema.safeParse(layout).success).toBe(true);
    const svg = renderToStaticMarkup(<CardLayoutRenderer layout={layout} data={{ organization: { name: 'Org', logo: null }, participant: { fullName: 'Sample Person' }, card: { cardNumber: '000123' } }} editor />);
    expect(svg).toContain('width="85.6mm"');
    expect(svg).toContain('height="53.98mm"');
    expect(svg).toContain('Sample Person');
    expect(svg).toContain('QR de muestra no válido');
    expect(svg).not.toContain('idk:p1:');
  });

  it('creates an organization logo as a circular framed mark and exposes crop styling', () => {
    const layout = basicCardLayout();
    const logo = layout.front.elements.find((element) => element.type === 'IMAGE');
    expect(logo.width_mm).toBe(14);
    expect(logo.width_mm).toBe(logo.height_mm);
    expect(logo.style).toMatchObject({ fit: 'contain', frame_color: '#c5a365', frame_background_color: '#101b20', frame_width_mm: 0.35 });
    expect(cardLayoutSchema.safeParse(layout).success).toBe(true);

    const svg = renderToStaticMarkup(<CardLayoutRenderer layout={layout} data={{ organization: { name: 'Org', logo: 'data:image/png;base64,AAAA' } }} />);
    expect(svg).toContain('<clipPath');
    expect(svg).toContain('<circle');
    expect(svg).toContain('clip-path="url(#organization-logo-');
    expect(svg).toContain('fill="#101b20"');
  });

  it('provides distinct reference-led templates with medallions, participant data, Identifikte lockup and editable vector details', () => {
    for (const layout of [premiumLightCardLayout(), premiumDarkCardLayout(), premiumLightCardLayout('PORTRAIT'), premiumDarkCardLayout('PORTRAIT')]) {
      expect(cardLayoutSchema.safeParse(layout).success).toBe(true);
      expect(layout.front.elements.some((element) => element.type === 'IMAGE' && element.width_mm === element.height_mm)).toBe(true);
      expect(layout.front.elements.find((element) => element.type === 'QR').width_mm).toBe(16);
      for (const field of ['organization.name', 'participant.full_name', 'participant.document_number', 'participant.emergency_contact', 'participant.credential_role']) expect(layout.front.elements.some(element => element.data.field === field)).toBe(true);
      expect(layout.front.elements.some((element) => element.type === 'TEXT' && element.data.content === 'Identifikte')).toBe(true);
      expect(layout.front.elements.some((element) => element.type === 'SHAPE' && element.data.shape === 'IDENTIFIKTE_MARK')).toBe(true);
      for (const shape of ['TOP_SWEEP', 'FOOTER_SWEEP', 'ICON_PHONE', 'VERTICAL_LINE']) {
        expect(layout.front.elements.some((element) => element.type === 'SHAPE' && element.data.shape === shape)).toBe(true);
      }
      expect(layout.front.elements.filter((element) => element.type === 'SHAPE' && element.data.shape === 'FOOTER_SWEEP')).toHaveLength(1);
      expect(layout.front.elements.filter((element) => element.type === 'SHAPE' && element.data.shape === 'LINE').length).toBeGreaterThanOrEqual(4);
      expect(layout.front.elements.some((element) => element.type === 'SHAPE' && element.style.corner_radius_mm > 0)).toBe(true);
      expect(layout.front.elements.filter((element) => element.type === 'QR')).toHaveLength(1);
      expect(layout.back.elements.some((element) => element.type === 'QR')).toBe(false);
      expect(layout.back.elements.some((element) => element.type === 'IMAGE')).toBe(true);
      for (const field of ['organization.email', 'organization.phone']) expect(layout.back.elements.some(element => element.data.field === field)).toBe(true);
      expect(layout.back.elements.some((element) => element.type === 'SHAPE' && element.data.shape === 'IDENTIFIKTE_MARK')).toBe(true);
      expect(layout.back.elements.some(element => element.data.shape === 'USEFUL_PHONE_TABLE')).toBe(true);
      expect(layout.back.elements.some(element => element.data.shape === 'ICON_MAIL')).toBe(true);
      expect(layout.back.elements.map((element) => element.data.content).filter(Boolean)).toEqual(expect.arrayContaining(['Teléfonos útiles']));
      const backSvg = renderToStaticMarkup(<CardLayoutRenderer layout={layout} sideName="back" data={{ organization: { name: 'Org', logo: null } }} />);
      expect(backSvg).toContain('Teléfonos útiles');
      expect(backSvg).not.toContain('QR de muestra');
    }
    expect(premiumLightCardLayout().front.background.color).not.toBe(premiumDarkCardLayout().front.background.color);
  });

  it('rejects under-sized, distorted, or rotated QR elements', () => {
    for (const overrides of [{ width_mm: 15 }, { height_mm: 26 }, { rotation_deg: 10 }]) {
      const layout = basicCardLayout();
      const qr = layout.front.elements.find((element) => element.type === 'QR');
      Object.assign(qr, overrides);
      expect(cardLayoutSchema.safeParse(layout).success).toBe(false);
    }
  });

  it('refuses to persist a p1 payload in static template text', () => {
    const layout = basicCardLayout();
    const text = layout.front.elements.find((element) => element.type === 'TEXT');
    text.data.content = `idk:p1:${'b'.repeat(64)}`;
    expect(cardLayoutSchema.safeParse(layout).success).toBe(false);
  });

  it('renders a newly issued payload only when explicitly provided in memory', () => {
    const layout = basicCardLayout();
    const payload = `identifikte:idk:p1:${'c'.repeat(64)}`;
    const svg = renderToStaticMarkup(<CardLayoutRenderer layout={layout} data={{ organization: { name: 'Org' }, participant: { fullName: 'Sample Person' }, card: { cardNumber: '000123' }, credential: { qr: payload } }} />);
    const other = renderToStaticMarkup(<CardLayoutRenderer layout={layout} data={{ organization: { name: 'Org' }, participant: { fullName: 'Sample Person' }, card: { cardNumber: '000123' }, credential: { qr: 'non-secret-placeholder' } }} />);
    expect(svg).toContain('<path fill="#000000"');
    expect(svg).not.toBe(other);
  });

  it('resolves only allowlisted dynamic values and excludes extra PII from rendered text', () => {
    const phone = '+54 9 11 5555-1234';
    const sensitiveValues = ['hidden@example.test', phone, 'doc', 'secret-registration'];
    const data = { organization: { name: 'Org', logo: null }, participant: { fullName: 'Name', email: sensitiveValues[0], phone, document: sensitiveValues[2] }, card: { cardNumber: '000123' }, credential: { qr: null }, registration: { id: sensitiveValues[3] } };
    expect(resolveDynamicField('participant.email', data)).toBe('');
    const layout = basicCardLayout();
    const svg = renderToStaticMarkup(<CardLayoutRenderer layout={layout} data={data} editor />);
    const svgDocument = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const visibleAndMetadataText = svgDocument.documentElement.textContent;
    const attributeValues = [...svgDocument.querySelectorAll('*')]
      .flatMap((element) => [...element.attributes].map((attribute) => attribute.value));

    expect(svg).toContain('Name');
    for (const sensitiveValue of sensitiveValues) {
      expect(visibleAndMetadataText).not.toContain(sensitiveValue);
      expect(attributeValues.some((value) => value.includes(sensitiveValue))).toBe(false);
    }
  });
});
