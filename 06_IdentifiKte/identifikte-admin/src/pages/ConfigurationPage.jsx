import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { API_BASE_URL } from '../services/apiBaseUrl';
import { validateFile } from '../utils/fileValidation';
import { getErrorMessage } from '../utils/errorHandler';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui/Button';
import { PageLoader } from '../components/ui/PageLoader';
import { PageHeader } from '../components/ui/PageHeader';
import { Input } from '../components/ui/Input';
import { CreditCard, Mail, Palette, AlertTriangle, Key, Activity, Upload, X, Lock } from 'lucide-react';
import EmergencyControlsSection from '../components/settings/EmergencyControlsSection';
import UpgradeCard from '../components/entitlements/UpgradeCard';
import PageErrorBanner from '../components/PageErrorBanner';
import { useFeatureEntitlement } from '../hooks/useFeatureEntitlement';
import { FEATURE_CODES } from '../services/featureEntitlementService';

const MODULES = [
  {
    id: 'billing',
    title: 'Recaudación',
    description: 'Gateways de pago y comisiones.',
    icon: CreditCard,
    status: 'pro',
    active: true,
  },
  {
    id: 'domain',
    title: 'Comunicaciones',
    description: 'Remitentes, emails y WhatsApp.',
    icon: Mail,
    status: 'pro',
    active: true,
  },
  {
    id: 'identity',
    title: 'Identidad Visual',
    description: 'Logo y colores del sitio público.',
    icon: Palette,
    active: true,
  },
  {
    id: 'scanner',
    title: 'Escáner (Scanner App)',
    description: 'Mensajes y comportamiento del QR.',
    icon: Activity,
    active: false,
  },
  {
    id: 'security',
    title: 'Alertas de Seguridad',
    description: 'Detección de fraude y acceso.',
    icon: AlertTriangle,
    active: false,
  },
  {
    id: 'api',
    title: 'Webhooks & API',
    description: 'Integración con sistemas externos.',
    icon: Key,
    active: false,
  }
];

export default function ConfigurationPage() {
  const { eventId } = useParams();
  const toast = useToast();
  const { status: brandingStatus, allowed: brandingAllowed, retry: retryBranding } = useFeatureEntitlement(eventId, FEATURE_CODES.ADVANCED_BRANDING);
  
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  
  const [activeModal, setActiveModal] = useState(null);
  
  const [settings, setSettings] = useState({
    payment_methods: {
      mercado_pago: { enabled: false, access_token: '', public_key: '' },
      manual: { enabled: false, alias: '', cbu: '', owner: '', instructions: '' }
    },
    sender_name: '',
    email_sender: '',
    custom_email_message: '',
    whatsapp_enabled: false,
    logo_url: '',
    branding: { theme: { primary: '#00E887', secondary: '#00BEFF', accent: '#7C3AED' } }
  });

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const fetchData = async () => {
    try {
      setLoading(true);
      const res = await api.get(`/api/events/${eventId}/settings`);
      const ev = res.data.data.event;
      setEvent(ev);
      
      if (ev.settings) {
        setSettings({
          payment_methods: ev.settings.payment_methods || settings.payment_methods,
          sender_name: ev.settings.sender_name || '',
          email_sender: ev.settings.email_sender || '',
          custom_email_message: ev.settings.custom_email_message || '',
          whatsapp_enabled: ev.settings.whatsapp_enabled || false,
          logo_url: ev.settings.logo_url || '',
          branding: ev.settings.branding || settings.branding
        });
      }
    } catch (err) {
      toast.error('Error al cargar configuración del evento.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [eventId]);

  const saveSettings = async (newSettings, showToast = true) => {
    try {
      setSaving(true);
      const updatedSettings = { ...settings, ...newSettings };
      await api.patch(`/api/events/${eventId}/settings`, { settings: updatedSettings });
      setSettings(updatedSettings);
      if (showToast) toast.success('Configuración guardada correctamente.');
      setActiveModal(null);
    } catch (err) {
      if (showToast) toast.error('Error al guardar la configuración.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const { isValid, error } = validateFile(file, { maxSizeMB: 2, allowedMimeTypes: ['image/*'] });
    if (!isValid) {
      toast.error(error);
      return;
    }

    try {
      setUploading(true);
      const formData = new FormData();
      formData.append('file', file);
      
      const res = await api.post(`/api/events/${eventId}/settings/upload-logo`, formData);
      
      const newLogoUrl = res.data.data.url;
      setSettings(prev => ({ ...prev, logo_url: newLogoUrl }));
      await saveSettings({ logo_url: newLogoUrl }, false);
      toast.success('Logo subido y guardado correctamente.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Error al subir el logo.'));
    } finally {
      setUploading(false);
    }
  };

  if (loading) return (
    <div className="flex h-screen bg-background relative">
      {/* Brand petrol top banner */}
      <div className="absolute top-0 left-0 right-0 h-[240px] bg-header-background pointer-events-none z-0 border-b border-border" />
      <Sidebar eventId={eventId} />
      <div className="flex-1 flex flex-col items-center justify-center">
        <PageLoader text="Cargando configuración..." />
      </div>
    </div>
  );

  const isLocked = brandingStatus !== 'ready' || !brandingAllowed;

  const getFullLogoUrl = (url) => {
    if (!url) return '';
    if (url.startsWith('/')) {
      const baseUrl = API_BASE_URL;
      return `${baseUrl}${url}`;
    }
    return url;
  };

  const activeModulesCount = MODULES.filter(m => m.active).length;

  return (
    <div className="flex h-screen bg-background page-transition-enter overflow-hidden relative">
      {/* Brand petrol top banner */}
      <div className="absolute top-0 left-0 right-0 h-[240px] bg-header-background pointer-events-none z-0 border-b border-border" />
      <Sidebar eventId={eventId} />
      
      <main className="flex-1 min-w-0 overflow-y-auto p-5 md:p-8 relative z-10 custom-scrollbar">
        
        <PageHeader
          badge="Ajustes Avanzados"
          title="Configuración del Evento"
          subtitle="Administra la recaudación, identidad visual y parámetros generales del evento."
        />

        <div className="max-w-6xl">
          
          <div className="flex items-center gap-4 mb-8 bg-surface border border-border p-6 rounded-xl shadow-sm">
            {settings.logo_url ? (
              <img src={getFullLogoUrl(settings.logo_url)} alt="Logo" className="w-16 h-16 rounded-full object-cover shadow-sm bg-surface-white" />
            ) : (
              <div className="w-16 h-16 rounded-full bg-surface-elevated border border-border-subtle flex items-center justify-center shrink-0">
                <Palette className="w-6 h-6 text-text-muted" />
              </div>
            )}
            <div>
              <h2 className="text-xl font-bold text-text-primary tracking-tight">{event?.name}</h2>
              <div className="flex items-center gap-2 mt-1">
                <div className="w-2 h-2 rounded-full bg-brand-primary ring-2 ring-brand-primary/20" />
                <span className="text-xs font-medium text-text-secondary">Ecosistema Activo ({activeModulesCount} módulos)</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {MODULES.map(mod => (
              <div 
                key={mod.id} 
                className={`bg-surface-elevated rounded-xl p-6 border transition-all duration-200 flex flex-col ${mod.active ? 'hover:border-brand-primary hover:shadow-md cursor-pointer border-border' : 'opacity-50 grayscale cursor-not-allowed border-border-subtle'}`}
                onClick={() => mod.active && setActiveModal(mod.id)}
              >
                <div className="flex justify-between items-start mb-4">
                  <div className={`p-3 rounded-xl ${mod.active ? 'bg-brand-primary/10 text-brand-primary' : 'bg-input-background text-text-muted'}`}>
                    <mod.icon size={22} />
                  </div>
                  {mod.status === 'pro' && (
                    <span className={`flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${isLocked ? 'bg-surface-elevated border border-border text-text-muted' : 'bg-brand-primary/10 text-brand-primary'}`}>
                      {isLocked && <Lock size={10} />} PRO
                    </span>
                  )}
                </div>
                
                <h3 className="text-base font-bold text-text-primary mb-1">{mod.title}</h3>
                <p className="text-sm text-text-secondary leading-relaxed">{mod.description}</p>
                
                <div className="mt-auto pt-5">
                  <span className={`text-xs font-semibold ${mod.active ? 'text-brand-primary' : 'text-text-muted uppercase tracking-wider'}`}>
                    {mod.active ? 'Configurar módulo \u2192' : 'Próximamente'}
                  </span>
                </div>
              </div>
            ))}
          </div>
          <EmergencyControlsSection eventId={eventId} />
        </div>

        {/* Modals overlay */}
        {activeModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface-overlay/80 p-4 backdrop-blur-sm">
            
            {activeModal === 'billing' && (
              <div className="bg-surface-elevated rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto border border-border shadow-2xl relative">
                <button onClick={() => setActiveModal(null)} className="absolute top-6 right-6 text-text-muted hover:text-text-primary transition-colors">
                  <X size={20} />
                </button>
                
                <div className="p-8 border-b border-border-subtle">
                  <div className="flex items-center gap-3 text-brand-primary mb-2">
                    <CreditCard size={22} />
                    <h2 className="text-xl font-bold text-text-primary tracking-tight">Recaudación</h2>
                  </div>
                  <p className="text-sm text-text-secondary">Configuración de los métodos y pasarelas de pago del evento.</p>
                </div>
                
                <div className="p-8 flex flex-col gap-6 bg-background">
                  
                  {/* Mercado Pago */}
                  <div className="bg-surface border border-border rounded-xl p-6">
                    <div className="flex items-start justify-between mb-6 gap-4">
                      <div>
                        <h3 className="font-semibold text-text-primary">Gateway Mercado Pago</h3>
                        <p className="text-sm text-text-secondary mt-1">Cobros automáticos vía tarjeta y saldo.</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-1">
                        <input 
                          type="checkbox" 
                          className="sr-only peer" 
                          checked={settings.payment_methods.mercado_pago.enabled}
                          onChange={e => setSettings({
                            ...settings,
                            payment_methods: {
                              ...settings.payment_methods,
                              mercado_pago: { ...settings.payment_methods.mercado_pago, enabled: e.target.checked }
                            }
                          })}
                        />
                        <div className="w-11 h-6 bg-border-strong rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-primary"></div>
                      </label>
                    </div>
                    
                    {settings.payment_methods.mercado_pago.enabled && (
                      <div className="space-y-4 pt-4 border-t border-border-subtle">
                        <div>
                          <label className="block text-xs font-semibold text-text-secondary mb-1.5 uppercase tracking-wider">Access Token (Producción)</label>
                          <Input 
                            type="text" 
                            placeholder="APP_USR-..."
                            value={settings.payment_methods.mercado_pago.access_token}
                            onChange={e => setSettings({
                              ...settings,
                              payment_methods: {
                                ...settings.payment_methods,
                                mercado_pago: { ...settings.payment_methods.mercado_pago, access_token: e.target.value }
                              }
                            })}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-text-secondary mb-1.5 uppercase tracking-wider">Public Key (Opcional)</label>
                          <Input 
                            type="text" 
                            placeholder="APP_USR-..."
                            value={settings.payment_methods.mercado_pago.public_key}
                            onChange={e => setSettings({
                              ...settings,
                              payment_methods: {
                                ...settings.payment_methods,
                                mercado_pago: { ...settings.payment_methods.mercado_pago, public_key: e.target.value }
                              }
                            })}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                  
                  {/* Manual */}
                  <div className="bg-surface border border-border rounded-xl p-6">
                    <div className="flex items-start justify-between mb-6 gap-4">
                      <div>
                        <h3 className="font-semibold text-text-primary">Cobro Manual (Híbrido)</h3>
                        <p className="text-sm text-text-secondary mt-1">El asistente transfiere y el administrador aprueba el comprobante.</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-1">
                        <input 
                          type="checkbox" 
                          className="sr-only peer" 
                          checked={settings.payment_methods.manual.enabled}
                          onChange={e => setSettings({
                            ...settings,
                            payment_methods: {
                              ...settings.payment_methods,
                              manual: { ...settings.payment_methods.manual, enabled: e.target.checked }
                            }
                          })}
                        />
                        <div className="w-11 h-6 bg-border-strong rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-primary"></div>
                      </label>
                    </div>

                    {settings.payment_methods.manual.enabled && (
                      <div className="space-y-4 pt-4 border-t border-border-subtle">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-text-secondary mb-1.5 uppercase tracking-wider">Alias Bancario</label>
                            <Input 
                              type="text" 
                              placeholder="Ej: evento.hansa"
                              value={settings.payment_methods.manual.alias}
                              onChange={e => setSettings({
                                ...settings,
                                payment_methods: {
                                  ...settings.payment_methods,
                                  manual: { ...settings.payment_methods.manual, alias: e.target.value }
                                }
                              })}
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-text-secondary mb-1.5 uppercase tracking-wider">CBU / CVU</label>
                            <Input 
                              type="text" 
                              placeholder="22 dígitos..."
                              value={settings.payment_methods.manual.cbu}
                              onChange={e => setSettings({
                                ...settings,
                                payment_methods: {
                                  ...settings.payment_methods,
                                  manual: { ...settings.payment_methods.manual, cbu: e.target.value }
                                }
                              })}
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-text-secondary mb-1.5 uppercase tracking-wider">Titular de la cuenta</label>
                          <Input 
                            type="text" 
                            placeholder="Nombre completo o Razón Social"
                            value={settings.payment_methods.manual.owner}
                            onChange={e => setSettings({
                              ...settings,
                              payment_methods: {
                                ...settings.payment_methods,
                                manual: { ...settings.payment_methods.manual, owner: e.target.value }
                              }
                            })}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-text-secondary mb-1.5 uppercase tracking-wider">Instrucciones Especiales</label>
                          <textarea 
                            className="w-full bg-input-background border border-border rounded-xl px-4 py-3 text-sm text-text-primary focus:border-brand-primary focus:ring-1 focus:ring-brand-primary outline-none min-h-[100px] resize-y"
                            placeholder="Ej: Enviar comprobante con DNI en el asunto..."
                            value={settings.payment_methods.manual.instructions}
                            onChange={e => setSettings({
                              ...settings,
                              payment_methods: {
                                ...settings.payment_methods,
                                manual: { ...settings.payment_methods.manual, instructions: e.target.value }
                              }
                            })}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="bg-semantic-warning/10 border border-semantic-warning/20 p-4 rounded-xl flex items-start gap-3 text-warning">
                    <AlertTriangle size={18} className="shrink-0 mt-0.5" />
                    <div className="text-sm">
                      <p className="font-bold">Acceso restringido</p>
                      <p className="opacity-90 mt-0.5">Sólo el dueño de la organización y los SuperAdmins pueden modificar la configuración financiera.</p>
                    </div>
                  </div>
                  
                  <div className="flex justify-end pt-2 border-t border-border">
                    <Button variant="primary" isLoading={saving} onClick={() => saveSettings({ payment_methods: settings.payment_methods })}>
                      Guardar configuración
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {activeModal === 'domain' && (
              <div className="bg-surface-elevated rounded-2xl w-full max-w-xl overflow-hidden border border-border shadow-2xl relative">
                <button onClick={() => setActiveModal(null)} className="absolute top-6 right-6 text-text-muted hover:text-text-primary z-20">
                  <X size={20} />
                </button>

                {brandingStatus === 'error' ? (
                  <div className="p-8"><PageErrorBanner message="No pudimos verificar el acceso a esta función." onRetry={retryBranding} /></div>
                ) : isLocked ? (
                  <div className="p-12 flex flex-col items-center justify-center text-center">
                    <div className="w-16 h-16 bg-brand-primary/10 rounded-full flex items-center justify-center mb-6">
                      <Lock className="w-8 h-8 text-brand-primary" />
                    </div>
                    <h3 className="text-xl font-bold text-text-primary mb-2">Función Exclusiva</h3>
                    <p className="text-text-secondary mb-8">
                    Configurá el correo remitente personalizado para tus eventos con una función premium.
                    </p>
                    <UpgradeCard compact title="Comunicaciones personalizadas" description="Configurá el remitente y la identidad de los correos de tus eventos." />
                  </div>
                ) : (
                  <>
                    <div className="p-8 border-b border-border-subtle">
                      <div className="flex items-center gap-3 text-brand-primary mb-2">
                        <Mail size={22} />
                        <h2 className="text-xl font-bold text-text-primary tracking-tight">Comunicaciones</h2>
                      </div>
                      <p className="text-sm text-text-secondary">Remitente de emails y notificaciones por WhatsApp.</p>
                    </div>

                    <div className="p-8 space-y-6 bg-background">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-text-secondary mb-1.5 uppercase tracking-wider">Nombre Remitente</label>
                          <Input 
                            type="text" 
                            placeholder="Staff del Evento"
                            value={settings.sender_name}
                            onChange={e => setSettings({ ...settings, sender_name: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-text-secondary mb-1.5 uppercase tracking-wider">Correo (Reply-To)</label>
                          <Input 
                            type="email" 
                            placeholder="info@evento.com"
                            value={settings.email_sender}
                            onChange={e => setSettings({ ...settings, email_sender: e.target.value })}
                          />
                        </div>
                      </div>
                      <p className="text-[11px] text-text-muted">
                        Si configuras estos campos, los correos de este evento se enviarán usando este nombre y correo como respuesta.
                      </p>

                      <div>
                        <label className="block text-xs font-semibold text-text-secondary mb-1.5 uppercase tracking-wider">Mensaje personalizado del evento</label>
                        <textarea 
                          className="w-full bg-input-background border border-border rounded-xl px-4 py-3 text-sm text-text-primary focus:border-brand-primary focus:ring-1 focus:ring-brand-primary outline-none min-h-[100px] resize-y"
                          placeholder="Ej: Recuerda traer tu DNI y ropa cómoda..."
                          value={settings.custom_email_message}
                          onChange={e => setSettings({ ...settings, custom_email_message: e.target.value })}
                        />
                        <p className="text-[11px] text-text-muted mt-2">
                          Este mensaje aparecerá destacado en el correo de confirmación de las entradas, justo antes del código QR.
                        </p>
                      </div>

                      <div className="bg-surface border border-border rounded-xl p-5">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <h3 className="font-semibold text-text-primary text-sm flex items-center gap-2">
                              Notificaciones por WhatsApp
                              <span className="text-[10px] bg-brand-primary/10 text-brand-primary px-2 py-0.5 rounded uppercase font-bold tracking-wider">Próximamente</span>
                            </h3>
                            <p className="text-xs text-text-secondary mt-1">Envía el QR directo al asistente.</p>
                          </div>
                          <label className="relative inline-flex items-center cursor-not-allowed opacity-50 shrink-0">
                            <input type="checkbox" className="sr-only peer" checked={false} disabled onChange={() => {}} />
                            <div className="w-11 h-6 bg-border-strong rounded-full peer"></div>
                          </label>
                        </div>
                      </div>

                      <div className="flex justify-end pt-4 border-t border-border">
                        <Button variant="primary" isLoading={saving} onClick={() => saveSettings({ sender_name: settings.sender_name, email_sender: settings.email_sender, custom_email_message: settings.custom_email_message, whatsapp_enabled: settings.whatsapp_enabled })}>
                          Guardar configuración
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {activeModal === 'identity' && (
              <div className="bg-surface-elevated rounded-2xl w-full max-w-md overflow-hidden border border-border shadow-2xl relative">
                <button onClick={() => setActiveModal(null)} className="absolute top-6 right-6 text-text-muted hover:text-text-primary z-10 transition-colors">
                  <X size={20} />
                </button>

                <div className="p-8 border-b border-border-subtle">
                  <div className="flex items-center gap-3 text-brand-primary mb-2">
                    <Palette size={22} />
                    <h2 className="text-xl font-bold text-text-primary tracking-tight">Identidad Visual</h2>
                  </div>
                  <p className="text-sm text-text-secondary">Logo de la página de compra y correos.</p>
                </div>

                <div className="p-8 flex flex-col gap-6 bg-background">
                  <div>
                    <label className="block text-xs font-semibold text-text-secondary mb-3 uppercase tracking-wider">Logotipo del evento</label>
                    <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
                      <div className="w-24 h-24 bg-surface rounded-full border border-border flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                        {settings.logo_url ? (
                          <img src={getFullLogoUrl(settings.logo_url)} alt="Logo" className="w-full h-full object-cover bg-surface-white" />
                        ) : (
                          <Palette className="w-8 h-8 text-text-muted" />
                        )}
                      </div>
                      <div className="flex-1 w-full space-y-3">
                        <input 
                          type="file" 
                          id="logoUpload" 
                          className="hidden" 
                          accept="image/*"
                          onChange={handleLogoUpload}
                        />
                        <label 
                          htmlFor="logoUpload" 
                          className="w-full flex items-center justify-center gap-2 bg-surface hover:bg-surface-hover border border-border text-text-primary font-semibold text-sm py-2 rounded-lg cursor-pointer transition-colors shadow-sm"
                        >
                          {uploading ? 'Subiendo...' : <><Upload size={16} /> Subir desde dispositivo</>}
                        </label>
                        <div>
                          <p className="text-[11px] text-text-muted mb-1 font-medium">O usa una URL de imagen:</p>
                          <Input 
                            type="text" 
                            placeholder="https://..."
                            value={settings.logo_url}
                            onChange={e => setSettings({ ...settings, logo_url: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  <div className="border-t border-border pt-5">
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-text-secondary">Colores de marca</p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {['primary', 'secondary', 'accent'].map((key) => (
                        <label key={key} className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                          {key === 'primary' ? 'Principal' : key === 'secondary' ? 'Secundario' : 'Acento'}
                          <div className="mt-1 flex items-center gap-2 rounded-lg border border-border bg-surface p-2">
                            <input type="color" value={settings.branding?.theme?.[key] || '#00E887'} onChange={(e) => setSettings({ ...settings, branding: { ...(settings.branding || {}), theme: { ...(settings.branding?.theme || {}), [key]: e.target.value.toUpperCase() } } })} className="h-8 w-10 cursor-pointer rounded border-0 bg-transparent p-0" />
                            <span className="text-xs text-text-primary">{settings.branding?.theme?.[key] || '#00E887'}</span>
                          </div>
                        </label>
                      ))}
                    </div>
                    <div className="mt-4 rounded-xl p-4" style={{ backgroundColor: settings.branding?.theme?.primary || '#00E887', color: '#111111' }}>
                      <p className="text-xs font-semibold uppercase tracking-wider opacity-70">Vista previa</p>
                      <p className="mt-1 font-semibold">Identidad visual del evento</p>
                      <button type="button" className="mt-3 rounded-lg px-3 py-2 text-xs font-semibold" style={{ backgroundColor: settings.branding?.theme?.secondary || '#00BEFF', color: '#111111' }}>Acción principal</button>
                    </div>
                  </div>

                  <div className="flex justify-end pt-4 border-t border-border">
                    <Button variant="primary" isLoading={saving} onClick={() => saveSettings({ logo_url: settings.logo_url, branding: settings.branding })}>
                      Guardar identidad
                    </Button>
                  </div>
                </div>
              </div>
            )}

          </div>
        )}

      </main>
    </div>
  );
}
