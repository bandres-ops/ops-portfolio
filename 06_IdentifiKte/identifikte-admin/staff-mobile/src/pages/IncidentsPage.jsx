import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, Crosshair, MapPin, Plus, RefreshCw, Send, X } from 'lucide-react';
import { useParams } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { MobileShell } from '../components/MobileShell';
import { captureCurrentLocation } from '../services/incidentLocation';
import { hasEffectivePermission } from '../services/permissions';

const INCIDENT_TYPES = [
  ['MEDICAL', 'Médico'], ['SECURITY', 'Seguridad'], ['LOGISTICS', 'Logística'],
  ['LOST_PERSON', 'Persona perdida'], ['VEHICLE', 'Vehículo'], ['INFRASTRUCTURE', 'Infraestructura'], ['OTHER', 'Otro'],
];
const INCIDENT_SEVERITIES = [['LOW', 'Baja'], ['MEDIUM', 'Media'], ['HIGH', 'Alta'], ['CRITICAL', 'Crítica']];
const INCIDENT_STATUSES = { OPEN: 'Abierto', IN_PROGRESS: 'En progreso', RESOLVED: 'Resuelto', CANCELLED: 'Cancelado' };
const INCIDENT_TYPES_LABELS = Object.fromEntries(INCIDENT_TYPES);
const INCIDENT_SEVERITY_LABELS = Object.fromEntries(INCIDENT_SEVERITIES);

const createInitialForm = () => ({ type: 'OTHER', severity: 'MEDIUM', title: '', description: '', latitude: '', longitude: '' });
const requestKey = () => globalThis.crypto?.randomUUID?.() || `incident-${Date.now()}-${Math.random().toString(16).slice(2)}`;
const formatTime = (value) => value ? new Date(value).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'Sin fecha';

function SeverityBadge({ severity }) {
  const className = severity === 'CRITICAL' || severity === 'HIGH' ? 'badge-error' : severity === 'MEDIUM' ? 'badge-warning' : 'badge-success';
  return <span className={`badge ${className}`}>{INCIDENT_SEVERITY_LABELS[severity] || severity}</span>;
}

function IncidentForm({ eventId, onCancel, onCreated }) {
  const [form, setForm] = useState(createInitialForm);
  const [location, setLocation] = useState(null);
  const [locationState, setLocationState] = useState('idle');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const useCurrentLocation = async () => {
    setLocationState('locating');
    setError('');
    try {
      const nextLocation = await captureCurrentLocation();
      setLocation(nextLocation);
      setForm((current) => ({ ...current, latitude: nextLocation.latitude, longitude: nextLocation.longitude }));
      setLocationState('ready');
    } catch (locationError) {
      setLocationState('idle');
      if (locationError?.code === 1) setError('No pudimos acceder a tu ubicación. Podés enviar el incidente sin ubicación.');
      else if (locationError?.code === 3) setError('La ubicación tardó demasiado. Podés enviar el incidente sin ubicación.');
      else setError('No pudimos acceder a tu ubicación. Podés enviar el incidente sin ubicación.');
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const response = await api.post('/api/events/' + event.currentTarget.dataset.eventId + '/incidents', {
        ...form,
        latitude: form.latitude || null,
        longitude: form.longitude || null,
      }, { headers: { 'Idempotency-Key': requestKey() } });
      onCreated(response.data.data.incident);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'No se pudo reportar el incidente. Revisá la conexión e intentá nuevamente.');
    } finally {
      setSubmitting(false);
    }
  };

  return <form className="incident-form-mobile" data-event-id={eventId} onSubmit={submit}>
    <div className="section-head"><div><span className="section-kicker">Nuevo reporte</span><h2>Reportar incidente</h2></div><button type="button" className="ghost-icon-btn" onClick={onCancel} aria-label="Cerrar formulario"><X size={20} /></button></div>
    <label>Tipo<select className="mobile-input" value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}>{INCIDENT_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label>Severidad<select className="mobile-input" value={form.severity} onChange={(event) => setForm({ ...form, severity: event.target.value })}>{INCIDENT_SEVERITIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label>Título<input className="mobile-input" required maxLength={120} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Qué está pasando" /></label>
    <label>Descripción<textarea className="mobile-input incident-textarea" maxLength={2000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Información útil para el equipo (opcional)" rows={4} /></label>
    <div className="incident-location-box"><div className="section-head"><div><strong><MapPin size={16} /> Ubicación</strong><span>Opcional. Solo se captura cuando lo pedís.</span></div>{location && <button type="button" className="ghost-btn" onClick={() => { setLocation(null); setLocationState('idle'); setForm({ ...form, latitude: '', longitude: '' }); }}>Quitar</button>}</div>{location ? <p className="location-state ok">Ubicación agregada · precisión aproximada: {location.accuracy ? `${Math.round(location.accuracy)} m` : 'no disponible'}</p> : <button type="button" className="ghost-btn location-button" onClick={useCurrentLocation} disabled={locationState === 'locating'}><Crosshair size={18} />{locationState === 'locating' ? 'Obteniendo ubicación…' : 'Usar mi ubicación actual'}</button>}</div>
    {error && <div className="inline-banner error" role="alert">{error}</div>}
    <div className="incident-form-actions"><button type="button" className="ghost-btn" onClick={onCancel} disabled={submitting}>Cancelar</button><button type="submit" className="primary-btn" disabled={submitting || !form.title.trim()}>{submitting ? 'Enviando…' : <><Send size={17} /> Enviar incidente</>}</button></div>
  </form>;
}

function IncidentDetail({ incident, onBack }) {
  return <section className="incident-detail-mobile"><button type="button" className="ghost-btn" onClick={onBack}><ArrowLeft size={17} /> Volver a incidentes</button><div className="section-head"><div><span className="section-kicker">Detalle</span><h2>{incident.title}</h2></div><SeverityBadge severity={incident.severity} /></div><div className="incident-detail-grid"><div><span>Tipo</span><strong>{INCIDENT_TYPES_LABELS[incident.type] || incident.type}</strong></div><div><span>Estado</span><strong>{INCIDENT_STATUSES[incident.status] || incident.status}</strong></div><div><span>Reportó</span><strong>{incident.created_by_name || 'Staff'}</strong></div><div><span>Asignado</span><strong>{incident.assigned_staff_name || 'Sin asignar'}</strong></div><div><span>Creado</span><strong>{formatTime(incident.occurred_at || incident.created_at)}</strong></div><div><span>Actualizado</span><strong>{formatTime(incident.updated_at)}</strong></div></div><p className="incident-description-mobile">{incident.description || 'Sin descripción.'}</p>{incident.latitude != null && <p className="location-state ok"><MapPin size={16} /> Ubicación registrada</p>}</section>;
}

export default function IncidentsPage() {
  const { eventId, incidentId } = useParams();
  const { user } = useAuth();
  const canView = hasEffectivePermission(user?.permissions, 'incident.view');
  const canCreate = hasEffectivePermission(user?.permissions, 'incident.create');
  const [items, setItems] = useState([]);
  const [eventName, setEventName] = useState('Evento');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [detail, setDetail] = useState(null);

  const load = useCallback(async (silent = false) => {
    if (!canView) { setLoading(false); return; }
    if (silent) setRefreshing(true); else setLoading(true);
    setError('');
    try {
      const response = await api.get(`/api/events/${eventId}/incidents`, { params: { limit: 50 } });
      setItems(response.data.data?.items || []);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'No pudimos cargar tus incidentes.');
    } finally { setLoading(false); setRefreshing(false); }
  }, [canView, eventId]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!incidentId || !canView) return;
    void openDetail({ id: incidentId });
  }, [incidentId, canView]);
  useEffect(() => { api.get(`/api/events/${eventId}/stats`).then((response) => setEventName(response.data.data?.event_name || 'Evento')).catch(() => {}); }, [eventId]);

  const handleCreated = (incident) => {
    setItems((current) => [incident, ...current]);
    setFormOpen(false);
    setDetail(incident);
  };
  const openDetail = async (incident) => {
    try { const response = await api.get(`/api/events/${eventId}/incidents/${incident.id}`); setDetail(response.data.data?.incident || incident); } catch (requestError) { setError(requestError.response?.data?.error?.message || 'No pudimos cargar el incidente.'); }
  };
  const emptyMessage = useMemo(() => canCreate ? 'Aún no tenés incidentes reportados o asignados.' : 'No tenés permisos para consultar incidentes.', [canCreate]);

  return <MobileShell eventId={eventId} eventName={eventName}>
    {detail ? <IncidentDetail incident={detail} onBack={() => setDetail(null)} /> : formOpen ? <IncidentForm eventId={eventId} onCancel={() => setFormOpen(false)} onCreated={handleCreated} /> : <>
      <section className="hero-panel"><div className="hero-copy"><div className="hero-chip"><AlertTriangle size={14} /> Incidentes</div><h2>Operación segura</h2><p>Consultá incidentes relevantes del evento y reportá una situación cuando sea necesario.</p></div><button className="icon-button" type="button" onClick={() => load(true)} disabled={refreshing}><RefreshCw size={16} className={refreshing ? 'spin' : ''} />Actualizar</button></section>
      {error && <div className="inline-banner error" role="alert">{error}</div>}
      {canCreate && <button type="button" className="primary-btn incident-create-cta" onClick={() => setFormOpen(true)}><Plus size={18} /> Reportar incidente</button>}
      <section className="empty-card-mobile incident-list-mobile">{loading ? <p>Cargando incidentes…</p> : items.length ? items.map((incident) => <button type="button" className="incident-row-mobile" key={incident.id} onClick={() => openDetail(incident)}><div><strong>{incident.title}</strong><span>{INCIDENT_TYPES_LABELS[incident.type] || incident.type} · {formatTime(incident.occurred_at || incident.created_at)}</span><span>{incident.assigned_staff_name || 'Sin asignar'} · {incident.created_by_name || 'Staff'}</span></div><div><SeverityBadge severity={incident.severity} /><small>{INCIDENT_STATUSES[incident.status] || incident.status}</small></div></button>) : <><AlertTriangle size={28} /><strong>{emptyMessage}</strong>{canCreate && <button type="button" className="ghost-btn" onClick={() => setFormOpen(true)}>Reportar incidente</button>}</>}</section>
    </>}
  </MobileShell>;
}
