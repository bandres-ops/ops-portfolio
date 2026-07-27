import React, { useState, useEffect, useMemo } from 'react';
import { X, User, Shield, ExternalLink, Calendar, MapPin, Activity, CheckCircle, Clock, AlertCircle } from 'lucide-react';
import { MediaPreview } from '../ui/MediaPreview';
import { useAuth } from '../../context/AuthContext';
import { canUseEventSection } from '../../utils/access';

const PAY_STATUS_COLORS = {
  paid: 'text-brand-primary',
  pending: 'text-warning',
  failed: 'text-error',
  refunded: 'text-error',
};

const PAY_STATUS_LABELS = {
  paid: 'PAGADO',
  pending: 'PENDIENTE',
  failed: 'FALLIDO',
  refunded: 'REEMBOLSADO',
};

// Heuristic function to categorize additional data keys
const getCategoryForLabel = (label) => {
  const lower = String(label).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  
  if (lower.includes('dni') || lower.includes('pasaporte') || lower.includes('documento') || lower.includes('edad') || lower.includes('nacimiento')) {
    return 'IDENTIDAD_Y_REGISTRO';
  }
  if (lower.includes('direccion') || lower.includes('localidad') || lower.includes('zona') || lower.includes('membresia')) {
    return 'CONTACTO_Y_UBICACION';
  }
  if (lower.includes('peregrinacion') || lower.includes('transporte') || lower.includes('logistica')) {
    return 'LOGISTICA_Y_PEREGRINACION';
  }
  if (lower.includes('emergencia') || lower.includes('socorro') || lower.includes('clinica') || lower.includes('alergia') || lower.includes('medicacion') || lower.includes('medica') || lower.includes('emergency') || lower.includes('medical') || lower.includes('enfermedad') || lower.includes('condicion')) {
    return 'SALUD_Y_EMERGENCIAS';
  }
  return 'INFORMACION_COMPLEMENTARIA';
};

const RegistrationDetailsModal = React.memo(function RegistrationDetailsModal({ registration, event, isOpen, onClose }) {
  const [activeTab, setActiveTab] = useState('perfil');
  const { user } = useAuth();

  const isHighLevelAdmin = canUseEventSection(user, 'staff.read');

  const maskEmail = (email) => {
    if (!email) return '';
    const [localPart, domain] = String(email).split('@');
    if (!localPart || !domain) return email;
    if (localPart.length <= 1) return `*@${domain}`;
    return `${localPart[0]}${'*'.repeat(localPart.length - 1)}@${domain}`;
  };

  const maskDNI = (dni) => {
    if (!dni) return '';
    const str = String(dni);
    if (str.length <= 4) return '*'.repeat(str.length);
    return `${str.substring(0, 2)}${'*'.repeat(str.length - 4)}${str.substring(str.length - 2)}`;
  };

  // Lock body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
      // reset tab
      setActiveTab('perfil');
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  const fieldLabels = useMemo(() => {
    if (!event?.registration_form_schema?.sections) return {};
    const labels = {};
    event.registration_form_schema.sections.forEach(section => {
      section.fields.forEach(f => {
        labels[f.key] = f.label || f.key;
      });
    });
    return labels;
  }, [event]);

  if (!isOpen || !registration) return null;

  // Process additional data
  const additionalData = registration.additional_data || {};
  const categories = {
    IDENTIDAD_Y_REGISTRO: [],
    CONTACTO_Y_UBICACION: [],
    LOGISTICA_Y_PEREGRINACION: [],
    SALUD_Y_EMERGENCIAS: [],
    INFORMACION_COMPLEMENTARIA: [],
  };

  const standardKeys = new Set(['full_name', 'email', 'password', 'phone']);
  const processedKeys = new Set();

  if (event?.registration_form_schema?.sections) {
    event.registration_form_schema.sections.forEach(section => {
      section.fields.forEach(f => {
        if (f.type === 'paragraph' || f.type === 'title' || standardKeys.has(f.key)) return;
        
        const label = f.label || f.key;
        const category = getCategoryForLabel(label);
        const value = additionalData[f.key];
        
        categories[category].push({ key: f.key, label, value: (value === undefined || value === null || value === '') ? 'No especificado' : value });
        processedKeys.add(f.key);
      });
    });
  }

  const uploadedFiles = [];
  Object.entries(additionalData).forEach(([key, value]) => {
    if (key === 'total_amount') return; // Hide calculated total amount
    if (!processedKeys.has(key) && !standardKeys.has(key)) {
      const label = fieldLabels[key] || key.replace(/_/g, ' ');
      const category = getCategoryForLabel(label);
      categories[category].push({ key, label, value });
    }
    
    // Check if it's a file for the Seguridad tab
    if (typeof value === 'string' && (value.startsWith('http://') || value.startsWith('https://') || value.startsWith('/uploads'))) {
      const label = fieldLabels[key] || key.replace(/_/g, ' ');
      uploadedFiles.push({ label, url: value });
    } else if (typeof value === 'object' && value !== null && value.url) {
      const label = fieldLabels[key] || key.replace(/_/g, ' ');
      uploadedFiles.push({ label, url: value.url });
    }
  });

  const renderValue = (val) => {
    if (typeof val === 'string' && (val.startsWith('http://') || val.startsWith('https://') || val.startsWith('/uploads'))) {
      return <MediaPreview url={val} className="mt-2" />;
    }
    if (typeof val === 'boolean') {
      return val ? 'SÍ' : 'NO';
    }
    if (typeof val === 'object' && val !== null) {
      if (val.url) {
         return <MediaPreview url={val.url} className="mt-2" />;
      }
      return JSON.stringify(val);
    }
    return String(val);
  };

  const getSystemId = () => {
    if (registration.qr_code) {
      return registration.qr_code.split(':').pop().toUpperCase();
    }
    return registration.id?.substring(0, 8).toUpperCase() || 'N/A';
  };

  const createdDate = registration.created_at ? new Date(registration.created_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'numeric', year: 'numeric' }) : 'N/A';
  
  return (
    <div className="fixed inset-0 z-[100] flex justify-end">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Drawer */}
      <div className="relative w-full max-w-lg lg:max-w-xl xl:max-w-2xl bg-surface-base h-full shadow-2xl flex flex-col animate-slide-left border-l border-border-default/30">
        
        {/* Header */}
        <div className="flex-shrink-0 p-6 flex items-start justify-between border-b border-border-subtle/50">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full border border-brand-primary/30 flex items-center justify-center bg-brand-primary/10">
              <User className="text-brand-primary" size={24} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-text-primary uppercase tracking-wide">
                {registration.full_name}
              </h2>
              <div className="text-xs text-text-tertiary font-mono tracking-widest mt-1 uppercase">
                GESTIÓN DE ENTRADA #{getSystemId()}
              </div>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-surface-overlay hover:bg-surface-elevated flex items-center justify-center text-text-secondary transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex px-6 border-b border-border-subtle/50">
          <button
            onClick={() => setActiveTab('perfil')}
            className={`flex items-center gap-2 py-4 px-2 text-xs font-bold tracking-widest uppercase transition-colors relative ${
              activeTab === 'perfil' ? 'text-brand-primary' : 'text-text-tertiary hover:text-text-secondary'
            }`}
          >
            <User size={14} />
            Perfil
            {activeTab === 'perfil' && (
              <span className="absolute bottom-0 left-0 w-full h-[2px] bg-brand-primary shadow-[0_0_8px_rgba(0,255,200,0.6)]" />
            )}
          </button>
          <button
            onClick={() => setActiveTab('seguridad')}
            className={`ml-6 flex items-center gap-2 py-4 px-2 text-xs font-bold tracking-widest uppercase transition-colors relative ${
              activeTab === 'seguridad' ? 'text-brand-primary' : 'text-text-tertiary hover:text-text-secondary'
            }`}
          >
            <Shield size={14} />
            Seguridad / Pagos
            {activeTab === 'seguridad' && (
              <span className="absolute bottom-0 left-0 w-full h-[2px] bg-brand-primary shadow-[0_0_8px_rgba(0,255,200,0.6)]" />
            )}
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-8">
          
          {activeTab === 'perfil' && (
            <>
              {/* Identidad y Registro */}
              <div className="space-y-4">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-primary">
                  <span className="w-1 h-4 bg-brand-primary rounded-full shadow-[0_0_5px_rgba(0,255,200,0.6)]"></span>
                  Identidad y Registro
                </h3>
                <div className="bg-surface-overlay border border-border-default rounded-2xl p-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-6 gap-x-4">
                    <div>
                      <div className="flex items-center gap-1.5 text-text-tertiary mb-1">
                        <User size={12} />
                        <span className="text-[10px] font-bold uppercase tracking-wider">Nombre Completo</span>
                      </div>
                      <div className="text-text-primary text-sm font-medium">{registration.full_name}</div>
                    </div>
                    {categories.IDENTIDAD_Y_REGISTRO.map(item => (
                      <div key={item.key}>
                        <div className="flex items-center gap-1.5 text-text-tertiary mb-1">
                          <Activity size={12} />
                          <span className="text-[10px] font-bold uppercase tracking-wider">{item.label}</span>
                        </div>
                        <div className="text-text-primary text-sm font-medium">
                           {(!isHighLevelAdmin && String(item.label).toLowerCase().includes('dni')) 
                              ? maskDNI(renderValue(item.value)) 
                              : renderValue(item.value)}
                        </div>
                      </div>
                    ))}
                    <div>
                      <div className="flex items-center gap-1.5 text-text-tertiary mb-1">
                        <ExternalLink size={12} />
                        <span className="text-[10px] font-bold uppercase tracking-wider">Email de Contacto</span>
                      </div>
                      <div className="text-text-primary text-sm font-medium">
                        {isHighLevelAdmin ? registration.email : maskEmail(registration.email)}
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 text-text-tertiary mb-1">
                        <Calendar size={12} />
                        <span className="text-[10px] font-bold uppercase tracking-wider">Fecha de Alta</span>
                      </div>
                      <div className="text-text-primary text-sm font-medium">{createdDate}</div>
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 text-text-tertiary mb-1">
                        <Activity size={12} />
                        <span className="text-[10px] font-bold uppercase tracking-wider">Estado de Pase</span>
                      </div>
                      <div className={`text-sm font-bold uppercase tracking-wider ${PAY_STATUS_COLORS[registration.payment_status] || 'text-text-primary'}`}>
                        {PAY_STATUS_LABELS[registration.payment_status] || registration.payment_status}
                      </div>
                    </div>
                    {registration.approved_by_name && (
                      <>
                        <div>
                          <div className="flex items-center gap-1.5 text-text-tertiary mb-1">
                            <Shield size={12} />
                            <span className="text-[10px] font-bold uppercase tracking-wider">Aprobado por</span>
                          </div>
                          <div className="text-text-primary text-sm font-medium">
                            {registration.approved_by_name}
                            {registration.approved_by_email ? ` (${registration.approved_by_email})` : ` (${registration.approved_by})`}
                          </div>
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5 text-text-tertiary mb-1">
                            <Clock size={12} />
                            <span className="text-[10px] font-bold uppercase tracking-wider">Fecha Aprobación</span>
                          </div>
                          <div className="text-text-primary text-sm font-medium">
                            {new Date(registration.approved_at).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute:'2-digit' })}
                          </div>
                        </div>
                      </>
                    )}
                    <div>
                      <div className="flex items-center gap-1.5 text-text-tertiary mb-1">
                        <Activity size={12} />
                        <span className="text-[10px] font-bold uppercase tracking-wider">ID Sistema</span>
                      </div>
                      <div className="text-text-primary text-sm font-medium font-mono">{getSystemId()}</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Contacto y Ubicacion */}
              <div className="space-y-4">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-primary">
                  <span className="w-1 h-4 bg-brand-secondary rounded-full shadow-[0_0_5px_rgba(0,190,255,0.6)]"></span>
                  Contacto y Ubicación
                </h3>
                <div className="bg-surface-overlay border border-border-default rounded-2xl p-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-6 gap-x-4">
                    <div>
                      <div className="flex items-center gap-1.5 text-text-tertiary mb-1">
                        <MapPin size={12} />
                        <span className="text-[10px] font-bold uppercase tracking-wider">Teléfono / Celular</span>
                      </div>
                      <div className="text-text-primary text-sm font-medium">{registration.phone || 'N/A'}</div>
                    </div>
                    {categories.CONTACTO_Y_UBICACION.map(item => (
                      <div key={item.key}>
                        <div className="flex items-center gap-1.5 text-text-tertiary mb-1">
                          <MapPin size={12} />
                          <span className="text-[10px] font-bold uppercase tracking-wider">{item.label}</span>
                        </div>
                        <div className="text-text-primary text-sm font-medium">{renderValue(item.value)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Logística y Peregrinación */}
              {categories.LOGISTICA_Y_PEREGRINACION.length > 0 && (
                <div className="space-y-4">
                  <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-primary">
                    <span className="w-1 h-4 bg-green-500 rounded-full shadow-[0_0_5px_rgba(34,197,94,0.6)]"></span>
                    Logística y Peregrinación
                  </h3>
                  <div className="bg-surface-overlay border border-border-default rounded-2xl p-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-6 gap-x-4">
                      {categories.LOGISTICA_Y_PEREGRINACION.map(item => (
                        <div key={item.key} className={categories.LOGISTICA_Y_PEREGRINACION.length === 1 ? 'col-span-1 sm:col-span-2 flex justify-between items-center' : ''}>
                          <div className="flex items-center gap-1.5 text-text-tertiary mb-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider">{item.label}</span>
                          </div>
                          <div className="text-text-primary text-sm font-medium">{renderValue(item.value)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Protocolo de Salud y Emergencias */}
              {categories.SALUD_Y_EMERGENCIAS.length > 0 && (
                <div className="space-y-4">
                  <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-primary">
                    <span className="w-1 h-4 bg-error rounded-full shadow-[0_0_5px_rgba(255,85,85,0.6)]"></span>
                    Protocolo de Salud y Emergencias
                  </h3>
                  <div className="bg-surface-overlay border border-border-default rounded-2xl p-5">
                    <div className="grid grid-cols-1 gap-y-6">
                      {categories.SALUD_Y_EMERGENCIAS.map(item => (
                        <div key={item.key} className="flex justify-between items-center">
                          <div className="flex items-center gap-1.5 text-text-tertiary mb-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider">{item.label}</span>
                          </div>
                          <div className="text-text-primary text-sm font-medium text-right">{renderValue(item.value)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Información Complementaria */}
              {categories.INFORMACION_COMPLEMENTARIA.length > 0 && (
                <div className="space-y-4">
                  <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-primary">
                    <span className="w-1 h-4 bg-brand-primary rounded-full shadow-[0_0_5px_rgba(0,255,200,0.6)]"></span>
                    Información Complementaria
                  </h3>
                  <div className="bg-surface-overlay border border-border-default rounded-2xl p-5">
                    <div className="grid grid-cols-1 gap-y-6">
                      {categories.INFORMACION_COMPLEMENTARIA.map(item => (
                        <div key={item.key} className="flex justify-between items-center">
                          <div className="flex items-center gap-1.5 text-text-tertiary mb-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider">{item.label}</span>
                          </div>
                          <div className="text-text-primary text-sm font-medium text-right">{renderValue(item.value)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {activeTab === 'seguridad' && (
            <div className="space-y-6">
              {Number(event?.price) > 0 && uploadedFiles.length > 0 && (
                <div className="space-y-4">
                  <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-primary">
                    <span className="w-1 h-4 bg-brand-primary rounded-full shadow-[0_0_5px_rgba(0,255,200,0.6)]"></span>
                    Comprobantes Subidos
                  </h3>
                  <div className="bg-surface-overlay border border-border-default rounded-2xl p-5">
                    {uploadedFiles.map((file, i) => (
                      <div key={i} className="mb-4 last:mb-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-text-tertiary mb-2">{file.label}</div>
                        <MediaPreview url={file.url} alt={file.label} className="max-w-sm" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center gap-3 p-4 rounded-xl bg-error/10 border border-error/20 text-error">
                <AlertCircle size={20} className="shrink-0" />
                <p className="text-sm">En desarrollo: Historial de pagos, reembolsos y cambios de titularidad.</p>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
});

export default RegistrationDetailsModal;
