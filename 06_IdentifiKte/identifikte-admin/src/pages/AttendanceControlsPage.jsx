import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Plus, RefreshCw, Search, CheckCircle2, Clock3, AlertCircle, X } from 'lucide-react';
import api from '../services/api';
import { Sidebar } from '../components/layout/Sidebar';
import { LiveOperationsLayout } from '../components/operations/LiveOperationsLayout';
import { PageHeader } from '../components/ui/PageHeader';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { useAuth } from '../context/AuthContext';
import { createEventSocket } from '../services/socket';

const errorText = (error) => error?.response?.data?.error?.message || 'No se pudo completar la acción.';

export default function AttendanceControlsPage({ embedded = false }) {
  const { eventId } = useParams();
  const toast = useToast();
  const confirm = useConfirm();
  const { user } = useAuth();
  const [controls, setControls] = useState([]);
  const [selected, setSelected] = useState(null);
  const [summary, setSummary] = useState(null);
  const [people, setPeople] = useState([]);
  const [status, setStatus] = useState('PENDING');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [position, setPosition] = useState('1');
  const [lateSearch, setLateSearch] = useState('');
  const [candidates, setCandidates] = useState([]);
  const [reportingPerson, setReportingPerson] = useState(null);
  const [issueReason, setIssueReason] = useState('No se presentó en este punto');
  const [issueNotes, setIssueNotes] = useState('');
  const selectedId = selected?.id;
  const isAdmin = ['admin', 'owner'].includes(user?.role);
  const canReportFollowup = ['admin', 'owner', 'staff'].includes(user?.role);

  const loadControls = useCallback(async () => {
    const { data } = await api.get(`/api/events/${eventId}/attendance-controls`);
    const rows = data?.data?.items || [];
    setControls(rows);
    if (selectedId) setSelected(rows.find((item) => item.id === selectedId) || null);
  }, [eventId, selectedId]);

  const loadControlData = useCallback(async () => {
    if (!selectedId) return;
    const [summaryResult, peopleResult] = await Promise.all([
      api.get(`/api/events/${eventId}/attendance-controls/${selectedId}/summary`),
      api.get(`/api/events/${eventId}/attendance-controls/${selectedId}/roster`, { params: { status, search, offset, limit: 50 } }),
    ]);
    setSummary(summaryResult.data?.data?.summary || null);
    setPeople(peopleResult.data?.data?.items || []);
  }, [eventId, selectedId, status, search, offset]);

  useEffect(() => { loadControls().catch((error) => toast.error(errorText(error))); }, [eventId, loadControls, toast]);
  useEffect(() => { loadControlData().catch((error) => toast.error(errorText(error))); }, [loadControlData, toast]);
  useEffect(() => {
    const socket = createEventSocket(eventId);
    const refresh = (payload) => {
      loadControls().catch(() => {});
      if (payload.controlId === selectedId) loadControlData().catch(() => {});
    };
    socket.on('attendance.updated', refresh);
    return () => { socket.off('attendance.updated', refresh); socket.disconnect(); };
  }, [eventId, selectedId, loadControls, loadControlData]);

  useEffect(() => {
    if (!isAdmin || selected?.status !== 'OPEN' || lateSearch.trim().length < 2) {
      setCandidates([]);
      return undefined;
    }
    const timer = window.setTimeout(() => {
      api.get(`/api/events/${eventId}/attendance-controls/${selectedId}/roster-candidates`, { params: { search: lateSearch, limit: 10 } })
        .then(({ data }) => setCandidates(data?.data?.items || []))
        .catch((error) => toast.error(errorText(error)));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [eventId, selectedId, selected?.status, lateSearch, isAdmin, toast]);

  const run = async (operation) => {
    setBusy(true);
    try { await operation(); await loadControls(); await loadControlData(); }
    catch (error) { toast.error(errorText(error)); }
    finally { setBusy(false); }
  };

  const createControl = async (event) => {
    event.preventDefault();
    await run(async () => {
      const { data } = await api.post(`/api/events/${eventId}/attendance-controls`, { name, position: Number(position) });
      setName(''); setSelected(data.data.control);
    });
  };

  const mutate = (action, body = {}) => run(() => api.post(`/api/events/${eventId}/attendance-controls/${selected.id}/${action}`, body));
  const setPresence = async (person, present) => {
    let reason;
    if (!present) {
      const result = await confirm({
        title: 'Corregir a pendiente',
        prompt: true,
        promptLabel: 'Motivo de la corrección',
        confirmLabel: 'Guardar',
      });
      if (result === null) return;
      reason = result;
    }
    return run(() => api.patch(`/api/events/${eventId}/attendance-controls/${selected.id}/roster/${person.id}/presence`, { present, reason: present ? undefined : (reason || '') }));
  };
  const addLateRegistration = async (candidate) => {
    const reason = await confirm({
      title: 'Agregar al padrón',
      description: `Agregar a ${candidate.full_name} al padrón de este control.`,
      prompt: true,
      promptLabel: 'Motivo',
      promptRequired: true,
      confirmLabel: 'Agregar',
    });
    if (reason === null) return;
    run(async () => {
      await api.post(`/api/events/${eventId}/attendance-controls/${selected.id}/roster`, { registrationId: candidate.id, reason: reason.trim() });
      setLateSearch('');
      setCandidates([]);
    });
  };
  const reportFollowup = async (event) => {
    event.preventDefault();
    if (!reportingPerson) return;
    await run(async () => {
      await api.post(`/api/events/${eventId}/attendance-controls/${selected.id}/incidents`, { registrationId: reportingPerson.id, reason: issueReason, notes: issueNotes.trim() || undefined });
      setReportingPerson(null); setIssueNotes('');
      toast.success('El seguimiento quedó registrado para coordinación.');
    });
  };

  const controlStatusLabel = { DRAFT: 'Sin iniciar', OPEN: 'En curso', CLOSED: 'Cerrado' };
  const pageContent = <>
    <PageHeader title="Puntos de control y asistencia" subtitle="Elegí qué puntos registran asistencia. Al abrir un control, se fija el padrón de inscripciones que se seguirá allí." />
    <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-4 text-sm"><p className="text-text-secondary">Esta lista muestra los puntos con control de asistencia. Las ubicaciones y rutas se administran desde el mapa.</p><Link to={`/event/${eventId}/operations/map?panel=checkpoints`} className="shrink-0 font-semibold text-brand-primary hover:underline">Ver mapa y ubicaciones</Link></div>
    <div className="mt-6 grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
      <section className="space-y-4 rounded-xl border border-border bg-surface p-4">
        {isAdmin && <form onSubmit={createControl} className="space-y-2 border-b border-border pb-4">
          <h2 className="font-semibold">Agregar punto con asistencia</h2>
          <input required maxLength={160} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre del control" className="w-full rounded-lg border border-border bg-background px-3 py-2" />
          <div className="flex gap-2"><input required min="1" type="number" value={position} onChange={(e) => setPosition(e.target.value)} aria-label="Orden" className="w-24 rounded-lg border border-border bg-background px-3 py-2" /><button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-brand-primary px-3 py-2 text-white"><Plus size={16} />Crear punto de control</button></div>
        </form>}
        <div className="flex items-center justify-between"><h2 className="font-semibold">Puntos con asistencia</h2><button onClick={() => loadControls()} aria-label="Actualizar puntos de asistencia"><RefreshCw size={16} /></button></div>
        {controls.length === 0 && <p className="text-sm text-text-secondary">Este evento todavía no tiene puntos configurados para registrar asistencia.</p>}
        {controls.map((control) => <button key={control.id} onClick={() => { setSelected(control); setName(control.name); setPosition(String(control.position)); setOffset(0); }} className={`w-full rounded-lg border p-3 text-left ${selected?.id === control.id ? 'border-brand-primary bg-brand-primary/10' : 'border-border'}`}><span className="flex justify-between gap-2 font-medium"><span>{control.position}. {control.name}</span><span className="text-xs">{controlStatusLabel[control.status] || control.status}</span></span><span className="mt-1 block text-sm text-text-secondary">{control.expected || 0} en padrón · {control.present || 0} presentes · {control.pending || 0} pendientes</span>{control.last_checkin_at && <span className="mt-1 block text-xs text-text-muted">Último registro {new Date(control.last_checkin_at).toLocaleString('es-AR')}</span>}</button>)}
      </section>
      <section className="min-w-0 rounded-xl border border-border bg-surface p-4">
        {!selected ? <p className="text-text-secondary">Seleccioná un control para ver su asistencia.</p> : <>
          <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm text-text-secondary">Punto {selected.position} · {controlStatusLabel[selected.status] || selected.status}</p><h2 className="text-2xl font-bold">{selected.name}</h2>{selected.status === 'DRAFT' && <p className="mt-1 max-w-xl text-sm text-text-secondary">Al abrirlo se fija el padrón de inscripciones pagadas que se controlarán en este punto.</p>}</div><div className="flex flex-wrap gap-2">{isAdmin && selected.status === 'DRAFT' && <><input aria-label="Nombre del control" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nuevo nombre" className="rounded border border-border bg-background px-2 py-1" /><input aria-label="Nueva posición" type="number" min="1" value={position} onChange={(e) => setPosition(e.target.value)} className="w-20 rounded border border-border bg-background px-2 py-1" /><button disabled={busy || !name} onClick={() => run(() => api.patch(`/api/events/${eventId}/attendance-controls/${selected.id}`, { name, position: Number(position) }))} className="rounded border border-border px-3 py-2">Guardar</button><button disabled={busy} onClick={() => mutate('open')} className="rounded bg-brand-primary px-3 py-2 text-white">Abrir punto</button><button disabled={busy} onClick={() => mutate('archive')} className="rounded border border-border px-3 py-2">Archivar</button></>}{isAdmin && selected.status === 'OPEN' && <button disabled={busy} onClick={() => mutate('close')} className="rounded border border-border px-3 py-2">Cerrar punto</button>}{selected.status === 'OPEN' && <Link to={`/event/${eventId}/attendance-controls/${selected.id}/scanner`} className="rounded bg-brand-primary px-3 py-2 text-white">Abrir scanner</Link>}</div></div>
          <div className="mt-5 grid gap-3 sm:grid-cols-4">{[['Esperados', summary?.expected], ['Presentes', summary?.present], ['Pendientes', summary?.pending], ['Porcentaje', `${summary?.percentage || 0}%`]].map(([label, value]) => <div key={label} className="rounded-lg border border-border p-3"><p className="text-sm text-text-secondary">{label}</p><p className="text-2xl font-bold">{value ?? 0}</p></div>)}</div>
          <div className="mt-5 flex flex-wrap gap-2"><button onClick={() => { setStatus('PENDING'); setOffset(0); }} className={`rounded px-3 py-2 ${status === 'PENDING' ? 'bg-brand-primary text-white' : 'border border-border'}`}><Clock3 size={16} className="mr-1 inline" />Pendientes</button><button onClick={() => { setStatus('PRESENT'); setOffset(0); }} className={`rounded px-3 py-2 ${status === 'PRESENT' ? 'bg-brand-primary text-white' : 'border border-border'}`}><CheckCircle2 size={16} className="mr-1 inline" />Presentes</button><label className="ml-auto flex items-center gap-2 rounded border border-border px-3"><Search size={16} /><input value={search} onChange={(e) => { setSearch(e.target.value); setOffset(0); }} placeholder="Buscar participante" className="bg-transparent py-2 outline-none" /></label></div>
          {isAdmin && selected.status === 'OPEN' && <div className="mt-3 rounded-lg border border-border p-3"><label className="flex items-center gap-2"><Search size={16} /><input value={lateSearch} onChange={(e) => setLateSearch(e.target.value)} placeholder="Buscar inscripción para agregar al roster" className="w-full bg-transparent py-2 outline-none" /></label>{candidates.length > 0 && <div className="mt-2 divide-y divide-border">{candidates.map((candidate) => <button key={candidate.id} disabled={busy} onClick={() => addLateRegistration(candidate)} className="flex w-full items-center justify-between gap-3 py-2 text-left"><span><span className="block font-medium">{candidate.full_name}</span><span className="text-sm text-text-secondary">{candidate.ticket_type || 'Inscripción'}</span></span><span className="text-sm text-brand-primary">Agregar</span></button>)}</div>}{lateSearch.trim().length >= 2 && candidates.length === 0 && <p className="mt-2 text-sm text-text-secondary">No hay inscripciones elegibles disponibles para agregar.</p>}</div>}
          <div className="mt-3 divide-y divide-border">{people.map((person) => <div key={person.id} className="flex flex-wrap items-center gap-3 py-3"><div className="min-w-0 flex-1"><p className="truncate font-medium">{person.full_name}</p><p className="text-sm text-text-secondary">{person.ticket_type || 'Inscripción'} · {person.attendance_status === 'PRESENT' ? `Presente${person.recorded_at ? ` · ${new Date(person.recorded_at).toLocaleString('es-AR')}` : ''}` : 'Pendiente de check-in'}</p></div>{isAdmin && selected.status !== 'DRAFT' && <><button disabled={busy || selected.status === 'CLOSED' && person.attendance_status === 'PENDING'} onClick={() => setPresence(person, person.attendance_status !== 'PRESENT')} className="rounded border border-border px-3 py-1.5 text-sm">{person.attendance_status === 'PRESENT' ? 'Corregir a pendiente' : 'Marcar presente'}</button>{selected.status === 'OPEN' && person.attendance_status === 'PENDING' && <button disabled={busy} onClick={async () => { const reason = await confirm({ title: 'Excluir del padrón', prompt: true, promptLabel: 'Motivo de exclusión', promptRequired: true, confirmLabel: 'Excluir', confirmVariant: 'destructive' }); if (reason) run(() => api.post(`/api/events/${eventId}/attendance-controls/${selected.id}/roster/${person.id}/exclude`, { reason })); }} className="rounded border border-border px-3 py-1.5 text-sm">Excluir</button>}</>}{canReportFollowup && selected.status === 'OPEN' && person.attendance_status === 'PENDING' && <button disabled={busy} onClick={() => setReportingPerson(person)} className="inline-flex items-center gap-1 rounded border border-warning/40 px-3 py-1.5 text-sm text-warning"><AlertCircle size={14} />Reportar seguimiento</button>}</div>)}</div>
          <div className="mt-4 flex justify-between"><button disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 50))} className="rounded border border-border px-3 py-2">Anterior</button><span className="self-center text-sm text-text-secondary">Filas {offset + 1}–{offset + people.length}</span><button disabled={people.length < 50} onClick={() => setOffset(offset + 50)} className="rounded border border-border px-3 py-2">Siguiente</button></div>
        </>}
      </section>
    </div>
    {reportingPerson && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) setReportingPerson(null); }}><form role="dialog" aria-modal="true" aria-labelledby="attendance-issue-title" onSubmit={reportFollowup} className="w-full max-w-lg rounded-2xl border border-border bg-surface p-5 shadow-2xl"><div className="flex items-start justify-between gap-3"><div><h2 id="attendance-issue-title" className="text-lg font-bold">Reportar seguimiento</h2><p className="mt-1 text-sm text-text-secondary">{reportingPerson.full_name} · {selected.name}</p></div><button type="button" aria-label="Cerrar" disabled={busy} onClick={() => setReportingPerson(null)} className="rounded-lg p-2 text-text-secondary hover:bg-surface-hover"><X size={18} /></button></div><p className="mt-3 text-sm text-text-secondary">Esto avisa a coordinación para que revise el caso. No marca a la persona como ausente ni cambia su inscripción.</p><label className="mt-4 block text-sm font-medium">Motivo<select value={issueReason} onChange={(e) => setIssueReason(e.target.value)} className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2"><option>No se presentó en este punto</option><option>No se puede localizar</option><option>Necesita asistencia</option><option>Verificar identidad o entrada</option><option>Otro</option></select></label>{issueReason === 'Otro' && <input required maxLength={120} aria-label="Describí el motivo" value={issueNotes} onChange={(e) => setIssueNotes(e.target.value)} placeholder="Describí brevemente el motivo" className="mt-3 w-full rounded-lg border border-border bg-background px-3 py-2" />}{issueReason !== 'Otro' && <label className="mt-3 block text-sm font-medium">Detalle opcional<textarea maxLength={1000} value={issueNotes} onChange={(e) => setIssueNotes(e.target.value)} rows={3} className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2" placeholder="Agregá información útil para coordinación" /></label>}<div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} onClick={() => setReportingPerson(null)} className="rounded-lg border border-border px-4 py-2">Cancelar</button><button type="submit" disabled={busy || !issueReason.trim()} className="rounded-lg bg-brand-primary px-4 py-2 font-semibold text-white">Enviar a coordinación</button></div></form></div>}
  </>;

  if (embedded) return <div className="flex min-h-[calc(100dvh-56px)] bg-background"><Sidebar eventId={eventId} /><main className="min-w-0 flex-1 overflow-y-auto custom-scrollbar"><LiveOperationsLayout eventId={eventId} navigationOnly><div className="mx-auto w-full max-w-7xl p-5 lg:p-8">{pageContent}</div></LiveOperationsLayout></main></div>;
  return <div className="flex min-h-screen bg-background"><Sidebar eventId={eventId} /><main className="mx-auto w-full max-w-7xl p-5 lg:p-8">{pageContent}</main></div>;
}
