import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarDays, Download, ExternalLink, Info, Layers, Users, X } from 'lucide-react';
import api from '../../services/api';
import { useCardPrintHistory } from '../../hooks/useCardPrintHistory';
import { printPdfFilename } from '../../features/cards/printHistoryLinks';
import PrintDocumentIndex from './PrintDocumentIndex';
import PrintHistoryStatusBadge, { printJobLabel } from './PrintHistoryStatusBadge';
import PrintHistoryDrawer from './PrintHistoryDrawer';
import PrintHistoryParticipants from './PrintHistoryParticipants';

export default function CardPrintHistoryDetail({ jobId, onChanged, onClose }) {
  const [documentPage, setDocumentPage] = useState(1), [selected, setSelected] = useState([]), [busy, setBusy] = useState(false), [downloadError, setDownloadError] = useState(''), [tab, setTab] = useState('people');
  const params = useMemo(() => ({ documentPage }), [documentPage]);
  const { data, error, loading, reload } = useCardPrintHistory('/api/organization/card-print-history/' + jobId, params);
  const navigate = useNavigate();
  const close = () => { if (!busy) onClose(); };
  const toggle = (id) => setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  const moveTab = (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 'people' : event.key === 'End' ? 'documents' : tab === 'people' ? 'documents' : 'people';
    setTab(next);
    event.currentTarget.parentElement.querySelector(`#print-tab-${next}`)?.focus();
  };
  const download = async () => {
    setBusy(true); setDownloadError('');
    try {
      const response = await api.get('/api/organization/card-print-jobs/' + jobId + '/download', { responseType: 'blob' });
      const url = URL.createObjectURL(response.data), link = document.createElement('a');
      link.href = url; link.download = printPdfFilename(jobId, response.headers); link.click(); URL.revokeObjectURL(url);
      await reload(); onChanged();
    } catch (failure) {
      let body = failure.response?.data;
      if (body instanceof Blob) { try { body = JSON.parse(await body.text()); } catch { body = null; } }
      setDownloadError(body?.error?.message || 'No se pudo descargar. El servidor conserva los controles de identidad y vigencia.');
    } finally { setBusy(false); }
  };
  return <PrintHistoryDrawer onClose={close}>
    <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border p-5 pt-[max(1.25rem,env(safe-area-inset-top))] sm:p-6"><div className="flex items-center gap-3"><span className="grid h-12 w-12 place-items-center rounded-xl border border-border bg-surface"><Layers size={24} aria-hidden="true"/></span><div><h2 className="text-xl font-bold">{printJobLabel(jobId)}</h2><p className="mt-1 text-sm text-text-secondary">{data?.job.template_name || 'Detalle del lote'}</p></div></div><button type="button" onClick={close} disabled={busy} aria-label="Cerrar detalle" className="grid min-h-11 min-w-11 place-items-center rounded-lg text-text-muted hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary disabled:opacity-40"><X size={21} aria-hidden="true"/></button></header>
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
      {loading && <p role="status" className="py-8 text-sm text-text-secondary">Consultando lote…</p>}
      {error && <p role="alert" className="rounded-xl border border-danger/30 p-3 text-sm text-danger">{error}</p>}
      {downloadError && <p role="alert" className="rounded-xl border border-danger/30 p-3 text-sm text-danger">{downloadError}</p>}
      {data && <>
        <div className="space-y-3 text-sm"><p className="flex items-center gap-3"><Users size={17} className="text-text-muted" aria-hidden="true"/>{data.participants.length} personas</p><p className="flex items-center gap-3"><CalendarDays size={17} className="text-text-muted" aria-hidden="true"/>{new Date(data.job.created_at).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' })}</p><PrintHistoryStatusBadge status={data.job.effective_status}/></div>
        {!data.job.material_available && <p className="flex gap-2 rounded-xl bg-surface p-3 text-xs leading-5 text-text-secondary"><Info size={17} className="mt-0.5 shrink-0" aria-hidden="true"/>El historial sigue disponible. La descarga requiere material vigente; esto no cambia la validez del carnet.</p>}
        <div className="flex flex-wrap gap-2"><button type="button" disabled={busy || !data.job.material_available} onClick={download} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-primary px-4 text-xs font-semibold text-background disabled:opacity-40"><Download size={16} aria-hidden="true"/>Descargar PDF actual del lote</button><Link className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-3 text-xs hover:bg-surface" to={`/participants?printJobId=${jobId}`}><ExternalLink size={15} aria-hidden="true"/>Abrir el lote existente</Link></div>
        <details className="rounded-xl border border-border p-3 text-xs text-text-secondary"><summary className="cursor-pointer font-medium">Información del lote y de las descargas</summary><div className="mt-3 space-y-2 leading-5"><p className="break-all">Identificador: {data.job.id}</p><p>Creado por {data.job.actor_name} · {Number(data.job.width_mm)} × {Number(data.job.height_mm)} mm</p><p>Una nueva descarga usa los datos actuales y crea un índice nuevo. Para imprimir el archivo anterior, usá el PDF que guardaste. El vencimiento del material temporal no elimina este historial ni vence el carnet.</p></div></details>
        <div className="flex gap-5 border-b border-border" role="tablist" aria-label="Contenido del lote">{[['people', 'Personas'], ['documents', 'PDF y páginas']].map(([value, label]) => <button type="button" key={value} id={`print-tab-${value}`} role="tab" tabIndex={tab === value ? 0 : -1} aria-selected={tab === value} aria-controls={`print-panel-${value}`} onClick={() => setTab(value)} onKeyDown={moveTab} className={`min-h-11 border-b-2 px-1 text-sm font-semibold ${tab === value ? 'border-brand-primary text-brand-primary' : 'border-transparent text-text-secondary hover:text-text-primary'}`}>{label}</button>)}</div>
        {tab === 'people' ? <div role="tabpanel" tabIndex={0} id="print-panel-people" aria-labelledby="print-tab-people"><PrintHistoryParticipants participants={data.participants} selected={selected} onToggle={toggle} busy={busy} onContinue={() => navigate('/participants?profileIds=' + selected.join(','))}/></div>
          : <div role="tabpanel" tabIndex={0} id="print-panel-documents" aria-labelledby="print-tab-documents" className="space-y-4">
            <p className="text-xs leading-5 text-text-secondary">Páginas del PDF indicado, desde la página 1. Generar o descargar no confirma impresión; la confirmación corresponde a una credencial y revisión de datos, no identifica un archivo concreto.</p>
            {!data.documents.length && <p className="rounded-xl border border-warning/30 bg-warning/5 p-3 text-sm text-text-secondary">{data.job.document_count ? 'No hay índices en esta página.' : 'Este lote no tiene un índice de páginas conservado. Para los PDF antiguos no se pueden confirmar las páginas a partir de la selección original.'}</p>}
            {data.documents.map((document) => <PrintDocumentIndex key={document.id} document={document}/>)}
            {data.job.document_count > 10 && <nav aria-label="Páginas de versiones PDF" className="flex flex-wrap items-center gap-3 text-xs"><button type="button" disabled={documentPage === 1} onClick={() => setDocumentPage((value) => value - 1)} className="min-h-11 rounded-lg border border-border px-3 disabled:opacity-40">Versiones anteriores de la lista</button><span>Página {documentPage}</span><button type="button" disabled={documentPage * 10 >= data.job.document_count} onClick={() => setDocumentPage((value) => value + 1)} className="min-h-11 rounded-lg border border-border px-3 disabled:opacity-40">Más versiones</button></nav>}
          </div>}
      </>}
    </div>
  </PrintHistoryDrawer>;
}
