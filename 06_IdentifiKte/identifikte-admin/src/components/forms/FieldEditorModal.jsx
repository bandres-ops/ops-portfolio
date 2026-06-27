import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import ConditionalLogicEditor from './ConditionalLogicEditor';
import RichTextLabel from './RichTextLabel';
import {
  getFieldKindLabel,
  normalizeFieldKey,
  parseOptionsText,
  stringifyOptionsText,
  INPUT_FIELD_TYPES,
  DISPLAY_FIELD_TYPES,
} from '../../utils/registrationFormSchema';

const cloneFieldForEditor = (field) => ({
  id: field.id || '',
  key: field.key || '',
  label: field.label || '',
  type: field.type || 'text',
  required: Boolean(field.required),
  placeholder: field.placeholder || '',
  helpText: field.helpText || '',
  optionsText: stringifyOptionsText(field.options || []),
  min: field.min ?? '',
  max: field.max ?? '',
  step: field.step ?? '',
  price: field.price ?? '',
  system: Boolean(field.system),
  logic: field.logic || null,
  richText: field.richText || null,
  accept: field.accept || 'image/*,.pdf',
});

const createEditorField = (form, fallbackId) => {
  const key = normalizeFieldKey(form.key || form.label || fallbackId);
  const normalizedType = [...INPUT_FIELD_TYPES, ...DISPLAY_FIELD_TYPES].includes(form.type)
    ? form.type
    : 'text';

  const base = {
    id: form.id || fallbackId,
    key,
    label: String(form.label || '').trim() || (DISPLAY_FIELD_TYPES.includes(normalizedType) ? 'Elemento' : 'Campo sin nombre'),
    type: normalizedType,
    required: Boolean(form.required),
    placeholder: String(form.placeholder || '').trim(),
    helpText: String(form.helpText || '').trim(),
    options: ['select', 'radio'].includes(normalizedType) ? parseOptionsText(form.optionsText) : [],
    min: form.min === '' || form.min == null ? null : Number(form.min),
    max: form.max === '' || form.max == null ? null : Number(form.max),
    step: form.step === '' || form.step == null ? null : Number(form.step),
    price: form.price === '' || form.price == null ? null : Number(form.price),
    system: Boolean(form.system),
    logic: form.logic || null,
    richText: form.richText || null,
  };

  if (normalizedType === 'file') {
    base.accept = form.accept || 'image/*,.pdf';
  }

  return base;
};

export default function FieldEditorModal({ field, allInputFields, onClose, onSave }) {
  const [form, setForm] = useState(() => cloneFieldForEditor(field));
  const [error, setError] = useState('');

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (form.type !== 'heading' && form.type !== 'paragraph' && !form.label.trim()) {
      setError('La etiqueta no puede estar vacía');
      return;
    }
    const result = createEditorField(form, field.id);
    onSave(result);
  };

  const isDisplay = DISPLAY_FIELD_TYPES.includes(form.type);

  return (
    <div className="builder-modal-overlay">
      <div className="builder-modal card">
        <div className="builder-modal-header">
          <div>
            <span className="builder-modal-kicker">Editor de campo</span>
            <h3>{field.system ? 'Campo del sistema' : isDisplay ? 'Elemento visual' : 'Campo personalizado'}</h3>
          </div>
          <button type="button" className="builder-icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {error && <div className="builder-alert builder-alert-error">{error}</div>}

        <form className="builder-editor-form" onSubmit={handleSubmit}>
          {!isDisplay && (
            <div className="builder-grid">
              <div className="builder-field">
                <label><span>Etiqueta</span></label>
                <input
                  type="text"
                  className="registration-control"
                  value={form.label}
                  onChange={(e) => setForm({ ...form, label: e.target.value })}
                  placeholder="Ej: Nombre de tu mascota"
                  autoFocus
                />
              </div>

              <div className="builder-field">
                <label><span>Key (Interno)</span></label>
                <input
                  type="text"
                  className="registration-control"
                  value={form.key}
                  onChange={(e) => setForm({ ...form, key: e.target.value })}
                  disabled={form.system}
                  placeholder="ej_nombre_mascota"
                />
                {form.system && <small>La key de los campos del sistema no se puede cambiar.</small>}
              </div>

              <div className="builder-field">
                <label><span>Tipo</span></label>
                <select
                  className="registration-control"
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                  disabled={form.system}
                >
                  <optgroup label="Entrada de datos">
                    <option value="text">Texto corto</option>
                    <option value="textarea">Texto largo</option>
                    <option value="number">Número</option>
                    <option value="date">Fecha</option>
                    <option value="file">Subir archivo (Img/PDF)</option>
                  </optgroup>
                  <optgroup label="Opciones">
                    <option value="select">Lista desplegable</option>
                    <option value="radio">Opción múltiple (Radio)</option>
                    <option value="checkbox">Casilla de verificación</option>
                  </optgroup>
                  <optgroup label="Visual">
                    <option value="heading">Encabezado</option>
                    <option value="paragraph">Párrafo de texto</option>
                  </optgroup>
                </select>
              </div>

              {!isDisplay && (
                <div className="builder-field-inline">
                  <input
                    type="checkbox"
                    id="req-checkbox"
                    checked={form.required}
                    onChange={(e) => setForm({ ...form, required: e.target.checked })}
                  />
                  <label htmlFor="req-checkbox">
                    <span>Requerido</span>
                  </label>
                </div>
              )}
            </div>
          )}

          {isDisplay && (
            <div className="builder-field">
              <label><span>Contenido ({form.type === 'heading' ? 'Encabezado' : 'Párrafo'})</span></label>
              <RichTextLabel
                value={form.richText}
                type={form.type}
                onChange={(rt) => setForm({ ...form, richText: rt, label: rt.text })}
              />
            </div>
          )}

          {form.type === 'file' && (
            <div className="builder-field builder-span-2">
              <label><span>Tipos permitidos (accept)</span></label>
              <input
                type="text"
                className="registration-control"
                value={form.accept || ''}
                onChange={(e) => setForm({ ...form, accept: e.target.value })}
                placeholder="Ej: image/*,.pdf"
              />
              <small>Formatos que el navegador dejará seleccionar separados por comas.</small>
            </div>
          )}

          {(form.type === 'select' || form.type === 'radio') && (
            <div className="builder-field builder-span-2">
              <label><span>Opciones (Una por línea)</span></label>
              <textarea
                className="registration-control builder-textarea"
                value={form.optionsText}
                onChange={(e) => setForm({ ...form, optionsText: e.target.value })}
                placeholder="valor_1|Etiqueta 1&#10;valor_2|Etiqueta 2|Precio"
              />
              <small>
                Formato: <code>valor|Etiqueta</code> o <code>valor|Etiqueta|Precio</code>. Si el usuario elige esta opción, el precio se sumará al total.
              </small>
            </div>
          )}

          {(form.type === 'checkbox' || form.type === 'number') && (
            <div className="builder-field">
              <label><span>Precio (Opcional)</span></label>
              <input
                type="number"
                className="registration-control"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                placeholder="Ej: 5000"
              />
              <small>{form.type === 'number' ? 'Se multiplicará por la cantidad ingresada.' : 'Se sumará al total si se marca.'}</small>
            </div>
          )}

          {!isDisplay && (
            <div className="builder-grid">
              <div className="builder-field">
                <label><span>Texto de ayuda (Opcional)</span></label>
                <input
                  type="text"
                  className="registration-control"
                  value={form.helpText}
                  onChange={(e) => setForm({ ...form, helpText: e.target.value })}
                  placeholder="Ej: Escribe tu nombre tal cual aparece en tu DNI"
                />
              </div>

              {form.type !== 'checkbox' && form.type !== 'file' && (
                <div className="builder-field">
                  <label><span>Placeholder (Opcional)</span></label>
                  <input
                    type="text"
                    className="registration-control"
                    value={form.placeholder}
                    onChange={(e) => setForm({ ...form, placeholder: e.target.value })}
                  />
                </div>
              )}

              {form.type === 'number' && (
                <>
                  <div className="builder-field">
                    <label><span>Mínimo</span></label>
                    <input
                      type="number"
                      className="registration-control"
                      value={form.min}
                      onChange={(e) => setForm({ ...form, min: e.target.value })}
                    />
                  </div>
                  <div className="builder-field">
                    <label><span>Máximo</span></label>
                    <input
                      type="number"
                      className="registration-control"
                      value={form.max}
                      onChange={(e) => setForm({ ...form, max: e.target.value })}
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {!form.system && (
            <ConditionalLogicEditor
              logic={form.logic}
              formFields={allInputFields}
              onChange={(logic) => setForm((current) => ({ ...current, logic }))}
            />
          )}

          <div className="builder-modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary">
              Guardar campo
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
