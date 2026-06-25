import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Edit3,
  Loader2,
  Lock,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
  Link,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import RegistrationField from '../components/forms/RegistrationField';
import ConditionalLogicEditor from '../components/forms/ConditionalLogicEditor';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import {
  buildInitialRegistrationValues,
  createFieldTemplate,
  getFieldKindLabel,
  normalizeFieldKey,
  normalizeRegistrationFormSchema,
  parseOptionsText,
  stringifyOptionsText,
} from '../utils/registrationFormSchema';
import './EventFormBuilderPage.css';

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
  system: Boolean(field.system),
  logic: field.logic || null,
});

const createEditorField = (form, fallbackId) => {
  const key = normalizeFieldKey(form.key || form.label || fallbackId);
  const normalizedType = ['text', 'textarea', 'select', 'checkbox', 'radio', 'date', 'number', 'file'].includes(form.type)
    ? form.type
    : 'text';

  return {
    id: form.id || fallbackId,
    key,
    label: String(form.label || '').trim() || 'Campo sin nombre',
    type: normalizedType,
    required: Boolean(form.required),
    placeholder: String(form.placeholder || '').trim(),
    helpText: String(form.helpText || '').trim(),
    options: ['select', 'radio'].includes(normalizedType) ? parseOptionsText(form.optionsText) : [],
    min: form.min === '' || form.min == null ? null : Number(form.min),
    max: form.max === '' || form.max == null ? null : Number(form.max),
    step: form.step === '' || form.step == null ? null : Number(form.step),
    system: Boolean(form.system),
    logic: form.logic || null,
  };
};

function FieldEditorModal({ field, schema, onClose, onSave }) {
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

  const updateField = (key) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setForm((current) => ({ ...current, [key]: value }));
    setError('');
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const nextField = createEditorField(form, field.id || crypto.randomUUID());

    if (!nextField.key) {
      setError('El campo necesita una key valida.');
      return;
    }

    if (!nextField.label) {
      setError('El campo necesita un nombre visible.');
      return;
    }

    if ((nextField.type === 'select' || nextField.type === 'radio') && nextField.options.length === 0) {
      setError('Select y radio necesitan al menos una opcion.');
      return;
    }

    onSave(nextField);
  };

  return (
    <div className="builder-modal-overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="builder-modal card">
        <div className="builder-modal-header">
          <div>
            <div className="builder-modal-kicker">Editor de campo</div>
            <h3>{field.system ? 'Campo del sistema' : 'Campo personalizado'}</h3>
          </div>
          <button type="button" className="builder-icon-btn" onClick={onClose} aria-label="Cerrar editor">
            <X size={18} />
          </button>
        </div>

        {error ? (
          <div className="builder-alert builder-alert-error">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        ) : null}

        <form className="builder-editor-form" onSubmit={handleSubmit}>
          <div className="builder-grid">
            <label className="builder-field">
              <span>Etiqueta</span>
              <input className="input-field" value={form.label} onChange={updateField('label')} />
            </label>

            <label className="builder-field">
              <span>Key</span>
              <input
                className="input-field"
                value={form.key}
                onChange={updateField('key')}
                disabled={field.system}
                placeholder="snake_case"
              />
            </label>

            <label className="builder-field">
              <span>Tipo</span>
              <select className="input-field" value={form.type} onChange={updateField('type')} disabled={field.system}>
                {['text', 'textarea', 'select', 'checkbox', 'radio', 'date', 'number'].map((type) => (
                  <option key={type} value={type}>
                    {getFieldKindLabel(type)}
                  </option>
                ))}
              </select>
            </label>

            <label className="builder-field builder-field-inline">
              <input type="checkbox" checked={form.required} onChange={updateField('required')} />
              <span>Requerido</span>
            </label>
          </div>

          <div className="builder-grid">
            <label className="builder-field builder-span-2">
              <span>Placeholder</span>
              <input className="input-field" value={form.placeholder} onChange={updateField('placeholder')} />
            </label>

            <label className="builder-field builder-span-2">
              <span>Ayuda</span>
              <textarea
                className="input-field builder-textarea"
                rows={3}
                value={form.helpText}
                onChange={updateField('helpText')}
              />
            </label>
          </div>

          {(form.type === 'select' || form.type === 'radio') && (
            <label className="builder-field">
              <span>Opciones</span>
              <textarea
                className="input-field builder-textarea"
                rows={5}
                value={form.optionsText}
                onChange={updateField('optionsText')}
                placeholder="valor|Etiqueta 1
valor_2|Etiqueta 2"
              />
              <small>Usa una linea por opcion con el formato `valor|Etiqueta`.</small>
            </label>
          )}

          {form.type === 'number' && (
            <div className="builder-grid">
              <label className="builder-field">
                <span>Minimo</span>
                <input className="input-field" type="number" value={form.min} onChange={updateField('min')} />
              </label>
              <label className="builder-field">
                <span>Maximo</span>
                <input className="input-field" type="number" value={form.max} onChange={updateField('max')} />
              </label>
              <label className="builder-field">
                <span>Step</span>
                <input className="input-field" type="number" step="any" value={form.step} onChange={updateField('step')} />
              </label>
            </div>
          )}

          {!field.system && schema && (
            <ConditionalLogicEditor
              logic={form.logic}
              formFields={schema.fields}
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

function SortableFieldCard({ field, index, onEdit, onDelete }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: field.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 1 : 0,
    opacity: isDragging ? 0.5 : 1,
    position: 'relative',
  };

  return (
    <div ref={setNodeRef} style={style} className="builder-field-card">
      <div className="builder-field-card-head">
        <div>
          <strong>{field.label}</strong>
          <span>{field.key} · {getFieldKindLabel(field.type)}</span>
        </div>
        <span className="builder-pill">{field.required ? 'Requerido' : 'Opcional'}</span>
      </div>

      <div className="builder-field-card-actions">
        <button
          type="button"
          className="builder-mini-btn"
          style={{ cursor: 'grab' }}
          {...attributes}
          {...listeners}
        >
          <ArrowUp size={14} />
          Mover
        </button>
        <button type="button" className="builder-mini-btn" onClick={() => onEdit(field, index)}>
          <Edit3 size={14} />
          Editar
        </button>
        <button
          type="button"
          className="builder-mini-btn builder-mini-btn-danger"
          onClick={() => onDelete(index)}
        >
          <Trash2 size={14} />
          Eliminar
        </button>
      </div>
    </div>
  );
}

export default function EventFormBuilderPage() {
  const { eventId } = useParams();
  const toast = useToast();
  const [schema, setSchema] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [slug, setSlug] = useState('');
  const [editorField, setEditorField] = useState(null);
  const [editorMode, setEditorMode] = useState('create');
  const [editorIndex, setEditorIndex] = useState(null);
  const [editorScope, setEditorScope] = useState('custom');

  const normalizedSchema = useMemo(() => normalizeRegistrationFormSchema(schema), [schema]);
  const systemFields = useMemo(() => normalizedSchema.fields.filter((field) => field.system), [normalizedSchema]);
  const customFields = useMemo(() => normalizedSchema.fields.filter((field) => !field.system), [normalizedSchema]);
  const previewValues = useMemo(() => buildInitialRegistrationValues(normalizedSchema), [normalizedSchema]);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event) => {
    const { active, over } = event;

    if (active.id !== over.id) {
      const oldIndex = customFields.findIndex((f) => f.id === active.id);
      const newIndex = customFields.findIndex((f) => f.id === over.id);
      
      const nextCustomFields = arrayMove(customFields, oldIndex, newIndex);
      applySchema(systemFields, nextCustomFields);
    }
  };

  const fetchSchema = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/api/events/${eventId}/form-schema`);
      setSchema(data?.data?.registrationFormSchema || null);
      if (data?.data?.slug) setSlug(data.data.slug);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'No pudimos cargar el constructor del formulario.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSchema();
  }, [eventId]);

  const applySchema = (nextSystemFields, nextCustomFields) => {
    const nextSchema = normalizeRegistrationFormSchema({
      ...normalizedSchema,
      fields: [...nextSystemFields, ...nextCustomFields].map((field, index) => ({
        ...field,
        order: index,
      })),
    });
    setSchema(nextSchema);
  };

  const handleAddField = () => {
    const nextField = createFieldTemplate('text', customFields.length);
    setEditorField(nextField);
    setEditorMode('create');
    setEditorIndex(customFields.length);
    setEditorScope('custom');
  };

  const handleEditField = (field, index) => {
    setEditorField(field);
    setEditorMode('edit');
    setEditorIndex(index);
    setEditorScope(field.system ? 'system' : 'custom');
  };

  const handleSaveField = (nextField) => {
    if (editorScope === 'system') {
      const nextSystemFields = systemFields.map((field) =>
        field.id === nextField.id
          ? {
              ...field,
              ...nextField,
              id: field.id,
              key: field.key,
              type: field.type,
              system: true,
              locked: true,
            }
          : field
      );

      applySchema(nextSystemFields, customFields);
      setEditorField(null);
      return;
    }

    const nextCustomFields = [...customFields];
    if (editorMode === 'edit' && editorIndex != null) {
      nextCustomFields[editorIndex] = {
        ...nextCustomFields[editorIndex],
        ...nextField,
        system: false,
        locked: false,
      };
    } else {
      nextCustomFields.push({
        ...nextField,
        system: false,
        locked: false,
      });
    }

    applySchema(systemFields, nextCustomFields);
    setEditorField(null);
  };

  const handleDeleteField = (index) => {
    const nextCustomFields = customFields.filter((_, currentIndex) => currentIndex !== index);
    applySchema(systemFields, nextCustomFields);
  };

  const moveField = (index, direction) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= customFields.length) return;

    const nextCustomFields = [...customFields];
    const [currentField] = nextCustomFields.splice(index, 1);
    nextCustomFields.splice(nextIndex, 0, currentField);
    applySchema(systemFields, nextCustomFields);
  };

  const handleSaveSchema = async () => {
    setSaving(true);
    setError('');
    try {
      const { data } = await api.put(`/api/events/${eventId}/form-schema`, {
        registrationFormSchema: normalizedSchema,
      });
      setSchema(data?.data?.registrationFormSchema || normalizedSchema);
      toast.success('El formulario del evento se guardo correctamente.');
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'No pudimos guardar el formulario.';
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const duplicateKeys = useMemo(() => {
    const seen = new Set();
    const duplicates = new Set();
    for (const field of normalizedSchema.fields) {
      if (seen.has(field.key)) {
        duplicates.add(field.key);
      }
      seen.add(field.key);
    }
    return duplicates;
  }, [normalizedSchema]);

  return (
    <div className="layout">
      <Sidebar eventId={eventId} />
      <main className="main-content form-builder-main">
        <div className="builder-hero card">
          <div>
            <div className="builder-kicker">
              <Sparkles size={14} />
              Constructor de formularios
            </div>
            <h1 className="page-title">Formulario dinamico por evento</h1>
            <p className="page-subtitle">
              Administra campos, opciones y orden sin tocar JSON manualmente. El formulario publico se
              genera automaticamente desde este schema.
            </p>
          </div>

            <div className="builder-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  const url = `${window.location.origin}/event/${slug}`;
                  navigator.clipboard.writeText(url);
                  toast.success('Enlace publico copiado al portapapeles');
                }}
                disabled={!slug}
              >
                <Link size={16} style={{ marginRight: '4px' }} />
                Copiar enlace
              </button>
              <button type="button" className="btn-secondary" onClick={fetchSchema} disabled={loading || saving}>
                Recargar
              </button>
              <button type="button" className="btn-primary" onClick={handleAddField} disabled={loading || saving}>
              <Plus size={16} />
              Agregar campo
            </button>
            <button type="button" className="btn-primary" onClick={handleSaveSchema} disabled={loading || saving}>
              {saving ? <Loader2 size={16} className="spinner" /> : <Save size={16} />}
              {saving ? 'Guardando...' : 'Guardar schema'}
            </button>
          </div>
        </div>

        {error ? (
          <div className="builder-alert builder-alert-error">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        ) : null}

        {duplicateKeys.size > 0 ? (
          <div className="builder-alert builder-alert-warn">
            <AlertCircle size={16} />
            <span>Hay keys duplicadas en el schema: {Array.from(duplicateKeys).join(', ')}.</span>
          </div>
        ) : null}

        {loading ? (
          <div className="builder-loading card">
            <Loader2 size={18} className="spinner" />
            Cargando constructor...
          </div>
        ) : (
          <div className="builder-grid-layout">
            <section className="builder-column card">
              <div className="builder-column-header">
                <div>
                  <h2>Campos del formulario</h2>
                  <p>Los campos base vienen bloqueados. Los personalizados se pueden editar, reordenar o eliminar.</p>
                </div>
                <div className="builder-column-badge">{normalizedSchema.fields.length} campos</div>
              </div>

              <div className="builder-section">
                <div className="builder-section-title">
                  <span>Campos fijos</span>
                </div>
                <div className="builder-field-list">
                  {systemFields.map((field) => (
                    <div key={field.id} className="builder-field-card">
                      <div className="builder-field-card-head">
                        <div>
                          <strong>{field.label}</strong>
                          <span>{field.key} · {getFieldKindLabel(field.type)}</span>
                        </div>
                        <span className="builder-lock">
                          <Lock size={13} />
                          Sistema
                        </span>
                      </div>
                      <div className="builder-field-card-actions">
                        <button
                          type="button"
                          className="builder-mini-btn"
                          onClick={() => handleEditField(field, systemFields.indexOf(field))}
                        >
                          <Edit3 size={14} />
                          Editar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="builder-section">
                <div className="builder-section-title">
                  <span>Campos personalizados</span>
                </div>
                <div className="builder-field-list">
                  {customFields.length === 0 ? (
                    <div className="builder-empty">Aun no agregaste campos personalizados.</div>
                  ) : (
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragEnd={handleDragEnd}
                    >
                      <SortableContext
                        items={customFields.map((f) => f.id)}
                        strategy={verticalListSortingStrategy}
                      >
                        {customFields.map((field, index) => (
                          <SortableFieldCard
                            key={field.id}
                            field={field}
                            index={index}
                            onEdit={handleEditField}
                            onDelete={handleDeleteField}
                          />
                        ))}
                      </SortableContext>
                    </DndContext>
                  )}
                </div>
              </div>
            </section>

            <section className="builder-column card builder-preview-column">
              <div className="builder-column-header">
                <div>
                  <h2>Vista previa publica</h2>
                  <p>La misma estructura que se renderiza en la pagina publica del evento.</p>
                </div>
                <div className="builder-column-badge builder-column-badge-soft">
                  {normalizedSchema.submitLabel || 'Enviar inscripcion'}
                </div>
              </div>

              <div className="builder-preview-card">
                <div className="builder-preview-form">
                  {normalizedSchema.fields.map((field) => (
                    <RegistrationField
                      key={field.id}
                      field={field}
                      value={previewValues[field.key]}
                      disabled
                      showSystemBadge
                    />
                  ))}
                </div>
              </div>
            </section>
          </div>
        )}

        {editorField && (
          <FieldEditorModal
            field={editorField}
            schema={normalizedSchema}
            onClose={() => setEditorField(null)}
            onSave={handleSaveField}
          />
        )}
      </main>
    </div>
  );
}
