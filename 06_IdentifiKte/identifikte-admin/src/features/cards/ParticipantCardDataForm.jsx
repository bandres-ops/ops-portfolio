import { useState } from 'react';
import api from '../../services/api';
const fields = [['full_name', 'Nombre y apellido', 200], ['document_number', 'Documento / DNI', 40], ['emergency_contact_name', 'Nombre del contacto de emergencia', 160], ['emergency_contact_phone', 'Teléfono del contacto de emergencia', 60], ['credential_role', 'Rol específico del carnet', 40]];
export default function ParticipantCardDataForm({ participant, onSaved }) {
  const [values, setValues] = useState(() => Object.fromEntries(fields.map(([key]) => [key, participant[key] || ''])));
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const changes = Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== (participant[key] || '')));
  const save = async event => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try { await api.patch('/api/organization/participants/' + participant.id + '/card-data', changes); await onSaved(); setNotice('Datos del carnet actualizados. Se usarán al volver a generar el PDF.'); }
    catch (requestError) { setError(requestError.response?.data?.error?.message || 'No se pudieron guardar los datos.'); }
    finally { setBusy(false); }
  };
  return <details className="mb-4 rounded-xl border border-border p-3"><summary className="cursor-pointer text-sm font-semibold">Editar datos del carnet</summary><p className="mt-2 text-xs text-text-secondary">DNI y emergencia se toman del formulario. Las correcciones que guardes aquí tienen prioridad. El QR se administra por el sistema; el rol impreso no concede permisos.</p><form onSubmit={save} className="mt-3 space-y-3">
    {fields.map(([key, label, max]) => <label key={key} className="block text-sm">{label}<input value={values[key]} maxLength={max} required={key === 'full_name'} onChange={event => setValues(current => ({ ...current, [key]: event.target.value }))} className="mt-1 w-full rounded border border-border bg-background p-2" /></label>)}
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}{notice && <p role="status" className="text-sm text-brand-primary">{notice}</p>}
    <button disabled={busy || !Object.keys(changes).length} className="rounded bg-brand-primary px-3 py-2 text-sm font-semibold text-slate-950">{busy ? 'Guardando…' : 'Guardar datos del carnet'}</button>
  </form></details>;
}
