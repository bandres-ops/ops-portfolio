import cardArtwork from '../../../../shared/cardArtwork.cjs';
import { createElement, useId } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import cardLayoutGeometry from '../../../../shared/cardLayoutGeometry.cjs';

const { getVisibleElements, getCardFrame, getElementGeometry, getTextLayout, resolveElementValue } = cardLayoutGeometry;

const FONT = { INTER: 'Manrope, sans-serif', ARIAL: 'Manrope, sans-serif', SANS: 'Manrope, sans-serif', SERIF: 'Georgia, Times New Roman, serif' };
const renderArtwork = nodes => nodes.map((node, index) => createElement(node.tag, { ...node.attrs, key: index }, node.children ? renderArtwork(node.children) : node.text));

function ElementVisual({ element, data, editor }) {
  const geometry = getElementGeometry(element);
  const { x, y, width, height, centerX, centerY } = geometry;
  const transform = geometry.transform || undefined;
  if (element.type === 'QR') {
    const value = editor ? 'IDENTIFIKTE-QR-DE-MUESTRA-NO-VALIDO' : data?.credential?.qr;
    return <g transform={transform}>
      {editor && <title>QR de muestra no válido</title>}
      {value ? <QRCodeSVG value={value} x={x} y={y} width={width} height={height} level="H" includeMargin /> : <rect x={x} y={y} width={width} height={height} fill="#eee" stroke="#666" />}
      {editor && <><path d={`M${x + 2},${y + 2} L${x + width - 2},${y + height - 2} M${x + width - 2},${y + 2} L${x + 2},${y + height - 2}`} stroke="#dc2626" strokeWidth="1.2" /><text x={centerX} y={centerY} textAnchor="middle" fontSize="2.5" fontWeight="700" fill="#dc2626">MUESTRA</text></>}
    </g>;
  }
  if (element.type === 'IMAGE') {
    const logo = data?.organization?.logo;
    const clipId = `organization-logo-${element.id}`;
    const frameWidth = Math.min(Number(element.style.frame_width_mm || 0), Math.min(width, height) / 2);
    const radius = Math.min(width, height) / 2;
    const clipRadius = Math.max(0, radius - frameWidth);
    return <g transform={transform}>
      <circle cx={centerX} cy={centerY} r={Math.max(0, radius - frameWidth / 2)} fill={element.style.frame_background_color || '#ffffff'} stroke={element.style.frame_color || '#00a86b'} strokeWidth={frameWidth} />
      {logo ? <>
        <defs><clipPath id={clipId}><circle cx={centerX} cy={centerY} r={clipRadius} /></clipPath></defs>
        <image href={logo} x={x} y={y} width={width} height={height} preserveAspectRatio={element.style.fit === 'contain' ? 'xMidYMid meet' : 'xMidYMid slice'} clipPath={`url(#${clipId})`} />
      </> : <g transform={`translate(${centerX - 4.8} ${centerY - 5.55}) scale(0.037)`} fill={element.style.frame_color || '#12c981'} aria-label="Vista de muestra del isotipo de IdentifiKte"><circle cx="130" cy="67" r="27" /><rect x="108" y="105" width="44" height="126" rx="22" /><path d="M28 81c0-9 10-14 18-9l52 31v125l-52 31c-8 5-18-1-18-10V81Z" /><path d="M232 81c0-9-10-14-18-9l-52 31v125l52 31c8 5 18-1 18-10V81Z" /></g>}
    </g>;
  }
  if (element.type === 'TEXT' || element.type === 'DYNAMIC_TEXT') {
    const style = element.style;
    const text = getTextLayout(element, resolveElementValue(element, data));
    return <text x={text.textX} y={text.textY} textAnchor={text.anchor} dominantBaseline="alphabetic" fontFamily={FONT[style.font_family] || FONT.INTER} fontSize={text.fontSize} fontWeight={style.font_weight} letterSpacing={text.letterSpacing} fill={style.color} transform={transform}>
      {text.lines.map((line, index) => <tspan key={index} x={text.textX} y={text.textY + index * text.lineStep}>{line}</tspan>)}
    </text>;
  }
  if (element.type === 'SHAPE') {
    const artwork = cardArtwork.getCardArtwork(element, data);
    if (artwork) return <g data-card-artwork={element.data.shape} transform={transform}>{renderArtwork(artwork)}</g>;
    const common = { fill: element.style.fill || 'none', stroke: element.style.stroke || 'none', strokeWidth: element.style.stroke_width_mm, transform };
    if (element.data.shape === 'LINE') return <line x1={x} y1={y + height / 2} x2={x + width} y2={y + height / 2} {...common} />;
    if (element.data.shape === 'CIRCLE') return <ellipse cx={centerX} cy={centerY} rx={width / 2} ry={height / 2} {...common} />;
    if (element.data.shape === 'DIAGONAL_PANEL') return <path d={`M${x},${y} L${x + width * 0.82},${y} L${x + width * 0.38},${y + height} L${x},${y + height} Z`} {...common} />;
    if (element.data.shape === 'DIAGONAL_LINE') return <path d={`M${x + width},${y} L${x},${y + height}`} fill="none" stroke={element.style.stroke || '#12c981'} strokeWidth={element.style.stroke_width_mm} strokeLinecap="round" transform={transform} />;
    if (element.data.shape === 'RINGS') return <g {...common} fill="none"><ellipse cx={centerX} cy={centerY} rx={width * 0.5} ry={height * 0.5} /><ellipse cx={centerX} cy={centerY} rx={width * 0.39} ry={height * 0.39} /><ellipse cx={centerX} cy={centerY} rx={width * 0.28} ry={height * 0.28} /></g>;
    if (element.data.shape === 'DOT_GRID') {
      const columns = Math.max(2, Math.floor(width / 2.7)); const rows = Math.max(2, Math.floor(height / 2.5));
      return <g fill={element.style.fill || '#12c981'} transform={transform}>{Array.from({ length: rows }, (_, row) => Array.from({ length: columns }, (_, column) => <circle key={`${row}-${column}`} cx={x + (width * column) / (columns - 1)} cy={y + (height * row) / (rows - 1)} r={Math.min(width / columns, height / rows) * 0.16} opacity={0.44 + (0.56 * (column + row)) / (columns + rows - 2)} />))}</g>;
    }
    if (element.data.shape === 'CONTOUR_LINES') {
      const count = Math.max(3, Math.floor(height / 1.65));
      return <g fill="none" stroke={element.style.stroke || '#12c981'} strokeWidth={element.style.stroke_width_mm} strokeLinecap="round" transform={transform}>{Array.from({ length: count }, (_, index) => { const lineY = y + 0.8 + (height - 1.6) * index / (count - 1); return <path key={index} d={`M${x},${lineY} C${x + width * 0.22},${lineY - 1.15} ${x + width * 0.31},${lineY + 1.15} ${x + width * 0.52},${lineY} S${x + width * 0.82},${lineY - 1.15} ${x + width},${lineY}`} />; })}</g>;
    }
    if (element.data.shape === 'CONCENTRIC_ARCS') return <g fill="none" stroke={element.style.stroke || '#12c981'} strokeWidth={element.style.stroke_width_mm} transform={transform}>{Array.from({ length: 7 }, (_, index) => <ellipse key={index} cx={x + width * 0.16} cy={y + height / 2} rx={width * 0.43 + index * 2.1} ry={height * 0.37 + index * 2.4} />)}</g>;
    if (element.data.shape === 'IDENTIFIKTE_MARK') return <g transform={`${transform || ''} translate(${x} ${y}) scale(${width / 260} ${height / 300})`} fill={element.style.stroke || '#12c981'}><circle cx="130" cy="67" r="27" /><rect x="108" y="105" width="44" height="126" rx="22" /><path d="M28 81c0-9 10-14 18-9l52 31v125l-52 31c-8 5-18-1-18-10V81Z" /><path d="M232 81c0-9-10-14-18-9l-52 31v125l52 31c8 5 18-1 18-10V81Z" /></g>;
    if (element.data.shape === 'WAVE') return <path d={`M${x},${y + height * 0.42} C${x + width * 0.26},${y + height * 0.14} ${x + width * 0.42},${y + height * 0.28} ${x + width * 0.55},${y + height * 0.56} C${x + width * 0.7},${y + height * 0.88} ${x + width * 0.84},${y + height * 0.82} ${x + width},${y + height * 0.73} L${x + width},${y + height} L${x},${y + height} Z`} {...common} />;
    return <rect x={x} y={y} width={width} height={height} rx={Math.min(Number(element.style.corner_radius_mm || 0), width / 2, height / 2)} {...common} />;
  }
  return null;
}

export default function CardLayoutRenderer({ layout, sideName = 'front', data = {}, editor = false, guides = false, selectedId = null, onSelect, onPointerDown, onResizeStart, className = '' }) {
  const cardClipId = `card-edge-${useId().replaceAll(':', '')}`;
  if (!layout) return null;
  const side = layout[sideName];
  if (!side) return null;
  const { width, height, bleed, totalWidth, totalHeight, viewBox } = getCardFrame(layout);
  const margin = Number(layout.safe_margin_mm || 0);
  const elements = getVisibleElements(side, data);
  const selected = elements.find((element) => element.id === selectedId);
  return <svg xmlns="http://www.w3.org/2000/svg" viewBox={viewBox} width={`${totalWidth}mm`} height={`${totalHeight}mm`} role="img" aria-label="Carnet de participante" className={className} style={{ display: 'block', maxWidth: '100%', width: editor ? '100%' : undefined, height: 'auto', touchAction: editor ? 'none' : undefined, overflow: 'visible' }}>
    <defs><clipPath id={cardClipId}><rect x={-bleed} y={-bleed} width={totalWidth} height={totalHeight} rx="2.4" /></clipPath></defs>
    <g clipPath={`url(#${cardClipId})`}><rect x={-bleed} y={-bleed} width={totalWidth} height={totalHeight} fill={side.background.color} />
    {elements.map((element) => <g key={element.id} data-card-element={element.id} onPointerDown={editor ? (event) => { event.stopPropagation(); onSelect?.(element.id); onPointerDown?.(event, element); } : undefined} style={editor ? { cursor: 'move', touchAction: 'none' } : undefined}>
      <ElementVisual element={element} data={data} editor={editor} />

    </g>)}
    {editor && guides && <g pointerEvents="none"><rect x="0" y="0" width={width} height={height} fill="none" stroke="#ef4444" strokeWidth="0.3" strokeDasharray="2 1" /><rect x={margin} y={margin} width={width - margin * 2} height={height - margin * 2} fill="none" stroke="#2563eb" strokeWidth="0.3" strokeDasharray="1 1" /><rect x={-bleed} y={-bleed} width={width + bleed * 2} height={height + bleed * 2} fill="none" stroke="#a855f7" strokeWidth="0.3" strokeDasharray="3 1" /><text x="1" y="2.5" fontSize="1.8" fill="#dc2626">TRIM</text></g>}</g>
    {editor && selected && <g data-card-selection={selected.id} pointerEvents="none">
      <rect x={selected.x_mm} y={selected.y_mm} width={selected.width_mm} height={selected.height_mm} fill="none" stroke="#2563eb" strokeWidth="0.35" strokeDasharray="1 0.7" />
      <rect data-card-resize={selected.id} aria-label="Cambiar tamaño del elemento" x={selected.x_mm + selected.width_mm - 2.5} y={selected.y_mm + selected.height_mm - 2.5} width="5" height="5" fill="transparent" pointerEvents="all" style={{ cursor: 'nwse-resize', touchAction: 'none' }} onPointerDown={(event) => { event.stopPropagation(); onResizeStart?.(event, selected); }} />
      <rect x={selected.x_mm + selected.width_mm - 1} y={selected.y_mm + selected.height_mm - 1} width="2" height="2" fill="#2563eb" />
    </g>}
  </svg>;
}
