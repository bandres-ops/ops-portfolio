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

import FieldEditorModal from '../components/forms/FieldEditorModal';
import SortableFieldCard from '../components/forms/SortableFieldCard';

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
      toast.success('Formulario guardado. Los cambios se publicaron con éxito.');
    } catch (err) {
      toast.error('Error: ' + (err.response?.data?.error?.message || 'No se pudo guardar el esquema.'));
    } finally {
      setSaving(false);
    }
  };

  const copyPublicLink = () => {
    if (!slug) return;
    const url = `${window.location.origin}/public/event/${slug}`;
    navigator.clipboard.writeText(url).then(() => {
      toast.success('Enlace copiado al portapapeles.');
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
                        toast.success('Formulario simulado: Se enviaría la inscripción.');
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
