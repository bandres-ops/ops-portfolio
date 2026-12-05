import { useCallback, useEffect, useState } from 'react';
import { Bell, Clock3, History, Info, LockKeyhole, Mail, MoreVertical, Plus, UserPlus, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import { FEATURE_CODES } from '../../services/featureEntitlementService';
import { useOrganizationFeatureEntitlement } from '../../hooks/useOrganizationFeatureEntitlement';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import AdvancedAutomationBuilder from '../../components/automations/AdvancedAutomationBuilder';

const labels = { SUCCEEDED: 'Completada', PARTIALLY_FAILED: 'Parcialmente completada', PENDING: 'Pendiente', RUNNING: 'Ejecutando', RETRYING: 'Reintentando', FAILED: 'Fallida', SKIPPED: 'Omitida', CANCELLED: 'Cancelada' };
const emptyRule = () => ({ name: '', triggerType: 'incident.created', triggerConfig: {}, conditionTree: { type: 'group', operator: 'AND', children: [] }, steps: [{ id: `action-${Date.now()}`, type: 'CREATE_INTERNAL_ALERT', config: { severity: 'WARNING', title: '', message: '', recipients: [{ type: 'EVENT_ADMINS' }] } }] });
const safeError = (error) => error?.response?.data?.error?.message || 'No pudimos completar la operación.';
const triggerDescription = (rule) => {
  const descriptions = {
    'registration.completed': 'Cuando se completa una inscripción',
    'registration.created': 'Cuando se crea una inscripción',
    'incident.created': 'Cuando se crea un incidente crítico',
    'event.starts_soon': 'Antes del inicio del evento',
  };
  return descriptions[rule.triggerType] || rule.triggerType?.replace(/[._]/g, ' ') || 'Cuando se cumple la condición configurada';
};
const ruleIcon = (rule) => /incident|alert/i.test(rule.triggerType || '') ? Bell : /event.*start|reminder|time/i.test(rule.triggerType || '') ? Clock3 : UserPlus;

const enterpriseCapabilities = [
  { title: 'Mensajes automáticos', description: 'Enviá comunicaciones automáticas a los asistentes según reglas y momentos clave.', icon: Mail },
  { title: 'Reglas de inscripción', description: 'Automatizá aprobaciones, listas de espera y acciones según el tipo de inscripción.', icon: UserPlus },
  { title: 'Avisos operativos', description: 'Configurá notificaciones automáticas para tu equipo ante eventos importantes.', icon: Bell },
];

function LockedAutomations() {
  const [enterpriseOpen, setEnterpriseOpen] = useState(false);
  return (
    <div className="w-full">
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div>
          <div className="flex flex-wrap items-center gap-3"><h2 className="text-base font-bold text-text-primary">Automatizaciones del workspace</h2><span className="rounded-md border border-brand-primary/40 bg-brand-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-primary">Enterprise</span></div>
          <p className="mt-1 text-sm text-text-secondary">Creá reglas que se aplican a todos tus eventos desde un solo lugar.</p>
          <div className="mt-4 divide-y divide-border-subtle">
            {enterpriseCapabilities.map(({ title, description, icon: Icon }) => (
              <div key={title} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                <div className="flex min-w-0 items-start gap-3"><Icon size={19} className="mt-0.5 shrink-0 text-text-secondary" /><div><p className="text-sm font-medium text-text-primary">{title}</p><p className="mt-0.5 text-sm text-text-secondary">{description}</p></div></div>
                <span className="inline-flex shrink-0 items-center gap-2 text-xs font-semibold text-text-secondary"><LockKeyhole size={15} />Disponible en Enterprise</span>
              </div>
            ))}
          </div>
        </div>
        <aside className="border-t border-border-subtle pt-6 xl:border-l xl:border-t-0 xl:pl-8 xl:pt-0">
          <p className="text-sm text-text-secondary">Tu plan actual</p>
          <p className="mt-2 text-2xl font-bold text-text-primary">Pro</p>
          <p className="mt-3 text-sm leading-6 text-text-secondary">Desbloqueá automatizaciones del workspace y llevá tu operación al siguiente nivel.</p>
          <Button className="mt-5 w-full" onClick={() => setEnterpriseOpen(true)}>Conocer Enterprise <span aria-hidden="true" className="ml-1">›</span></Button>
          <Link to="/settings/billing?plans=true" className="mt-4 block text-center text-sm font-semibold text-brand-primary underline-offset-4 hover:underline">Comparar planes</Link>
        </aside>
      </div>
      <div className="mt-6 flex items-start gap-3 rounded-xl border border-border-subtle bg-surface px-4 py-3 text-sm text-text-secondary"><Info size={18} className="mt-0.5 shrink-0" />Las automatizaciones por evento se gestionan desde cada evento.</div>
      <Dialog isOpen={enterpriseOpen} onClose={() => setEnterpriseOpen(false)} title="Automatizaciones Enterprise" description="Creá reglas compartidas y simplificá la operación de todos tus eventos.">
        <p className="text-sm leading-6 text-text-secondary">Enterprise habilita mensajes automáticos, reglas de inscripción y avisos operativos a nivel workspace.</p>
        <div className="mt-6 flex justify-end"><Button onClick={() => setEnterpriseOpen(false)}>Entendido</Button></div>
      </Dialog>
    </div>
  );
}

export default function OrganizationAutomationsSection() {
  const { status, allowed, retry } = useOrganizationFeatureEntitlement(FEATURE_CODES.ADVANCED_AUTOMATIONS);
  const [data, setData] = useState(null); const [history, setHistory] = useState(null); const [historyFilters, setHistoryFilters] = useState({ ruleId: '', eventId: '', status: '' }); const [members, setMembers] = useState([]); const [tab, setTab] = useState('rules'); const [editor, setEditor] = useState(null); const [saving, setSaving] = useState(false); const [error, setError] = useState(''); const [webhookEndpoints, setWebhookEndpoints] = useState([]);
  const loadRules = async () => { try { setError(''); const response = await api.get('/api/organization/automations'); setData(response.data?.data || null); } catch (requestError) { setError(safeError(requestError)); } };
  const loadHistory = useCallback(async () => { try { setError(''); const query = new URLSearchParams(Object.entries(historyFilters).filter(([, value]) => value)); const response = await api.get(`/api/organization/automations/history?${query.toString()}`); setHistory(response.data?.data || null); } catch (requestError) { setError(safeError(requestError)); } }, [historyFilters]);
  useEffect(() => { if (allowed) { void loadRules(); api.get('/api/organization/automations/members?limit=50').then((response) => setMembers(response.data?.data?.items || [])).catch(() => {}); api.get('/api/organization/webhooks').then((response) => setWebhookEndpoints(response.data?.data || [])).catch(() => {}); } }, [allowed]);
  useEffect(() => { if (tab === 'history' && allowed) void loadHistory(); }, [tab, allowed, loadHistory]);
  const saveRule = async (draft) => { setSaving(true); try { const steps = draft.steps || []; const actions = steps.filter((step) => step.type !== 'DELAY'); const payload = { name: draft.name.trim(), scope: 'ORGANIZATION', triggerType: draft.triggerType, triggerConfig: draft.triggerConfig || {}, conditionTree: draft.conditionTree, conditions: draft.conditionTree?.children || [], actionType: actions[0]?.type, actionConfig: actions.length === 1 ? actions[0]?.config || {} : { actions }, actions, steps }; if (draft.id) await api.patch(`/api/organization/automations/${draft.id}`, payload); else await api.post('/api/organization/automations', payload); setEditor(null); await loadRules(); } catch (requestError) { setError(safeError(requestError)); } finally { setSaving(false); } };

  if (status === 'loading') return <div className="py-5 text-sm text-text-secondary">Verificando Automatizaciones avanzadas…</div>;
  if (status === 'error') return <div className="rounded-xl border border-danger/30 bg-danger/10 p-4 text-sm text-danger">No pudimos verificar Automatizaciones avanzadas. <button type="button" className="underline" onClick={retry}>Reintentar</button></div>;
  if (!allowed) return <LockedAutomations />;

  const rules = data?.rules || [];
  const fieldClass = 'h-9 rounded-lg border border-border bg-input-background px-2 text-xs text-text-primary';

  return (
    <div className="w-full">
      <section className="flex flex-col gap-4 border-b border-border-subtle py-5 first:pt-0 md:flex-row md:items-center md:justify-between md:py-7">
        <div><p className="inline-flex items-center gap-2 text-sm font-semibold text-brand-primary"><span className="h-2.5 w-2.5 rounded-full bg-brand-primary" />Enterprise activo</p><p className="mt-1 text-sm text-text-secondary">Las automatizaciones del workspace están habilitadas.</p></div>
        <Button className="w-full md:w-auto" onClick={() => setEditor(emptyRule())}><Plus size={16} /> Crear automatización</Button>
      </section>

      {error && <p role="alert" className="mt-5 rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger">{error}</p>}

      {tab === 'history' ? (
        <section className="py-5 md:py-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-base font-bold text-text-primary">Historial de ejecuciones</h2><p className="mt-1 text-sm text-text-secondary">Revisá las últimas ejecuciones de tus reglas.</p></div>
            <Button variant="secondary" size="compact" onClick={() => setTab('rules')}>Volver a reglas</Button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <select aria-label="Filtrar regla" value={historyFilters.ruleId} onChange={(e) => setHistoryFilters({ ...historyFilters, ruleId: e.target.value })} className={fieldClass}><option value="">Todas las reglas</option>{rules.map((rule) => <option key={rule.id} value={rule.id}>{rule.name}</option>)}</select>
            <select aria-label="Filtrar resultado" value={historyFilters.status} onChange={(e) => setHistoryFilters({ ...historyFilters, status: e.target.value })} className={fieldClass}><option value="">Todos los resultados</option>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
            <input aria-label="Filtrar evento" placeholder="ID de evento" value={historyFilters.eventId} onChange={(e) => setHistoryFilters({ ...historyFilters, eventId: e.target.value })} className="h-9 rounded-lg border border-border bg-input-background px-3 text-xs text-text-primary" />
          </div>
          <div className="mt-4 overflow-x-auto rounded-xl border border-border-subtle">{!history?.items?.length ? <p className="p-8 text-center text-sm text-text-secondary">Todavía no hay ejecuciones.</p> : <table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b border-border-subtle text-xs uppercase text-text-muted"><tr><th className="px-4 py-3">Fecha</th><th className="px-4 py-3">Regla</th><th className="px-4 py-3">Evento origen</th><th className="px-4 py-3">Disparador</th><th className="px-4 py-3">Resultado</th></tr></thead><tbody>{history.items.map((item) => <tr key={item.id} className="border-b border-border-subtle last:border-0"><td className="px-4 py-3 text-text-secondary">{item.createdAt ? new Date(item.createdAt).toLocaleString('es-AR') : '—'}</td><td className="px-4 py-3 text-text-primary">{item.ruleName || item.ruleSnapshot?.name || item.automationRuleId}</td><td className="px-4 py-3 text-text-secondary">{item.eventName || item.ruleSnapshot?.eventName || item.eventId || 'Organización'}</td><td className="px-4 py-3 text-text-primary">{item.triggerType}</td><td className="px-4 py-3">{labels[item.status] || item.status}</td></tr>)}</tbody></table>}</div>
        </section>
      ) : (
        <section className="py-5 md:py-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-text-primary">Reglas activas</h2>
            <Button variant="secondary" size="compact" onClick={() => setTab('history')}><History size={16} /> Ver historial</Button>
          </div>
          {!rules.length ? (
            <div className="mt-5 flex flex-col items-center rounded-xl border border-border-subtle bg-surface px-6 py-12 text-center">
              <Zap className="text-brand-primary" size={28} />
              <p className="mt-3 text-sm font-semibold text-text-primary">Todavía no hay reglas activas</p>
              <p className="mt-2 max-w-md text-sm text-text-secondary">Creá una automatización para operar varios eventos desde un mismo lugar.</p>
              <Button className="mt-5" onClick={() => setEditor(emptyRule())}><Plus size={15} /> Crear automatización</Button>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-border-subtle">
              {rules.map((rule) => { const Icon = ruleIcon(rule); return (
                <article key={rule.id} className="flex items-center gap-4 py-4 first:pt-0 last:pb-0">
                  <Icon size={20} className="shrink-0 text-text-secondary" />
                  <div className="min-w-0 flex-1"><p className="text-sm font-medium text-text-primary">{rule.name}</p><p className="mt-0.5 text-sm text-text-secondary">{triggerDescription(rule)}</p></div>
                  <span className={`hidden shrink-0 items-center gap-2 rounded-md px-2.5 py-1 text-xs font-bold sm:inline-flex ${rule.enabled ? 'bg-success/10 text-success' : 'bg-surface-sunken text-text-secondary'}`}><span className={`h-2 w-2 rounded-full ${rule.enabled ? 'bg-success' : 'bg-text-muted'}`} />{rule.enabled ? 'Activa' : 'Pausada'}</span>
                  <button type="button" aria-label={`Editar ${rule.name}`} onClick={() => setEditor(rule)} className="rounded-lg p-2 text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"><MoreVertical size={21} /></button>
                </article>
              ); })}
            </div>
          )}
        </section>
      )}

      <div className="flex items-start gap-3 rounded-xl border border-border-subtle bg-surface px-4 py-3 text-sm text-text-secondary"><Info size={18} className="mt-0.5 shrink-0" />Las automatizaciones por evento se gestionan desde cada evento.</div>

      {editor && <AdvancedAutomationBuilder initial={editor} metadata={data} scope="ORGANIZATION" onCancel={() => !saving && setEditor(null)} onSave={saveRule} saving={saving} advancedAllowed={allowed} vehicleAllowed={false} webhookEndpoints={webhookEndpoints} organizationMembers={members} />}
    </div>
  );
}
