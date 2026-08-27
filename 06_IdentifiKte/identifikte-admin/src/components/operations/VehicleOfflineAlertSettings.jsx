import { useCallback, useEffect, useState } from 'react';
import api from '../../services/api';
import { Button } from '../ui/Button';

const THRESHOLDS = [[300, '5 minutos'], [600, '10 minutos'], [900, '15 minutos'], [1800, '30 minutos'], [3600, '60 minutos']];

export function VehicleOfflineAlertSettings({ eventId }) {
  const [rule, setRule] = useState({ enabled: false, thresholdSeconds: 600, severity: 'WARNING' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get(`/api/events/${eventId}/operations/vehicles/alerts/offline`);
      const next = response.data.data?.rule;
      if (next) setRule({ enabled: next.enabled === true, thresholdSeconds: Number(next.thresholdSeconds) || 600, severity: next.severity || 'WARNING' });
    } catch (requestError) { setError(requestError.response?.data?.error?.message || 'No pudimos cargar la configuración de alertas.'); }
    finally { setLoading(false); }
  }, [eventId]);

  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await api.put(`/api/events/${eventId}/operations/vehicles/alerts/offline`, rule);
      setMessage('Configuración guardada.');
    } catch (requestError) { setError(requestError.response?.data?.error?.message || 'No pudimos guardar la configuración.'); }
    finally { setSaving(false); }
  };

  return <section className="mb-5 rounded-xl border border-border-subtle bg-background p-4" aria-label="Alertas de vehículos">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h3 className="text-sm font-semibold text-text-primary">Alerta por vehículo sin señal</h3><p className="mt-1 text-xs text-text-secondary">Se crea una alerta cuando un vehículo activo supera el umbral sin reportar ubicación.</p></div>
      <label className="flex items-center gap-2 text-xs font-semibold text-text-primary"><input type="checkbox" checked={rule.enabled} disabled={loading || saving} onChange={(event) => setRule((current) => ({ ...current, enabled: event.target.checked }))} /> Activada</label>
    </div>
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <label className="text-xs font-medium uppercase tracking-wider text-text-secondary">Sin señal durante<select value={rule.thresholdSeconds} disabled={loading || saving} onChange={(event) => setRule((current) => ({ ...current, thresholdSeconds: Number(event.target.value) }))} className="mt-1.5 h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm font-normal text-text-primary">{THRESHOLDS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="text-xs font-medium uppercase tracking-wider text-text-secondary">Severidad<select value={rule.severity} disabled={loading || saving} onChange={(event) => setRule((current) => ({ ...current, severity: event.target.value }))} className="mt-1.5 h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm font-normal text-text-primary"><option value="WARNING">Advertencia</option><option value="CRITICAL">Crítica</option></select></label>
    </div>
    {error && <p className="mt-3 text-xs text-danger" role="alert">{error}</p>}
    {message && <p className="mt-3 text-xs text-success" role="status">{message}</p>}
    <div className="mt-4 flex justify-end"><Button variant="secondary" size="compact" onClick={() => void save()} disabled={loading || saving}>{saving ? 'Guardando...' : 'Guardar configuración'}</Button></div>
  </section>;
}
