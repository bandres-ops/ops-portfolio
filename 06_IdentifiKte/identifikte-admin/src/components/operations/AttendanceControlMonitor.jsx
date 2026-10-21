import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, AlertCircle, Check, CheckCircle2, Clock3, RefreshCw, Search, ShieldCheck, Users, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import { createEventSocket } from '../../services/socket';
import { useAuth } from '../../context/AuthContext';

const STATUS = { DRAFT: 'Sin iniciar', OPEN: 'En curso', CLOSED: 'Cerrado' };
const ISSUE_STATUS = { PENDING_REVIEW: 'Pendiente de revisión', IN_CONTACT: 'En seguimiento', LOCATED_VERIFIED: 'Ubicado · verificar', RESOLVED: 'Resuelto' };
const errMessage = (e) => e?.response?.data?.error?.message || 'No pudimos cargar los controles de asistencia.';
const dateTime = (value) => value ? new Date(value).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : 'Todavía no hay registros';

export function AttendanceControlMonitor({ eventId }) {
  const { user } = useAuth();
  const canManage = ['owner', 'admin'].includes(user?.role);
  const [controls, setControls] = useState([]);
  const [checkpoints, setCheckpoints] = useState([]);
  const [issues, setIssues] = useState([]);
  const [selected, setSelected] = useState(null);
  const [people, setPeople] = useState([]);
  const [personHistory, setPersonHistory] = useState(null);
  const [filter, setFilter] = useState('PENDING');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [issuesError, setIssuesError] = useState('');
  const [connected, setConnected] = useState(false);
  const [issueAction, setIssueAction] = useState({});
  const [issueNotesDraft, setIssueNotesDraft] = useState({});

  const loadControls = useCallback(async () => {
    const [controlsResult, checkpointsResult] = await Promise.allSettled([
      api.get(`/api/events/${eventId}/attendance-controls`),
      api.get(`/api/events/${eventId}/settings/checkpoints`),
    ]);
    if (controlsResult.status === 'rejected') throw controlsResult.reason;
    const rows = controlsResult.value.data?.data?.items || [];
    setControls(rows);
    setSelected((current) => current ? rows.find((r) => r.id === current.id) || null : null);
    setCheckpoints(checkpointsResult.status === 'fulfilled' ? checkpointsResult.value.data?.data?.checkpoints || [] : []);
  }, [eventId]);

  const loadIssues = useCallback(async () => {
    if (!canManage) return;
    const { data } = await api.get(`/api/events/${eventId}/attendance-incidents`, { params: { limit: 100 } });
    setIssues(data?.data?.items || []);
  }, [eventId, canManage]);

  const refresh = useCallback(async (initial = false) => {
    if (initial) setLoading(true);
    const [controlsResult, issuesResult] = await Promise.allSettled([loadControls(), loadIssues()]);
    if (controlsResult.status === 'fulfilled') setError('');
    else setError(errMessage(controlsResult.reason));
    if (issuesResult.status === 'fulfilled') setIssuesError('');
    else setIssuesError('Los seguimientos no están disponibles en este momento. Los puntos de control siguen funcionando.');
    setLoading(false);
  }, [loadControls, loadIssues]);

  useEffect(() => { refresh(true); }, [refresh]);
  useEffect(() => {
    const socket = createEventSocket(eventId);
    const updateConnection = () => setConnected(Boolean(socket.connected));
    const update = () => { refresh(false); };
    socket.on('connect', updateConnection);
    socket.on('disconnect', updateConnection);
    socket.on('connect_error', updateConnection);
    socket.on('attendance.updated', update);
    updateConnection();
    return () => { socket.off('connect', updateConnection); socket.off('disconnect', updateConnection); socket.off('connect_error', updateConnection); socket.off('attendance.updated', update); socket.disconnect(); };
  }, [eventId, refresh]);

  const selectedControlId = selected?.id;
  useEffect(() => {
    if (!selectedControlId || filter === 'INCIDENTS') { setPeople([]); return; }
    let alive = true;
    api.get(`/api/events/${eventId}/attendance-controls/${selectedControlId}/roster`, { params: { status: filter, search: query, limit: 100, offset: 0 } })
      .then(({ data }) => { if (alive) setPeople(data?.data?.items || []); })
      .catch((e) => { if (alive) setError(errMessage(e)); });
    return () => { alive = false; };
  }, [eventId, selectedControlId, filter, query]);

  const openRegistrationHistory = async (registrationId) => {
    setPersonHistory({ loading: true });
    try {
      const { data } = await api.get(`/api/events/${eventId}/attendance-controls/${selected.id}/roster/${registrationId}/attendance-history`);
      setPersonHistory(data?.data || null);
    } catch (e) { setPersonHistory({ error: errMessage(e) }); }
  };

  const updateIssue = async (issue, status, note = '') => {
    setIssueAction((s) => ({ ...s, [issue.id]: true }));
    try {
      await api.patch(`/api/events/${eventId}/attendance-incidents/${issue.id}`, { status, ...(note.trim() ? { note: note.trim() } : {}) });
      setIssueNotesDraft((s) => ({ ...s, [issue.id]: '' }));
      await loadIssues();
    } catch (e) { setError(errMessage(e)); }
    finally { setIssueAction((s) => ({ ...s, [issue.id]: false })); }
  };

  const summary = useMemo(() => controls.reduce((acc, c) => ({ expected: acc.expected + Number(c.expected || 0), present: acc.present + Number(c.present || 0), pending: acc.pending + Number(c.pending || 0) }), { expected: 0, present: 0, pending: 0 }), [controls]);
  const activeIssues = issues.filter((i) => i.status !== 'RESOLVED');
  if (!canManage && !controls.length && !loading) return null;

  return <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm" aria-labelledby="attendance-monitor-title">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-4">
      <div><h2 id="attendance-monitor-title" className="flex items-center gap-2 text-lg font-bold text-text-primary"><Users size={19} className="text-brand-primary" />Puntos de control</h2><p className="mt-0.5 text-sm text-text-secondary">Ubicación, equipo y asistencia reunidos en una sola vista. Los padrones conservan su historial.</p></div>
      <div className="flex items-center gap-3"><span className={`inline-flex items-center gap-1.5 text-xs ${connected ? 'text-brand-primary' : 'text-text-muted'}`}><span className={`h-2 w-2 rounded-full ${connected ? 'bg-brand-primary' : 'bg-text-muted'}`} />{connected ? 'En vivo' : 'Sin conexión · última sincronización'}</span>{canManage && <Link to={`/event/${eventId}/operations/attendance`} className="rounded-lg border border-border px-3 py-2 text-sm font-medium text-text-secondary hover:bg-surface-hover">Administrar asistencia</Link>}<button type="button" onClick={() => refresh(false)} aria-label="Actualizar puntos de control" className="rounded-lg border border-border px-3 py-2 text-sm text-text-secondary hover:bg-surface-hover"><RefreshCw size={15} /></button></div>
    </div>
    {error && <div role="alert" className="mx-5 mt-4 rounded-lg border border-semantic-error/30 bg-semantic-error/5 px-3 py-2 text-sm text-danger">{error}</div>}
    {issuesError && <div role="status" className="mx-5 mt-3 rounded-lg border border-warning/30 bg-warning/5 px-3 py-2 text-sm text-warning">{issuesError}</div>}
    <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3 sm:[&>*:last-child:nth-child(odd)]:col-span-2 xl:[&>*:last-child:nth-child(odd)]:col-span-3">
      {checkpoints.map((checkpoint) => {
        const control = controls.find((item) => String(item.id) === String(checkpoint.attendanceControlId));
        const expected = Number(control?.expected || 0); const present = Number(control?.present || 0); const pending = Number(control?.pending || 0);
        const percent = expected ? Math.min(100, Math.floor((present / expected) * 100)) : 0;
        const complete = Boolean(control?.status === 'OPEN' && expected > 0 && present === expected);
        const state = !control ? 'Solo logística' : control.status === 'CLOSED' ? 'Cerrado' : control.status === 'OPEN' ? (complete ? 'Completado' : 'En curso') : STATUS[control.status] || 'Sin iniciar';
        return <article key={`checkpoint-${checkpoint.id}`} className="rounded-xl border border-border-subtle bg-background p-4">
          <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate font-semibold text-text-primary">{checkpoint.name}</p><p className={`mt-1 flex items-center gap-1 text-xs ${complete ? 'font-semibold text-success' : 'text-text-secondary'}`}>{complete && <CheckCircle2 size={14} aria-label="Completado" />}{state}{checkpoint.radius ? ` · Radio ${checkpoint.radius} m` : ''}</p></div>{control && <span className="text-xl font-bold text-text-primary">{percent}%</span>}</div>
          {control ? <><div className="mt-4 flex justify-between text-xs text-text-secondary"><span><strong className="text-text-primary">{present}</strong> registrados</span><span><strong className="text-text-primary">{pending}</strong> pendientes</span><span>{expected} esperados</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-border"><div className="h-full rounded-full bg-brand-primary transition-all" style={{ width: `${percent}%` }} /></div><p className="mt-3 text-[11px] text-text-muted">Último registro: {dateTime(control.last_checkin_at)}</p><button type="button" onClick={() => { setSelected({ ...control, checkpointName: checkpoint.name }); setFilter('PENDING'); setQuery(''); setPersonHistory(null); }} className="mt-3 text-sm font-semibold text-brand-primary hover:underline">Ver participantes pendientes</button></> : <p className="mt-4 text-sm text-text-secondary">Este punto está disponible para logística y ubicación. No registra asistencia.</p>}
          <Link to={`/event/${eventId}/operations/map?panel=checkpoints&checkpoint=${encodeURIComponent(checkpoint.id)}`} className="mt-3 block text-sm font-semibold text-brand-primary hover:underline">Ver en mapa</Link>
        </article>;
      })}
      {controls.filter((control) => !checkpoints.some((checkpoint) => String(checkpoint.attendanceControlId) === String(control.id))).map((control) => {
        const expected = Number(control.expected || 0); const present = Number(control.present || 0); const pending = Number(control.pending || 0);
        const percent = expected ? Math.min(100, Math.floor((present / expected) * 100)) : 0;
        const state = control.status === 'CLOSED' ? 'Cerrado' : control.status === 'OPEN' ? (expected && present === expected ? 'Completado' : 'En curso') : STATUS[control.status] || 'Sin iniciar';
        const stateIcon = control.status === 'CLOSED' ? <ShieldCheck size={15} /> : state === 'Completado' ? <CheckCircle2 size={15} /> : control.status === 'OPEN' ? <Activity size={15} /> : <Clock3 size={15} />;
        return <button key={`attendance-${control.id}`} type="button" onClick={() => { setSelected(control); setFilter('PENDING'); setQuery(''); setPersonHistory(null); }} className="rounded-xl border border-border-subtle bg-background p-4 text-left transition hover:border-brand-primary/50 hover:bg-surface-hover focus:outline-none focus:ring-2 focus:ring-brand-primary" aria-label={`Ver ${control.name}: ${present} presentes de ${expected}`}>
          <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate font-semibold text-text-primary">{control.position}. {control.name}</p><p className="mt-1 flex items-center gap-1.5 text-xs text-text-secondary">{stateIcon}{state}</p></div><span className="text-xl font-bold text-text-primary">{percent}%</span></div>
          <div className="mt-4 flex justify-between text-xs text-text-secondary"><span><strong className="text-text-primary">{present}</strong> presentes</span><span><strong className="text-text-primary">{pending}</strong> pendientes</span><span>{expected} esperados</span></div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-border"><div className="h-full rounded-full bg-brand-primary transition-all" style={{ width: `${percent}%` }} /></div>
          <p className="mt-3 text-[11px] text-text-muted">Último check-in: {dateTime(control.last_checkin_at)}</p>
        </button>;
      })}
      {!controls.length && !checkpoints.length && <div className="col-span-full rounded-xl border border-dashed border-border p-6 text-center"><p className="font-medium text-text-primary">{loading ? 'Cargando puntos…' : 'Todavía no hay puntos configurados'}</p><p className="mt-1 text-sm text-text-secondary">Abrí el mapa para agregar un punto geográfico y activar asistencia si la necesitás.</p><Link to={`/event/${eventId}/operations/map?panel=checkpoints`} className="mt-3 inline-flex rounded-lg bg-brand-primary px-3 py-2 text-sm font-semibold text-[#07110D]">Configurar puntos de control</Link></div>}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle px-5 py-3 text-sm"><span className="text-text-secondary">Totales por control: {summary.present} presentes · {summary.pending} pendientes · {summary.expected} registros</span>{canManage && <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${activeIssues.length ? 'bg-semantic-error/10 text-danger' : 'bg-brand-primary/10 text-brand-primary'}`}>{activeIssues.length} seguimientos abiertos</span>}</div>

    {canManage && activeIssues.length > 0 && <div className="border-t border-border-subtle px-5 py-4"><h3 className="mb-3 flex items-center gap-2 font-semibold text-text-primary"><AlertCircle size={17} className="text-warning" />Seguimientos que requieren atención</h3><div className="grid gap-2 lg:grid-cols-2">{activeIssues.slice(0, 6).map((issue) => <div key={issue.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-background p-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-text-primary">{issue.full_name} · {issue.control_name}</p><p className="mt-0.5 text-xs text-text-secondary">{issue.reason}{issue.notes ? ` · ${issue.notes}` : ''} · {ISSUE_STATUS[issue.status]}</p></div><select aria-label={`Estado del seguimiento de ${issue.full_name}`} disabled={issueAction[issue.id]} value={issue.status} onChange={(e) => updateIssue(issue, e.target.value)} className="rounded-lg border border-border bg-surface px-2 py-1.5 text-xs text-text-primary">{Object.entries(ISSUE_STATUS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>)}</div></div>}

    {selected && <div className="fixed inset-0 z-50 flex justify-end bg-black/55" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelected(null); }}><aside role="dialog" aria-modal="true" aria-labelledby="attendance-drawer-title" className="flex h-full w-full max-w-2xl flex-col border-l border-border bg-background shadow-2xl">
      <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4"><div><p className="text-xs font-bold uppercase tracking-wider text-brand-primary">Punto de control {selected.position}</p><h3 id="attendance-drawer-title" className="mt-1 text-xl font-bold text-text-primary">{selected.checkpointName || selected.name}</h3><p className="mt-1 text-sm text-text-secondary">{selected.present || 0} registrados · {selected.pending || 0} pendientes de {selected.expected || 0}</p></div><button type="button" onClick={() => { setSelected(null); setPersonHistory(null); }} className="rounded-lg border border-border p-2 text-text-secondary hover:bg-surface-hover" aria-label="Cerrar panel"><X size={18} /></button></div>
      <div className="flex flex-wrap items-center gap-2 border-b border-border-subtle px-5 py-3"><button type="button" onClick={() => setFilter('PENDING')} className={`rounded-lg px-3 py-2 text-sm ${filter === 'PENDING' ? 'bg-brand-primary/15 font-semibold text-brand-primary' : 'border border-border text-text-secondary'}`}>Pendientes</button><button type="button" onClick={() => setFilter('PRESENT')} className={`rounded-lg px-3 py-2 text-sm ${filter === 'PRESENT' ? 'bg-brand-primary/15 font-semibold text-brand-primary' : 'border border-border text-text-secondary'}`}>Presentes</button>{canManage && <button type="button" onClick={() => setFilter('INCIDENTS')} className={`rounded-lg px-3 py-2 text-sm ${filter === 'INCIDENTS' ? 'bg-brand-primary/15 font-semibold text-brand-primary' : 'border border-border text-text-secondary'}`}>Seguimientos ({issues.filter((i) => i.control_id === selected.id && i.status !== 'RESOLVED').length})</button>}{filter !== 'INCIDENTS' && <label className="ml-auto flex min-w-[180px] items-center gap-2 rounded-lg border border-border bg-surface px-3"><Search size={15} className="text-text-muted" /><input aria-label="Buscar participante" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar participante" className="w-full bg-transparent py-2 text-sm text-text-primary outline-none" /></label>}</div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">{filter === 'INCIDENTS' ? <div className="space-y-3">{issues.filter((i) => i.control_id === selected.id).length ? issues.filter((i) => i.control_id === selected.id).map((issue) => <article key={issue.id} className="rounded-xl border border-border-subtle bg-surface p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold text-text-primary">{issue.full_name}</p><p className="mt-1 text-sm text-text-secondary">{issue.reason}{issue.notes ? ` · ${issue.notes}` : ''}</p><p className="mt-1 text-xs text-text-muted">Reportado por {issue.reported_by_name || 'equipo'} · {dateTime(issue.created_at)}</p></div>{issue.status !== 'RESOLVED' ? <select aria-label={`Estado del seguimiento de ${issue.full_name}`} disabled={issueAction[issue.id]} value={issue.status} onChange={(e) => updateIssue(issue, e.target.value)} className="rounded-lg border border-border bg-background px-2 py-2 text-xs text-text-primary">{Object.entries(ISSUE_STATUS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select> : <span className="rounded-full bg-brand-primary/10 px-2.5 py-1 text-xs text-brand-primary">Resuelto</span>}</div>{issue.history?.length > 0 && <ol className="mt-3 space-y-1 border-l border-border pl-3">{issue.history.map((entry) => <li key={entry.id} className="text-xs text-text-muted">{ISSUE_STATUS[entry.newStatus] || entry.action} · {dateTime(entry.occurredAt)}{entry.note ? ` · ${entry.note}` : ''}</li>)}</ol>}<div className="mt-3 flex flex-col gap-2 sm:flex-row"><textarea aria-label={`Nota de coordinación para ${issue.full_name}`} maxLength={1000} rows={2} value={issueNotesDraft[issue.id] || ''} onChange={(e) => setIssueNotesDraft((s) => ({ ...s, [issue.id]: e.target.value }))} placeholder="Agregar una nota al historial" className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary" /><button type="button" disabled={issueAction[issue.id] || !issueNotesDraft[issue.id]?.trim()} onClick={() => updateIssue(issue, issue.status, issueNotesDraft[issue.id])} className="rounded-lg border border-border px-3 py-2 text-sm font-semibold text-text-primary disabled:opacity-50">Agregar nota</button></div></article>) : <p className="py-12 text-center text-sm text-text-secondary">No hay seguimientos para este punto.</p>}</div> : people.length ? <div className="divide-y divide-border-subtle">{people.map((person) => <div key={person.id} className="py-3"><button type="button" onClick={() => openRegistrationHistory(person.id)} className="flex w-full items-center gap-3 text-left"><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${person.attendance_status === 'PRESENT' ? 'bg-brand-primary/10 text-brand-primary' : 'bg-warning/10 text-warning'}`}>{person.attendance_status === 'PRESENT' ? <Check size={16} /> : <Clock3 size={16} />}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-text-primary">{person.full_name}</span><span className="block truncate text-xs text-text-secondary">{person.ticket_type || 'Inscripción'} · {person.attendance_status === 'PRESENT' ? `Registrado ${dateTime(person.recorded_at)}` : 'Sin check-in confirmado'}</span></span><span className="text-xs text-brand-primary">Ver recorrido</span></button>
        {personHistory?.participant?.registration_id === person.id && <div className="ml-12 mt-3 rounded-lg border border-border-subtle bg-surface p-3">{personHistory.loading ? <p className="text-xs text-text-secondary">Cargando historial…</p> : personHistory.error ? <p className="text-xs text-danger">{personHistory.error}</p> : <><p className="text-xs font-semibold text-text-primary">Recorrido por puntos de control</p><div className="mt-2 space-y-2">{personHistory.controls?.map((item) => <div key={item.control_id} className="flex items-center justify-between gap-3 text-xs"><span className="truncate text-text-secondary">{item.position}. {item.name}</span><span className={item.attendance_status === 'PRESENT' ? 'text-brand-primary' : item.attendance_status === 'PENDING' ? 'text-warning' : 'text-text-muted'}>{item.attendance_status === 'PRESENT' ? `Presente · ${dateTime(item.recorded_at)}` : item.attendance_status === 'PENDING' ? 'Pendiente' : 'No incluido'}</span></div>)}</div></>}</div>}</div>)}</div> : <div className="py-12 text-center"><p className="font-medium text-text-primary">{filter === 'PENDING' ? 'No quedan pendientes en este padrón' : 'Todavía no hay presentes'}</p><p className="mt-1 text-sm text-text-secondary">“Pendiente” indica que aún no hay un check-in confirmado; no significa que la persona esté ausente.</p></div>}</div>
      <div className="border-t border-border px-5 py-3 text-xs text-text-muted">Se muestra solo la información necesaria para el control. No se exponen datos de contacto.</div>
    </aside></div>}
  </section>;
}
