import { premiumDarkCardLayout, premiumLightCardLayout } from './cardLayout';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// Keep both faces and all their fields when changing the physical canvas.
export function resizeCardCanvas(layout, width, height) {
  // Only untouched base designs use the composed artwork for each orientation.
  // Customized drafts keep their layers and are fitted proportionally below.
  if ((width === 53.98 && height === 85.6) || (width === 85.6 && height === 53.98)) {
    const signature = (side) => JSON.stringify(side, (key, value) => key === 'id' ? undefined : value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) : value);
    for (const factory of [premiumLightCardLayout, premiumDarkCardLayout]) {
      const original = factory(layout.orientation);
      if (layout.width_mm === original.width_mm && layout.height_mm === original.height_mm && signature(layout.front) === signature(original.front) && signature(layout.back) === signature(original.back)) {
        const fitted = factory(width > height ? 'LANDSCAPE' : 'PORTRAIT');
        for (const face of ['front', 'back']) fitted[face].elements.forEach((element, index) => { element.id = layout[face].elements[index].id; });
        return { ...layout, width_mm: width, height_mm: height, orientation: fitted.orientation, front: fitted.front, back: fitted.back };
      }
    }
  }
  const next = structuredClone(layout);
  const sx = width / layout.width_mm;
  const sy = height / layout.height_mm;
  next.width_mm = width;
  next.height_mm = height;
  next.orientation = width > height ? 'LANDSCAPE' : 'PORTRAIT';
  for (const side of [next.front, next.back].filter(Boolean)) {
    side.elements = side.elements.map((item) => {
      const result = { ...item, width_mm: Math.max(1, item.width_mm * sx), height_mm: Math.max(1, item.height_mm * sy) };
      if (item.type === 'QR' || item.type === 'IMAGE' || (item.type === 'SHAPE' && item.width_mm === item.height_mm)) {
        result.width_mm = result.height_mm = clamp(item.width_mm * Math.sqrt(sx * sy), item.type === 'QR' ? 16 : 1, Math.min(width, height));
      }
      result.x_mm = clamp((item.x_mm + item.width_mm / 2) * sx - result.width_mm / 2, 0, width - result.width_mm);
      result.y_mm = clamp((item.y_mm + item.height_mm / 2) * sy - result.height_mm / 2, 0, height - result.height_mm);
      if (['TEXT', 'DYNAMIC_TEXT'].includes(item.type)) result.style = { ...item.style, font_size_mm: clamp(item.style.font_size_mm * Math.sqrt(sx * sy), 1, 20) };
      return result;
    });
  }
  return next;
}

export function resizeCardElement(item, dx, dy, layout, snap = false) {
  const grid = (value) => snap ? Math.round(value * 2) / 2 : value;
  const maxWidth = layout.width_mm - item.x_mm;
  const maxHeight = layout.height_mm - item.y_mm;
  let width = clamp(grid(item.width_mm + dx), 1, maxWidth);
  let height = clamp(grid(item.height_mm + dy), 1, maxHeight);
  if (['TEXT', 'DYNAMIC_TEXT'].includes(item.type)) {
    const scale = Math.abs(dx) >= Math.abs(dy) ? (item.width_mm + dx) / item.width_mm : (item.height_mm + dy) / item.height_mm;
    const fitted = clamp(scale, Math.max(1 / item.width_mm, 1 / item.height_mm, 1 / item.style.font_size_mm), Math.min(maxWidth / item.width_mm, maxHeight / item.height_mm, 20 / item.style.font_size_mm));
    width = item.width_mm * fitted;
    height = item.height_mm * fitted;
  }
  if (item.type === 'QR' || item.type === 'IMAGE') {
    const delta = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
    width = height = clamp(grid(item.width_mm + delta), item.type === 'QR' ? 16 : 1, Math.min(maxWidth, maxHeight));
  }
  const result = { ...item, width_mm: width, height_mm: height };
  if (['TEXT', 'DYNAMIC_TEXT'].includes(item.type)) {
    result.style = { ...item.style, font_size_mm: clamp(item.style.font_size_mm * Math.min(width / item.width_mm, height / item.height_mm), 1, 20) };
  }
  return result;
}
