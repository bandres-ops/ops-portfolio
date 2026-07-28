import { useEffect, useMemo, useState, useRef } from 'react';
import { useParams } from 'react-router-dom';
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import DOMPurify from 'dompurify';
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
  Download,
  Upload,
} from 'lucide-react';

import { Sidebar } from '../components/layout/Sidebar';
import RegistrationField from '../components/forms/RegistrationField';
import SectionNavigationEditor from '../components/forms/SectionNavigationEditor';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';

import {
  normalizeSectionedSchema,
  createFieldTemplate,
  createSectionTemplate,
  buildInitialRegistrationValues,
  evaluateFieldLogic,
  evaluateSectionNavigation,
  getAllInputFields,
  DISPLAY_FIELD_TYPES,
} from '../utils/registrationFormSchema';

import FieldEditorModal from '../components/forms/FieldEditorModal';
import SortableFieldCard from '../components/forms/SortableFieldCard';
import CouponsConfigModal from '../components/forms/CouponsConfigModal';
import { Tag as TagIcon } from 'lucide-react';

export default function EventFormBuilderPage() {
  const { eventId } = useParams();
  const toast = useToast();
  const [schema, setSchema] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [slug, setSlug] = useState('');
  const [eventName, setEventName] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  
  const [editorField, setEditorField] = useState(null);
  const [editorSectionIndex, setEditorSectionIndex] = useState(null);
  const [editorFieldIndex, setEditorFieldIndex] = useState(null);
  const [previewSectionIndex, setPreviewSectionIndex] = useState(0);
  const [showPaymentConfig, setShowPaymentConfig] = useState(false);
  const [showCouponsConfig, setShowCouponsConfig] = useState(false);
  
  const fileInputRef = useRef(null);

  const fetchSchema = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/api/events/${eventId}/form-schema`);
      const payload = data?.data?.registrationFormSchema;
      setSlug(data?.data?.slug || '');
      setEventName(data?.data?.name || '');
      setCoverUrl(data?.data?.coverUrl || '');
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

  const handleExportSchema = () => {
    if (!schema) return;
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(schema, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href",     dataStr);
    downloadAnchorNode.setAttribute("download", `plantilla-formulario-${slug || 'evento'}.json`);
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  const handleImportSchema = (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const json = JSON.parse(e.target.result);
        const normalized = normalizeSectionedSchema(json);
        setSchema(normalized);
        setPreviewSectionIndex(0);
        toast.success('Plantilla importada con éxito. Recuerda Publicar para guardar los cambios.');
      } catch (err) {
        console.error(err);
        toast.error('El archivo no es una plantilla válida.');
      }
    };
    reader.readAsText(file);
    event.target.value = ''; // Reset input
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
      <div className="flex min-h-screen bg-surface-overlay">
        <Sidebar eventId={eventId} />
        <main className="flex-1 min-w-0 p-4 md:p-8 flex items-center justify-center">
          <div className="flex items-center gap-3 px-6 py-4 bg-surface-white rounded-xl shadow-sm border border-border-light text-text-secondary font-medium">
            <Loader2 size={18} className="animate-spin text-brand-primary" />
            Cargando constructor...
          </div>
        </main>
      </div>
    );
  }

  if (error && !schema) {
    return (
      <div className="flex min-h-screen bg-surface-overlay">
        <Sidebar eventId={eventId} />
        <main className="flex-1 min-w-0 p-4 md:p-8 flex items-center justify-center">
          <div className="flex items-center gap-3 px-6 py-4 bg-semantic-error/10 text-semantic-error border border-semantic-error/30 rounded-xl font-medium">
            <AlertCircle size={20} />
            {error}
          </div>
        </main>
      </div>
    );
  }

  const activeSection = schema.sections[previewSectionIndex] || schema.sections[0];

  return (
    <div className="flex h-screen bg-surface-overlay page-transition-enter relative overflow-hidden">
      {/* Checkout Config Modal */}
      {showPaymentConfig && (
        <div className="fixed inset-0 z-[60] bg-brand-primary/50 backdrop-blur-sm flex items-center justify-center p-4">
          <Card className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-surface-elevated p-6 sm:p-8 shadow-2xl flex flex-col">
            <div className="flex items-start justify-between gap-4 mb-6">
              <div>
                <span className="block text-xs font-bold uppercase tracking-widest text-brand-primary mb-1">Pago</span>
                <h3 className="text-xl font-bold text-text-primary">Configuración de Pagos</h3>
              </div>
              <button 
                type="button" 
                className="p-2 -mr-2 -mt-2 text-text-tertiary hover:text-text-primary rounded-lg hover:bg-surface-overlay transition-colors"
                onClick={() => setShowPaymentConfig(false)}
              >
                <X size={20} />
              </button>
            </div>
            
            <div className="flex flex-col gap-6 flex-1">
              <div className="flex flex-col gap-2">
                <label className="text-sm font-bold uppercase tracking-wider text-text-secondary">Instrucciones de depósito (CBU, Alias, Banco)</label>
                <textarea
                  className="w-full min-h-[120px] p-3 rounded-xl border border-border-default bg-surface-base text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary resize-y"
                  value={schema.paymentInfo || ''}
                  onChange={(e) => setSchema({ ...schema, paymentInfo: e.target.value })}
                  placeholder="Ej: Transferir a CBU 123... Alias: mi.evento"
                />
                <small className="text-xs text-text-tertiary mt-1">
                  Estas instrucciones aparecerán automáticamente al final del formulario si el total a pagar es mayor a $0.
                </small>
              </div>
              
              <div className="flex justify-end pt-4 border-t border-border-default mt-auto">
                <Button variant="secondary" onClick={() => setShowPaymentConfig(false)}>Cerrar</Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Coupons Config Modal */}
      {showCouponsConfig && (
        <CouponsConfigModal eventId={eventId} onClose={() => setShowCouponsConfig(false)} />
      )}

      <Sidebar eventId={eventId} />
      <main className="flex-1 min-w-0 p-4 md:p-8 overflow-y-auto h-screen">
        
        {/* Header */}
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-6 mb-10">
          <div>
            <span className="inline-flex items-center gap-2 mb-2 text-xs font-bold uppercase tracking-widest text-brand-primary bg-brand-primary/10 border border-brand-primary/20 px-3 py-1 rounded-full">
              Constructor Estilo Google Forms
            </span>
            <h1 className="text-3xl font-bold tracking-tight text-text-primary">Configurar Formulario</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" size="compact" onClick={() => setShowCouponsConfig(true)} leftIcon={<TagIcon size={14} />}>Cupones</Button>
            <Button variant="secondary" size="compact" onClick={handleExportSchema} leftIcon={<Download size={14} />}>Exportar</Button>
            <Button variant="secondary" size="compact" onClick={() => fileInputRef.current?.click()} leftIcon={<Upload size={14} />}>Importar</Button>
            <input type="file" ref={fileInputRef} className="hidden" accept=".json" onChange={handleImportSchema} />
            <Button variant="secondary" size="compact" onClick={fetchSchema} disabled={loading || saving}>Recargar</Button>
            <Button variant="secondary" size="compact" onClick={copyPublicLink} disabled={!slug} leftIcon={<Link size={14} />}>
              Copiar enlace
            </Button>
            <Button onClick={handleSaveSchema} disabled={loading || saving} leftIcon={saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}>
              {saving ? 'Guardando...' : 'Publicar'}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] xl:grid-cols-[1fr_450px] gap-8 items-start">
          
          {/* LEFT: Builder */}
          <div className="flex flex-col gap-8 pb-12">
            {schema.sections.map((section, sIndex) => (
              <Card key={section.id} className="p-0 overflow-hidden bg-surface-white border border-border-light shadow-sm">
                
                {/* Section Header */}
                <div className="flex items-start justify-between bg-surface-base border-b border-border-default text-text-primary">
                  <div className="flex-1 flex flex-col bg-surface-elevated rounded-t-2xl border-t-[6px] border-brand-primary p-5">
                    <input
                      type="text"
                      className="w-full bg-transparent border-none text-2xl font-bold text-text-primary placeholder:text-text-tertiary focus:outline-none mb-1 p-0"
                      value={section.title}
                      onChange={(e) => updateSection(sIndex, { title: e.target.value })}
                      placeholder="Título de la sección"
                    />
                    <div className="bg-surface-white [&_.ql-container]:min-h-[150px] [&_.ql-editor]:text-base [&_.ql-editor]:text-text-secondary [&_.ql-toolbar]:border-none [&_.ql-container]:border-none border rounded-xl overflow-hidden mt-3 shadow-sm focus-within:ring-2 focus-within:ring-brand-primary/20 focus-within:border-brand-primary">
                      <ReactQuill
                        theme="snow"
                        value={section.description || ''}
                        onChange={(content) => updateSection(sIndex, { description: content })}
                        placeholder="Descripción opcional (añade formato, imágenes o bases y condiciones aquí)"
                        modules={{
                          toolbar: [
                            [{ 'header': [1, 2, 3, false] }],
                            ['bold', 'italic', 'underline', 'strike'],
                            [{ 'color': [] }, { 'background': [] }],
                            [{ 'align': [] }],
                            [{ 'list': 'ordered'}, { 'list': 'bullet' }],
                            ['link', 'image'],
                            ['clean']
                          ],
                        }}
                      />
                    </div>
                  </div>
                  {schema.sections.length > 1 && (
                    <button
                      type="button"
                      className="p-2 m-4 bg-surface-overlay text-text-secondary border border-border-default rounded-xl hover:bg-semantic-error hover:text-white hover:border-semantic-error transition-colors"
                      onClick={() => {
                        if (window.confirm('¿Estás seguro de eliminar esta sección por completo?')) {
                          removeSection(sIndex);
                        }
                      }}
                      title="Eliminar sección"
                    >
                      <Trash2 size={18} />
                    </button>
                  )}
                </div>

                {/* Field List */}
                <div className="flex flex-col gap-3 p-5 bg-surface-overlay">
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

                  <button 
                    type="button" 
                    className="flex items-center justify-center gap-2 p-4 w-full border-2 border-dashed border-border-default rounded-xl text-text-secondary font-semibold hover:border-brand-primary hover:text-brand-primary hover:bg-brand-primary/5 transition-colors mt-2"
                    onClick={() => handleAddField(sIndex)}
                  >
                    <Plus size={18} /> Añadir campo o texto
                  </button>
                </div>

                {/* Section Navigation */}
                <div className="px-5 pb-5 bg-surface-overlay">
                  <SectionNavigationEditor
                    navigation={section.navigation}
                    sections={schema.sections}
                    currentSectionId={section.id}
                    allFields={allInputFields}
                    onChange={(nav) => updateSection(sIndex, { navigation: nav })}
                  />
                </div>
              </Card>
            ))}

            <button 
              type="button" 
              className="flex items-center justify-center gap-2 p-5 w-full bg-surface-white border-2 border-dashed border-border-default rounded-2xl text-text-secondary font-bold text-lg hover:border-brand-primary hover:text-brand-primary hover:bg-brand-primary/5 transition-colors shadow-sm"
              onClick={addSection}
            >
              <Plus size={22} /> Añadir nueva sección
            </button>
          </div>

          {/* RIGHT: Real-time Preview */}
          <div className="lg:sticky lg:top-8 flex flex-col pb-12">
            <Card className="p-0 overflow-hidden bg-surface-elevated shadow-lg border border-border-light flex flex-col max-h-[calc(100vh-8rem)]">
              
              <div className="flex items-center justify-between p-4 bg-surface-base border-b border-border-light shrink-0">
                <h3 className="font-bold text-text-primary m-0 text-base">Vista previa pública</h3>
                <span className="inline-flex items-center px-2.5 py-1 bg-brand-primary/10 text-brand-primary text-[10px] font-bold uppercase tracking-wider rounded-full">
                  Sección {previewSectionIndex + 1} de {schema.sections.length}
                </span>
              </div>
              
              <p className="px-5 py-3 bg-blue-50/50 text-blue-700 text-sm m-0 border-b border-blue-100/50 shrink-0 font-medium">
                Interactúa para probar la lógica condicional.
              </p>
              
              <div className="p-6 overflow-y-auto flex-1">
                {previewSectionIndex === 0 && (
                  <div className="flex flex-col items-center mb-8">
                    {coverUrl && (
                      <div className="w-32 h-32 mb-4 rounded-full bg-surface-white border-4 border-surface-overlay overflow-hidden shadow-xl">
                        <img src={coverUrl.startsWith('/') ? `${import.meta.env.VITE_API_URL || 'http://localhost:3000'}${coverUrl}` : coverUrl} alt={eventName} className="w-full h-full object-cover" />
                      </div>
                    )}
                    {eventName && <h2 className="text-2xl font-black text-brand-primary uppercase text-center tracking-tight">{eventName}</h2>}
                  </div>
                )}
                {activeSection.title && <h2 className="text-xl font-bold text-text-primary mb-2 tracking-tight">{activeSection.title}</h2>}
                {activeSection.description && (
                  <div className="prose prose-sm md:prose-base max-w-none mb-6 text-text-secondary ql-render [&_ul]:list-disc [&_ul]:list-inside [&_ol]:list-decimal [&_ol]:list-inside"
                    // P0 SECURITY FIX: sanitize preview HTML to prevent stored XSS, and replace non-breaking spaces with normal spaces to fix word wrapping
                    dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize((activeSection.description || '').replace(/&nbsp;|\u00A0/g, ' ')) }}
                  />
                )}
                
                <div className="flex flex-col gap-5">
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

                <div className="flex justify-end gap-3 mt-8 pt-6 border-t border-border-default shrink-0">
                  {previewSectionIndex > 0 && (
                    <Button variant="secondary" onClick={() => setPreviewSectionIndex(previewSectionIndex - 1)}>
                      Atrás
                    </Button>
                  )}
                  <Button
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
                  </Button>
                </div>
              </div>
            </Card>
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
