import ParticipantCardDataForm from '../features/cards/ParticipantCardDataForm';
import ParticipantCardAuditHistory from '../features/cards/ParticipantCardAuditHistory';
import { useValidatedCardPrint } from '../features/cards/useValidatedCardPrint';
import {parsePrintSelection,validPrintJobId,printPdfFilename} from '../features/cards/printHistoryLinks';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, UserSearch, Printer, RefreshCw, CreditCard, CheckCircle2, Ban, FileDown, X } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import CardLayoutRenderer from '../features/cards/CardLayoutRenderer';
import { basicCardLayout } from '../features/cards/cardLayout';
import { Sidebar } from '../components/layout/Sidebar';
import { cardHistoryLabel, cardStatusLabel, credentialStatusLabel, credentialTypeLabel, registrationAttendanceLabel, registrationPaymentLabel } from '../utils/cardStatusLabels';

const errorMessage = (error) => error?.response?.data?.error?.message || error?.response?.data?.message || 'No pudimos completar la acción.';

export default function ParticipantsPage() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const [searchParams] = useSearchParams();
  const requestedPrintJob=searchParams.get('printJobId');
  const requestedPrintSelection=searchParams.get('profileIds');
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState('');
  const [eventId, setEventId] = useState(() => {
    const requested = searchParams.get('eventId') || '';
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requested) ? requested : '';
  });
  const [events, setEvents] = useState([]);
  const [unlinkedRegistrations, setUnlinkedRegistrations] = useState(0);
  const [listLoading, setListLoading] = useState(false);
  const listRequest = useRef(0);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState(null);
  const [oneTimeCard, setOneTimeCard] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [branding, setBranding] = useState(null);
  const [activeTemplate, setActiveTemplate] = useState(null);
  const [batchIds, setBatchIds] = useState(()=>parsePrintSelection(requestedPrintSelection));
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchTemplates, setBatchTemplates] = useState([]);
  const [batchTemplateId, setBatchTemplateId] = useState('');
  const [batchVersionId, setBatchVersionId] = useState('');
  const [batchAnalysis, setBatchAnalysis] = useState(null);
  const [batchJob, setBatchJob] = useState(null);
  const [batchConsent, setBatchConsent] = useState(false);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchError, setBatchError] = useState('');
  const [batchIdempotencyKey, setBatchIdempotencyKey] = useState('');
  const basicLayout = useMemo(() => basicCardLayout(), []);
  const loadList = useCallback(async () => {
    const request = ++listRequest.current; setListLoading(true);
    try {
      const response = await api.get('/api/organization/participants', { params: { search: query, page, limit: 25, ...(eventId ? { eventId } : {}) } });
      if (request !== listRequest.current) return;
      setItems(response.data.data.participants || []); setTotal(response.data.data.total || 0); setUnlinkedRegistrations(Number(response.data.data.unlinkedRegistrations || 0));
    } finally { if (request === listRequest.current) setListLoading(false); }
  }, [query, page, eventId]);
  const loadDetail = useCallback(async (id) => {
    const response = await api.get(`/api/organization/participants/${id}`);
    setSelected(response.data.data);
  }, []);
  const requestedProfile=searchParams.get('profileId');
  useEffect(()=>{
    if(requestedProfile&&/^[0-9a-f-]{36}$/i.test(requestedProfile)) loadDetail(requestedProfile).catch(e=>setError(errorMessage(e)));
  },[requestedProfile,loadDetail]);
  useEffect(() => { api.get('/api/organization/participant-events').then(response => setEvents(response.data.data.events || [])).catch(() => setError('No pudimos cargar los eventos para filtrar participantes.')); }, []);
  useEffect(() => { loadList().catch((e) => setError(errorMessage(e))); }, [loadList]);
  useEffect(() => { api.get('/api/organization/branding').then((response) => setBranding(response.data.data?.branding || null)).catch(() => {}); }, []);
  useEffect(() => { api.get('/api/organization/card-templates/active').then((response) => setActiveTemplate(response.data.data || null)).catch(() => setActiveTemplate(null)); }, []);
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem('card-print-job-resume') || 'null');
      if (saved && !requestedPrintJob && !requestedPrintSelection && saved.organizationId === (user?.organizationId || user?.organization_id) && Array.isArray(saved.profileIds)) {
        setEventId(saved.eventId || ''); setBatchIds(saved.profileIds); setBatchIdempotencyKey(saved.idempotencyKey || ''); setBatchJob(saved.jobId ? { id: saved.jobId, status: 'RECOVERING' } : null); setBatchOpen(true);
        setBatchTemplateId(saved.templateId || ''); setBatchVersionId(saved.templateVersionId || '');
        api.get('/api/organization/card-templates').then(async (templatesResponse) => {
          setBatchTemplates((templatesResponse.data.data.templates || []).filter((item) => item.status === 'ACTIVE' && item.active_version_id));
          if (saved.jobId) {
            const response = await api.get(`/api/organization/card-print-jobs/${saved.jobId}`); setBatchJob(response.data.data);
          } else if (saved.templateId && saved.templateVersionId) {
            const response = await api.post('/api/organization/card-print-jobs/preflight', { profileIds: saved.profileIds, templateId: saved.templateId, templateVersionId: saved.templateVersionId }); setBatchAnalysis(response.data.data);
          }
        }).catch(() => setBatchError('No se pudo recuperar el trabajo.'));
      }
    } catch { sessionStorage.removeItem('card-print-job-resume'); }
  }, [user?.organizationId, user?.organization_id,requestedPrintJob,requestedPrintSelection]);

  const refreshParticipants = async () => {
    await Promise.all([loadList(), selected?.participant?.id ? loadDetail(selected.participant.id) : Promise.resolve()]);
  };
  const toggleBatchProfile = (id) => setBatchIds((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length >= 25 ? current : [...current, id]);
  const openBatch = async () => {
    setBatchError(''); setBatchAnalysis(null); setBatchJob(null); setBatchConsent(false); setBatchIdempotencyKey(crypto.randomUUID()); setBatchOpen(true);
    try {
      const response = await api.get('/api/organization/card-templates');
      const published = (response.data.data.templates || []).filter((template) => template.status === 'ACTIVE' && template.active_version_id);
      setBatchTemplates(published); setBatchTemplateId(published[0]?.id || ''); setBatchVersionId(published[0]?.active_version_id || '');
    } catch { setBatchError('No se pudieron cargar las plantillas publicadas.'); }
  };
  const analyzeBatch = async () => {
    setBatchBusy(true); setBatchError('');
    try {
      const response = await api.post('/api/organization/card-print-jobs/preflight', { profileIds: batchIds, templateId: batchTemplateId, templateVersionId: batchVersionId });
      setBatchAnalysis(response.data.data);
    } catch (e) { setBatchError(e?.response?.data?.error?.message || 'No se pudo analizar la selección.'); }
    finally { setBatchBusy(false); }
  };
  const prepareBatch = async () => {
    setBatchBusy(true); setBatchError('');
    try {
      let job = batchJob;
      if (!job?.id) {
        sessionStorage.setItem('card-print-job-resume', JSON.stringify({ organizationId: user?.organizationId || user?.organization_id, eventId, profileIds: batchIds, idempotencyKey: batchIdempotencyKey, templateId: batchTemplateId, templateVersionId: batchVersionId }));
        const response = await api.post('/api/organization/card-print-jobs', { profileIds: batchIds, templateId: batchTemplateId, templateVersionId: batchVersionId, idempotencyKey: batchIdempotencyKey, confirmReplacements: batchConsent });
        job = response.data.data; setBatchJob(job);
        sessionStorage.setItem('card-print-job-resume', JSON.stringify({ organizationId: user?.organizationId || user?.organization_id, eventId, profileIds: batchIds, idempotencyKey: batchIdempotencyKey, templateId: batchTemplateId, templateVersionId: batchVersionId, jobId: job.id }));
      }
      const response = await api.post(`/api/organization/card-print-jobs/${job.id}/prepare`, {});
      setBatchJob(response.data.data);
      await refreshParticipants();
    } catch (e) { setBatchError(e?.response?.data?.error?.message || 'No se pudo preparar el trabajo. Reintenta este mismo trabajo para evitar reemisiones.'); }
    finally { setBatchBusy(false); }
  };
  const downloadBatch = async () => {
    if (!batchJob?.id) return;
    setBatchBusy(true); setBatchError('');
    try {
      const response = await api.get(`/api/organization/card-print-jobs/${batchJob.id}/download`, { responseType: 'blob' });
      const objectUrl = URL.createObjectURL(response.data); const link = document.createElement('a');
      link.href = objectUrl; link.download = printPdfFilename(batchJob.id,response.headers); link.click(); URL.revokeObjectURL(objectUrl);
      setBatchJob((current) => ({ ...current, downloaded: true }));
      await refreshParticipants();
    } catch (e) {
      let data = e?.response?.data;
      if (data instanceof Blob) { try { data = JSON.parse(await data.text()); } catch { data = null; } }
      setBatchError(data?.error?.message || 'No se pudo generar el PDF. Reintenta preparar el mismo trabajo.');
    }
    finally { setBatchBusy(false); }
  };
  const reopenPrintJob = useCallback(async jobId => {
    setBatchBusy(true); setBatchError('');
    try { const response = await api.get('/api/organization/card-print-jobs/' + jobId); setBatchJob(response.data.data); setBatchAnalysis(null); setBatchOpen(true); }
    catch (requestError) { setError(requestError?.response?.data?.error?.message || 'No pudimos recuperar el trabajo de impresión.'); }
    finally { setBatchBusy(false); }
  },[]);
  useEffect(()=>{if(validPrintJobId(requestedPrintJob))void reopenPrintJob(requestedPrintJob);},[requestedPrintJob,reopenPrintJob]);
  const completeBatch = async () => {
    setBatchBusy(true); setBatchError('');
    try {
      const response = await api.post(`/api/organization/card-print-jobs/${batchJob.id}/complete`, {}); setBatchJob(response.data.data);
      sessionStorage.removeItem('card-print-job-resume'); setBatchOpen(false); setBatchIds([]); setBatchAnalysis(null);
      await refreshParticipants();
    } catch (e) { setBatchError(e?.response?.data?.error?.message || 'No se pudo cerrar el trabajo.'); }
    finally { setBatchBusy(false); }
  };

  const act = async (action, { reason } = {}) => {
    if (!selected?.participant?.id) return;
    setBusy(true); setError('');
    try {
      const response = await api.post(`/api/organization/participants/${selected.participant.id}/card/${action}`, { ...(reason ? { reason } : {}) });
      if (['issue', 'replace'].includes(action)) {
        setOneTimeCard({ card: response.data.data.card, credential: response.data.data.credential, qrPayload: response.data.data.qrPayload, participant: response.data.data.participant });
        await loadDetail(selected.participant.id);
      } else {
        if (action !== 'printed') setOneTimeCard(null);
        await loadDetail(selected.participant.id);
      }
      await loadList();
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };
  const printCard = useValidatedCardPrint({selected,oneTimeCard,setSelected,setOneTimeCard,setBusy,setError});

  const lastDownloadJob = selected?.history?.find(item => item.metadata?.stage === 'PDF_DOWNLOADED' && item.metadata?.credential_id === selected?.activeCredential?.id && item.metadata?.job_id)?.metadata.job_id;
  const pageIds = items.map((item) => item.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => batchIds.includes(id));
  const toggleAllPage = () => setBatchIds((current) => allPageSelected ? current.filter((id) => !pageIds.includes(id)) : [...new Set([...current, ...pageIds])].slice(0, 25));
  return (
    <div className="flex h-screen overflow-hidden bg-background text-text-primary">
      <Sidebar className="z-10" />
      <main className="min-w-0 flex-1 overflow-y-auto p-4 pt-[calc(env(safe-area-inset-top)+4.75rem)] sm:p-6 sm:pt-6 md:p-8">
      <div className="w-full">
        <header className="mb-8 flex flex-wrap items-start justify-between gap-4 border-b border-border-subtle pb-6"><div className="min-w-0"><h1 className="text-[1.625rem] font-extrabold tracking-tight text-text-primary sm:text-3xl">Participantes</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">Buscá personas que se inscribieron en tus eventos, revisá su historial y gestioná sus carnets.</p></div><Link to="/card-templates" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold text-text-secondary transition-colors hover:border-border-strong hover:bg-surface-hover hover:text-text-primary"><CreditCard size={16} aria-hidden="true" />Ver plantillas de carnet</Link></header>
        {error && <div role="alert" className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm">{error}</div>}
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(340px,0.85fr)]">
          <section className={`${selected ? 'hidden xl:block' : 'block'} rounded-2xl border border-border bg-surface p-4 md:p-6`}>
            <label className="mb-3 block text-sm font-semibold">Filtrar por evento<select value={eventId} onChange={event => { ++listRequest.current; setEventId(event.target.value); setPage(1); setBatchIds([]); setItems([]); setTotal(0); setUnlinkedRegistrations(0); setSelected(null); setOneTimeCard(null); }} className="mt-2 min-h-11 w-full rounded-lg border border-border bg-background px-3"><option value="">Todos los eventos / participantes</option>{events.map(event => <option key={event.id} value={event.id}>{event.name}</option>)}</select></label>{eventId && <p className="mb-3 text-xs text-text-secondary">Mostrando inscritos en este evento. El carnet conserva la identidad única de la organización.</p>}
            {eventId && unlinkedRegistrations > 0 && <div role="status" className="mb-3 rounded-lg border border-amber-500/40 p-3 text-sm">Hay {unlinkedRegistrations} inscripciones antiguas sin perfil vinculado. No se mezclan identidades automáticamente. <Link to={'/event/' + eventId} className="font-semibold text-brand-primary">Ir al evento para revisar la vinculación</Link></div>}
            <label className="mb-4 flex items-center gap-2 rounded-xl border border-border bg-background px-3"><Search size={17} className="text-text-secondary" aria-hidden="true" /><input aria-label="Buscar participantes por nombre, correo o teléfono" value={query} onChange={(e) => { setPage(1); setQuery(e.target.value); }} placeholder="Buscar nombre, email o teléfono" className="min-h-11 w-full bg-transparent text-sm outline-none" /></label>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><span className="text-sm text-text-secondary">{batchIds.length}/25 seleccionados</span><div className="flex gap-2"><button className="rounded-lg bg-brand-primary px-3 py-2 text-sm font-semibold text-on-brand disabled:opacity-40" disabled={listLoading || !batchIds.length} onClick={openBatch}><FileDown size={15} className="mr-1 inline" />Generar carnets</button></div></div>
            <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b border-border-subtle text-[11px] font-semibold uppercase tracking-wider text-text-muted"><tr><th scope="col" className="px-3 py-3"><label className="flex cursor-pointer items-center gap-2"><input type="checkbox" aria-label="Elegir todos" checked={allPageSelected} onChange={toggleAllPage} disabled={listLoading || !items.length} className="h-4 w-4 rounded border-border bg-background accent-brand-primary" />Elegir</label></th><th scope="col" className="px-3 py-3">Participante</th><th scope="col" className="px-3 py-3">Carnet</th><th scope="col" className="px-3 py-3">Estado</th><th scope="col" className="px-3 py-3">PDF e impresión</th></tr></thead><tbody>{items.map((item) => <tr key={item.id} className="border-b border-border-subtle last:border-b-0 transition-colors hover:bg-surface-hover/60"><td className="px-3 py-4"><input type="checkbox" aria-label={`Seleccionar ${item.full_name}`} checked={batchIds.includes(item.id)} onChange={() => toggleBatchProfile(item.id)} className="h-4 w-4 rounded border-border bg-background accent-brand-primary" /></td><td className="px-3 py-4"><button type="button" className="text-left focus-visible:rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-primary" aria-label={`Ver participante ${item.full_name}`} onClick={() => { setOneTimeCard(null); loadDetail(item.id).catch((e) => setError(errorMessage(e))); }}><span className="block font-semibold text-text-primary">{item.full_name}</span><span className="block text-xs text-text-secondary">{item.email || item.phone || 'Sin contacto'}</span></button></td><td className="table-number px-3 py-4 text-text-primary">{item.card_number || '—'}</td><td className="px-3 py-4 text-text-secondary">{item.card_status ? cardStatusLabel(item.card_status) : item.has_active_physical_credential ? 'Credencial existente' : 'Sin carnet'}</td><td className="px-3 py-4 text-xs text-text-secondary"><span className="block">{item.pdf_downloaded_at ? 'PDF descargado' : 'Sin descarga registrada'}</span><span className="mt-1 block">{item.physically_printed_at ? 'Carnet impreso' : 'Impresión sin confirmar'}</span></td></tr>)}</tbody></table></div>
            <div className="mt-4 flex items-center justify-between text-sm text-text-secondary"><span>{listLoading ? 'Cargando participantes…' : total + ' perfiles'}</span><div className="flex gap-2"><button className="rounded-lg border border-border px-3 py-2 disabled:opacity-40" disabled={page <= 1} onClick={() => setPage((n) => n - 1)}>Anterior</button><button className="rounded-lg border border-border px-3 py-2 disabled:opacity-40" disabled={page * 25 >= total} onClick={() => setPage((n) => n + 1)}>Siguiente</button></div></div>
          </section>
          <section className={`${selected ? 'block' : 'hidden xl:block'} rounded-2xl border border-border bg-surface p-4 md:p-6`}>
            {!selected ? <div className="flex min-h-[18rem] flex-col items-center justify-center px-6 text-center"><div className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-surface-sunken text-text-muted"><UserSearch size={22} aria-hidden="true" /></div><p className="text-sm text-text-secondary">Seleccioná un participante para ver su perfil y carnet.</p></div> : <>
              <div className="flex items-start justify-between gap-3"><div><h2 className="text-xl font-bold">{selected.participant.full_name}</h2><p className="mt-1 text-sm text-text-secondary">{[selected.participant.email, selected.participant.phone].filter(Boolean).join(' · ') || 'Sin datos de contacto'}</p></div><button type="button" onClick={() => { setSelected(null); setOneTimeCard(null); }} className="min-h-10 shrink-0 rounded-lg border border-border px-3 text-sm font-semibold text-text-primary hover:bg-surface-hover"><span className="xl:hidden">Volver a participantes</span><span className="hidden xl:inline">Cerrar perfil</span></button></div>
              <div className="my-5 rounded-xl bg-surface-sunken p-4"><div className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">Carnet</div>{selected.card ? <><p className="table-number mt-2 text-lg text-text-primary">N.º {selected.card.card_number}</p><p className="text-sm">Estado físico: {cardStatusLabel(selected.card.operational_status)}</p><p className="text-sm">Credencial: {selected.activeCredential ? credentialStatusLabel(selected.activeCredential.status) : 'Sin credencial activa'}</p></> : <p className="mt-2 text-sm">{selected.existingCredentialRequiresReissue ? 'Hay una credencial previa. Reemitila explícitamente para imprimir un carnet.' : 'Sin carnet emitido.'}</p>}</div>
              {selected.card && !oneTimeCard && <div className="mb-5"><div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-text-muted">Vista del carnet</div>{activeTemplate ? <div className="flex flex-col gap-3">{[{ name: 'front', label: 'Frente' }, ...(activeTemplate.back_layout ? [{ name: 'back', label: 'Reverso' }] : [])].map((side) => <div key={side.name}><p className="mb-1 text-xs text-text-secondary">{side.label}</p><CardLayoutRenderer layout={{ width_mm: Number(activeTemplate.width_mm), height_mm: Number(activeTemplate.height_mm), orientation: activeTemplate.orientation, bleed_mm: Number(activeTemplate.bleed_mm), safe_margin_mm: Number(activeTemplate.safe_margin_mm), front: activeTemplate.front_layout, back: activeTemplate.back_layout }} sideName={side.name} data={{ organization: { name: user?.organizationName || user?.organization?.name || 'Organización', logo: branding?.logo_url || null, branding }, participant: { ...selected.participant, fullName: selected.participant.full_name }, card: { cardNumber: selected.card.card_number }, credential: { qr: null } }} /></div>)}</div> : <div className="flex flex-col gap-3">{['front', 'back'].map(side => <CardLayoutRenderer key={side} layout={basicLayout} sideName={side} data={{ organization: { name: user?.organizationName || user?.organization?.name || 'Organización', logo: branding?.logo_url || null }, participant: { fullName: selected.participant.full_name }, card: { cardNumber: selected.card.card_number }, credential: { qr: null } }} />)}</div>}<p className="mt-2 text-xs text-text-muted">Vista previa del diseño. El código QR solo se muestra al emitir o reimprimir el carnet.</p></div>}
              <Link to={'/card-print-history?personId='+selected.participant.id} className="mb-4 inline-block text-sm text-brand-primary underline">Ver lotes y páginas de esta persona</Link>
              <ParticipantCardDataForm key={selected.participant.id + (selected.participant.card_data?._revision || '')} participant={selected.participant} onSaved={refreshParticipants} />
              <ParticipantCardAuditHistory key={'audit-'+selected.participant.id} profileId={selected.participant.id} revision={selected.participant.card_data?._revision}/>
              {oneTimeCard && <div className="print-card mb-5 text-slate-900">{activeTemplate ? <div className="flex flex-col gap-3">{[{ name: 'front', label: 'Frente' }, ...(activeTemplate.back_layout ? [{ name: 'back', label: 'Reverso' }] : [])].map((side) => <div key={side.name}><p className="mb-1 text-xs text-text-secondary">{side.label}</p><CardLayoutRenderer layout={{ width_mm: Number(activeTemplate.width_mm), height_mm: Number(activeTemplate.height_mm), orientation: activeTemplate.orientation, bleed_mm: Number(activeTemplate.bleed_mm), safe_margin_mm: Number(activeTemplate.safe_margin_mm), front: activeTemplate.front_layout, back: activeTemplate.back_layout }} sideName={side.name} data={{ organization: { name: user?.organizationName || user?.organization?.name || 'Organización', logo: branding?.logo_url || null, branding }, participant: { ...selected.participant, fullName: selected.participant.full_name }, card: { cardNumber: oneTimeCard.card.card_number }, credential: { qr: oneTimeCard.qrPayload } }} /></div>)}</div> : <div className="flex flex-col gap-3">{['front', 'back'].map(side => <CardLayoutRenderer key={side} layout={basicLayout} sideName={side} data={{ organization: { name: user?.organizationName || user?.organization?.name || "Organización", logo: branding?.logo_url || null }, participant: { fullName: oneTimeCard.participant.full_name }, card: { cardNumber: oneTimeCard.card.card_number }, credential: { qr: oneTimeCard.qrPayload } }} />)}</div>}</div>}
              {oneTimeCard && <p className="mb-4 text-xs text-amber-700">El QR aparece una sola vez en esta sesión. Imprimí o guardá como PDF ahora. No se almacena; si se pierde, requiere reemplazar la credencial.</p>}
              <div className="flex flex-wrap gap-2">{!selected.card && !selected.existingCredentialRequiresReissue && <button disabled={busy} onClick={() => act('issue')} className="flex items-center gap-2 rounded-lg bg-brand-primary px-3 py-2 text-sm font-bold text-on-brand"><CreditCard size={16} />Emitir carnet</button>}{selected.existingCredentialRequiresReissue && <button disabled={busy} onClick={() => act('replace', { reason: 'Reemisión explícita para impresión de carnet' })} className="flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-2 text-sm font-bold text-black"><RefreshCw size={16} />Reemitir explícitamente</button>}{selected.card && selected.card.operational_status !== 'CANCELLED' && <>{selected.activeCredential && !selected.card.physically_printed_at && <button disabled={busy} onClick={async () => { if (await confirm({ title: 'Marcar carnet impreso', description: '¿Confirmás que el carnet físico ya está impreso? Abrir o descargar el PDF no confirma la impresión.', confirmLabel: 'Confirmar impresión' })) act('printed'); }} className="rounded-lg border border-border px-3 py-2 text-sm">Marcar carnet impreso</button>}<button disabled={busy || oneTimeCard} onClick={() => act('replace', { reason: 'Reimpresión solicitada por administración' })} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm"><RefreshCw size={16} />Reemplazar / reemitir</button><button disabled={busy || !oneTimeCard} onClick={printCard} className="flex items-center gap-2 rounded-lg bg-brand-primary px-3 py-2 text-sm font-bold text-on-brand disabled:opacity-40"><Printer size={16} />Imprimir / guardar PDF</button><button disabled={busy || selected.card.operational_status === 'DELIVERED'} onClick={() => act('deliver')} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm"><CheckCircle2 size={16} />Marcar entregado</button>{selected.activeCredential && <button disabled={busy} onClick={async () => { if (await confirm({ title: 'Revocar credencial QR', description: '¿Revocar la credencial QR? El carnet seguirá existiendo.', confirmLabel: 'Revocar', confirmVariant: 'destructive' })) act('credential/revoke', { reason: 'Revocación administrativa' }); }} className="flex items-center gap-2 rounded-lg border border-amber-500/40 px-3 py-2 text-sm text-amber-700">Revocar credencial</button>}<button disabled={busy} onClick={async () => { if (await confirm({ title: 'Cancelar carnet', description: '¿Cancelar el carnet y revocar la credencial física activa?', confirmLabel: 'Cancelar carnet', cancelLabel: 'Volver', confirmVariant: 'destructive' })) act('cancel', { reason: 'Cancelación administrativa' }); }} className="flex items-center gap-2 rounded-lg border border-red-500/40 px-3 py-2 text-sm text-red-600"><Ban size={16} />Cancelar carnet</button></>}{oneTimeCard && !selected.card && <button disabled={busy} onClick={printCard} className="flex items-center gap-2 rounded-lg bg-brand-primary px-3 py-2 text-sm font-bold text-on-brand"><Printer size={16} />Imprimir / guardar PDF</button>}</div>
              {lastDownloadJob && <button type="button" disabled={batchBusy} onClick={() => reopenPrintJob(lastDownloadJob)} className="mt-3 rounded-lg border border-border px-3 py-2 text-sm">Volver a descargar PDF del lote</button>}
              {selected.card && <div className="mt-4 rounded-lg bg-surface-sunken p-3 text-sm"><p>{selected.card.pdf_downloaded_at ? 'PDF descargado' : 'Sin descarga de PDF registrada'}</p><p className="mt-1">{selected.card.physically_printed_at ? 'Carnet impreso' : 'Impresión física sin confirmar'}</p><p className="mt-1 text-xs text-text-secondary">La impresión se registra únicamente cuando confirmás que el carnet físico está impreso.</p></div>}
              {selected.credentials?.length > 0 && <div className="mt-5"><h3 className="font-semibold">Credenciales</h3><ul className="mt-2 space-y-1 text-sm text-text-secondary">{selected.credentials.map((c) => <li key={c.id}>{credentialTypeLabel(c.credential_type)} · {credentialStatusLabel(c.status)} · {new Date(c.issued_at).toLocaleString('es-AR')}</li>)}</ul></div>}
              {selected.history?.length > 0 && <div className="mt-5"><h3 className="font-semibold">Historial del carnet</h3><ul className="mt-2 space-y-1 text-sm text-text-secondary">{selected.history.map((h) => <li key={h.id}>{cardHistoryLabel(h.action, h.metadata)} · {new Date(h.occurred_at).toLocaleString('es-AR')}</li>)}</ul></div>}
              <div className="mt-5"><h3 className="font-semibold">Inscripciones vinculadas</h3>{selected.events?.length ? <ul className="mt-2 divide-y divide-border-subtle text-sm">{selected.events.map((event) => <li key={event.registration_id} className="py-3"><Link to={`/event/${event.event_id}`} className="font-semibold text-brand-primary hover:underline">{event.event_name}</Link><p className="mt-1 text-xs text-text-secondary">{event.ticket_type || 'Inscripción'} · {new Date(event.created_at).toLocaleDateString('es-AR')}</p><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary"><span>Pago: {registrationPaymentLabel(event.payment_status)}</span><span>{registrationAttendanceLabel(Boolean(event.checked_in))}</span></div></li>)}</ul> : <p className="mt-1 text-sm text-text-secondary">Sin historial vinculado.</p>}</div>
            </>}
          </section>
        </div>
      </div>
      </main>
      {batchOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"><section role="dialog" aria-modal="true" aria-labelledby="batch-title" className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-2xl bg-surface p-5 text-text-primary shadow-xl"><header className="mb-4 flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-brand-primary">Carnets · lote</p><h2 id="batch-title" className="text-xl font-bold">Generar carnets</h2><p className="text-sm text-text-secondary">Hasta 25 perfiles por trabajo. Tenés una hora para descargar el PDF preparado; el carnet no vence.</p></div><button onClick={() => setBatchOpen(false)} aria-label="Cerrar" className="rounded p-2"><X size={18} /></button></header>
        {batchError && <div role="alert" className="mb-3 rounded border border-red-500/30 p-3 text-sm">{batchError}</div>}
        {!batchJob && <><p className="mb-2 text-sm">Perfiles seleccionados: <strong>{batchIds.length}</strong></p><label className="mb-4 block text-sm">Plantilla publicada<select value={batchTemplateId} onChange={(event) => { const chosen = batchTemplates.find((item) => item.id === event.target.value); setBatchTemplateId(event.target.value); setBatchVersionId(chosen?.active_version_id || ''); setBatchAnalysis(null); }} className="mt-1 w-full rounded border border-border bg-background p-2"><option value="">Selecciona una plantilla</option>{batchTemplates.map((template) => <option key={template.id} value={template.id}>{template.name} · v{template.active_version_number}</option>)}</select></label><button onClick={analyzeBatch} disabled={batchBusy || !batchIds.length || !batchTemplateId} className="rounded bg-brand-primary px-4 py-2 font-semibold text-on-brand disabled:opacity-40">Analizar operaciones</button></>}
        {batchAnalysis && <div className="mt-4 rounded-xl border border-border p-4"><h3 className="font-semibold">Resumen de preflight</h3><ul className="mt-2 space-y-1 text-sm"><li>Total: {batchAnalysis.total}</li><li>Emitir: {batchAnalysis.counts.NEEDS_ISSUE || 0}</li><li>Reemplazar: {batchAnalysis.counts.NEEDS_REPLACE || 0}</li><li>Bloqueados: {(batchAnalysis.counts.BLOCKED_CANCELLED || 0) + (batchAnalysis.counts.BLOCKED_INVALID || 0) + (batchAnalysis.counts.BLOCKED_IDENTITY_DOCUMENT || 0)}</li></ul>{batchAnalysis.participants?.filter(item => !item.operation).map(item => <div key={item.profileId} className="mt-3 rounded-lg border border-amber-500/40 p-3 text-sm"><p>{item.fullName || 'Participante'}: {item.blockedReason || (item.openJobId ? 'Ya tiene un lote de impresión abierto. Abrilo para descargarlo o continuar sin generar otra credencial.' : item.classification === 'BLOCKED_IDENTITY_DOCUMENT' ? 'DNI distintos en las inscripciones vinculadas. Revisá Identidad antes de imprimir.' : item.classification === 'BLOCKED_CANCELLED' ? 'El carnet está cancelado y no puede imprimirse.' : 'No está disponible para imprimir.')}</p>{item.openJobId && <button type="button" disabled={batchBusy} onClick={() => reopenPrintJob(item.openJobId)} className="mt-2 rounded border border-border px-3 py-2">Abrir lote existente</button>}</div>)}{batchAnalysis.replacementsRequireConfirmation && <label className="mt-3 flex gap-2 text-sm"><input type="checkbox" checked={batchConsent} onChange={(event) => setBatchConsent(event.target.checked)} />Confirmo reemplazar las credenciales indicadas; sus QR anteriores dejarán de validar.</label>}<button onClick={prepareBatch} disabled={batchBusy || !(batchAnalysis.counts.NEEDS_ISSUE || batchAnalysis.counts.NEEDS_REPLACE) || (batchAnalysis.replacementsRequireConfirmation && !batchConsent)} className="mt-4 rounded bg-amber-500 px-4 py-2 font-semibold text-black disabled:opacity-40">{batchBusy ? 'Preparando…' : 'Confirmar y preparar'}</button></div>}
        {batchJob && <div className="mt-4 rounded-xl border border-border p-4"><h3 className="font-semibold">Trabajo {batchJob.status}</h3>{batchJob.downloaded && <p className="mt-2 text-sm">PDF descargado. La impresión física se confirma por separado en cada participante.</p>}<p className="mt-1 text-sm text-text-secondary">{batchJob.items?.filter((item) => item.status === 'READY').length || 0} listos · {batchJob.items?.filter((item) => item.status === 'FAILED').length || 0} fallidos · {batchJob.items?.filter((item) => item.status === 'BLOCKED').length || 0} bloqueados</p><p className="mt-2 text-xs text-amber-700">El PDF conserva texto, QR e íconos vectoriales y el logo original incrustado. Imprimí al 100 % del tamaño real, sin ajustar a página. Reintentar usa el mismo job y no emite de nuevo los elementos ya listos.</p>{['DRAFT','PREPARING','FAILED'].includes(batchJob.status) && <button onClick={prepareBatch} disabled={batchBusy} className="mt-3 rounded bg-brand-primary px-4 py-2 font-semibold text-on-brand disabled:opacity-40">{batchBusy ? 'Preparando…' : 'Preparar / reintentar'}</button>}{['READY','COMPLETED'].includes(batchJob.status) && <><p className="mt-2 text-sm">{batchJob.status === 'READY' && batchJob.has_back && 'Imprime a doble faz; las páginas frente/reverso están intercaladas.'}</p><button onClick={downloadBatch} disabled={batchBusy} className="mt-3 rounded bg-brand-primary px-4 py-2 font-semibold text-on-brand disabled:opacity-40">Descargar PDF</button>{batchJob.status === 'READY' && <button onClick={completeBatch} disabled={batchBusy || !batchJob.downloaded} className="ml-2 rounded border border-border px-4 py-2 disabled:opacity-40">Finalizar lote descargado</button>}</>}</div>}
        <p className="mt-4 text-xs text-text-secondary">El servidor elimina el material cifrado al vencer. Si vence, emitirás/reemplazarás mediante una nueva confirmación explícita.</p></section></div>}
      <style>{'@media print { body * { visibility: hidden !important; } .print-card, .print-card * { visibility: visible !important; } .print-card { position: fixed; inset: 10mm auto auto 10mm; } .print-card svg { max-width: none !important; } }'}</style>
    </div>
  );
}
