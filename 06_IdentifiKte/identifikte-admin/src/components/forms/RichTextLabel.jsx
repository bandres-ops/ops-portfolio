import { useState, useRef } from 'react';

const FONT_FAMILIES = [
  { label: 'Por defecto', value: 'inherit' },
  { label: 'Inter / Sistema', value: 'Inter, system-ui, sans-serif' },
  { label: 'Georgia (Serif)', value: 'Georgia, serif' },
  { label: 'Courier (Mono)', value: '"Courier New", monospace' },
  { label: 'Arial', value: 'Arial, sans-serif' },
  { label: 'Trebuchet MS', value: '"Trebuchet MS", sans-serif' },
];

const FONT_SIZES = [
  { label: 'Pequeño', value: '14px' },
  { label: 'Normal', value: '16px' },
  { label: 'Mediano', value: '20px' },
  { label: 'Grande', value: '24px' },
  { label: 'Muy grande', value: '32px' },
  { label: 'Título', value: '40px' },
];

const PRESET_COLORS = [
  '#1e293b', '#334155', '#64748b', '#2563eb', '#7c3aed',
  '#dc2626', '#16a34a', '#d97706', '#0891b2', '#be185d',
  '#ffffff', '#f1f5f9',
];

export default function RichTextLabel({ value, onChange, type = 'paragraph', placeholder = '' }) {
  const richText = value || {
    text: placeholder || (type === 'heading' ? 'Nuevo encabezado' : 'Nuevo párrafo'),
    fontFamily: 'inherit',
    fontSize: type === 'heading' ? '24px' : '16px',
    color: '#1e293b',
    align: 'left',
    bold: type === 'heading',
    italic: false,
  };

  const [showColorPicker, setShowColorPicker] = useState(false);
  const colorRef = useRef(null);

  const update = (patch) => {
    onChange({ ...richText, ...patch });
  };

  const previewStyle = {
    fontFamily: richText.fontFamily,
    fontSize: richText.fontSize,
    color: richText.color,
    textAlign: richText.align,
    fontWeight: richText.bold ? '700' : '400',
    fontStyle: richText.italic ? 'italic' : 'normal',
    lineHeight: '1.4',
    outline: 'none',
    width: '100%',
    background: 'transparent',
    border: 'none',
    padding: 0,
    resize: 'none',
    minHeight: type === 'heading' ? '40px' : '60px',
  };

  return (
    <div className="flex flex-col border border-border-default rounded-xl overflow-hidden bg-surface-white focus-within:border-brand-primary focus-within:ring-4 focus-within:ring-brand-primary/20 transition-all">
      <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 bg-surface-base border-b border-border-default shrink-0">
        {/* Font family */}
        <select
          className="h-8 px-2 rounded-lg border border-border-default bg-surface-white text-xs text-text-primary cursor-pointer hover:border-border-dark focus:outline-none focus:border-brand-primary"
          value={richText.fontFamily}
          onChange={(e) => update({ fontFamily: e.target.value })}
          title="Fuente"
        >
          {FONT_FAMILIES.map((f) => (
            <option key={f.value} value={f.value} style={{ fontFamily: f.value }}>
              {f.label}
            </option>
          ))}
        </select>

        {/* Font size */}
        <select
          className="h-8 px-2 rounded-lg border border-border-default bg-surface-white text-xs text-text-primary cursor-pointer hover:border-border-dark focus:outline-none focus:border-brand-primary max-w-[100px]"
          value={richText.fontSize}
          onChange={(e) => update({ fontSize: e.target.value })}
          title="Tamaño"
        >
          {FONT_SIZES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>

        <div className="w-[1px] h-5 bg-border-default mx-1 shrink-0" />

        {/* Bold */}
        <button
          type="button"
          className={`flex items-center justify-center w-8 h-8 rounded-md text-sm transition-colors shrink-0 ${richText.bold ? 'bg-brand-primary/10 text-brand-primary font-bold border border-brand-primary/20' : 'text-text-secondary hover:bg-surface-overlay hover:text-text-primary border border-transparent'}`}
          onClick={() => update({ bold: !richText.bold })}
          title="Negrita"
        >
          <strong>B</strong>
        </button>

        {/* Italic */}
        <button
          type="button"
          className={`flex items-center justify-center w-8 h-8 rounded-md text-sm transition-colors shrink-0 ${richText.italic ? 'bg-brand-primary/10 text-brand-primary border border-brand-primary/20' : 'text-text-secondary hover:bg-surface-overlay hover:text-text-primary border border-transparent'}`}
          onClick={() => update({ italic: !richText.italic })}
          title="Cursiva"
        >
          <em>I</em>
        </button>

        <div className="w-[1px] h-5 bg-border-default mx-1 shrink-0" />

        {/* Align left */}
        <button
          type="button"
          className={`flex items-center justify-center w-8 h-8 rounded-md text-sm transition-colors shrink-0 ${richText.align === 'left' ? 'bg-brand-primary/10 text-brand-primary border border-brand-primary/20' : 'text-text-secondary hover:bg-surface-overlay hover:text-text-primary border border-transparent'}`}
          onClick={() => update({ align: 'left' })}
          title="Alinear izquierda"
        >
          ≡
        </button>
        {/* Align center */}
        <button
          type="button"
          className={`flex items-center justify-center w-8 h-8 rounded-md text-sm transition-colors shrink-0 ${richText.align === 'center' ? 'bg-brand-primary/10 text-brand-primary border border-brand-primary/20' : 'text-text-secondary hover:bg-surface-overlay hover:text-text-primary border border-transparent'}`}
          onClick={() => update({ align: 'center' })}
          title="Centrar"
        >
          ☰
        </button>
        {/* Align right */}
        <button
          type="button"
          className={`flex items-center justify-center w-8 h-8 rounded-md text-sm transition-colors shrink-0 ${richText.align === 'right' ? 'bg-brand-primary/10 text-brand-primary border border-brand-primary/20' : 'text-text-secondary hover:bg-surface-overlay hover:text-text-primary border border-transparent'}`}
          onClick={() => update({ align: 'right' })}
          title="Alinear derecha"
        >
          ≡
        </button>

        <div className="w-[1px] h-5 bg-border-default mx-1 shrink-0" />

        {/* Color */}
        <div className="relative" ref={colorRef}>
          <button
            type="button"
            className="flex flex-col items-center justify-center w-8 h-8 rounded-md hover:bg-surface-overlay transition-colors border border-transparent shrink-0"
            onClick={() => setShowColorPicker((p) => !p)}
            title="Color de texto"
          >
            <span className="text-xs font-bold leading-none text-text-primary mb-0.5">A</span>
            <span className="w-4 h-[3px] rounded-full" style={{ background: richText.color }} />
          </button>
          
          {showColorPicker && (
            <div className="absolute top-[calc(100%+6px)] left-0 z-50 p-3 bg-surface-white border border-border-default rounded-xl shadow-xl w-52 flex flex-col gap-3">
              <div className="grid grid-cols-6 gap-2">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`w-6 h-6 rounded-full border-2 transition-transform hover:scale-110 ${richText.color === c ? 'border-brand-primary' : 'border-transparent'}`}
                    style={{ background: c, boxShadow: c === '#ffffff' ? 'inset 0 0 0 1px #e2e8f0' : undefined }}
                    onClick={() => { update({ color: c }); setShowColorPicker(false); }}
                    title={c}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-border-light">
                <label className="text-xs font-semibold text-text-secondary flex-1">Personalizado</label>
                <input
                  type="color"
                  className="w-8 h-7 p-0.5 border border-border-default rounded cursor-pointer shrink-0"
                  value={richText.color}
                  onChange={(e) => update({ color: e.target.value })}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      <textarea
        className="w-full p-4 bg-transparent border-none outline-none text-base text-text-primary placeholder:text-text-tertiary placeholder:italic resize-y min-h-[44px]"
        style={previewStyle}
        value={richText.text || ''}
        onChange={(e) => update({ text: e.target.value })}
        placeholder={placeholder || (type === 'heading' ? 'Escribe un encabezado...' : 'Escribe un párrafo...')}
        rows={type === 'heading' ? 1 : 3}
      />
    </div>
  );
}
