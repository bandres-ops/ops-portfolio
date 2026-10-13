'use strict';

// Pure layout interpretation shared by the admin SVG editor and server PDF renderer.
const getVisibleElements = (side) => [...(side?.elements || [])]
  .filter((element) => element.visible)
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

const resolveDynamicField = (field, data = {}) => ({
  'organization.name': data.organization?.name || '',
  'participant.full_name': data.participant?.fullName || '',
  'card.card_number': data.card?.cardNumber || '',
})[field] ?? '';

module.exports = { getVisibleElements, getCardFrame, getElementGeometry, getTextGeometry, resolveDynamicField };
