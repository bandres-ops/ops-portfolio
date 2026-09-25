import { useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowUpRight, BadgeDollarSign, CheckCircle2, ChevronRight,
  Database, Flag, Gauge, Info, LockKeyhole, Mail, ShieldCheck, SlidersHorizontal,
} from 'lucide-react';
import { Sidebar } from '../components/layout/Sidebar';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { PageLoader } from '../components/ui/PageLoader';
import EmergencyControlsSection from '../components/settings/EmergencyControlsSection';
import PageErrorBanner from '../components/PageErrorBanner';
import { useToast } from '../context/ToastContext';
import api from '../services/api';

const SECTIONS = [
  { id: 'billing', label: 'Cobros de plataforma', description: 'Mercado Pago marketplace, comisiones y liquidaciones.', purpose: 'Define cómo IdentifiKte procesa y liquida los cobros globales de las organizaciones.', icon: BadgeDollarSign, key: 'global_billing' },
  { id: 'email', label: 'Entrega de correos', description: 'Proveedor transaccional, remitente global y reputación.', purpose: 'Centraliza la entrega de tickets, recuperaciones y avisos enviados por la plataforma.', icon: Mail, key: 'global_email' },
  { id: 'access', label: 'Políticas de acceso', description: '2FA de superadmin, sesiones y recuperación.', purpose: 'Establece las reglas de seguridad para las cuentas con acceso privilegiado.', icon: ShieldCheck, key: 'platform_access' },
  { id: 'data', label: 'Datos y cumplimiento', description: 'Retención de auditoría, exportaciones y privacidad.', purpose: 'Controla cuánto tiempo se conservan registros y quién recibe consultas de privacidad.', icon: Database, key: 'platform_data' },
  { id: 'maintenance', label: 'Mantenimiento y versiones', description: 'Estado de despliegue y comunicación operativa.', purpose: 'Permite comunicar intervenciones técnicas sin interrumpir pagos ni servicios por sí solo.', icon: Gauge, key: 'platform_maintenance' },
  { id: 'features', label: 'Funciones de plataforma', description: 'Canal de lanzamiento y pilotos internos.', purpose: 'Administra la liberación gradual de funciones beta antes de su lanzamiento general.', icon: Flag, key: 'platform_features' },
];

const blank = {
  global_billing: { enabled: false, currency: 'ARS', marketplace_fee: 0 },
  global_email: { enabled: false, provider: 'smtp', from_email: '' },
  platform_access: { require_superadmin_mfa: false, session_duration_hours: 12, password_reset_ttl_minutes: 30 },
  platform_data: { audit_retention_days: 365, export_retention_hours: 48, privacy_contact: '' },
  platform_maintenance: { maintenance_mode: false, maintenance_message: '' },
  platform_features: { beta_features_enabled: false, release_channel: 'stable' },
};

function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="group flex min-h-20 cursor-pointer items-start gap-4 rounded-2xl border border-border-subtle bg-background/45 p-4 transition-colors hover:border-brand-primary/35 hover:bg-brand-primary/[.025]">
      <span className="relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full bg-surface-hover ring-1 ring-inset ring-border transition-colors has-[:checked]:bg-brand-primary has-[:checked]:ring-brand-primary">
        <input className="peer sr-only" type="checkbox" checked={Boolean(checked)} onChange={(event) => onChange(event.target.checked)} />
        <span className="ml-1 h-4 w-4 rounded-full bg-text-muted transition-transform peer-checked:translate-x-5 peer-checked:bg-background" />
      </span>
      <span className="min-w-0"><span className="block font-semibold text-text-primary">{label}</span>{hint && <span className="mt-1 block text-sm leading-6 text-text-secondary">{hint}</span>}</span>
    </label>
  );
}

function Field({ label, hint, ...props }) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-bold uppercase tracking-[.12em] text-text-muted">{label}</span>
      <input {...props} className="min-h-12 w-full rounded-xl border border-border-subtle bg-input-background px-4 py-3 text-sm text-text-primary outline-none transition focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15" />
      {hint && <span className="mt-2 block text-xs leading-5 text-text-muted">{hint}</span>}
    </label>
  );
}

function EditorIntro({ section, state }) {
  if (!section) return null;
  const Icon = section.icon;
  const warning = state.includes('Revisión') || state.includes('Mantenimiento') || state.includes('Sin configurar');
  return (
    <div className="mb-6 flex gap-4 rounded-2xl border border-brand-primary/20 bg-[radial-gradient(circle_at_top_left,rgba(0,232,135,.11),transparent_54%)] p-5">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-brand-primary/20 bg-brand-primary/10 text-brand-primary"><Icon size={23} aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-text-primary">¿Para qué sirve?</p><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${warning ? 'bg-warning/10 text-warning' : 'bg-brand-primary/10 text-brand-primary'}`}>{state}</span></div>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-text-secondary">{section.purpose}</p>
      </div>
    </div>
  );
}

function CredentialCard({ title, configured, configuredText, onUpdate, onValidate }) {
  return (
    <section className="rounded-2xl border border-border-subtle bg-surface/55 p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-primary/10 text-brand-primary"><LockKeyhole size={19} aria-hidden="true" /></span><div><p className="font-semibold text-text-primary">{title}</p><p className="mt-1 text-sm leading-5 text-text-secondary">{configured ? configuredText : 'Todavía no configurada. Agregá una credencial para activar el servicio.'}</p></div></div>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${configured ? 'bg-brand-primary/10 text-brand-primary' : 'bg-warning/10 text-warning'}`}>{configured && <CheckCircle2 size={13} aria-hidden="true" />}{configured ? 'Protegida' : 'Pendiente'}</span>
      </div>
      <div className="mt-5 flex flex-wrap gap-2 border-t border-border-subtle pt-4"><Button variant="outline" onClick={onUpdate}>Actualizar credencial</Button><Button variant="ghost" onClick={onValidate} disabled={!configured}>Validar conexión</Button></div>
    </section>
  );
}

export default function SaaSSuperAdminConfigurationPage() {
  const toast = useToast();
  const [settings, setSettings] = useState(blank);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [saving, setSaving] = useState(false);
  const [credential, setCredential] = useState(null);
  const [secret, setSecret] = useState('');
  const [emailCredential, setEmailCredential] = useState({ host: '', port: 587, user: '' });

  const load = async () => {
    try {
      setLoading(true); setError('');
      const { data } = await api.get('/api/superadmin/settings');
      setSettings((current) => ({ ...current, ...data.data }));
    } catch { setError('No pudimos cargar la configuración de plataforma.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const section = useMemo(() => SECTIONS.find((item) => item.id === selected), [selected]);
  const update = (key, field, value) => setSettings((current) => ({ ...current, [key]: { ...current[key], [field]: value } }));
  const status = (item) => {
    if (item.id === 'billing') return settings.global_billing?.enabled ? 'Activo' : 'Sin configurar';
    if (item.id === 'email') return settings.global_email?.enabled ? 'Operativo' : 'Sin configurar';
    if (item.id === 'maintenance') return settings.platform_maintenance?.maintenance_mode ? 'Mantenimiento activo' : 'Sin tareas pendientes';
    if (item.id === 'access' && !settings.platform_access?.require_superadmin_mfa) return 'Revisión recomendada';
    return 'Configurado';
  };

  const save = async () => {
    if (!section) return;
    try { setSaving(true); await api.put('/api/superadmin/settings', { [section.key]: settings[section.key] }); toast.success('Configuración guardada'); setSelected(null); await load(); }
    catch (requestError) { toast.error(requestError?.response?.data?.error?.message || 'No pudimos guardar los cambios.'); }
    finally { setSaving(false); }
  };

  const openCredential = (provider) => {
    setSecret('');
    if (provider === 'email') { const current = settings.global_email?.credential || {}; setEmailCredential({ host: current.host || '', port: current.port || 587, user: current.user || '' }); }
    setCredential(provider);
  };
  const rotateCredential = async () => {
    if (!secret.trim()) return toast.error('Ingresá la credencial nueva.');
    if (credential === 'email' && (!emailCredential.host.trim() || !emailCredential.user.trim())) return toast.error('Ingresá el servidor y el usuario de correo.');
    try {
      setSaving(true);
      const payload = credential === 'mercadopago' ? { provider: credential, secret } : { provider: credential, secret, credentials: emailCredential };
      await api.post('/api/superadmin/settings/credentials', payload);
      toast.success('Credencial actualizada de forma segura'); setSecret(''); setCredential(null); await load();
    } catch (requestError) { toast.error(requestError?.response?.data?.error?.message || 'No pudimos actualizar la credencial.'); }
    finally { setSaving(false); }
  };
  const validateCredential = async (provider) => {
    try { await api.post('/api/superadmin/settings/credentials/validate', { provider }); toast.success('La credencial está configurada correctamente.'); }
    catch (requestError) { toast.error(requestError?.response?.data?.error?.message || 'No hay una credencial disponible para validar.'); }
  };

  const renderEditor = () => {
    const value = settings[section?.key] || {};
    if (!section) return null;
    if (section.id === 'billing') return <div className="space-y-5"><Toggle checked={value.enabled} onChange={(next) => update(section.key, 'enabled', next)} label="Habilitar cobros de plataforma" hint="Activa el motor global de facturación SaaS para procesar comisiones y liquidaciones." /><Field label="Comisión marketplace (%)" hint="Porcentaje aplicado por IdentifiKte sobre cada operación confirmada." type="number" min="0" max="100" step="0.01" value={value.marketplace_fee ?? 0} onChange={(event) => update(section.key, 'marketplace_fee', Number(event.target.value))} /><CredentialCard title="Credencial de Mercado Pago" configured={value.credential?.configured} configuredText="Configurada y cifrada. El valor completo nunca vuelve a mostrarse." onUpdate={() => openCredential('mercadopago')} onValidate={() => validateCredential('mercadopago')} /></div>;
    if (section.id === 'email') return <div className="space-y-5"><Toggle checked={value.enabled} onChange={(next) => update(section.key, 'enabled', next)} label="Habilitar correo transaccional" hint="Envía tickets, recuperaciones de contraseña y notificaciones centrales." /><Field label="Remitente global" hint="Nombre y dirección que verán los destinatarios de los correos del sistema." type="email" value={value.from_email || ''} placeholder="IdentifiKte <hola@identifikte.app>" onChange={(event) => update(section.key, 'from_email', event.target.value)} /><CredentialCard title="Credencial del proveedor de correo" configured={value.credential?.configured} configuredText="Configurada, cifrada y lista para validar la conexión." onUpdate={() => openCredential('email')} onValidate={() => validateCredential('email')} /></div>;
    if (section.id === 'access') return <div className="space-y-5"><Toggle checked={value.require_superadmin_mfa} onChange={(next) => update(section.key, 'require_superadmin_mfa', next)} label="Exigir 2FA para superadmins" hint="Obliga a usar un segundo factor antes de acceder a controles privilegiados." /><div className="grid gap-4 sm:grid-cols-2"><Field label="Duración máxima de sesión" hint="Horas antes de solicitar un nuevo inicio de sesión." type="number" min="1" max="168" value={value.session_duration_hours} onChange={(event) => update(section.key, 'session_duration_hours', Number(event.target.value))} /><Field label="Vencimiento de recuperación" hint="Minutos de validez del enlace para recuperar contraseña." type="number" min="5" value={value.password_reset_ttl_minutes} onChange={(event) => update(section.key, 'password_reset_ttl_minutes', Number(event.target.value))} /></div></div>;
    if (section.id === 'data') return <div className="grid gap-5 sm:grid-cols-2"><Field label="Retención de auditoría" hint="Días que permanecen disponibles los registros inmutables." type="number" min="30" value={value.audit_retention_days} onChange={(event) => update(section.key, 'audit_retention_days', Number(event.target.value))} /><Field label="Retención de exportaciones" hint="Horas antes de eliminar automáticamente los archivos exportados." type="number" min="1" value={value.export_retention_hours} onChange={(event) => update(section.key, 'export_retention_hours', Number(event.target.value))} /><div className="sm:col-span-2"><Field label="Contacto de privacidad" hint="Correo que recibe solicitudes relacionadas con datos personales." type="email" value={value.privacy_contact || ''} onChange={(event) => update(section.key, 'privacy_contact', event.target.value)} /></div></div>;
    if (section.id === 'maintenance') return <div className="space-y-5"><Toggle checked={value.maintenance_mode} onChange={(next) => update(section.key, 'maintenance_mode', next)} label="Informar mantenimiento de plataforma" hint="Comunica una intervención a los equipos. No detiene pagos ni API automáticamente." /><label className="block"><span className="mb-2 block text-xs font-bold uppercase tracking-[.12em] text-text-muted">Mensaje operativo</span><textarea value={value.maintenance_message || ''} onChange={(event) => update(section.key, 'maintenance_message', event.target.value)} className="min-h-32 w-full resize-y rounded-xl border border-border-subtle bg-input-background p-4 text-sm leading-6 text-text-primary outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15" placeholder="Ej.: mantenimiento programado de 02:00 a 03:00..." /><span className="mt-2 block text-xs text-text-muted">Explicá qué servicio se verá afectado y durante cuánto tiempo.</span></label></div>;
    return <div className="space-y-5"><Toggle checked={value.beta_features_enabled} onChange={(next) => update(section.key, 'beta_features_enabled', next)} label="Habilitar pilotos internos" hint="Permite probar funciones beta gradualmente antes del lanzamiento general." /><label className="block"><span className="mb-2 block text-xs font-bold uppercase tracking-[.12em] text-text-muted">Canal de lanzamiento</span><select value={value.release_channel || 'stable'} onChange={(event) => update(section.key, 'release_channel', event.target.value)} className="min-h-12 w-full rounded-xl border border-border-subtle bg-input-background px-4 py-3 text-sm text-text-primary outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15"><option value="stable">Estable · funciones verificadas</option><option value="beta">Beta · acceso anticipado</option></select><span className="mt-2 block text-xs text-text-muted">Beta puede incluir cambios todavía en validación interna.</span></label></div>;
  };

  if (loading) return <div className="flex min-h-screen bg-background"><Sidebar /><main className="min-w-0 flex-1"><PageLoader text="Cargando configuración…" detail="Estamos preparando los controles de plataforma." /></main></div>;

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <main className="relative min-w-0 flex-1 overflow-y-auto">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(circle_at_78%_0%,rgba(0,232,135,.075),transparent_48%)]" />
        <div className="relative w-full px-5 py-6 md:px-8 md:py-8 xl:px-10">
          {error && <PageErrorBanner title="Configuración" message={error} />}
          <header className="mb-7 flex flex-wrap items-end justify-between gap-5 border-b border-border-subtle pb-6">
            <div><p className="text-xs font-bold tracking-[.2em] text-brand-primary">SUPERADMIN</p><h1 className="mt-2 text-3xl font-bold tracking-tight text-text-primary md:text-4xl">Configuración de IdentifiKte</h1><p className="mt-2 text-sm text-text-secondary md:text-base">Servicios centrales, políticas globales y controles de toda la plataforma.</p></div>
            <div className="flex items-center gap-3 rounded-xl border border-border-subtle bg-surface/60 px-4 py-3 text-sm text-text-secondary"><Activity size={18} className="text-brand-primary" aria-hidden="true" />Los cambios sensibles quedan auditados</div>
          </header>

          <section aria-labelledby="configuration-sections">
            <div className="mb-4 flex items-end justify-between gap-4"><div><h2 id="configuration-sections" className="text-xl font-bold text-text-primary">Controles de plataforma</h2><p className="mt-1 text-sm text-text-secondary">Elegí una sección para revisar su estado y modificarla.</p></div><p className="hidden text-xs font-semibold uppercase tracking-[.16em] text-text-muted md:block">6 áreas globales</p></div>
            <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {SECTIONS.map((item) => {
                const Icon = item.icon; const itemStatus = status(item); const warning = itemStatus.includes('Revisión') || itemStatus.includes('Mantenimiento') || itemStatus.includes('Sin configurar');
                return <button key={item.id} type="button" onClick={() => setSelected(item.id)} className="group relative min-h-48 overflow-hidden rounded-2xl border border-border bg-surface/65 p-5 text-left shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-brand-primary/45 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"><span className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-brand-primary/[.035] blur-2xl group-hover:bg-brand-primary/[.075]" /><span className="flex items-start justify-between gap-4"><span className="grid h-12 w-12 place-items-center rounded-2xl border border-brand-primary/15 bg-brand-primary/10 text-brand-primary"><Icon size={22} aria-hidden="true" /></span><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${warning ? 'bg-warning/10 text-warning' : 'bg-brand-primary/10 text-brand-primary'}`}>{itemStatus}</span></span><span className="mt-5 block text-base font-bold text-text-primary">{item.label}</span><span className="mt-2 block text-sm leading-6 text-text-secondary">{item.description}</span><span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-primary">Revisar configuración <ChevronRight size={15} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></span></button>;
              })}
            </div>
          </section>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-brand-primary/25 bg-[radial-gradient(circle_at_top_left,rgba(0,232,135,.08),transparent_55%)] p-5 md:p-6"><div className="flex gap-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-primary/10 text-brand-primary"><SlidersHorizontal size={20} aria-hidden="true" /></span><div><h2 className="font-bold text-text-primary">Responsabilidad del propietario</h2><p className="mt-2 text-sm leading-6 text-text-secondary">Estos cambios alcanzan organizaciones, eventos y personas. Revisá el impacto antes de guardar una política global.</p></div></div></section>
            <section className="rounded-2xl border border-border bg-surface/65 p-5 md:p-6"><div className="flex gap-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-primary/10 text-brand-primary"><Activity size={20} aria-hidden="true" /></span><div><h2 className="font-bold text-text-primary">Actividad reciente</h2><p className="mt-2 text-sm leading-6 text-text-secondary">Consultá quién modificó políticas o credenciales y cuándo ocurrió.</p><a href="/superadmin/audit" className="mt-3 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-brand-primary hover:underline">Ver auditoría completa <ArrowUpRight size={16} aria-hidden="true" /></a></div></div></section>
          </div>
          <EmergencyControlsSection scope="global" collapsed title="Contingencia de plataforma" description="Pausá ventas, checkouts o inscripciones solo ante una incidencia real. El acceso queda auditado." />
        </div>
      </main>

      <Dialog isOpen={Boolean(section)} onClose={() => !saving && setSelected(null)} title={section?.label} description={section?.description} size="full" className="max-w-3xl">
        <EditorIntro section={section} state={section ? status(section) : ''} />{renderEditor()}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-t border-border-subtle pt-5"><p className="flex items-center gap-2 text-xs text-text-muted"><Info size={15} aria-hidden="true" />El cambio se registrará en Auditoría global.</p><div className="flex gap-3"><Button variant="outline" onClick={() => setSelected(null)} disabled={saving}>Cancelar</Button><Button onClick={save} isLoading={saving}>Guardar cambios</Button></div></div>
      </Dialog>

      <Dialog isOpen={Boolean(credential)} onClose={() => !saving && setCredential(null)} title={credential === 'mercadopago' ? 'Actualizar credencial de Mercado Pago' : 'Actualizar credencial de correo'} description="Reemplazá la credencial protegida que utiliza IdentifiKte para conectarse con este servicio." size="wide">
        <div className="mb-5 flex gap-3 rounded-2xl border border-brand-primary/20 bg-brand-primary/[.04] p-4"><LockKeyhole size={20} className="mt-0.5 shrink-0 text-brand-primary" aria-hidden="true" /><p className="text-sm leading-6 text-text-secondary">El dato se cifra al guardarse, nunca vuelve a mostrarse completo y la actualización queda registrada en auditoría.</p></div>
        {credential === 'email' && <div className="mb-5 grid gap-4 sm:grid-cols-2"><Field label="Servidor SMTP" hint="Host proporcionado por el servicio de correo." value={emailCredential.host} placeholder="smtp.ejemplo.com" onChange={(event) => setEmailCredential((current) => ({ ...current, host: event.target.value }))} /><Field label="Puerto" hint="Normalmente 587 para una conexión segura." type="number" min="1" max="65535" value={emailCredential.port} onChange={(event) => setEmailCredential((current) => ({ ...current, port: Number(event.target.value) }))} /><div className="sm:col-span-2"><Field label="Usuario SMTP" value={emailCredential.user} placeholder="usuario@ejemplo.com" onChange={(event) => setEmailCredential((current) => ({ ...current, user: event.target.value }))} /></div></div>}
        <Field label={credential === 'mercadopago' ? 'Access token nuevo' : 'Contraseña o API key nueva'} hint="Pegá la credencial exacta entregada por el proveedor." type="password" value={secret} onChange={(event) => setSecret(event.target.value)} autoComplete="new-password" />
        <div className="mt-7 flex justify-end gap-3 border-t border-border-subtle pt-5"><Button variant="outline" onClick={() => setCredential(null)} disabled={saving}>Cancelar</Button><Button onClick={rotateCredential} isLoading={saving}>Actualizar credencial</Button></div>
      </Dialog>
    </div>
  );
}
