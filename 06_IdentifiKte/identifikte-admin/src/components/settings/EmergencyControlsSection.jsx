import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import api from '../../services/api';
import { Button } from '../ui/Button';

const initialFlags = { pauseSales: false, pauseRegistrations: false, pauseManualOperations: false };

export default function EmergencyControlsSection({ eventId }) {
  const [state, setState] = useState(null);
  const [flags, setFlags] = useState(initialFlags);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const load = async () => { try { const response = await api.get(`/api/events/${eventId}/emergency-control`); setState(response.data.data); } catch (err) { setError(err?.response?.data?.error?.message || 'No pudimos cargar el estado operativo.'); } };
  useEffect(() => { void load(); }, [eventId]);
  const active = state?.controls?.find((control) => control.active && control.scope === 'event');
  const submit = async (event) => {
    event.preventDefault();
    if (reason.trim().length < 5 || !Object.values(flags).some(Boolean)) { setError('Seleccioná una acción y explicá el motivo (mínimo 5 caracteres).'); return; }
    setLoading(true); setError('');
    try { await api.post(`/api/events/${eventId}/emergency-control`, { ...flags, pauseCheckouts: flags.pauseSales, reason: reason.trim(), confirm: true }); setReason(''); setFlags(initialFlags); await load(); } catch (err) { setError(err?.response?.data?.error?.message || 'No pudimos activar el control.'); } finally { setLoading(false); }
  };
  const revoke = async () => {
    const revokeReason = window.prompt('Motivo para revertir el control (mínimo 5 caracteres):', 'Operación normal restablecida');
    if (!revokeReason || revokeReason.trim().length < 5 || !active) return;
    setLoading(true); setError('');
    try { await api.post(`/api/events/${eventId}/emergency-control/${active.id}/revoke`, { reason: revokeReason.trim(), confirm: true }); await load(); } catch (err) { setError(err?.response?.data?.error?.message || 'No pudimos revertir el control.'); } finally { setLoading(false); }
  };
  return <section className="mt-8 rounded-xl border border-semantic-warning/30 bg-surface p-6" aria-labelledby="emergency-controls-title">
    <div className="flex items-start gap-3"><div className="rounded-lg bg-semantic-warning/10 p-2 text-warning"><AlertTriangle size={20} /></div><div><h2 id="emergency-controls-title" className="font-semibold text-text-primary">Controles de emergencia</h2><p className="mt-1 text-sm text-text-secondary">Pausá temporalmente nuevas ventas o inscripciones cuando la operación lo requiera.</p></div></div>
    {active && <div className="mt-4 rounded-lg border border-semantic-warning/30 bg-semantic-warning/10 p-4 text-sm"><p className="font-semibold text-warning">Control activo</p><p className="mt-1 text-text-secondary">{active.reason}</p><p className="mt-1 text-xs text-text-muted">Activado {active.activated_at ? new Date(active.activated_at).toLocaleString('es-AR') : ''} · actor {active.activated_by || 'registrado'}</p><Button className="mt-3" variant="secondary" onClick={revoke} isLoading={loading}>Revertir control</Button></div>}
    {!active && <form onSubmit={submit} className="mt-5 space-y-4"><div className="grid gap-3 sm:grid-cols-3">{[['pauseSales', 'Pausar nuevas ventas'], ['pauseRegistrations', 'Pausar inscripciones'], ['pauseManualOperations', 'Pausar registros manuales']].map(([key, label]) => <label key={key} className="flex items-center gap-2 rounded-lg border border-border p-3 text-sm text-text-secondary"><input type="checkbox" checked={flags[key]} onChange={(e) => setFlags((current) => ({ ...current, [key]: e.target.checked }))} />{label}</label>)}</div><textarea required minLength={5} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Motivo obligatorio" className="min-h-20 w-full rounded-lg border border-border bg-input-background p-3 text-sm text-text-primary" />{error && <p role="alert" className="text-sm text-danger">{error}</p>}<Button type="submit" variant="secondary" isLoading={loading}>Activar control</Button></form>}
    {active && error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
  </section>;
}
