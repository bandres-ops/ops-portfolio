import { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import ConditionalLogicEditor from './ConditionalLogicEditor';
import RichTextLabel from './RichTextLabel';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import UpgradeCard from '../entitlements/UpgradeCard';
import {
  normalizeFieldKey,
  parseOptionsText,
  stringifyOptionsText,
  INPUT_FIELD_TYPES,
  DISPLAY_FIELD_TYPES,
  canDeleteRegistrationField,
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
  limit: field.limit ?? '',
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
    limit: form.limit === '' || form.limit == null ? null : parseInt(Number(form.limit)),
    system: Boolean(form.system),
    logic: form.logic || null,
    richText: form.richText || null,
  };

  if (normalizedType === 'file') {
    base.accept = form.accept || 'image/*,.pdf';
  }

  return base;
};

export default function FieldEditorModal({ field, allInputFields, onClose, onSave, onDelete, canDelete = true, fileUploadsAllowed = true, advancedFormsAllowed = true, historicalFileField = false }) {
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
    if (form.type === 'file' && !fileUploadsAllowed && !historicalFileField) {
      setError('Los campos de archivo requieren un plan con esta función.');
      return;
    }
    if (!advancedFormsAllowed && (form.logic || form.richText)) {
      setError('Esta configuración avanzada requiere un plan superior.');
      return;
    }
    if (form.type !== 'heading' && form.type !== 'paragraph' && !form.label.trim()) {
      setError('La etiqueta no puede estar vacía');
      return;
    }
    const result = createEditorField(form, field.id);
    onSave(result);
  };

  const isDisplay = DISPLAY_FIELD_TYPES.includes(form.type);
  const isProtectedField = !canDeleteRegistrationField(field);

  return (
    <div className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <Card className="w-full max-w-[760px] max-h-[90vh] overflow-y-auto bg-surface-elevated p-6 sm:p-8 shadow-2xl flex flex-col">
        <div className="flex items-start justify-between gap-4 mb-6 shrink-0">
          <div>
            <span className="block text-xs font-bold uppercase tracking-widest text-brand-primary mb-1">Editor de campo</span>
            <h3 className="text-xl font-bold text-text-primary">{field.system ? 'Campo del sistema' : isDisplay ? 'Elemento visual' : 'Campo personalizado'}</h3>
          </div>
          <button 
            type="button" 
            className="p-2 -mr-2 -mt-2 text-text-muted hover:text-text-primary rounded-lg hover:bg-surface-overlay transition-colors" 
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-semantic-error/10 border border-semantic-error/30 text-danger rounded-xl font-medium text-sm shrink-0">
            {error}
          </div>
        )}

        {historicalFileField && !error && (
          <div className="mb-6 rounded-xl border border-brand-primary/20 bg-brand-primary/5 p-4 text-sm text-text-secondary">
            Campo de archivo histÃ³rico: podÃ©s editar el formulario, pero su configuraciÃ³n tÃ©cnica se conserva para proteger respuestas existentes.
          </div>
        )}
        {isProtectedField && <div className="mb-5 rounded-xl border border-border bg-surface p-4 text-sm text-text-secondary">Este campo es necesario para identificar la inscripción o permitir el acceso del participante. No se puede quitar del formulario.</div>}

        <form className="flex flex-col gap-6" onSubmit={handleSubmit}>
          {!isDisplay && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold uppercase tracking-wider text-text-secondary">Etiqueta</label>
                <input
                  type="text"
                  className="w-full px-3 py-2 rounded-lg border border-border bg-surface-white text-text-primary focus:outline-none focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/20 text-sm"
                  value={form.label}
                  onChange={(e) => setForm({ ...form, label: e.target.value })}
                  placeholder="Ej: Nombre de tu mascota"
                  autoFocus
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold uppercase tracking-wider text-text-secondary">Key (Interno)</label>
                <input
                  type="text"
                  className="w-full px-3 py-2 rounded-lg border border-border bg-surface-white text-text-primary focus:outline-none focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/20 text-sm disabled:bg-surface-overlay disabled:text-text-tertiary disabled:cursor-not-allowed"
                  value={form.key}
                  onChange={(e) => setForm({ ...form, key: e.target.value })}
                  disabled={form.system || historicalFileField}
                  placeholder="ej_nombre_mascota"
                />
                {form.system && <small className="text-xs text-text-muted">La key de los campos del sistema no se puede cambiar.</small>}
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold uppercase tracking-wider text-text-secondary">Tipo</label>
                <select
                  className="w-full px-3 py-2 rounded-lg border border-border bg-surface-white text-text-primary focus:outline-none focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/20 text-sm disabled:bg-surface-overlay disabled:text-text-tertiary disabled:cursor-not-allowed"
                  value={form.type}
                  onChange={(e) => { if (e.target.value === 'file' && !fileUploadsAllowed) return; setForm({ ...form, type: e.target.value }); }}
                  disabled={form.system}
                >
                  <optgroup label="Entrada de datos">
                    <option value="text">Texto corto</option>
                    <option value="textarea">Texto largo</option>
                    <option value="number">Número</option>
                    <option value="date">Fecha</option>
                    <option value="file" disabled={!fileUploadsAllowed}>Subir archivo (Img/PDF){!fileUploadsAllowed ? ' · PRO' : ''}</option>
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
                {!fileUploadsAllowed && form.type !== 'file' && <UpgradeCard compact title="Campos de archivo" description="Adjuntá comprobantes y documentos en tus formularios con una función premium." />}
              </div>

              {!isDisplay && (
                <div className="flex items-center gap-2 self-end px-3 py-2.5 border border-border rounded-lg bg-surface-white h-[42px]">
                  <input
                    type="checkbox"
                    id="req-checkbox"
                    checked={form.required}
                    onChange={(e) => setForm({ ...form, required: e.target.checked })}
                    className="rounded text-brand-primary focus:ring-brand-primary cursor-pointer"
                  />
                  <label htmlFor="req-checkbox" className="text-sm font-semibold text-text-primary cursor-pointer select-none">
                    Requerido
                  </label>
                </div>
              )}
            </div>
          )}

          {isDisplay && advancedFormsAllowed && (
            <div className="flex flex-col gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-text-secondary">Contenido ({form.type === 'heading' ? 'Encabezado' : 'Párrafo'})</label>
              <RichTextLabel
                value={form.richText}
                type={form.type}
                onChange={(rt) => setForm({ ...form, richText: rt, label: rt.text })}
              />
            </div>
          )}
          {isDisplay && !advancedFormsAllowed && <UpgradeCard compact title="Contenido enriquecido" description="Encabezados y contenido con formato requieren formularios avanzados." />}

          {form.type === 'file' && (
            <div className="flex flex-col gap-2 md:col-span-2">
              {!fileUploadsAllowed && <UpgradeCard compact title="Campos de archivo" description="Adjuntá comprobantes y documentos en tus formularios con una función premium." />}
              <label className="text-xs font-bold uppercase tracking-wider text-text-secondary">Tipos permitidos (accept)</label>
              <input
                type="text"
                className="w-full px-3 py-2 rounded-lg border border-border bg-surface-white text-text-primary focus:outline-none focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/20 text-sm"
                value={form.accept || ''}
                onChange={(e) => setForm({ ...form, accept: e.target.value })}
                disabled={!fileUploadsAllowed || historicalFileField}
                placeholder="Ej: image/*,.pdf"
              />
              <small className="text-xs text-text-muted">Formatos que el navegador dejará seleccionar separados por comas.</small>
            </div>
          )}

          {(form.type === 'select' || form.type === 'radio') && (
            <div className="flex flex-col gap-2 md:col-span-2">
              <label className="text-xs font-bold uppercase tracking-wider text-text-secondary">Opciones (Una por línea)</label>
              <textarea
                className="w-full min-h-[110px] px-3 py-2 rounded-lg border border-border bg-surface-white text-text-primary focus:outline-none focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/20 text-sm resize-y"
                value={form.optionsText}
                onChange={(e) => setForm({ ...form, optionsText: e.target.value })}
                placeholder="Buenos Aires&#10;Córdoba&#10;Transporte|15000|100"
              />
              <small className="text-xs text-text-muted">
                Escribe una opción por línea. Para agregar costo y/o límite de cupos, agrega <code className="bg-surface px-1 rounded">|precio|cupos</code> al final (ej: <code className="bg-surface px-1 rounded">Transporte|15000|100</code>).
              </small>
            </div>
          )}

          {(form.type === 'checkbox' || form.type === 'number') && (
            <>
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold uppercase tracking-wider text-text-secondary">Precio (Opcional)</label>
                <input
                  type="number"
                  className="w-full px-3 py-2 rounded-lg border border-border bg-surface-white text-text-primary focus:outline-none focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/20 text-sm"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  placeholder="Ej: 5000"
                />
                <small className="text-xs text-text-muted">{form.type === 'number' ? 'Se multiplicará por la cantidad ingresada.' : 'Se sumará al total si se marca.'}</small>
              </div>
              
              {form.type === 'checkbox' && (
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-text-secondary">Cupos máximos (Opcional)</label>
                  <input
                    type="number"
                    className="w-full px-3 py-2 rounded-lg border border-border bg-surface-white text-text-primary focus:outline-none focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/20 text-sm"
                    value={form.limit}
                    onChange={(e) => setForm({ ...form, limit: e.target.value })}
                    placeholder="Ej: 100"
                  />
                  <small className="text-xs text-text-muted">Si se define, la opción se agotará al llegar a este límite.</small>
                </div>
              )}
            </>
          )}

          {!isDisplay && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold uppercase tracking-wider text-text-secondary">Texto de ayuda (Opcional)</label>
                <input
                  type="text"
                  className="w-full px-3 py-2 rounded-lg border border-border bg-surface-white text-text-primary focus:outline-none focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/20 text-sm"
                  value={form.helpText}
                  onChange={(e) => setForm({ ...form, helpText: e.target.value })}
                  placeholder="Ej: Escribe tu nombre tal cual aparece en tu DNI"
                />
              </div>

              {form.type !== 'checkbox' && form.type !== 'file' && (
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-text-secondary">Placeholder (Opcional)</label>
                  <input
                    type="text"
                    className="w-full px-3 py-2 rounded-lg border border-border bg-surface-white text-text-primary focus:outline-none focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/20 text-sm"
                    value={form.placeholder}
                    onChange={(e) => setForm({ ...form, placeholder: e.target.value })}
                  />
                </div>
              )}

              {form.type === 'number' && (
                <>
                  <div className="flex flex-col gap-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-text-secondary">Mínimo</label>
                    <input
                      type="number"
                      className="w-full px-3 py-2 rounded-lg border border-border bg-surface-white text-text-primary focus:outline-none focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/20 text-sm"
                      value={form.min}
                      onChange={(e) => setForm({ ...form, min: e.target.value })}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-text-secondary">Máximo</label>
                    <input
                      type="number"
                      className="w-full px-3 py-2 rounded-lg border border-border bg-surface-white text-text-primary focus:outline-none focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/20 text-sm"
                      value={form.max}
                      onChange={(e) => setForm({ ...form, max: e.target.value })}
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {!form.system && advancedFormsAllowed && (
            <ConditionalLogicEditor
              logic={form.logic}
              formFields={allInputFields}
              onChange={(logic) => setForm((current) => ({ ...current, logic }))}
            />
          )}
          {!form.system && !advancedFormsAllowed && <UpgradeCard compact title="Lógica condicional" description="Mostrá campos según las respuestas del asistente con formularios avanzados." />}

          <div className="flex flex-col sm:flex-row justify-between gap-3 pt-6 border-t border-border">
            {onDelete && canDelete && !historicalFileField ? <Button type="button" variant="danger" onClick={onDelete} className="sm:w-auto w-full justify-center"><Trash2 size={16} /> Eliminar campo</Button> : <span />}
            <Button type="button" variant="secondary" onClick={onClose} className="sm:w-auto w-full justify-center">
              Cancelar
            </Button>
            <Button type="submit" className="sm:w-auto w-full justify-center">
              Guardar campo
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
