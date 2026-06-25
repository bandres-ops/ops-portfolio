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
  Edit3,
  Loader2,
  Lock,
  Plus,
  Save,
  Trash2,
  X,
  Link,
  GripVertical,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import RegistrationField from '../components/forms/RegistrationField';
import ConditionalLogicEditor from '../components/forms/ConditionalLogicEditor';
import SectionNavigationEditor from '../components/forms/SectionNavigationEditor';
import RichTextLabel from '../components/forms/RichTextLabel';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import {
  normalizeSectionedSchema,
  createFieldTemplate,
  createSectionTemplate,
  getFieldKindLabel,
  normalizeFieldKey,
  parseOptionsText,
  stringifyOptionsText,
  buildInitialRegistrationValues,
  evaluateFieldLogic,
  evaluateSectionNavigation,
  getAllInputFields,
  INPUT_FIELD_TYPES,
  DISPLAY_FIELD_TYPES,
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

function FieldEditorModal({ field, allInputFields, onClose, onSave }) {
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

  const isDisplay = DISPLAY_FIELD_TYPES.includes(field.type);

  return (
    <div ref={setNodeRef} style={style} className={`builder-field-card ${isDragging ? 'is-dragging' : ''}`}>
      <div className="builder-field-card-drag-handle" {...attributes} {...listeners}>
        <GripVertical size={16} />
      </div>
      <div className="builder-field-card-content">
        <div className="builder-field-card-head">
          <div>
            <strong>{field.label}</strong>
            {!isDisplay && <span>{field.key} · {getFieldKindLabel(field.type)}</span>}
            {isDisplay && <span>{getFieldKindLabel(field.type)}</span>}
          </div>
          <div className="builder-field-card-badges">
            {field.system && <span className="builder-lock"><Lock size={12} /> Sistema</span>}
            {!isDisplay && <span className="builder-pill">{field.required ? 'Requerido' : 'Opcional'}</span>}
          </div>
        </div>

        <div className="builder-field-card-actions">
          <button type="button" className="builder-mini-btn" onClick={() => onEdit(field, index)}>
            <Edit3 size={14} /> Editar
          </button>
          {!field.system && (
            <button
              type="button"
              className="builder-mini-btn builder-mini-btn-danger"
              onClick={() => onDelete(index)}
            >
              <Trash2 size={14} /> Eliminar
            </button>
          )}
        </div>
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
  const [editorSectionIndex, setEditorSectionIndex] = useState(null);
  const [editorFieldIndex, setEditorFieldIndex] = useState(null);
  const [previewSectionIndex, setPreviewSectionIndex] = useState(0);
  const [showPaymentConfig, setShowPaymentConfig] = useState(false);

  const fetchSchema = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/api/events/${eventId}/form-schema`);
      const payload = data?.data?.registrationFormSchema;
      setSlug(data?.data?.slug || '');
      if (payload) {
        setSchema(normalizeSectionedSchema(payload));
      } else {
        setError('El servidor devolvió un esquema vacío.');
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Error al cargar el esquema del formulario.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSchema();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId]);

  const handleSaveSchema = async () => {
    setSaving(true);
    try {
      await api.put(`/api/events/${eventId}/form-schema`, { registrationFormSchema: schema });
      toast.success('Formulario guardado', 'Los cambios se publicaron con éxito.');
    } catch (err) {
      toast.error('Error', err.response?.data?.error?.message || 'No se pudo guardar el esquema.');
    } finally {
      setSaving(false);
    }
  };

  const copyPublicLink = () => {
    if (!slug) return;
    const url = `${window.location.origin}/events/${slug}`;
    navigator.clipboard.writeText(url).then(() => {
      toast.success('Enlace copiado', 'El enlace público se copió al portapapeles.');
    });
  };

  // --- DND Logic ---
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event, sectionIndex) => {
    const { active, over } = event;
    if (!over) return;

    if (active.id !== over.id) {
      setSchema((prev) => {
        const next = structuredClone(prev);
        const section = next.sections[sectionIndex];
        const oldIndex = section.fields.findIndex((f) => f.id === active.id);
        const newIndex = section.fields.findIndex((f) => f.id === over.id);
        section.fields = arrayMove(section.fields, oldIndex, newIndex);
        return next;
      });
    }
  };

  // --- Section Management ---
  const addSection = () => {
    setSchema((prev) => {
      const next = structuredClone(prev);
      next.sections.push(createSectionTemplate(next.sections.length));
      return next;
    });
  };

  const removeSection = (sectionIndex) => {
    if (schema.sections.length <= 1) return;
    setSchema((prev) => {
      const next = structuredClone(prev);
      // Move fields from deleted section to the previous section (except display fields)
      const fieldsToKeep = next.sections[sectionIndex].fields.filter(f => !DISPLAY_FIELD_TYPES.includes(f.type));
      if (sectionIndex > 0) {
        next.sections[sectionIndex - 1].fields.push(...fieldsToKeep);
      } else {
        next.sections[1].fields.unshift(...fieldsToKeep);
      }
      next.sections.splice(sectionIndex, 1);
      return next;
    });
    if (previewSectionIndex >= schema.sections.length - 1) {
      setPreviewSectionIndex(Math.max(0, schema.sections.length - 2));
    }
  };

  const updateSection = (sectionIndex, patch) => {
    setSchema((prev) => {
      const next = structuredClone(prev);
      next.sections[sectionIndex] = { ...next.sections[sectionIndex], ...patch };
      return next;
    });
  };

  // --- Field Management ---
  const handleAddField = (sectionIndex) => {
    setEditorSectionIndex(sectionIndex);
    setEditorFieldIndex(null);
    const newField = createFieldTemplate('text', schema.sections[sectionIndex].fields.length);
    setEditorField(newField);
  };

  const handleEditField = (sectionIndex, field, fieldIndex) => {
    setEditorSectionIndex(sectionIndex);
    setEditorFieldIndex(fieldIndex);
    setEditorField(field);
  };

  const handleDeleteField = (sectionIndex, fieldIndex) => {
    setSchema((prev) => {
      const next = structuredClone(prev);
      next.sections[sectionIndex].fields.splice(fieldIndex, 1);
      return next;
    });
  };

  const onSaveField = (updatedField) => {
    setSchema((prev) => {
      const next = structuredClone(prev);
      if (editorFieldIndex === null) {
        next.sections[editorSectionIndex].fields.push(updatedField);
      } else {
        next.sections[editorSectionIndex].fields[editorFieldIndex] = updatedField;
      }
      return next;
    });
    setEditorField(null);
  };

  // --- Preview Helpers ---
  const allInputFields = useMemo(() => schema ? getAllInputFields(schema) : [], [schema]);
  const previewData = useMemo(() => schema ? buildInitialRegistrationValues(schema) : {}, [schema]);

  if (loading) {
    return (
      <div className="layout">
        <Sidebar />
        <main className="main-content">
          <div className="builder-loading card">
            <Loader2 size={18} className="spinner" />
            Cargando constructor...
          </div>
        </main>
      </div>
    );
  }

  if (error && !schema) {
    return (
      <div className="layout">
        <Sidebar />
        <main className="main-content">
          <div className="builder-alert builder-alert-error">
            <AlertCircle size={18} />
            {error}
          </div>
        </main>
      </div>
    );
  }

  const activeSection = schema.sections[previewSectionIndex] || schema.sections[0];

  return (
    <div className="layout">
      {showPaymentConfig && (
        <div className="builder-modal-overlay">
          <div className="builder-modal card">
            <div className="builder-modal-header">
              <div>
                <span className="builder-modal-kicker">Checkout</span>
                <h3>Configuración de Pagos</h3>
              </div>
              <button type="button" className="builder-icon-btn" onClick={() => setShowPaymentConfig(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="builder-editor-form">
              <div className="builder-field">
                <label><span>Instrucciones de depósito (CBU, Alias, Banco)</span></label>
                <textarea
                  className="registration-control builder-textarea"
                  value={schema.paymentInfo || ''}
                  onChange={(e) => setSchema({ ...schema, paymentInfo: e.target.value })}
                  placeholder="Ej: Transferir a CBU 123... Alias: mi.evento"
                  style={{ minHeight: '120px' }}
                />
                <small>Estas instrucciones aparecerán automáticamente al final del formulario si el total a pagar es mayor a $0.</small>
              </div>
              <div className="builder-modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setShowPaymentConfig(false)}>Cerrar</button>
              </div>
            </div>
          </div>
        </div>
      )}

      <Sidebar />
      <main className="main-content form-builder-main">
        <div className="builder-hero">
          <div>
            <span className="builder-kicker">Constructor Estilo Google Forms</span>
            <h1>Configurar Formulario</h1>
          </div>
          <div className="builder-actions">
            <button type="button" className="btn-secondary" onClick={() => setShowPaymentConfig(true)}>
              Datos de Pago
            </button>
            <button type="button" className="btn-secondary" onClick={fetchSchema} disabled={loading || saving}>
              Recargar
            </button>
            <button type="button" className="btn-secondary" onClick={copyPublicLink} disabled={!slug}>
              <Link size={14} style={{ marginRight: '6px' }} />
              Copiar enlace
            </button>
            <button type="button" className="btn-primary" onClick={handleSaveSchema} disabled={loading || saving}>
              {saving ? <Loader2 size={16} className="spinner" /> : <Save size={16} />}
              {saving ? 'Guardando...' : 'Publicar'}
            </button>
          </div>
        </div>

        <div className="builder-grid-layout">
          {/* LEFT: Builder */}
          <div className="builder-column">
            {schema.sections.map((section, sIndex) => (
              <div key={section.id} className="builder-section-card card">
                <div className="builder-section-card-header">
                  <div className="builder-section-title-editor">
                    <input
                      type="text"
                      className="builder-section-title-input"
                      value={section.title}
                      onChange={(e) => updateSection(sIndex, { title: e.target.value })}
                      placeholder="Título de la sección"
                    />
                    <input
                      type="text"
                      className="builder-section-desc-input"
                      value={section.description}
                      onChange={(e) => updateSection(sIndex, { description: e.target.value })}
                      placeholder="Descripción opcional"
                    />
                  </div>
                  {schema.sections.length > 1 && (
                    <button
                      type="button"
                      className="builder-icon-btn builder-mini-btn-danger"
                      onClick={() => removeSection(sIndex)}
                      title="Eliminar sección"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>

                <div className="builder-field-list">
                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={(e) => handleDragEnd(e, sIndex)}
                  >
                    <SortableContext items={section.fields.map((f) => f.id)} strategy={verticalListSortingStrategy}>
                      {section.fields.map((field, fIndex) => (
                        <SortableFieldCard
                          key={field.id}
                          field={field}
                          index={fIndex}
                          onEdit={(f, i) => handleEditField(sIndex, f, i)}
                          onDelete={(i) => handleDeleteField(sIndex, i)}
                        />
                      ))}
                    </SortableContext>
                  </DndContext>

                  <button type="button" className="builder-add-field-btn" onClick={() => handleAddField(sIndex)}>
                    <Plus size={16} /> Añadir campo o texto
                  </button>
                </div>

                <div className="builder-section-nav-wrapper">
                  <SectionNavigationEditor
                    navigation={section.navigation}
                    sections={schema.sections}
                    currentSectionId={section.id}
                    allFields={allInputFields}
                    onChange={(nav) => updateSection(sIndex, { navigation: nav })}
                  />
                </div>
              </div>
            ))}

            <button type="button" className="builder-add-section-btn card" onClick={addSection}>
              <Plus size={18} /> Añadir nueva sección
            </button>
          </div>

          {/* RIGHT: Real-time Preview */}
          <div className="builder-column builder-column-sticky">
            <div className="builder-preview-card">
              <div className="builder-preview-header">
                <h3>Vista previa pública</h3>
                <span className="builder-preview-badge">Sección {previewSectionIndex + 1} de {schema.sections.length}</span>
              </div>
              <p className="builder-preview-helper">Interactúa para probar la lógica condicional.</p>
              
              <div className="builder-preview-form-wrapper">
                {activeSection.title && <h2 className="builder-preview-section-title">{activeSection.title}</h2>}
                {activeSection.description && <p className="builder-preview-section-desc">{activeSection.description}</p>}
                
                <div className="builder-preview-form">
                  {activeSection.fields
                    .filter((field) => evaluateFieldLogic(field.logic, previewData))
                    .map((field) => (
                      <RegistrationField
                        key={field.id}
                        field={field}
                        value={previewData[field.key]}
                        disabled={true}
                        showSystemBadge={true}
                      />
                  ))}
                </div>

                <div className="builder-preview-actions">
                  {previewSectionIndex > 0 && (
                    <button type="button" className="btn-secondary" onClick={() => setPreviewSectionIndex(previewSectionIndex - 1)}>
                      Atrás
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      const nextNav = evaluateSectionNavigation(activeSection.navigation, previewData);
                      if (nextNav === 'submit') {
                        toast.success('Formulario simulado', 'Se enviaría la inscripción.');
                      } else if (nextNav === 'next') {
                        if (previewSectionIndex < schema.sections.length - 1) setPreviewSectionIndex(previewSectionIndex + 1);
                      } else {
                        const targetIdx = schema.sections.findIndex(s => s.id === nextNav);
                        if (targetIdx !== -1) setPreviewSectionIndex(targetIdx);
                      }
                    }}
                  >
                    Siguiente
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {editorField && (
        <FieldEditorModal
          field={editorField}
          allInputFields={allInputFields}
          onClose={() => setEditorField(null)}
          onSave={onSaveField}
        />
      )}
    </div>
  );
}
