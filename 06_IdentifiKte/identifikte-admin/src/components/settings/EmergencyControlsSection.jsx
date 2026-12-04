import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import api from '../../services/api';
import { useConfirm } from '../../context/ConfirmContext';
import { Button } from '../ui/Button';
import EmergencyControlsModal from './EmergencyControlsModal';

const initialFlags = { pauseCheckouts: false, pauseSales: false, pauseRegistrations: false, pauseManualOperations: false };

const scopeConfig = {
  event: {
    get: (eventId) => `/api/events/${eventId}/emergency-control`,
    create: (eventId) => `/api/events/${eventId}/emergency-control`,
    revoke: (eventId, id) => `/api/events/${eventId}/emergency-control/${id}/revoke`,
    label: 'Evento',
  },
  organization: {
    get: () => '/api/organization/emergency-controls',
    create: () => '/api/organization/emergency-controls',
    revoke: (_eventId, id) => `/api/organization/emergency-controls/${id}/revoke`,
    label: 'Organización',
  },
  global: {
    get: () => '/api/superadmin/emergency-controls',
    create: () => '/api/superadmin/emergency-controls',
    revoke: (_eventId, id) => `/api/superadmin/emergency-controls/${id}/revoke`,
    label: 'Global',
  },
};

const flagLabels = [
  ['pauseCheckouts', 'Pausar nuevos checkouts'],
  ['pauseSales', 'Pausar nuevas ventas'],
  ['pauseRegistrations', 'Pausar inscripciones'],
  ['pauseManualOperations', 'Pausar operaciones manuales'],
];

const formatDate = (value) => value ? new Date(value).toLocaleString('es-AR') : 'Registrado';
const toSnakeCase = (value) => value.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

export default function EmergencyControlsSection({ eventId, scope = 'event', title, description, collapsed = false }) {
  const config = scopeConfig[scope] || scopeConfig.event;
  const confirm = useConfirm();
  const [state, setState] = useState(null);
  const [flags, setFlags] = useState(initialFlags);
  const [reason, setReason] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(!collapsed);

  const load = useCallback(async () => {
    try {
      setError('');
      const response = await api.get(config.get(eventId));
      setState(response.data.data);
    } catch (err) {
      setError(err?.response?.data?.error?.message || 'No pudimos cargar el estado operativo.');
    }
  }, [config, eventId]);

  useEffect(() => { void load(); }, [load]);

  const active = useMemo(() => (state?.controls || []).find((control) => control.active && control.scope === scope), [scope, state]);
  const effectiveControls = state?.controls || [];

  const submit = async (event) => {
    event.preventDefault();
    if (reason.trim().length < 5 || !Object.values(flags).some(Boolean) || (collapsed && !acknowledged)) {
      setError('Seleccioná una acción, explicá el motivo y confirmá que entendés el efecto.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await api.post(config.create(eventId), { ...flags, ...(scope === 'global' ? { scope: 'global' } : {}), reason: reason.trim(), confirm: true });
      setReason('');
      setFlags(initialFlags);
      setAcknowledged(false);
      await load();
      if (collapsed) setExpanded(false);
    } catch (err) {
      setError(err?.response?.data?.error?.message || 'No pudimos activar el control.');
    } finally {
      setLoading(false);
    }
  };

  const revoke = async () => {
    if (!active) return;
    const revokeReason = await confirm({
      title: 'Revertir control de emergencia',
      prompt: true,
      promptLabel: 'Motivo para revertir el control',
      promptInitialValue: 'Operación normal restablecida',
      promptRequired: true,
      promptMinLength: 5,
      promptMultiline: true,
      confirmLabel: 'Revertir control',
      confirmVariant: 'destructive',
    });
    if (revokeReason === null) return;
    setLoading(true);
    setError('');
    try {
      await api.post(config.revoke(eventId, active.id), { reason: revokeReason.trim(), confirm: true });
      await load();
    } catch (err) {
      setError(err?.response?.data?.error?.message || 'No pudimos revertir el control.');
    } finally {
      setLoading(false);
    }
  };

  const closeModal = () => { if (!loading) setExpanded(false); };
  const history = effectiveControls.length > 0 && <div className="space-y-3">{effectiveControls.map((control) => <div key={control.id} className={`rounded-xl border p-4 text-sm ${control.scope === scope && control.active ? 'border-semantic-warning/30 bg-semantic-warning/10' : 'border-border-subtle bg-background/60'}`}><div className="flex flex-wrap items-center justify-between gap-3"><p className="font-semibold text-text-primary">{control.active ? 'Control activo' : 'Control finalizado'} · {control.scope}</p>{control.active && control.scope === scope && <Button variant="secondary" onClick={revoke} isLoading={loading}>Revertir</Button>}</div><p className="mt-1 text-text-secondary">{control.reason}</p><p className="mt-2 text-xs text-text-muted">Activado por {control.activated_by || 'usuario autorizado'} · {formatDate(control.activated_at)}{control.deactivated_at ? ` · Revertido ${formatDate(control.deactivated_at)}` : ''}</p><p className="mt-2 text-xs text-text-muted">{flagLabels.filter(([key]) => control[toSnakeCase(key)]).map(([, label]) => label).join(' · ') || 'Sin acciones registradas'}</p></div>)}</div>;

  return <><section className="mt-8 overflow-hidden rounded-xl border border-semantic-warning/50 bg-semantic-warning/[0.035] shadow-sm" aria-labelledby={`emergency-controls-${scope}`}>
    <div className={`flex gap-4 px-5 py-5 md:px-6 ${!collapsed && expanded ? 'items-start border-b border-border-subtle/70' : 'items-center'}`}>
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-semantic-warning/10 text-warning"><AlertTriangle size={19} /></div>
      <div className="min-w-0 flex-1"><h2 id={`emergency-controls-${scope}`} className="text-base font-semibold text-text-primary">{title || `Controles de emergencia · ${config.label}`}</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-text-secondary">{description || 'Pausá acciones concretas de la operación cuando sea necesario.'}</p></div>
      {collapsed && <Button variant="secondary" onClick={() => setExpanded(true)}>{active ? 'Ver controles' : 'Abrir controles'}</Button>}
    </div>

    {!collapsed && expanded && <div className="px-5 py-5 md:px-6 md:py-6">
    {history}

    {!active && <form onSubmit={submit} className="space-y-5"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-text-muted">Acciones a pausar</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{flagLabels.map(([key, label]) => <label key={key} className="flex min-h-11 items-center gap-3 rounded-xl border border-border-subtle bg-background/50 px-3.5 py-2.5 text-sm text-text-secondary transition-colors hover:border-semantic-warning/30 hover:text-text-primary"><input type="checkbox" checked={flags[key]} onChange={(event) => setFlags((current) => ({ ...current, [key]: event.target.checked }))} />{label}</label>)}</div></div><div><label htmlFor={`emergency-reason-${scope}`} className="mb-2 block text-xs font-bold uppercase tracking-wider text-text-muted">Motivo</label><textarea id={`emergency-reason-${scope}`} required minLength={5} maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Motivo obligatorio" className="min-h-24 w-full resize-y rounded-xl border border-border-subtle bg-input-background p-3.5 text-sm text-text-primary outline-none transition-colors focus:border-brand-primary" /></div>{error && <p role="alert" className="text-sm text-danger">{error}</p>}<div className="flex justify-end"><Button type="submit" variant="secondary" isLoading={loading}>Activar control</Button></div></form>}
    {active && error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
    </div>}
  </section>
  {collapsed && <EmergencyControlsModal open={expanded} onClose={closeModal} onSubmit={submit} flags={flags} setFlags={setFlags} reason={reason} setReason={setReason} acknowledged={acknowledged} setAcknowledged={setAcknowledged} loading={loading} error={error} active={active} history={history} />}
  </>;
}
