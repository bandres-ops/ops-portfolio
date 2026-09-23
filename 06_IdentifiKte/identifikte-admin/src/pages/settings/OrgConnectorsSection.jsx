import React, { useEffect, useState } from 'react';
import { Cable, CheckCircle2, Clock3, Eye, Plus, RefreshCw, RotateCcw, X, XCircle } from 'lucide-react';
import { LoadingState } from '../../components/ui/Loader';
import api from '../../services/api';
import UpgradeCard from '../../components/entitlements/UpgradeCard';
import { FEATURE_CODES } from '../../services/featureEntitlementService';
import { useOrganizationFeatureEntitlement } from '../../hooks/useOrganizationFeatureEntitlement';
import { Button } from '../../components/ui/Button';

const safeError = (error, fallback) => error?.response?.data?.error?.message || error?.response?.data?.message || fallback;
const STATUS = { CONNECTED: ['Conectado', 'text-emerald-200 bg-emerald-400/10', CheckCircle2], REAUTH_REQUIRED: ['Requiere reconexión', 'text-amber-200 bg-amber-400/10', RotateCcw], ERROR: ['Error', 'text-red-200 bg-red-400/10', XCircle], DISABLED: ['Deshabilitado', 'text-text-secondary bg-white/5', XCircle], DISCONNECTED: ['Desconectado', 'text-text-secondary bg-white/5', XCircle], PENDING_CONFIGURATION: ['Pendiente de configuración', 'text-amber-200 bg-amber-400/10', Clock3] };
const EXECUTION_STATUS = { SUCCEEDED: 'Exitoso', PENDING: 'Pendiente', RUNNING: 'En curso', RETRYING: 'Reintentando', FAILED: 'Fallido', DEAD: 'Reintentos agotados', CANCELLED: 'Cancelado' };
const formatDate = (value) => value ? new Date(value).toLocaleString() : 'Nunca';

function RequestDialog({ onClose, onSent }) {
  const [form, setForm] = useState({ providerName: '', description: '' }); const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  const submit = async (event) => { event.preventDefault(); setSaving(true); setError(''); try { await api.post('/api/organization/integration-requests', form); onSent(); } catch (requestError) { setError(safeError(requestError, 'No pudimos enviar la solicitud.')); } finally { setSaving(false); } };
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true"><form onSubmit={submit} className="w-full max-w-lg space-y-5 rounded-2xl border border-border bg-surface p-6 shadow-2xl"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-primary">Solicitud comercial</p><h3 className="mt-1 text-xl font-bold text-text-primary">Solicitar integración</h3><p className="mt-1 text-sm text-text-secondary">Contanos qué sistema necesitás conectar. No incluyas contraseñas, tokens ni credenciales.</p></div><button type="button" aria-label="Cerrar" onClick={onClose} className="rounded-lg p-2 text-text-secondary hover:bg-surface-hover"><X size={18} /></button></div>{error && <p role="alert" className="rounded-lg border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-100">{error}</p>}<label className="block text-sm text-text-secondary">Sistema o proveedor<input required maxLength={120} value={form.providerName} onChange={(event) => setForm({ ...form, providerName: event.target.value })} placeholder="Ej.: ERP interno" className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-text-primary" /></label><label className="block text-sm text-text-secondary">Caso de uso y descripción<textarea required maxLength={1000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Qué necesitás sincronizar o automatizar" rows={5} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-text-primary" /></label><div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button><Button type="submit" isLoading={saving}>Enviar solicitud</Button></div></form></div>;
}

function InstallDialog({ definition, onClose, onInstalled }) {
  const [name, setName] = useState(definition?.displayName || '');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event) => {
    event.preventDefault(); setSaving(true); setError('');
    try {
      const installationResponse = await api.post('/api/organization/connectors', { connectorKey: definition.key, name, configuration: {} });
      const installation = installationResponse.data?.data;
      await api.post(`/api/organization/connectors/${installation.id}/credentials`, { authType: definition.authType, credentials: { webhookUrl }, metadata: {} });
      await api.post(`/api/organization/connectors/${installation.id}/enable`);
      onInstalled();
    } catch (requestError) { setError(safeError(requestError, 'No pudimos configurar el conector.')); } finally { setSaving(false); }
  };
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="connector-install-title">
    <form onSubmit={submit} className="w-full max-w-lg space-y-5 rounded-2xl border border-border bg-surface p-6 shadow-2xl">
      <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-primary">Conectar proveedor</p><h3 id="connector-install-title" className="mt-1 text-xl font-bold text-text-primary">Conectar {definition.displayName}</h3><p className="mt-1 text-sm text-text-secondary">Las credenciales se cifran en el servidor y nunca vuelven a mostrarse.</p></div><button type="button" aria-label="Cerrar" onClick={onClose} className="rounded-lg p-2 text-text-secondary hover:bg-surface-hover"><X size={18} /></button></div>
      {error && <p role="alert" className="rounded-lg border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-100">{error}</p>}
      <label className="block text-sm text-text-secondary">Nombre de la conexión<input required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-text-primary" /></label>
      <label className="block text-sm text-text-secondary">Slack Incoming Webhook URL<input required type="url" value={webhookUrl} onChange={(event) => setWebhookUrl(event.target.value)} placeholder="https://hooks.slack.com/services/..." className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-text-primary" /><span className="mt-1 block text-xs text-text-muted">Usá una URL oficial de Incoming Webhooks de Slack.</span></label>
      <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button><Button type="submit" isLoading={saving}>Conectar Slack</Button></div>
    </form>
  </div>;
}

function ExecutionDetail({ installation, onClose }) {
  const [data, setData] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  useEffect(() => { let active = true; api.get(`/api/organization/connectors/${installation.id}/executions`).then((response) => { if (active) setData(response.data?.data || []); }).catch((requestError) => { if (active) setError(safeError(requestError, 'No pudimos cargar la actividad.')); }).finally(() => active && setLoading(false)); return () => { active = false; }; }, [installation.id]);
  return <div className="mt-4 rounded-xl border border-border bg-background/40 p-5"><div className="flex items-start justify-between gap-4"><div><h4 className="font-semibold text-text-primary">Actividad de {installation.name}</h4><p className="mt-1 text-xs text-text-secondary">Historial seguro de ejecuciones. Nunca se muestran credenciales ni respuestas crudas.</p></div><button type="button" onClick={onClose} className="text-sm text-text-secondary hover:text-text-primary">Cerrar</button></div>{loading && <p className="mt-5 text-sm text-text-secondary">Cargando actividad...</p>}{error && <p role="alert" className="mt-5 text-sm text-red-200">{error}</p>}{!loading && !error && data?.length === 0 && <p className="mt-5 rounded-lg border border-border p-5 text-center text-sm text-text-secondary">Todavía no hay ejecuciones.</p>}{data?.length > 0 && <div className="mt-4 divide-y divide-border">{data.map((execution) => <div key={execution.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><div><p className="font-medium text-text-primary">{execution.operation}</p><p className="text-xs text-text-secondary">{formatDate(execution.createdAt)} · {execution.sourceType}</p></div><div className="text-right"><p className="font-medium text-text-primary">{EXECUTION_STATUS[execution.status] || execution.status}</p><p className="text-xs text-text-secondary">{execution.attemptCount} intento(s)</p></div></div>)}</div>}</div>;
}

export default function OrgConnectorsSection() {
  const { allowed, status: entitlementStatus, retry: retryEntitlement } = useOrganizationFeatureEntitlement(FEATURE_CODES.CUSTOM_INTEGRATIONS);
  const [definitions, setDefinitions] = useState([]); const [installations, setInstallations] = useState([]); const [loading, setLoading] = useState(false); const [error, setError] = useState(''); const [showRequest, setShowRequest] = useState(false); const [showInstall, setShowInstall] = useState(null); const [sent, setSent] = useState(false); const [selected, setSelected] = useState(null);
  const load = async () => { setLoading(true); setError(''); try { const [definitionResponse, installationResponse] = await Promise.all([api.get('/api/organization/connectors/definitions'), api.get('/api/organization/connectors')]); setDefinitions(definitionResponse.data?.data || []); setInstallations(installationResponse.data?.data || []); } catch (requestError) { setError(safeError(requestError, 'No pudimos cargar los conectores.')); } finally { setLoading(false); } };
  useEffect(() => { if (allowed) void load(); }, [allowed]);
  if (entitlementStatus === 'loading') return <div className="rounded-xl border border-border bg-surface p-6 text-sm text-text-secondary">Verificando acceso a Conectores...</div>;
  if (!allowed) return entitlementStatus === 'error' ? <div className="space-y-3"><p className="text-sm text-red-200">No pudimos verificar el acceso a Conectores.</p><Button size="compact" variant="secondary" onClick={retryEntitlement}>Reintentar</Button></div> : <UpgradeCard compact title="Conectores" description="Los conectores personalizados forman parte de Enterprise. Podés solicitar una integración para que evaluemos tu caso de uso." icon={Cable} />;
  return <div className="space-y-5">
    {sent && <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-emerald-400/30 bg-emerald-400/10 p-4 text-sm text-emerald-100"><span><strong>Solicitud enviada.</strong> Revisaremos el caso de uso y podremos contactarte para definir la integración.</span><button type="button" aria-label="Cerrar confirmación" onClick={() => setSent(false)}><X size={16} /></button></div>}
    <div className="flex flex-wrap items-start justify-between gap-4"><div><h3 className="text-lg font-bold text-text-primary">Conectores</h3><p className="mt-1 max-w-2xl text-sm text-text-secondary">Conectá IdentifiKTe con CRM, ERP y otras plataformas mediante integraciones desarrolladas según las necesidades de tu organización.</p></div><div className="flex gap-2"><Button size="compact" variant="secondary" onClick={load} disabled={loading}><RefreshCw size={14} /> Actualizar</Button><Button onClick={() => setShowRequest(true)}><Plus size={16} /> Solicitar integración</Button></div></div>
    {error && <div role="alert" className="rounded-lg border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-100">{error}</div>}
    {definitions.length > 0 && <div className="rounded-xl border border-border bg-surface p-5"><div><h4 className="font-semibold text-text-primary">Proveedores disponibles</h4><p className="mt-1 text-sm text-text-secondary">Conectá un proveedor habilitado con su flujo seguro de credenciales.</p></div><div className="mt-4 divide-y divide-border">{definitions.map((definition) => <div key={definition.key} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-medium text-text-primary">{definition.displayName}</p><p className="text-xs text-text-secondary">{definition.capabilities.join(' · ')}</p></div><Button size="compact" onClick={() => setShowInstall(definition)}><Plus size={14} /> Conectar</Button></div>)}</div></div>}
    {loading ? <div className="rounded-xl border border-border bg-surface"><LoadingState compact message="Cargando conectores…" detail="Consultando tus integraciones activas." /></div> : installations.length === 0 && <div className="rounded-xl border border-border bg-surface p-8 text-center"><Cable className="mx-auto text-text-muted" size={28} /><p className="mt-3 text-sm font-semibold text-text-primary">No hay conectores configurados</p><p className="mx-auto mt-1 max-w-lg text-sm text-text-secondary">Elegí un proveedor disponible para comenzar o solicitá una integración específica.</p><Button size="compact" variant="secondary" className="mt-4" onClick={() => setShowRequest(true)}>Solicitar una integración</Button></div>}
    {selected && <ExecutionDetail installation={selected} onClose={() => setSelected(null)} />}
    {showRequest && <RequestDialog onClose={() => setShowRequest(false)} onSent={() => { setShowRequest(false); setSent(true); }} />}
    {showInstall && <InstallDialog definition={showInstall} onClose={() => setShowInstall(null)} onInstalled={() => { setShowInstall(null); void load(); }} />}
  </div>;
}
