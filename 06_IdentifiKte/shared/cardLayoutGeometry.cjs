'use strict';

// Pure layout interpretation shared by the admin SVG editor and server PDF renderer.
const { resolveCardSettings } = require('./cardData.cjs');
const getVisibleElements = (side, data) => [...(side?.elements || [])]
  .filter((element) => {
    if (!element.visible) return false;
    if (!data || !element.visibility_rule) return true;
    const settings = resolveCardSettings(data.organization?.branding || {});
    if (element.visibility_rule === 'DOCUMENT') return settings.show_document && Boolean(data.participant?.document_number);
    if (element.visibility_rule === 'EMERGENCY') return settings.show_emergency && Boolean(data.participant?.emergency_contact_name || data.participant?.emergency_contact_phone);
    return true;
  })
  .sort((left, right) => left.z_index - right.z_index);

const getCardFrame = (layout) => {
  const width = Number(layout.width_mm);
  const height = Number(layout.height_mm);
  const bleed = Number(layout.bleed_mm || 0);
  return { width, height, bleed, totalWidth: width + bleed * 2, totalHeight: height + bleed * 2, viewBox: `${-bleed} ${-bleed} ${width + bleed * 2} ${height + bleed * 2}` };
};

const getElementGeometry = (element) => {
  const x = Number(element.x_mm);
  const y = Number(element.y_mm);
  const width = Number(element.width_mm);
  const height = Number(element.height_mm);
  const centerX = x + width / 2;
  const centerY = y + height / 2;
  const rotation = Number(element.rotation_deg || 0);
  return {
    x, y, width, height, centerX, centerY, rotation,
    transform: rotation ? `rotate(${rotation} ${centerX} ${centerY})` : null,
  };
};

const getTextGeometry = (element) => {
  const geometry = getElementGeometry(element);
  const align = element.style.align;
  const anchor = align === 'middle' ? 'middle' : align === 'end' ? 'end' : 'start';
  return {
    ...geometry,
    anchor,
    textX: anchor === 'start' ? geometry.x : anchor === 'end' ? geometry.x + geometry.width : geometry.centerX,
    textY: geometry.y + Number(element.style.font_size_mm),
  };
};

const resolveDynamicField = (field, data = {}) => {
  const settings = resolveCardSettings(data.organization?.branding || {});
  return ({
    'organization.name': settings.display_name || data.organization?.name || '',
    'organization.email': settings.contact_email,
    'organization.phone': settings.contact_phone,
    'organization.useful_phones': (settings.useful_phones || []).map(item => item.label + ' — ' + item.number).join('\n'),
    'participant.full_name': data.participant?.fullName || data.participant?.full_name || '',
    'participant.document_number': settings.show_document && data.participant?.document_number ? 'DNI: ' + data.participant.document_number : '',
    'participant.emergency_contact': settings.show_emergency ? [data.participant?.emergency_contact_name, data.participant?.emergency_contact_phone].filter(Boolean).join(' · ') : '',
    'participant.emergency_contact_name': settings.show_emergency ? data.participant?.emergency_contact_name || '' : '',
    'participant.emergency_contact_phone': settings.show_emergency ? data.participant?.emergency_contact_phone || '' : '',
    'participant.credential_role': data.participant?.credential_role || settings.default_role,
    'card.card_number': data.card?.cardNumber || '',
  })[field] ?? '';
};

const resolveElementValue = (element, data = {}) => element.type === 'TEXT' ? element.data.content : element.data.field === 'participant.credential_role' ? data.participant?.credential_role || element.data.role_label || resolveDynamicField(element.data.field, data) : resolveDynamicField(element.data.field, data);

// The same wrapping and font fitting is used by the browser and the PDF artwork.
const getTextLayout = (element, value) => {
  const style = element.style;
  const desired = Number(style.font_size_mm);
  const width = Number(element.width_mm);
  const height = Number(element.height_mm);
  const lineHeight = Number(style.line_height || 1.2);
  const content = String(value || '').slice(0, element.data?.field === 'organization.useful_phones' ? 1200 : 200);
  const measure = (text, size, spacing) => Array.from(text).reduce((total, char) => total + size * (/[MW@%]/.test(char) ? 0.9 : /[il., :;!|]/.test(char) ? 0.3 : 0.6) + spacing, 0);
  const wrap = (size) => {
    const spacing = Number(style.letter_spacing_mm || 0) * size / desired;
    const lines = [];
    for (const paragraph of content.split('\n')) {
      let line = '';
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        if (line && measure(line + ' ' + word, size, spacing) > width) { lines.push(line); line = ''; }
        for (const char of (line ? ' ' : '') + word) {
          if (line && measure(line + char, size, spacing) > width) { lines.push(line); line = ''; }
          line += char;
        }
      }
      lines.push(line);
    }
    return { lines, spacing };
  };
  let low = 0.8; let high = desired;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = (low + high) / 2;
    if (wrap(candidate).lines.length * candidate * lineHeight <= height) low = candidate; else high = candidate;
  }
  const desiredLines = wrap(desired);
  const fontSize = desiredLines.lines.length * desired * lineHeight <= height ? desired : low;
  const result = wrap(fontSize);
  return { ...getTextGeometry({ ...element, style: { ...style, font_size_mm: fontSize } }), lines: result.lines, fontSize, letterSpacing: result.spacing, lineStep: fontSize * lineHeight };
};

module.exports = { getVisibleElements, getCardFrame, getElementGeometry, getTextGeometry, getTextLayout, resolveDynamicField, resolveElementValue };
