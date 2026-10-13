import { QRCodeSVG } from 'qrcode.react';
import { resolveDynamicField } from './cardLayout';

const FONT = { INTER: 'Inter, Arial, sans-serif', ARIAL: 'Arial, sans-serif', SANS: 'sans-serif' };
const valueFor = (element, data) => element.type === 'TEXT'
  ? element.data.content
  : element.type === 'DYNAMIC_TEXT' ? resolveDynamicField(element.data.field, data) : '';

function ElementVisual({ element, data, editor }) {
  const { x_mm: x, y_mm: y, width_mm: width, height_mm: height, rotation_deg: rotation } = element;
  const centerX = x + width / 2;
  const centerY = y + height / 2;
  const transform = rotation ? `rotate(${rotation} ${centerX} ${centerY})` : undefined;
  if (element.type === 'QR') {
    const value = editor ? 'IDENTIFIKTE-QR-DE-MUESTRA-NO-VALIDO' : data?.credential?.qr;
    return <g transform={transform}>
      {editor && <title>QR de muestra no válido</title>}
      {value ? <QRCodeSVG value={value} x={x} y={y} width={width} height={height} level="M" includeMargin /> : <rect x={x} y={y} width={width} height={height} fill="#eee" stroke="#666" />}
      {editor && <><path d={`M${x + 2},${y + 2} L${x + width - 2},${y + height - 2} M${x + width - 2},${y + 2} L${x + 2},${y + height - 2}`} stroke="#dc2626" strokeWidth="1.2" /><text x={centerX} y={centerY} textAnchor="middle" fontSize="2.5" fontWeight="700" fill="#dc2626">MUESTRA</text></>}
    </g>;
  }
  if (element.type === 'IMAGE') {
    const logo = data?.organization?.logo;
    return logo ? <image href={logo} x={x} y={y} width={width} height={height} preserveAspectRatio={element.style.fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet'} transform={transform} />
      : <g transform={transform}><rect x={x} y={y} width={width} height={height} fill="#f1f5f9" stroke="#94a3b8" /><text x={centerX} y={centerY} textAnchor="middle" dominantBaseline="middle" fontSize="2.5" fill="#475569">Logo</text></g>;
  }
  if (element.type === 'TEXT' || element.type === 'DYNAMIC_TEXT') {
    const style = element.style;
    const anchor = style.align === 'middle' ? 'middle' : style.align === 'end' ? 'end' : 'start';
    const textX = anchor === 'start' ? x : anchor === 'end' ? x + width : centerX;
    return <text x={textX} y={y + style.font_size_mm} textAnchor={anchor} dominantBaseline="alphabetic" fontFamily={FONT[style.font_family] || FONT.INTER} fontSize={style.font_size_mm} fontWeight={style.font_weight} fill={style.color} transform={transform}>
      {String(valueFor(element, data)).slice(0, 200)}
    </text>;
  }
  if (element.type === 'SHAPE') {
    const common = { fill: element.style.fill || 'none', stroke: element.style.stroke || 'none', strokeWidth: element.style.stroke_width_mm, transform };
    if (element.data.shape === 'LINE') return <line x1={x} y1={y + height / 2} x2={x + width} y2={y + height / 2} {...common} />;
    if (element.data.shape === 'CIRCLE') return <ellipse cx={centerX} cy={centerY} rx={width / 2} ry={height / 2} {...common} />;
    return <rect x={x} y={y} width={width} height={height} {...common} />;
  }
  return null;
}

export default function CardLayoutRenderer({ layout, sideName = 'front', data = {}, editor = false, guides = false, selectedId = null, onSelect, onPointerDown, onResizeStart, className = '' }) {
  if (!layout) return null;
  const side = layout[sideName];
  if (!side) return null;
  const width = Number(layout.width_mm);
  const height = Number(layout.height_mm);
  const bleed = Number(layout.bleed_mm || 0);
  const margin = Number(layout.safe_margin_mm || 0);
  const elements = [...side.elements].filter((element) => element.visible).sort((a, b) => a.z_index - b.z_index);
  return <svg xmlns="http://www.w3.org/2000/svg" viewBox={`${-bleed} ${-bleed} ${width + 2 * bleed} ${height + 2 * bleed}`} width={`${width + 2 * bleed}mm`} height={`${height + 2 * bleed}mm`} role="img" aria-label="Carnet de participante" className={className} style={{ display: 'block', maxWidth: '100%', height: 'auto', overflow: 'visible' }}>
    <rect x={-bleed} y={-bleed} width={width + 2 * bleed} height={height + 2 * bleed} fill={side.background.color} />
    {elements.map((element) => <g key={element.id} data-card-element={element.id} onPointerDown={editor ? (event) => { event.stopPropagation(); onSelect?.(element.id); onPointerDown?.(event, element); } : undefined} style={editor ? { cursor: 'move', touchAction: 'none' } : undefined}>
      <ElementVisual element={element} data={data} editor={editor} />
      {editor && selectedId === element.id && <g pointerEvents="none"><rect x={element.x_mm} y={element.y_mm} width={element.width_mm} height={element.height_mm} fill="none" stroke="#2563eb" strokeWidth="0.35" strokeDasharray="1 0.7" /><rect x={element.x_mm + element.width_mm - 1.8} y={element.y_mm + element.height_mm - 1.8} width="3.6" height="3.6" fill="#2563eb" pointerEvents="all" onPointerDown={(event) => { event.stopPropagation(); onResizeStart?.(event, element); }} /></g>}
    </g>)}
    {editor && guides && <g pointerEvents="none"><rect x="0" y="0" width={width} height={height} fill="none" stroke="#ef4444" strokeWidth="0.3" strokeDasharray="2 1" /><rect x={margin} y={margin} width={width - margin * 2} height={height - margin * 2} fill="none" stroke="#2563eb" strokeWidth="0.3" strokeDasharray="1 1" /><rect x={-bleed} y={-bleed} width={width + bleed * 2} height={height + bleed * 2} fill="none" stroke="#a855f7" strokeWidth="0.3" strokeDasharray="3 1" /><text x="1" y="2.5" fontSize="1.8" fill="#dc2626">TRIM</text></g>}
  </svg>;
}
