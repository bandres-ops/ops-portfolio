import { useEffect, useMemo, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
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
} from '@dnd-kit/sortable';
import {
  AlertCircle,
  Lock,
  Plus,
  Trash2,
  X,
  Link,
  GripVertical,
  Download,
  Upload,
  Settings,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Monitor,
  Smartphone,
} from 'lucide-react';

import { Sidebar } from '../components/layout/Sidebar';
import RegistrationField from '../components/forms/RegistrationField';
import SectionNavigationEditor from '../components/forms/SectionNavigationEditor';
import api from '../services/api';
import { API_BASE_URL } from '../services/apiBaseUrl';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { Button } from '../components/ui/Button';
import { DropdownMenu, DropdownItem } from '../components/ui/DropdownMenu';
import { PageLoader } from '../components/ui/PageLoader';
import { useOnboarding } from '../context/OnboardingContext';
import { useFeatureEntitlement } from '../hooks/useFeatureEntitlement';
import UpgradeCard from '../components/entitlements/UpgradeCard';
import { FEATURE_CODES } from '../services/featureEntitlementService';
import { Capacitor } from '@capacitor/core';

import {
  normalizeSectionedSchema,
  createFieldTemplate,
  createSectionTemplate,
  buildInitialRegistrationValues,
  evaluateFieldLogic,
  evaluateSectionNavigation,
  getAllInputFields,
  DISPLAY_FIELD_TYPES,
  canDeleteRegistrationField,
  removeFieldFromSchema,
} from '../utils/registrationFormSchema';

import FieldEditorModal from '../components/forms/FieldEditorModal';
import ConfirmFieldDeletionDialog from '../components/forms/ConfirmFieldDeletionDialog';
import SortableFieldCard from '../components/forms/SortableFieldCard';
import CouponsConfigModal from '../components/forms/CouponsConfigModal';
import { Tag as TagIcon } from 'lucide-react';

export default function EventFormBuilderPage({ embedded = false, onDirtyChange }) {
  const { eventId } = useParams();
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const { isActive, currentStep, markStepComplete, nextStep } = useOnboarding() || {};
  const [schema, setSchema] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [slug, setSlug] = useState('');
  const [eventName, setEventName] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [registrationMode, setRegistrationMode] = useState('custom');
  const [persistedFieldIds, setPersistedFieldIds] = useState(() => new Set());
  
  const [editorField, setEditorField] = useState(null);
  const [editorSectionIndex, setEditorSectionIndex] = useState(null);
  const [editorFieldIndex, setEditorFieldIndex] = useState(null);
  const [pendingFieldDelete, setPendingFieldDelete] = useState(null);
  const [previewSectionIndex, setPreviewSectionIndex] = useState(0);
  const [showPaymentConfig, setShowPaymentConfig] = useState(false);
  const [showCouponsConfig, setShowCouponsConfig] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [previewDevice, setPreviewDevice] = useState('mobile');
  const [collapsedSections, setCollapsedSections] = useState({});
  
  const fileInputRef = useRef(null);
  const { status: fileUploadsStatus, allowed: fileUploadsAllowed, error: fileUploadsError } = useFeatureEntitlement(eventId, FEATURE_CODES.FILE_UPLOADS);
  const { status: advancedFormsStatus, allowed: advancedFormsAllowed, error: advancedFormsError } = useFeatureEntitlement(eventId, FEATURE_CODES.ADVANCED_FORMS);

  const fetchSchema = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/api/events/${eventId}/form-schema`);
      const payload = data?.data?.registrationFormSchema;
      setSlug(data?.data?.slug || '');
      setEventName(data?.data?.name || '');
      setCoverUrl(data?.data?.coverUrl || '');
      setRegistrationMode(data?.data?.registrationMode || 'custom');
      if (payload) {
        const normalizedSchema = normalizeSectionedSchema(payload);
        setSchema(normalizedSchema);
        setPersistedFieldIds(new Set(normalizedSchema.sections.flatMap((section) => section.fields || []).map((field) => field.id)));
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

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const handleSaveSchema = async () => {
    const allSchemaFields = schema?.sections?.flatMap((section) => section.fields || []) || [];
    const hasNewFileField = allSchemaFields.some((field) => field.type === 'file' && !persistedFieldIds.has(field.id));
    const hasAdvancedFormFeatures = (schema?.sections?.length || 0) > 1
      || allSchemaFields.some((field) => field.logic || field.richText);
    if (fileUploadsStatus === 'loading' || advancedFormsStatus === 'loading') {
      setError('Estamos verificando los permisos del formulario. Intentá publicar nuevamente en unos segundos.');
      return;
    }
    if (fileUploadsStatus === 'error' || advancedFormsStatus === 'error') {
      setError('No pudimos verificar los permisos del formulario. Intentá nuevamente.');
      return;
    }
    if ((hasNewFileField && !fileUploadsAllowed) || (hasAdvancedFormFeatures && !advancedFormsAllowed)) {
      setError('Hay funciones premium en este formulario. Conservamos la configuración existente, pero necesitás mejorar el plan para publicar cambios sobre esas funciones.');
      return;
    }
    setSaving(true);
    try {
      const response = await api.put(`/api/events/${eventId}/form-schema`, { registrationFormSchema: schema });
      const savedSchema = response.data?.data?.registrationFormSchema;
      if (savedSchema) {
        const normalizedSavedSchema = normalizeSectionedSchema(savedSchema);
        setSchema(normalizedSavedSchema);
        setPersistedFieldIds(new Set(normalizedSavedSchema.sections.flatMap((section) => section.fields || []).map((field) => field.id)));
      }
      setIsDirty(false);
      toast.success('Formulario guardado. Los cambios se publicaron con éxito.');
      if (isActive && currentStep === 5 && markStepComplete && nextStep) {
        await markStepComplete(5);
        await nextStep();
        if (!embedded) navigate(`/event/${eventId}/staff`);
      }
    } catch (err) {
      toast.error('Error: ' + (err.response?.data?.error?.message || 'No se pudo guardar el esquema.'));
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    const handleSaveEvent = () => handleSaveSchema();
    window.addEventListener('save-form-schema', handleSaveEvent);
    return () => window.removeEventListener('save-form-schema', handleSaveEvent);
  }, [schema, eventId, isActive, currentStep, markStepComplete, nextStep, navigate]);

  const copyPublicLink = () => {
    if (!slug) return;
    const configuredAdminOrigin = String(import.meta.env.VITE_ADMIN_APP_URL || '').trim().replace(/\/$/, '');
    const appOrigin = configuredAdminOrigin || (Capacitor.isNativePlatform() ? 'https://admin.identifikte.app' : window.location.origin);
    const url = `${appOrigin}/public/event/${slug}`;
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
        const importedFileFields = normalized.sections.flatMap((section) => section.fields || []).filter((field) => field.type === 'file');
        const containsNewFileField = importedFileFields.some((field) => !persistedFieldIds.has(field.id));
        if (fileUploadsStatus === 'ready' && !fileUploadsAllowed && containsNewFileField) {
          toast.error('Tu plan actual no permite importar nuevos campos de archivo. Los campos históricos se conservan.');
          return;
        }
        setSchema(normalized);
        setIsDirty(true);
        setPreviewSectionIndex(0);
        toast.success('Plantilla importada con éxito. Recuerda Publicar para guardar los cambios.');
      } catch (err) {
        console.error(err);
        toast.error('El archivo no es una plantilla válida.');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event, sectionIndex) => {
    const { active, over } = event;
    if (!over) return;
    if (active.id !== over.id) {
      setSchema((prev) => {
        setIsDirty(true);
        const next = structuredClone(prev);
        const section = next.sections[sectionIndex];
        const oldIndex = section.fields.findIndex((f) => f.id === active.id);
        const newIndex = section.fields.findIndex((f) => f.id === over.id);
        section.fields = arrayMove(section.fields, oldIndex, newIndex);
        return next;
      });
    }
  };

  const addSection = () => {
    if (advancedFormsStatus === 'ready' && !advancedFormsAllowed) return;
    setSchema((prev) => {
      setIsDirty(true);
      const next = structuredClone(prev);
      next.sections.push(createSectionTemplate(next.sections.length));
      return next;
    });
  };

  const removeSection = (sectionIndex) => {
    if (schema.sections.length <= 1) return;
    setSchema((prev) => {
      setIsDirty(true);
      const next = structuredClone(prev);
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

  const duplicateSection = (sectionIndex) => {
    setSchema((prev) => {
      setIsDirty(true);
      const next = structuredClone(prev);
      const source = next.sections[sectionIndex];
      const copy = createSectionTemplate(next.sections.length);
      copy.title = `${source.title || 'Sección'} (copia)`;
      copy.description = source.description || '';
      copy.fields = (source.fields || []).map((field, index) => ({
        ...structuredClone(field),
        id: `${field.id}-copy-${Date.now()}-${index}`,
        key: `${field.key}_copia_${index + 1}`,
        system: false,
      }));
      next.sections.splice(sectionIndex + 1, 0, copy);
      return next;
    });
  };

  const updateSection = (sectionIndex, patch) => {
    setSchema((prev) => {
      setIsDirty(true);
      const next = structuredClone(prev);
      next.sections[sectionIndex] = { ...next.sections[sectionIndex], ...patch };
      return next;
    });
  };

  const handleAddField = (sectionIndex) => {
    setEditorSectionIndex(sectionIndex);
    setEditorFieldIndex(null);
    setEditorField(createFieldTemplate('text', schema.sections[sectionIndex].fields.length));
  };

  const handleEditField = (sectionIndex, field, fieldIndex) => {
    setEditorSectionIndex(sectionIndex);
    setEditorFieldIndex(fieldIndex);
    setEditorField(field);
  };

  const requestDeleteField = (sectionIndex, fieldIndex) => {
    const field = schema?.sections?.[sectionIndex]?.fields?.[fieldIndex];
    if (!field) return;
    if (!canDeleteRegistrationField(field)) {
      setError('Este campo es necesario para identificar la inscripción o permitir el acceso del participante y no se puede quitar.');
      return;
    }
    if (field?.type === 'file' && fileUploadsStatus === 'ready' && !fileUploadsAllowed && persistedFieldIds.has(field.id)) {
      setError('Este campo de archivo histórico se conserva para proteger sus respuestas existentes.');
      return;
    }
    setPendingFieldDelete({ sectionIndex, fieldIndex, field });
  };

  const confirmDeleteField = () => {
    if (!pendingFieldDelete) return;
    const { sectionIndex, fieldIndex } = pendingFieldDelete;
    setSchema((prev) => {
      setIsDirty(true);
      return removeFieldFromSchema(prev, sectionIndex, fieldIndex);
    });
    setPendingFieldDelete(null);
    setEditorField(null);
  };

  const onSaveField = (updatedField) => {
    setSchema((prev) => {
      setIsDirty(true);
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

  const allInputFields = useMemo(() => schema ? getAllInputFields(schema) : [], [schema]);
  const previewData = useMemo(() => schema ? buildInitialRegistrationValues(schema) : {}, [schema]);

  if (loading) {
    return (
      <div className={embedded ? 'flex min-h-64 items-center justify-center bg-background' : 'flex h-screen bg-background relative'}>
        {!embedded && <Sidebar eventId={eventId} />}
        <main className={embedded ? 'w-full p-4 md:p-8' : 'flex-1 min-w-0 p-4 md:p-8 flex items-center justify-center'}>
          <PageLoader text="Cargando constructor..." />
        </main>
      </div>
    );
  }

  if (error && !schema) {
    return (
      <div className={embedded ? 'flex min-h-64 items-center justify-center bg-background' : 'flex h-screen bg-background'}>
        {!embedded && <Sidebar eventId={eventId} />}
        <main className={embedded ? 'w-full p-4 md:p-8' : 'flex-1 min-w-0 p-4 md:p-8 flex items-center justify-center'}>
          <div className="flex items-center gap-3 px-6 py-4 bg-semantic-error/10 text-danger border border-semantic-error/30 rounded-xl font-medium">
            <AlertCircle size={20} /> {error}
          </div>
        </main>
      </div>
    );
  }

  const activeSection = schema.sections[previewSectionIndex] || schema.sections[0];

  return (
    <div className={embedded ? 'relative w-full bg-background' : 'flex h-screen bg-background page-transition-enter relative overflow-hidden'}>
      
      {/* Checkout Config Modal */}
      {showPaymentConfig && (
        <div className="fixed inset-0 z-[60] bg-surface-overlay/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-surface-elevated rounded-2xl p-6 sm:p-8 shadow-2xl flex flex-col border border-border">
            <div className="flex items-start justify-between gap-4 mb-6">
              <div>
                <span className="block text-xs font-bold uppercase tracking-widest text-brand-primary mb-1">Pago</span>
                <h3 className="text-xl font-bold text-text-primary">Configuración de Pagos</h3>
              </div>
              <button onClick={() => setShowPaymentConfig(false)} className="text-text-muted hover:text-text-primary p-2">
                <X size={20} />
              </button>
            </div>
            
            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold uppercase tracking-wider text-text-secondary">Instrucciones de depósito (CBU, Alias, Banco)</label>
                <textarea
                  className="w-full min-h-[120px] p-3 rounded-xl border border-border bg-input-background text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary resize-y text-sm"
                  value={schema.paymentInfo || ''}
                  onChange={(e) => setSchema({ ...schema, paymentInfo: e.target.value })}
                  placeholder="Ej: Transferir a CBU 123... Alias: mi.evento"
                />
                <small className="text-[11px] text-text-muted">Estas instrucciones aparecerán automáticamente al final del formulario si el total a pagar es mayor a $0.</small>
              </div>
              
              <div className="flex justify-end pt-4 border-t border-border">
                <Button variant="secondary" onClick={() => setShowPaymentConfig(false)}>Cerrar</Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showCouponsConfig && (
        <CouponsConfigModal eventId={eventId} onClose={() => setShowCouponsConfig(false)} />
      )}

      {!embedded && <Sidebar eventId={eventId} />}
      <main className={embedded ? 'relative z-10 min-w-0 p-0' : 'flex-1 min-w-0 p-5 md:p-8 overflow-y-auto relative z-10 custom-scrollbar'}>
        
        {registrationMode !== 'custom' ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-4">
            <div className="max-w-md mx-auto">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-brand-primary/10 flex items-center justify-center">
                <Lock size={28} className="text-brand-primary" />
              </div>
              <h2 className="text-lg font-semibold text-text-primary mb-2">Constructor de formularios deshabilitado</h2>
              <p className="text-sm text-text-secondary mb-6">
                Este evento está configurado en modo <strong className="text-text-primary">{registrationMode === 'quick' ? 'Compra rápida' : 'Registro básico'}</strong>.
                En este modo, el formulario de inscripción se genera automáticamente con los campos necesarios.
              </p>
              <p className="text-xs text-text-muted">
                Para personalizar el formulario, cambiá el modo del evento a <strong>"Formulario personalizado"</strong> desde la configuración del evento.
              </p>
            </div>
          </div>
        ) : (
          <>
        {/* Header */}
        <header className="mb-6 flex flex-col gap-5 border-b border-border pb-5 lg:flex-row lg:items-start lg:justify-between">
          <div>
            {!embedded && <button type="button" onClick={() => navigate(`/event/${eventId}/public-page?tab=registration`)} className="mb-2 inline-flex items-center gap-2 text-sm text-text-secondary transition-colors hover:text-text-primary"><ArrowLeft size={16} /> Volver a Página pública</button>}
            <h2 className={embedded ? 'text-xl font-bold tracking-tight text-text-primary' : 'text-3xl font-bold tracking-tight text-text-primary'}>Formulario de inscripción</h2>
            <p className="mt-1 text-sm text-text-secondary">Modificá los campos, las secciones y las reglas que verá quien se inscriba.</p>
          </div>
          <div className="flex items-center gap-3">
              <input type="file" ref={fileInputRef} className="hidden" accept=".json" onChange={handleImportSchema} />
              
              {/* Secondary Actions Menu */}
              <DropdownMenu
                trigger={
                  <Button variant="outline" size="compact" rightIcon={<ChevronDown size={15} />}>
                    Opciones
                  </Button>
                }
                align="end"
              >
                <DropdownItem icon={<TagIcon size={14} />} onClick={() => setShowCouponsConfig(true)}>Configurar Cupones</DropdownItem>
                <DropdownItem icon={<Settings size={14} />} onClick={() => setShowPaymentConfig(true)}>Configuración de Pagos</DropdownItem>
                <div className="h-px bg-border-subtle my-1" />
                <DropdownItem icon={<Link size={14} />} onClick={copyPublicLink} disabled={!slug}>Copiar enlace público</DropdownItem>
                <div className="h-px bg-border-subtle my-1" />
                <DropdownItem icon={<Download size={14} />} onClick={handleExportSchema}>Exportar esquema (JSON)</DropdownItem>
                <DropdownItem icon={<Upload size={14} />} onClick={() => fileInputRef.current?.click()}>Importar esquema</DropdownItem>
              </DropdownMenu>

              <Button 
                variant="primary" 
                onClick={handleSaveSchema} 
                disabled={loading || saving || fileUploadsStatus === 'loading' || advancedFormsStatus === 'loading'} 
                isLoading={saving}
                leftIcon={<Check size={16} />}
              >
                {embedded ? 'Guardar y publicar inscripción' : 'Publicar cambios'}
              </Button>
          </div>
        </header>

        {(fileUploadsError || advancedFormsError) && <div role="alert" className="mb-6 rounded-xl border border-semantic-error/30 bg-semantic-error/10 p-4 text-sm text-danger">No pudimos verificar los permisos premium del formulario. Podés seguir viendo la configuración, pero publicar cambios está temporalmente deshabilitado.</div>}

        <div className={`grid grid-cols-1 ${embedded ? '' : 'gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(390px,0.7fr)] xl:gap-10'} items-start mb-12`}>
          
          {/* LEFT: Builder */}
          <div className="flex flex-col gap-6" data-tour="step-5">
            {schema.sections.map((section, sIndex) => (
              <div key={section.id} className="bg-surface-elevated border border-border rounded-xl overflow-hidden flex flex-col shadow-sm">
                
                {/* Section Header */}
                <div className="flex items-center gap-3 bg-surface border-b border-border px-4 py-3 sm:px-5">
                  <GripVertical size={18} className="shrink-0 text-text-muted" aria-hidden="true" />
                  <input
                    type="text"
                    className="min-w-0 flex-1 bg-transparent border-none text-lg font-bold text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-0 p-0"
                    value={section.title}
                    onChange={(e) => updateSection(sIndex, { title: e.target.value })}
                    placeholder="Título de la sección"
                  />
                  <div className="flex shrink-0 items-center gap-1 text-text-muted">
                    <button type="button" onClick={() => duplicateSection(sIndex)} className="grid h-9 w-9 place-items-center rounded-lg transition-colors hover:bg-surface-hover hover:text-text-primary" title="Duplicar sección"><Copy size={17} /></button>
                    <button type="button" onClick={() => setCollapsedSections((current) => ({ ...current, [section.id]: !current[section.id] }))} className="grid h-9 w-9 place-items-center rounded-lg transition-colors hover:bg-surface-hover hover:text-text-primary" title={collapsedSections[section.id] ? 'Expandir sección' : 'Contraer sección'}>{collapsedSections[section.id] ? <ChevronDown size={18} /> : <ChevronUp size={18} />}</button>
                    {schema.sections.length > 1 && (
                      <button type="button" className="grid h-9 w-9 place-items-center rounded-lg transition-colors hover:bg-semantic-error/10 hover:text-semantic-error" onClick={async () => { if (await confirm({ title: 'Eliminar sección', description: '¿Estás seguro de eliminar esta sección por completo?', confirmLabel: 'Eliminar', confirmVariant: 'destructive' })) removeSection(sIndex); }} title="Eliminar sección"><Trash2 size={18} /></button>
                    )}
                  </div>
                </div>

                {!collapsedSections[section.id] && <>
                <div className="px-4 pt-4 sm:px-5 sm:pt-5 bg-background">
                  <div className="bg-input-background border border-border rounded-lg overflow-hidden focus-within:ring-1 focus-within:ring-brand-primary focus-within:border-brand-primary transition-all">
                    <ReactQuill
                      theme="snow"
                      value={section.description || ''}
                      onChange={(content) => updateSection(sIndex, { description: content })}
                      placeholder="Descripción opcional (añade formato, imágenes o bases y condiciones aquí)"
                      className="text-sm border-none"
                      modules={{ toolbar: [[{ 'header': [1, 2, 3, false] }], ['bold', 'italic', 'underline', 'strike'], [{ 'color': [] }], [{ 'list': 'ordered'}, { 'list': 'bullet' }], ['link', 'clean']] }}
                    />
                  </div>
                </div>

                {/* Field List */}
                <div className="flex flex-col p-4 sm:p-5 bg-background">
                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={(e) => handleDragEnd(e, sIndex)}
                  >
                    <SortableContext items={section.fields.map((f) => f.id)} strategy={verticalListSortingStrategy}>
                      <div className="flex flex-col gap-2">
                        {section.fields.map((field, fIndex) => (
                          <SortableFieldCard
                            key={field.id}
                            field={field}
                            index={fIndex}
                            onEdit={(f, i) => handleEditField(sIndex, f, i)}
                            onDelete={(i) => requestDeleteField(sIndex, i)}
                            canDelete={canDeleteRegistrationField(field) && !(field.type === 'file' && fileUploadsStatus === 'ready' && !fileUploadsAllowed && persistedFieldIds.has(field.id))}
                          />
                        ))}
                      </div>
                    </SortableContext>
                  </DndContext>

                  <button 
                    type="button" 
                    className="flex items-center justify-center gap-2 p-3 mt-4 w-full border border-dashed border-border rounded-lg text-sm text-text-secondary font-medium hover:border-brand-primary hover:text-brand-primary hover:bg-brand-primary/5 transition-colors"
                    onClick={() => handleAddField(sIndex)}
                  >
                    <Plus size={16} /> Añadir campo
                  </button>
                </div>

                {/* Section Navigation */}
                <div className="px-5 pb-5 bg-background">
                  <SectionNavigationEditor
                    navigation={section.navigation}
                    sections={schema.sections}
                    currentSectionId={section.id}
                    allFields={allInputFields}
                    onChange={(nav) => updateSection(sIndex, { navigation: nav })}
                  />
                </div>
                </>}
              </div>
            ))}

            {advancedFormsStatus !== 'ready' || advancedFormsAllowed ? <button 
              type="button" 
              className="flex items-center justify-center gap-2 p-4 w-full bg-surface-elevated border border-dashed border-border rounded-xl text-sm text-text-primary font-semibold hover:border-brand-primary hover:text-brand-primary hover:bg-brand-primary/5 transition-colors shadow-sm"
              onClick={addSection}
            >
              <Plus size={18} /> Añadir nueva sección
            </button> : <UpgradeCard compact title="Múltiples secciones" description="Organizá formularios avanzados con secciones y reglas de navegación." />}
          </div>

          {/* RIGHT: Real-time Preview */}
          {!embedded && <aside className="xl:sticky xl:top-8 flex flex-col pb-8">
            <div className="mb-5 flex items-start justify-between">
              <div><h2 className="text-lg font-bold text-text-primary">Vista previa pública</h2><p className="mt-1 text-sm text-text-secondary">Así verán el formulario los participantes.</p></div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setPreviewDevice('mobile')} aria-label="Vista móvil" className={`grid h-10 w-10 place-items-center rounded-lg border ${previewDevice === 'mobile' ? 'border-brand-primary bg-brand-primary/10 text-brand-primary' : 'border-transparent text-text-muted hover:bg-surface-hover'}`}><Smartphone size={19} /></button>
                <button type="button" onClick={() => setPreviewDevice('desktop')} aria-label="Vista de escritorio" className={`grid h-10 w-10 place-items-center rounded-lg border ${previewDevice === 'desktop' ? 'border-brand-primary bg-brand-primary/10 text-brand-primary' : 'border-transparent text-text-muted hover:bg-surface-hover'}`}><Monitor size={19} /></button>
              </div>
            </div>
            <div className={`mx-auto flex w-full flex-col overflow-hidden bg-background shadow-2xl ${previewDevice === 'mobile' ? 'max-w-[360px] rounded-[38px] border-[7px] border-slate-700 ring-1 ring-slate-500/60' : 'rounded-xl border border-border'}`}>
              {previewDevice === 'mobile' && <div className="flex h-10 items-center justify-between bg-surface px-5 text-xs font-semibold text-text-primary"><span>9:41</span><span className="h-4 w-20 rounded-full bg-background" /><span>▰ ▰ ▰</span></div>}
              <div className="bg-header-subtle p-3 flex justify-center border-b border-border-subtle items-center gap-2 shadow-sm shrink-0">
                <img src="/identifikte-isotipo.svg" alt="Logo" className="w-4 h-4 brightness-0 invert" />
                <span className="text-white font-black text-xs tracking-widest">IDENTIFIKTE</span>
              </div>
              <div className={`overflow-y-auto flex-1 bg-background custom-scrollbar ${previewDevice === 'mobile' ? 'max-h-[calc(100vh-19rem)] px-5 py-7' : 'max-h-[calc(100vh-18rem)] p-6'}`}>
                {previewSectionIndex === 0 && (
                  <div className="flex flex-col items-center mb-8">
                    {coverUrl && (
                      <div className="w-24 h-24 mb-4 rounded-full border-4 border-surface-overlay shadow-sm overflow-hidden">
                        <img src={coverUrl.startsWith('/') ? `${API_BASE_URL}${coverUrl}` : coverUrl} alt={eventName} className="w-full h-full object-cover" />
                      </div>
                    )}
                    {eventName && <h2 className="text-xl font-black text-text-primary uppercase text-center tracking-tight">{eventName}</h2>}
                  </div>
                )}
                
                {activeSection.title && <h2 className="text-lg font-bold text-text-primary mb-2 tracking-tight">{activeSection.title}</h2>}
                {activeSection.description && (
                  <div className="prose prose-sm max-w-none mb-6 text-text-secondary ql-render"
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

                <div className="flex justify-end gap-3 mt-8 pt-6 border-t border-border-subtle shrink-0">
                  {previewSectionIndex > 0 && (
                    <Button variant="outline" size="compact" onClick={() => setPreviewSectionIndex(previewSectionIndex - 1)}>
                      Atrás
                    </Button>
                  )}
                  <Button
                    variant="primary"
                    size="compact"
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
            </div>
          </aside>}
        </div>
        </>
        )}
      </main>

      {editorField && (
        <FieldEditorModal
          field={editorField}
          allInputFields={allInputFields}
          fileUploadsAllowed={fileUploadsStatus !== 'ready' || fileUploadsAllowed}
          historicalFileField={editorField.type === 'file' && fileUploadsStatus === 'ready' && !fileUploadsAllowed && persistedFieldIds.has(editorField.id)}
          advancedFormsAllowed={advancedFormsStatus !== 'ready' || advancedFormsAllowed}
          canDelete={canDeleteRegistrationField(editorField) && !(editorField.type === 'file' && fileUploadsStatus === 'ready' && !fileUploadsAllowed && persistedFieldIds.has(editorField.id))}
          onClose={() => setEditorField(null)}
          onDelete={editorFieldIndex === null ? undefined : () => requestDeleteField(editorSectionIndex, editorFieldIndex)}
          onSave={onSaveField}
        />
      )}
      {pendingFieldDelete && <ConfirmFieldDeletionDialog field={pendingFieldDelete.field} onCancel={() => setPendingFieldDelete(null)} onConfirm={confirmDeleteField} />}
    </div>
  );
}
