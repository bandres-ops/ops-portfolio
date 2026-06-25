import { useState, useRef } from 'react';
import './RichTextLabel.css';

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
    <div className="rich-label-editor">
      <div className="rich-label-toolbar">
        {/* Font family */}
        <select
          className="rich-toolbar-select"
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
          className="rich-toolbar-select rich-toolbar-select-sm"
          value={richText.fontSize}
          onChange={(e) => update({ fontSize: e.target.value })}
          title="Tamaño"
        >
          {FONT_SIZES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>

        <div className="rich-toolbar-sep" />

        {/* Bold */}
        <button
          type="button"
          className={`rich-toolbar-btn ${richText.bold ? 'rich-toolbar-btn-active' : ''}`}
          onClick={() => update({ bold: !richText.bold })}
          title="Negrita"
        >
          <strong>B</strong>
        </button>

        {/* Italic */}
        <button
          type="button"
          className={`rich-toolbar-btn ${richText.italic ? 'rich-toolbar-btn-active' : ''}`}
          onClick={() => update({ italic: !richText.italic })}
          title="Cursiva"
        >
          <em>I</em>
        </button>

        <div className="rich-toolbar-sep" />

        {/* Align left */}
        <button
          type="button"
          className={`rich-toolbar-btn ${richText.align === 'left' ? 'rich-toolbar-btn-active' : ''}`}
          onClick={() => update({ align: 'left' })}
          title="Alinear izquierda"
        >
          ≡
        </button>
        {/* Align center */}
        <button
          type="button"
          className={`rich-toolbar-btn ${richText.align === 'center' ? 'rich-toolbar-btn-active' : ''}`}
          onClick={() => update({ align: 'center' })}
          title="Centrar"
        >
          ☰
        </button>
        {/* Align right */}
        <button
          type="button"
          className={`rich-toolbar-btn ${richText.align === 'right' ? 'rich-toolbar-btn-active' : ''}`}
          onClick={() => update({ align: 'right' })}
          title="Alinear derecha"
        >
          ≡
        </button>

        <div className="rich-toolbar-sep" />

        {/* Color */}
        <div className="rich-color-wrapper" ref={colorRef}>
          <button
            type="button"
            className="rich-toolbar-btn rich-color-btn"
            onClick={() => setShowColorPicker((p) => !p)}
            title="Color de texto"
          >
            <span>A</span>
            <span className="rich-color-swatch" style={{ background: richText.color }} />
          </button>
          {showColorPicker && (
            <div className="rich-color-panel">
              <div className="rich-color-presets">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`rich-color-preset ${richText.color === c ? 'rich-color-preset-active' : ''}`}
                    style={{ background: c, border: c === '#ffffff' ? '1px solid #e2e8f0' : undefined }}
                    onClick={() => { update({ color: c }); setShowColorPicker(false); }}
                    title={c}
                  />
                ))}
              </div>
              <div className="rich-color-custom">
                <label>Personalizado</label>
                <input
                  type="color"
                  value={richText.color}
                  onChange={(e) => update({ color: e.target.value })}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      <textarea
        className="rich-label-input"
        style={previewStyle}
        value={richText.text || ''}
        onChange={(e) => update({ text: e.target.value })}
        placeholder={placeholder || (type === 'heading' ? 'Escribe un encabezado...' : 'Escribe un párrafo...')}
        rows={type === 'heading' ? 1 : 3}
      />
    </div>
  );
}
