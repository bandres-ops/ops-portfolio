import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { validateFile } from '../utils/fileValidation';
import { getErrorMessage } from '../utils/errorHandler';
import { useToast } from '../context/ToastContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { PageLoader } from '../components/ui/PageLoader';
import { CreditCard, Mail, Palette, AlertTriangle, Key, Activity, Upload, X, Lock } from 'lucide-react';

const MODULES = [
  {
    id: 'billing',
    title: 'RECAUDACIÓN',
    description: 'GATEWAYS DE PAGO Y COMISIONES',
    icon: CreditCard,
    status: 'pro',
    active: true,
  },
  {
    id: 'domain',
    title: 'COMUNICACIONES (EMAILS Y WHATSAPP)',
    description: 'REMITENTES Y NOTIFICACIONES',
    icon: Mail,
    status: 'pro',
    active: true,
  },
  {
    id: 'identity',
    title: 'IDENTIDAD VISUAL',
    description: 'LOGO, COLORES DEL SITIO PÚBLICO',
    icon: Palette,
    active: true,
  },
  {
    id: 'scanner',
    title: 'ESCÁNER',
    description: 'MENSAJES Y COMPORTAMIENTO DEL QR',
    icon: Activity,
    active: false,
  },
  {
    id: 'security',
    title: 'ALERTAS DE SEGURIDAD',
    description: 'DETECCIÓN DE FRAUDE Y ACCESO',
    icon: AlertTriangle,
    active: false,
  },
  {
    id: 'api',
    title: 'WEBHOOKS & API',
    description: 'INTEGRACIÓN CON SISTEMAS EXTERNOS',
    icon: Key,
    active: false,
  }
];

export default function ConfigurationPage() {
  const { eventId } = useParams();
  const toast = useToast();
  const [isLocked, setIsLocked] = useState(false);
  
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  
  const [activeModal, setActiveModal] = useState(null); // 'billing', 'domain', 'identity'
  
  const [settings, setSettings] = useState({
    payment_methods: {
      mercado_pago: { enabled: false, access_token: '', public_key: '' },
      manual: { enabled: false, alias: '', cbu: '', owner: '', instructions: '' }
    },
    sender_name: '',
    email_sender: '',
    custom_email_message: '',
    whatsapp_enabled: false,
    logo_url: ''
  });

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [res, subRes] = await Promise.all([
        api.get(`/api/events/${eventId}/settings`),
        api.get('/api/organization/billing/subscription').catch(() => ({ data: { data: null } }))
      ]);
      const ev = res.data.data.event;
      setEvent(ev);
      
      const planName = subRes.data.data?.plan_name || 'Starter';
      if (planName === 'Starter') {
        setIsLocked(true);
      }

      if (ev.settings) {
        setSettings({
          payment_methods: ev.settings.payment_methods || settings.payment_methods,
          sender_name: ev.settings.sender_name || '',
          email_sender: ev.settings.email_sender || '',
          custom_email_message: ev.settings.custom_email_message || '',
          whatsapp_enabled: ev.settings.whatsapp_enabled || false,
          logo_url: ev.settings.logo_url || ''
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
      await saveSettings({ logo_url: newLogoUrl }, false); // Auto-save silently or with its own toast
      toast.success('Logo subido y guardado correctamente.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Error al subir el logo.'));
    } finally {
      setUploading(false);
    }
  };

  if (loading) return (
    <div className="flex h-screen bg-surface-base">
      <Sidebar eventId={eventId} />
      <div className="flex-1 flex flex-col items-center justify-center">
        <PageLoader text="Cargando configuración..." />
      </div>
    </div>
  );

  const getFullLogoUrl = (url) => {
    if (!url) return '';
    if (url.startsWith('/')) {
      const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';
      return `${baseUrl}${url}`;
    }
    return url;
  };

  return (
    <div className="flex h-screen bg-surface-base font-sans">
      <Sidebar eventId={eventId} />
      
      <main className="flex-1 min-w-0 overflow-y-auto p-8 relative">
        <div className="max-w-5xl mx-auto">
          
          <div className="flex flex-col items-center mb-12 text-center">
            {settings.logo_url ? (
              <img src={getFullLogoUrl(settings.logo_url)} alt="Logo" className="w-24 h-24 rounded-full object-cover border-4 border-brand-primary/20 mb-4 shadow-lg" />
            ) : (
              <div className="w-24 h-24 rounded-full bg-surface-overlay border border-border-default flex items-center justify-center mb-4">
                <Palette className="w-8 h-8 text-text-tertiary" />
              </div>
            )}
            
            <h1 className="text-3xl font-black text-text-primary tracking-tight uppercase">
              {event?.name}
            </h1>
            <p className="text-sm font-semibold tracking-widest text-text-tertiary uppercase mt-1">
              PANEL DE CONTROL AVANZADO
            </p>
            <p className="text-xs text-text-secondary mt-1">
              CONFIGURACIÓN DEL ECOSISTEMA
            </p>
            
            <div className="mt-6 flex items-center gap-2 bg-surface-overlay px-4 py-1.5 rounded-full border border-border-subtle">
              <div className="w-2 h-2 rounded-full bg-brand-primary ring-2 ring-brand-primary/20 animate-pulse" />
              <span className="text-xs font-bold text-brand-primary">3 MÓDULOS ACTIVOS</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {MODULES.map(mod => (
              <Card 
                key={mod.id} 
                className={`p-6 border flex flex-col items-start ${mod.active ? 'hover:border-brand-primary cursor-pointer transition-colors shadow-sm bg-surface-white border-border-default' : 'opacity-60 grayscale cursor-not-allowed bg-surface-base border-border-subtle'}`}
                onClick={() => mod.active && setActiveModal(mod.id)}
              >
                <div className="w-full flex justify-between items-start mb-4">
                  <div className={`p-2.5 rounded-xl ${mod.active ? 'bg-brand-primary/10 text-brand-primary' : 'bg-surface-overlay text-text-tertiary'}`}>
                    <mod.icon size={20} />
                  </div>
                  {mod.status === 'pro' && (
                    <span className="text-[10px] font-bold bg-brand-primary/10 text-brand-primary px-2 py-0.5 rounded">PRO</span>
                  )}
                </div>
                
                <h3 className="text-sm font-black text-text-primary mb-1">{mod.title}</h3>
                <p className="text-[11px] font-semibold tracking-wide text-text-tertiary">{mod.description}</p>
                
                <div className="mt-6 text-[10px] font-bold text-text-secondary uppercase">
                  {mod.active ? 'CONFIGURAR \u2192' : 'PRÓXIMAMENTE'}
                </div>
              </Card>
            ))}
          </div>

        </div>

        {/* Modals overlay */}
        {activeModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            
            {activeModal === 'billing' && (
              <div className="bg-surface-base rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto border border-border-default shadow-2xl relative">
                <button onClick={() => setActiveModal(null)} className="absolute top-6 right-6 text-text-secondary hover:text-text-primary">
                  <X size={20} />
                </button>
                
                <div className="p-8 border-b border-border-subtle">
                  <div className="flex items-center gap-3 text-brand-primary mb-1">
                    <CreditCard size={20} />
                    <h2 className="text-lg font-black uppercase tracking-tight">MÓDULO DE RECAUDACIÓN</h2>
                  </div>
                  <p className="text-xs font-semibold text-text-tertiary uppercase tracking-widest">CONFIGURACIÓN UNIVERSAL DE FLUJOS FINANCIEROS</p>
                </div>
                
                <div className="p-8 flex flex-col gap-8">
                  {/* Mercado Pago */}
                  <div className="bg-surface-overlay border border-border-default rounded-xl p-6">
                    <div className="flex items-center justify-between mb-6">
                      <div>
                        <h3 className="font-bold text-text-primary">GATEWAY MERCADO PAGO</h3>
                        <p className="text-xs text-text-secondary">COBROS AUTOMÁTICOS VÍA TARJETA Y EFECTIVO</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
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
                        <div className="w-11 h-6 bg-border-default rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-primary"></div>
                      </label>
                    </div>
                    
                    {settings.payment_methods.mercado_pago.enabled && (
                      <div className="space-y-4">
                        <div>
                          <label className="block text-[11px] font-bold text-text-secondary uppercase mb-1">ACCESS TOKEN (PRODUCCIÓN)</label>
                          <input 
                            type="text" 
                            className="w-full bg-surface-white border border-border-default rounded-lg px-3 py-2 text-sm text-text-primary focus:border-brand-primary focus:ring-1 focus:ring-brand-primary outline-none"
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
                          <label className="block text-[11px] font-bold text-text-secondary uppercase mb-1">PUBLIC KEY (OPCIONAL)</label>
                          <input 
                            type="text" 
                            className="w-full bg-surface-white border border-border-default rounded-lg px-3 py-2 text-sm text-text-primary focus:border-brand-primary focus:ring-1 focus:ring-brand-primary outline-none"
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
                  <div className="bg-surface-overlay border border-border-default rounded-xl p-6">
                    <div className="flex items-center justify-between mb-6">
                      <div>
                        <h3 className="font-bold text-text-primary">COBRO MANUAL (HÍBRIDO)</h3>
                        <p className="text-xs text-text-secondary">EL ADMINISTRADOR VALIDA EL COMPROBANTE</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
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
                        <div className="w-11 h-6 bg-border-default rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-primary"></div>
                      </label>
                    </div>

                    {settings.payment_methods.manual.enabled && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-[11px] font-bold text-text-secondary uppercase mb-1">ALIAS BANCARIO</label>
                            <input 
                              type="text" 
                              className="w-full bg-surface-white border border-border-default rounded-lg px-3 py-2 text-sm text-text-primary outline-none"
                              placeholder="EJ: EVENTO.HANSA"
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
                            <label className="block text-[11px] font-bold text-text-secondary uppercase mb-1">CBU / CVU</label>
                            <input 
                              type="text" 
                              className="w-full bg-surface-white border border-border-default rounded-lg px-3 py-2 text-sm text-text-primary outline-none"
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
                          <label className="block text-[11px] font-bold text-text-secondary uppercase mb-1">TITULAR DE LA CUENTA</label>
                          <input 
                            type="text" 
                            className="w-full bg-surface-white border border-border-default rounded-lg px-3 py-2 text-sm text-text-primary outline-none"
                            placeholder="NOMBRE COMPLETO O RAZÓN SOCIAL"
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
                          <label className="block text-[11px] font-bold text-text-secondary uppercase mb-1">INSTRUCCIONES ESPECIALES</label>
                          <textarea 
                            className="w-full bg-surface-white border border-border-default rounded-lg px-3 py-2 text-sm text-text-primary outline-none min-h-[80px]"
                            placeholder="ej: Enviar comprobante con DNI en el asunto..."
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

                  <div className="bg-semantic-error/5 border border-semantic-error/20 p-4 rounded-xl flex gap-3 text-semantic-error text-xs font-semibold">
                    <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                    <span>ACCESO RESTRINGIDO: SÓLO EL DUEÑO Y SUPERADMIN PUEDEN MODIFICAR CONFIGURACIONES FINANCIERAS.</span>
                  </div>
                  
                  <Button disabled={saving} onClick={() => saveSettings({ payment_methods: settings.payment_methods })} className="w-full h-12 text-sm font-bold tracking-wide">
                    {saving ? 'GUARDANDO...' : 'GUARDAR CONFIGURACIÓN'}
                  </Button>
                </div>
              </div>
            )}

            {activeModal === 'domain' && (
              <div className="bg-surface-base rounded-2xl w-full max-w-lg overflow-hidden border border-border-default shadow-2xl relative">
                <button onClick={() => setActiveModal(null)} className="absolute top-6 right-6 text-text-secondary hover:text-text-primary z-20">
                  <X size={20} />
                </button>

                {isLocked ? (
                  <div className="p-12 flex flex-col items-center justify-center text-center space-y-4">
                    <div className="w-16 h-16 bg-brand-primary/10 rounded-full flex items-center justify-center mx-auto mb-2">
                      <Lock className="w-8 h-8 text-brand-primary" />
                    </div>
                    <h3 className="text-xl font-black tracking-tight text-text-primary">Función Exclusiva</h3>
                    <p className="text-text-secondary">
                      Configura el correo remitente de tus eventos actualizando al <strong>Plan Pro</strong> o superior.
                    </p>
                    <div className="pt-4 w-full">
                      <Link to="/settings/billing">
                        <Button variant="primary" className="w-full">
                          Mejorar Plan
                        </Button>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="p-8 border-b border-border-subtle">
                      <div className="flex items-center gap-3 text-brand-primary mb-1">
                        <Mail size={20} />
                        <h2 className="text-lg font-black uppercase tracking-tight">COMUNICACIONES</h2>
                      </div>
                      <p className="text-xs font-semibold text-text-tertiary uppercase tracking-widest">EMAIL REMITENTE Y WHATSAPP</p>
                    </div>

                    <div className="p-8 space-y-8">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] font-bold text-text-secondary uppercase mb-1">NOMBRE REMITENTE</label>
                          <input 
                            type="text" 
                            className="w-full bg-surface-white border border-border-default rounded-lg px-3 py-2.5 text-sm text-text-primary focus:border-brand-primary outline-none"
                            placeholder="Staff del Evento"
                            value={settings.sender_name}
                            onChange={e => setSettings({ ...settings, sender_name: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-text-secondary uppercase mb-1">CORREO (REPLY-TO)</label>
                          <input 
                            type="email" 
                            className="w-full bg-surface-white border border-border-default rounded-lg px-3 py-2.5 text-sm text-text-primary focus:border-brand-primary outline-none"
                            placeholder="info@evento.com"
                            value={settings.email_sender}
                            onChange={e => setSettings({ ...settings, email_sender: e.target.value })}
                          />
                        </div>
                      </div>
                      <p className="text-xs text-text-tertiary mt-2">
                        Si configuras estos campos, los correos de este evento se enviarán usando este nombre y este correo como respuesta, pero usando el motor de la organización.
                      </p>

                      <div>
                        <label className="block text-[11px] font-bold text-text-secondary uppercase mb-1">MENSAJE PERSONALIZADO DEL EVENTO</label>
                        <textarea 
                          className="w-full bg-surface-white border border-border-default rounded-lg px-3 py-2.5 text-sm text-text-primary focus:border-brand-primary outline-none min-h-[100px]"
                          placeholder="Ej: Recuerda traer tu DNI y ropa cómoda..."
                          value={settings.custom_email_message}
                          onChange={e => setSettings({ ...settings, custom_email_message: e.target.value })}
                        />
                        <p className="text-xs text-text-tertiary mt-2">
                          Este mensaje aparecerá destacado justo debajo del texto principal y antes del Código QR en el correo de confirmación de las entradas.
                        </p>
                      </div>

                      <div className="bg-surface-overlay border border-border-default rounded-xl p-6">
                        <div className="flex items-center justify-between mb-2">
                          <div>
                            <h3 className="font-bold text-text-primary text-sm flex items-center gap-2">
                              NOTIFICACIONES POR WHATSAPP
                              <span className="text-[10px] bg-brand-primary/20 text-brand-primary px-2 py-0.5 rounded-full uppercase tracking-widest font-bold">Próximamente</span>
                            </h3>
                            <p className="text-xs text-text-secondary">ENVÍA EL QR DIRECTO AL BOLSILLO DEL ASISTENTE</p>
                          </div>
                          <label className="relative inline-flex items-center cursor-not-allowed opacity-50">
                            <input 
                              type="checkbox" 
                              className="sr-only peer" 
                              checked={false}
                              disabled
                              onChange={() => {}}
                            />
                            <div className="w-11 h-6 bg-border-default rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all"></div>
                          </label>
                        </div>
                        <p className="text-[10px] text-text-tertiary uppercase tracking-wider mt-2">
                          * ESTE SERVICIO ES UN ADD-ON PREMIUM. AL ACTIVARLO ACEPTAS EL CARGO EXTRA EN TU FACTURACIÓN.
                        </p>
                      </div>

                      <Button disabled={saving} onClick={() => saveSettings({ sender_name: settings.sender_name, email_sender: settings.email_sender, custom_email_message: settings.custom_email_message, whatsapp_enabled: settings.whatsapp_enabled })} className="w-full h-12 text-sm font-bold tracking-wide">
                        {saving ? 'GUARDANDO...' : 'GUARDAR CONFIGURACIÓN'}
                      </Button>
                    </div>
                  </>
                )}
              </div>
            )}

            {activeModal === 'identity' && (
              <div className="bg-surface-base rounded-2xl w-full max-w-xl overflow-hidden border border-border-default shadow-2xl relative">
                <button onClick={() => setActiveModal(null)} className="absolute top-6 right-6 text-text-secondary hover:text-text-primary z-10">
                  <X size={20} />
                </button>

                <div className="p-8 border-b border-border-subtle">
                  <div className="flex items-center gap-3 text-brand-primary mb-1">
                    <Palette size={20} />
                    <h2 className="text-lg font-black uppercase tracking-tight">IDENTIDAD VISUAL</h2>
                  </div>
                  <p className="text-xs font-semibold text-text-tertiary uppercase tracking-widest">LOGO DE LA PÁGINA DE COMPRA</p>
                </div>

                <div className="p-8 flex gap-8">
                  <div className="flex-1 space-y-6">
                    <div>
                      <label className="block text-[11px] font-bold text-text-secondary uppercase mb-3">LOGOTIPO DEL EVENTO</label>
                      <div className="flex items-center gap-4">
                        <div className="w-20 h-20 bg-surface-overlay rounded-xl border border-border-default flex items-center justify-center overflow-hidden shrink-0">
                          {settings.logo_url ? (
                            <img src={getFullLogoUrl(settings.logo_url)} alt="Logo" className="w-full h-full object-cover" />
                          ) : (
                            <Palette className="w-6 h-6 text-text-tertiary" />
                          )}
                        </div>
                        <div className="flex-1">
                          <input 
                            type="file" 
                            id="logoUpload" 
                            className="hidden" 
                            accept="image/*"
                            onChange={handleLogoUpload}
                          />
                          <label 
                            htmlFor="logoUpload" 
                            className="w-full flex items-center justify-center gap-2 bg-surface-overlay hover:bg-surface-elevated border border-border-default text-text-primary font-bold text-xs py-2.5 rounded-lg cursor-pointer transition-colors"
                          >
                            <Upload size={14} />
                            {uploading ? 'SUBIENDO...' : 'SUBIR DESDE DISPOSITIVO'}
                          </label>
                          <p className="text-[10px] text-text-tertiary mt-2 uppercase">O PEGA UNA URL EXTERNA:</p>
                          <input 
                            type="text" 
                            className="w-full bg-surface-white border border-border-default rounded-md px-2 py-1.5 text-xs text-text-secondary mt-1 outline-none"
                            placeholder="https://..."
                            value={settings.logo_url}
                            onChange={e => setSettings({ ...settings, logo_url: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>
                    
                    <Button disabled={saving} onClick={() => saveSettings({ logo_url: settings.logo_url })} className="w-full h-12 text-sm font-bold tracking-wide">
                      {saving ? 'GUARDANDO...' : 'GUARDAR IDENTIDAD VISUAL'}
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


