import { useEffect, useState } from 'react';
import api from '../../services/api';
import cardData from '../../../../shared/cardData.cjs';

export default function CardSettingsForm({ onSaved }) {
  const [settings, setSettings] = useState(structuredClone(cardData.defaultCardSettings));
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState(''); const [error, setError] = useState('');
  useEffect(() => { api.get('/api/organization/card-settings').then(response => setSettings(response.data.data)).catch(() => setError('No se pudo cargar la configuración de carnets.')); }, []);
  const update = (key, value) => setSettings(current => ({ ...current, [key]: value }));
  const save = async event => {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try { const response = await api.put('/api/organization/card-settings', settings); setSettings(response.data.data); onSaved?.(response.data.data); setMessage('Configuración de carnets guardada.'); }
    catch (requestError) { setError(requestError.response?.data?.error?.message || 'No se pudo guardar la configuración.'); }
    finally { setBusy(false); }
  };
  if (!settings) return null;
  return <details className="rounded-xl border border-border bg-surface p-4"><summary className="cursor-pointer font-semibold">Datos institucionales del carnet</summary><p className="mt-2 text-xs text-text-secondary">Se comparten en las plantillas claras y oscuras, horizontales y verticales. Los campos obligatorios se definen en el formulario del evento.</p>
    <form onSubmit={save} className="mt-4 space-y-3">
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}{message && <p role="status" className="text-sm text-brand-primary">{message}</p>}
      {[['display_name', 'Nombre de la organización en el carnet', 'text'], ['contact_email', 'Mail de la organización', 'email'], ['contact_phone', 'Teléfono de la organización', 'text'], ['default_role', 'Rol predeterminado del carnet', 'text']].map(([key, label, type]) => <label key={key} className="block text-sm">{label}<input type={type} required={key === 'default_role'} maxLength={['display_name', 'contact_email'].includes(key) ? 160 : key === 'default_role' ? 40 : 60} value={settings[key] || ''} onChange={event => update(key, event.target.value)} className="mt-1 w-full rounded border border-border bg-background p-2" /></label>)}
      <p className="text-xs text-text-secondary">El rol impreso es una etiqueta visual; no concede permisos ni acceso a eventos.</p>
      {[['show_document', 'Mostrar DNI en el carnet'], ['show_emergency', 'Mostrar contacto de emergencia']].map(([key, label]) => <label key={key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings[key] ?? true} onChange={event => update(key, event.target.checked)} />{label}</label>)}
      <fieldset className="space-y-2"><legend className="mb-2 text-sm font-semibold">Teléfonos útiles</legend>{(settings.useful_phones || []).map((phone, index) => <div key={index} className="flex gap-2"><input aria-label={'Servicio útil ' + (index + 1)} required maxLength={60} value={phone.label} onChange={event => update('useful_phones', settings.useful_phones.map((item, i) => i === index ? { ...item, label: event.target.value } : item))} className="min-w-0 flex-1 rounded border border-border bg-background p-2 text-sm" /><input aria-label={'Número útil ' + (index + 1)} required maxLength={40} value={phone.number} onChange={event => update('useful_phones', settings.useful_phones.map((item, i) => i === index ? { ...item, number: event.target.value } : item))} className="min-w-0 flex-1 rounded border border-border bg-background p-2 text-sm" /><button type="button" aria-label={'Quitar teléfono útil ' + (index + 1)} onClick={() => update('useful_phones', settings.useful_phones.filter((_, i) => i !== index))}>×</button></div>)}<button type="button" disabled={(settings.useful_phones || []).length >= 8} onClick={() => update('useful_phones', [...(settings.useful_phones || []), { label: '', number: '' }])} className="rounded border border-border px-3 py-2 text-sm">Agregar teléfono útil</button></fieldset>
      <button disabled={busy} className="rounded bg-brand-primary px-3 py-2 text-sm font-semibold text-slate-950">{busy ? 'Guardando…' : 'Guardar datos institucionales'}</button>
    </form></details>;
}
