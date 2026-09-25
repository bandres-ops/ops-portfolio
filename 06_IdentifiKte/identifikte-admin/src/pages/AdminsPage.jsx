import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle, AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight,
  Clock3, Download, Eye, EyeOff, KeyRound, Laptop, Mail, MoreHorizontal, Plus, Search,
  ShieldCheck, ShieldOff, UserCog, Users, XCircle,
} from 'lucide-react';
import { Sidebar } from '../components/layout/Sidebar';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { DropdownItem, DropdownMenu } from '../components/ui/DropdownMenu';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeleton';
import PageErrorBanner from '../components/PageErrorBanner';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';

const PAGE_SIZE = 20;
const EMPTY_FORM = { fullName: '', email: '', password: '', organizationId: '', role: 'admin' };
const ACTION_COPY = {
  resend_invitation: { title: 'Reenviar invitación', description: 'Se invalidará el enlace anterior y se enviará una nueva invitación.', confirm: 'Reenviar invitación' },
  force_password_change: { title: 'Obligar cambio de contraseña', description: 'La contraseña actual dejará de funcionar, se cerrarán sus sesiones y recibirá un enlace seguro.', confirm: 'Solicitar cambio' },
  suspend: { title: 'Suspender cuenta', description: 'La cuenta perderá el acceso inmediatamente y todas sus sesiones quedarán cerradas.', confirm: 'Suspender cuenta', danger: true },
  reactivate: { title: 'Reactivar cuenta', description: 'La persona podrá volver a iniciar sesión con sus permisos actuales.', confirm: 'Reactivar cuenta' },
  revoke_sessions: { title: 'Revocar sesiones', description: 'Se cerrarán todas las sesiones activas de esta cuenta en todos sus dispositivos.', confirm: 'Revocar sesiones', danger: true },
};
const ROLE_LABEL = { owner: 'Propietario', admin: 'Administrador' };
const ROLE_ACCESS = {
  owner: 'Gestiona la organización, su facturación y el equipo.',
  admin: 'Gestiona eventos, asistentes y reportes.',
};
const STATUS_LABEL = { active: 'Activa', inactive: 'Inactiva', suspended: 'Suspendida', pending: 'Pendiente' };
const formatNumber = (value) => new Intl.NumberFormat('es-AR').format(Number(value || 0));
const formatDate = (value) => value ? new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value)) : 'Nunca';
const relativeTime = (value) => {
  if (!value) return 'Nunca';
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 1) return 'Ahora';
  if (minutes < 60) return `Hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Hace ${hours} h`;
  const days = Math.floor(hours / 24);
  return days < 30 ? `Hace ${days} día${days === 1 ? '' : 's'}` : formatDate(value);
};
const initials = (name) => String(name || 'A').split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
const csvCell = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;

function MetricCard({ icon: Icon, label, value, tone = 'green', onClick }) {
  const toneClass = tone === 'blue' ? 'bg-sky-400/10 text-sky-300 border-sky-400/15' : tone === 'amber' ? 'bg-warning/10 text-warning border-warning/15' : 'bg-brand-primary/10 text-brand-primary border-brand-primary/15';
  return <button type="button" onClick={onClick} className="group flex min-h-[106px] w-full items-center gap-4 rounded-2xl border border-border bg-surface/75 p-4 text-left shadow-[0_16px_42px_rgba(0,0,0,.14)] transition hover:border-brand-primary/30 hover:bg-surface-hover">
    <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl border ${toneClass}`}><Icon size={27} strokeWidth={1.8} /></span>
    <span className="min-w-0"><span className="block text-sm text-text-secondary">{label}</span><span className="mt-1 block text-3xl font-black tracking-tight text-text-primary">{formatNumber(value)}</span></span>
    <ChevronRight className="ml-auto text-text-muted transition group-hover:translate-x-0.5 group-hover:text-brand-primary" size={20} />
  </button>;
}

function SelectFilter({ label, value, onChange, children }) {
  return <label className="relative block min-w-0"><span className="sr-only">{label}</span><select aria-label={label} value={value} onChange={onChange} className="h-14 w-full appearance-none rounded-xl border border-border bg-background/70 px-4 pr-10 text-sm font-medium text-text-primary outline-none transition focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15">{children}</select><ChevronRight size={16} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 rotate-90 text-text-muted" /></label>;
}

function SecurityLabel({ admin }) {
  if (admin.invitationStatus !== 'accepted') return <span className="inline-flex items-center gap-2 text-warning"><Clock3 size={17} />Invitación {admin.invitationStatus === 'expired' ? 'vencida' : 'pendiente'}</span>;
  if (!admin.mfaEnabled) return <span className="inline-flex items-center gap-2 text-danger"><ShieldOff size={17} />Sin 2FA</span>;
  return <span className="inline-flex items-center gap-2 text-brand-primary"><ShieldCheck size={17} />2FA activa</span>;
}

function StatusLabel({ admin }) {
  const status = admin.invitationStatus !== 'accepted' ? 'pending' : admin.status;
  const colors = status === 'active' ? 'text-brand-primary' : status === 'suspended' ? 'text-danger' : status === 'pending' ? 'text-warning' : 'text-text-muted';
  return <span className={`inline-flex items-center gap-2 font-semibold ${colors}`}><span className="h-2.5 w-2.5 rounded-full bg-current" />{STATUS_LABEL[status] || status}</span>;
}

function CreateAdminModal({ organizations, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  const selectedOrganization = organizations.find((organization) => organization.id === form.organizationId);
  const passwordStrength = form.password.length >= 12 ? 3 : form.password.length >= 10 ? 2 : form.password.length >= 8 ? 1 : 0;
  const generatePassword = () => {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%*?';
    const values = new Uint32Array(16);
    window.crypto.getRandomValues(values);
    setForm((current) => ({ ...current, password: Array.from(values, (value) => alphabet[value % alphabet.length]).join('') }));
    setShowPassword(true);
    setError('');
    toast.success('Contraseña segura generada. Guardala antes de crear la cuenta.');
  };
  const submit = async (event) => {
    event.preventDefault();
    if (!form.fullName.trim() || !form.email.trim() || form.password.length < 8 || !form.organizationId) {
      setError('Completá nombre, email, organización y una contraseña de al menos 8 caracteres.');
      return;
    }
    setSaving(true); setError('');
    try {
      await api.post('/api/superadmin/admins', { ...form, fullName: form.fullName.trim(), email: form.email.trim() });
      toast.success('Administrador creado e invitación enviada.');
      onSaved(); onClose();
    } catch (requestError) { setError(requestError.response?.data?.error?.message || 'No se pudo crear el administrador.'); }
    finally { setSaving(false); }
  };
  const Step = ({ number, title, children, last = false }) => <section className="relative pl-14"><span className="absolute left-0 top-0 grid h-10 w-10 place-items-center rounded-full border-2 border-brand-primary bg-brand-primary/10 text-lg font-black text-brand-primary">{number}</span>{!last && <span className="absolute left-[19px] top-10 h-[calc(100%+1rem)] w-px bg-brand-primary/55" />}<h3 className="pt-1 text-lg font-bold">{title}</h3><div className="mt-4">{children}</div></section>;
  return <Dialog isOpen onClose={() => !saving && onClose()} title={<span className="flex items-center gap-3"><Users className="text-brand-primary" size={29} />Crear administrador</span>} description="Asigná una cuenta a una organización y definí su nivel de acceso." size="full">
    <form onSubmit={submit} className="overflow-hidden rounded-2xl border border-border bg-background/35">
      {error && <div className="m-5 flex items-center gap-2 rounded-xl border border-danger/25 bg-danger/10 p-3 text-sm text-danger"><AlertCircle size={18} />{error}</div>}
      <div className="grid lg:grid-cols-[minmax(0,1fr)_310px]">
        <div className="space-y-7 p-5 sm:p-7">
          <Step number="1" title="Cuenta">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-2"><span className="text-sm font-semibold">Nombre completo</span><input required value={form.fullName} onChange={update('fullName')} placeholder="Ingresá el nombre completo" className="h-11 w-full rounded-xl border border-border bg-surface px-4 text-sm outline-none transition focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15" /></label>
              <label className="space-y-2"><span className="text-sm font-semibold">Correo electrónico</span><input required type="email" value={form.email} onChange={update('email')} placeholder="usuario@ejemplo.com" className="h-11 w-full rounded-xl border border-border bg-surface px-4 text-sm outline-none transition focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15" /></label>
            </div>
          </Step>
          <Step number="2" title="Alcance">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-2"><span className="text-sm font-semibold">Organización</span><select required value={form.organizationId} onChange={update('organizationId')} className="h-11 w-full rounded-xl border border-border bg-surface px-4 text-sm outline-none transition focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15"><option value="">Seleccionar organización</option>{organizations.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}</select></label>
              <label className="space-y-2"><span className="text-sm font-semibold">Rol</span><select value={form.role} onChange={update('role')} className="h-11 w-full rounded-xl border border-border bg-surface px-4 text-sm outline-none transition focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15"><option value="admin">Administrador</option><option value="owner">Propietario</option></select></label>
            </div>
          </Step>
          <Step number="3" title="Acceso seguro" last>
            <label className="block max-w-md space-y-2"><span className="text-sm font-semibold">Contraseña temporal</span><span className="relative block"><input required minLength={8} type={showPassword ? 'text' : 'password'} value={form.password} onChange={update('password')} autoComplete="new-password" className="h-11 w-full rounded-xl border border-border bg-surface px-4 pr-12 text-sm outline-none transition focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15" /><button type="button" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary transition hover:text-brand-primary">{showPassword ? <EyeOff size={19} /> : <Eye size={19} />}</button></span></label>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3"><button type="button" onClick={generatePassword} className="text-sm font-bold text-brand-primary transition hover:text-brand-primary/75">Generar contraseña segura</button><div className="flex w-56 gap-2" aria-label={`Fortaleza de contraseña: ${passwordStrength} de 3`}><span className={`h-1.5 flex-1 rounded-full ${passwordStrength >= 1 ? 'bg-brand-primary' : 'bg-border'}`} /><span className={`h-1.5 flex-1 rounded-full ${passwordStrength >= 2 ? 'bg-brand-primary' : 'bg-border'}`} /><span className={`h-1.5 flex-1 rounded-full ${passwordStrength >= 3 ? 'bg-brand-primary' : 'bg-border'}`} /></div></div>
            <p className="mt-3 text-xs text-text-muted">La persona deberá cambiar esta contraseña en su primer inicio de sesión.</p>
          </Step>
        </div>
        <aside className="m-5 rounded-2xl border border-border bg-surface/50 p-5 lg:my-7 lg:ml-0 lg:mr-7"><div className="flex items-center gap-3 border-b border-border pb-4"><Users className="text-brand-primary" size={23} /><h3 className="text-lg font-bold">Resumen de acceso</h3></div><dl className="space-y-5 py-6"><div><dt className="text-sm text-text-muted">Organización</dt><dd className="mt-1 font-bold">{selectedOrganization?.name || 'Sin organización'}</dd></div><div><dt className="text-sm text-text-muted">Rol</dt><dd className="mt-1 font-bold">{ROLE_LABEL[form.role]}</dd></div><div><dt className="text-sm text-text-muted">Permisos</dt><dd className="mt-1 font-bold leading-6">{ROLE_ACCESS[form.role]}</dd></div></dl><div className="rounded-xl border border-brand-primary/50 bg-brand-primary/[.07] p-4 text-sm font-medium text-brand-primary">Podrás cambiar o revocar este acceso en cualquier momento.</div></aside>
      </div>
      <footer className="flex justify-end gap-3 border-t border-border px-5 py-5 sm:px-7"><Button type="button" variant="ghost" onClick={onClose} disabled={saving}>Cancelar</Button><Button type="submit" isLoading={saving} loadingLabel="Creando…">Crear administrador</Button></footer>
    </form>
  </Dialog>;
}

function AccountModal({ admin, onClose, onAction }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api.get(`/api/superadmin/admins/${admin.id}/account`).then((response) => active && setData(response.data.data)).catch((requestError) => active && setError(requestError.response?.data?.error?.message || 'No se pudo cargar la cuenta.'));
    return () => { active = false; };
  }, [admin.id]);
  return <Dialog isOpen onClose={onClose} title={admin.name} description={`${admin.email} · ${admin.organization?.name || 'Sin organización'}`} size="full">
    {error ? <PageErrorBanner message={error} /> : !data ? <div className="py-5"><TableSkeleton rows={5} columns={4} /></div> : <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-4">{[
        ['Rol', ROLE_LABEL[data.account.role]], ['Plan', data.account.organization?.plan || 'Sin plan'], ['Sesiones activas', data.sessions.filter((item) => item.active).length], ['Eventos vinculados', data.events.length],
      ].map(([label, value]) => <div key={label} className="rounded-xl border border-border bg-surface p-4"><p className="text-xs uppercase tracking-wider text-text-muted">{label}</p><p className="mt-2 font-bold">{value}</p></div>)}</div>
      <section className="rounded-xl border border-border bg-surface/60"><header className="flex items-center justify-between border-b border-border px-4 py-3"><div><h3 className="font-bold">Sesiones</h3><p className="text-xs text-text-muted">Dispositivos y accesos recientes</p></div><Button size="compact" variant="outline" onClick={() => onAction(admin, 'revoke_sessions')}>Revocar todas</Button></header><div className="divide-y divide-border-subtle">{data.sessions.length ? data.sessions.slice(0, 6).map((session) => <div key={session.id} className="flex items-center gap-3 px-4 py-3"><Laptop className="text-brand-primary" size={20} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{session.userAgent || 'Dispositivo sin identificar'}</p><p className="text-xs text-text-muted">{session.ip || 'IP no informada'} · {relativeTime(session.lastUsedAt || session.createdAt)}</p></div><span className={session.active ? 'text-xs font-semibold text-brand-primary' : 'text-xs text-text-muted'}>{session.active ? 'Activa' : 'Cerrada'}</span></div>) : <p className="p-4 text-sm text-text-muted">No hay sesiones registradas.</p>}</div></section>
      <div className="grid gap-5 lg:grid-cols-2"><section className="rounded-xl border border-border bg-surface/60 p-4"><h3 className="font-bold">Permisos</h3><div className="mt-3 space-y-2">{data.permissions.map((permission) => <p key={permission} className="flex items-center gap-2 text-sm text-text-secondary"><CheckCircle2 size={16} className="text-brand-primary" />{permission}</p>)}</div></section><section className="rounded-xl border border-border bg-surface/60 p-4"><h3 className="font-bold">Eventos vinculados</h3><div className="mt-3 space-y-2">{data.events.length ? data.events.slice(0, 5).map((event) => <div key={event.id} className="flex justify-between gap-3 text-sm"><span className="truncate text-text-secondary">{event.name}</span><span className="text-text-muted">{event.isResponsible ? 'Responsable' : formatDate(event.startDate)}</span></div>) : <p className="text-sm text-text-muted">Sin eventos vinculados.</p>}</div></section></div>
      <section className="rounded-xl border border-border bg-surface/60"><header className="border-b border-border px-4 py-3"><h3 className="font-bold">Actividad auditada</h3></header><div className="divide-y divide-border-subtle">{data.activity.length ? data.activity.slice(0, 8).map((item) => <div key={item.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm"><span className="font-medium">{String(item.action || 'actividad').replaceAll('_', ' ')}</span><span className="whitespace-nowrap text-text-muted">{relativeTime(item.timestamp)}</span></div>) : <p className="p-4 text-sm text-text-muted">Todavía no hay actividad auditada.</p>}</div></section>
    </div>}
  </Dialog>;
}

export default function AdminsPage() {
  const toast = useToast();
  const [admins, setAdmins] = useState([]);
  const [organizations, setOrganizations] = useState([]);
  const [summary, setSummary] = useState({ active: 0, pending: 0, no2fa: 0, inactive30: 0 });
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [filters, setFilters] = useState({ organizationId: '', role: '', status: '', securityRisk: '' });
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  const requestParams = useMemo(() => ({
    limit: PAGE_SIZE,
    ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
    ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)),
  }), [debouncedSearch, filters]);

  const loadAdmins = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const response = await api.get('/api/superadmin/admins', { params: { ...requestParams, page } });
      setAdmins(response.data.data.admins || []);
      setSummary(response.data.data.summary || {});
      setPagination(response.data.data.pagination || { page: 1, pages: 1, total: 0 });
    } catch (requestError) { setError(requestError.response?.data?.error?.message || 'No se pudieron cargar los administradores.'); }
    finally { setLoading(false); }
  }, [page, requestParams]);

  useEffect(() => { void loadAdmins(); }, [loadAdmins]);
  useEffect(() => { api.get('/api/superadmin/organizations', { params: { page: 1, limit: 100 } }).then((response) => setOrganizations(response.data.data?.organizations || [])).catch(() => setOrganizations([])); }, []);
  const setFilter = (key, value) => { setFilters((current) => ({ ...current, [key]: value })); setPage(1); };
  const applyRisk = (risk) => setFilter('securityRisk', filters.securityRisk === risk ? '' : risk);

  const runAction = async () => {
    if (!pendingAction) return;
    setActionLoading(true);
    try {
      await api.post(`/api/superadmin/admins/${pendingAction.admin.id}/actions`, { action: pendingAction.action });
      toast.success(ACTION_COPY[pendingAction.action].title + ' completado.');
      setPendingAction(null); setSelected(null); await loadAdmins();
    } catch (requestError) { toast.error(requestError.response?.data?.error?.message || 'No se pudo completar la acción.'); }
    finally { setActionLoading(false); }
  };

  const exportCsv = async () => {
    try {
      const response = await api.get('/api/superadmin/admins', { params: { ...requestParams, page: 1, limit: 100 } });
      const rows = response.data.data.admins || [];
      const lines = [['Administrador', 'Email', 'Organización', 'Plan', 'Rol', 'Invitación', '2FA', 'Última actividad', 'Estado'], ...rows.map((admin) => [admin.name, admin.email, admin.organization?.name, admin.organization?.plan, ROLE_LABEL[admin.role], admin.invitationStatus, admin.mfaEnabled ? 'Activa' : 'No configurada', admin.lastActivityAt, admin.status])];
      const blob = new Blob([`\uFEFF${lines.map((row) => row.map(csvCell).join(',')).join('\n')}`], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'administradores-identifikte.csv'; anchor.click(); URL.revokeObjectURL(url);
      toast.success('Exportación preparada.');
    } catch { toast.error('No se pudo exportar el listado.'); }
  };

  const actionCopy = pendingAction ? ACTION_COPY[pendingAction.action] : null;
  return <div className="flex h-screen overflow-hidden bg-background text-text-primary">
    <Sidebar />
    <main className="relative min-w-0 flex-1 overflow-y-auto p-4 custom-scrollbar md:p-6 xl:p-7">
      <div className="pointer-events-none absolute right-0 top-0 h-72 w-[42rem] bg-[radial-gradient(circle_at_top_right,rgba(0,232,135,.14),transparent_66%)]" />
      <div className="relative w-full">
        <header className="mb-6 flex flex-col justify-between gap-5 md:flex-row md:items-center"><div><p className="text-xs font-black uppercase tracking-[.14em] text-brand-primary">Superadmin</p><h1 className="mt-1 text-3xl font-black tracking-tight md:text-4xl">Administradores</h1><p className="mt-1 text-text-secondary">Gestioná el acceso y la relación operativa de cada organización.</p></div><Button onClick={() => setCreateOpen(true)} leftIcon={<Plus size={18} />}>Crear administrador</Button></header>
        <PageErrorBanner message={error} onRetry={loadAdmins} />
        <section className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><MetricCard icon={Users} label="Administradores activos" value={summary.active} onClick={() => setFilter('status', 'active')} /><MetricCard icon={Mail} label="Invitaciones pendientes" value={summary.pending} tone="blue" onClick={() => applyRisk('pending_invitation')} /><MetricCard icon={ShieldOff} label="Sin 2FA" value={summary.no2fa} onClick={() => applyRisk('no_2fa')} /><MetricCard icon={Clock3} label="Sin actividad 30 días" value={summary.inactive30} tone="amber" onClick={() => applyRisk('inactive_30')} /></section>
        <section className="mb-4 grid gap-3 lg:grid-cols-[1.65fr_1fr_1fr_1fr_1fr]"><label className="relative"><span className="sr-only">Buscar</span><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-text-secondary" size={20} /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Buscar persona, correo u organización" className="h-14 w-full rounded-xl border border-border bg-background/70 pl-12 pr-4 outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15" /></label><SelectFilter label="Organización" value={filters.organizationId} onChange={(event) => setFilter('organizationId', event.target.value)}><option value="">Todas las organizaciones</option>{organizations.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}</SelectFilter><SelectFilter label="Estado" value={filters.status} onChange={(event) => setFilter('status', event.target.value)}><option value="">Todos los estados</option><option value="active">Activas</option><option value="pending">Invitación pendiente</option><option value="suspended">Suspendidas</option><option value="inactive">Inactivas</option></SelectFilter><SelectFilter label="Rol" value={filters.role} onChange={(event) => setFilter('role', event.target.value)}><option value="">Todos los roles</option><option value="owner">Propietario</option><option value="admin">Administrador</option></SelectFilter><SelectFilter label="Riesgo" value={filters.securityRisk} onChange={(event) => setFilter('securityRisk', event.target.value)}><option value="">Todos los riesgos</option><option value="pending_invitation">Invitación pendiente</option><option value="no_2fa">Sin 2FA</option><option value="inactive_30">Inactividad prolongada</option></SelectFilter></section>
        <section className="overflow-hidden rounded-2xl border border-border bg-surface/60 shadow-[0_18px_60px_rgba(0,0,0,.16)]"><header className="flex items-center justify-between border-b border-border px-5 py-4"><h2 className="text-xl font-bold">Cuentas de administradores</h2><Button variant="outline" size="compact" leftIcon={<Download size={17} />} onClick={exportCsv}>Exportar</Button></header>
          {loading ? <div className="p-5"><TableSkeleton rows={5} columns={7} /></div> : !admins.length ? <EmptyState icon={UserCog} title="No hay cuentas para estos filtros" message="Probá cambiar la búsqueda o los filtros seleccionados." /> : <div className="overflow-x-auto"><table className="w-full min-w-[1120px] text-left text-sm"><thead className="border-b border-border bg-background/35 text-xs font-semibold text-text-secondary"><tr><th className="px-5 py-3">Administrador</th><th className="px-5 py-3">Organización</th><th className="px-5 py-3">Rol y acceso</th><th className="px-5 py-3">Seguridad</th><th className="px-5 py-3">Última actividad</th><th className="px-5 py-3">Estado</th><th className="px-5 py-3 text-right">Acción</th></tr></thead><tbody className="divide-y divide-border-subtle">{admins.map((admin) => <tr key={admin.id} className="transition-colors hover:bg-brand-primary/[.035]"><td className="px-5 py-3.5"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-full border border-brand-primary/25 bg-brand-primary/10 font-black text-brand-primary">{initials(admin.name)}</span><div><p className="font-bold">{admin.name}</p><p className="text-xs text-text-muted">{admin.email}</p></div></div></td><td className="px-5 py-3.5"><p className="font-semibold">{admin.organization?.name || 'Sin organización'}</p><p className="text-xs text-text-muted">Plan {admin.organization?.plan || 'sin asignar'}</p></td><td className="px-5 py-3.5"><span className={`rounded-full px-3 py-1 text-xs font-semibold ${admin.role === 'owner' ? 'bg-violet-400/15 text-violet-300' : 'bg-sky-400/15 text-sky-300'}`}>{ROLE_LABEL[admin.role] || admin.role}</span></td><td className="px-5 py-3.5 font-medium"><SecurityLabel admin={admin} /></td><td className="px-5 py-3.5 text-text-secondary">{relativeTime(admin.lastActivityAt)}</td><td className="px-5 py-3.5"><StatusLabel admin={admin} /></td><td className="px-5 py-3.5"><div className="flex justify-end gap-2"><Button size="compact" variant="outline" onClick={() => setSelected(admin)}>Ver cuenta</Button><DropdownMenu trigger={<button type="button" aria-label={`Acciones de ${admin.name}`} className="grid h-10 w-10 place-items-center rounded-lg border border-border text-text-secondary hover:bg-surface-hover"><MoreHorizontal size={19} /></button>}><DropdownItem icon={<Mail size={17} />} disabled={admin.invitationStatus === 'accepted'} onClick={() => setPendingAction({ admin, action: 'resend_invitation' })}>Reenviar invitación</DropdownItem><DropdownItem icon={<KeyRound size={17} />} onClick={() => setPendingAction({ admin, action: 'force_password_change' })}>Obligar cambio de contraseña</DropdownItem><DropdownItem icon={<Laptop size={17} />} onClick={() => setPendingAction({ admin, action: 'revoke_sessions' })}>Revocar sesiones</DropdownItem><DropdownItem icon={admin.status === 'suspended' ? <CheckCircle2 size={17} /> : <XCircle size={17} />} onClick={() => setPendingAction({ admin, action: admin.status === 'suspended' ? 'reactivate' : 'suspend' })}>{admin.status === 'suspended' ? 'Reactivar cuenta' : 'Suspender cuenta'}</DropdownItem></DropdownMenu></div></td></tr>)}</tbody></table></div>}
        </section>
        {pagination.pages > 1 && <div className="mt-4 flex items-center justify-between text-sm text-text-secondary"><span>{pagination.total} cuentas</span><div className="flex items-center gap-3"><Button variant="outline" size="compact" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)} leftIcon={<ChevronLeft size={16} />}>Anterior</Button><span>{page} / {pagination.pages}</span><Button variant="outline" size="compact" disabled={page >= pagination.pages || loading} onClick={() => setPage((value) => value + 1)} rightIcon={<ChevronRight size={16} />}>Siguiente</Button></div></div>}
        {(summary.pending > 0 || summary.no2fa > 0 || summary.inactive30 > 0) && <div className="mt-5 flex flex-col items-start justify-between gap-4 rounded-2xl border border-warning/40 bg-warning/[.08] px-5 py-4 sm:flex-row sm:items-center"><div className="flex items-center gap-3 text-warning"><AlertTriangle size={25} /><p className="font-semibold">{summary.pending} invitaciones pendientes <span className="mx-2 text-text-muted">·</span> {summary.no2fa} cuentas sin 2FA <span className="mx-2 text-text-muted">·</span> {summary.inactive30} con inactividad prolongada</p></div><Button variant="outline" size="compact" onClick={() => applyRisk('pending_invitation')}>Revisar</Button></div>}
      </div>
    </main>
    {createOpen && <CreateAdminModal organizations={organizations} onClose={() => setCreateOpen(false)} onSaved={loadAdmins} />}
    {selected && <AccountModal admin={selected} onClose={() => setSelected(null)} onAction={(admin, action) => setPendingAction({ admin, action })} />}
    <Dialog isOpen={Boolean(pendingAction)} onClose={() => !actionLoading && setPendingAction(null)} title={actionCopy?.title} description={actionCopy?.description} size="small"><div className={`rounded-xl border p-4 text-sm ${actionCopy?.danger ? 'border-danger/25 bg-danger/10 text-danger' : 'border-warning/25 bg-warning/10 text-text-secondary'}`}>Esta acción quedará registrada en la auditoría de la plataforma.</div><div className="mt-5 flex justify-end gap-3"><Button variant="outline" onClick={() => setPendingAction(null)} disabled={actionLoading}>Cancelar</Button><Button variant={actionCopy?.danger ? 'danger' : 'primary'} onClick={runAction} isLoading={actionLoading} loadingLabel="Procesando…">{actionCopy?.confirm}</Button></div></Dialog>
  </div>;
}
