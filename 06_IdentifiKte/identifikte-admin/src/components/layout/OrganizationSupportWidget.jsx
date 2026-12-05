import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookOpen, LifeBuoy, MessageCircle, Send, X } from 'lucide-react';
import api from '../../services/api';
import { GuideModal } from '../ui/GuideModal';

const statusLabels = {
  open: 'Abierto',
  in_review: 'En revisión',
  waiting_reply: 'Esperando respuesta',
  referred_provider: 'Derivado al proveedor',
  resolved: 'Resuelto',
  closed: 'Cerrado',
};

const categoryLabels = {
  payment_missing: 'El pago no aparece',
  ticket_missing: 'Falta la entrada',
  funds_unavailable: 'Dinero todavía no disponible',
  amount_mismatch: 'El importe no coincide',
  refund: 'Consulta sobre una devolución',
  duplicate_charge: 'Posible cobro duplicado',
  other: 'Consulta general',
};

const dateTime = (value) => value
  ? new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : '';

const errorMessage = (error) => {
  if (error.response?.status >= 500) return 'El soporte no pudo conectarse ahora. Actualizá e intentá de nuevo; si continúa, contactá a IdentifiKte por el Centro de ayuda.';
  return error.response?.data?.error?.message || 'No pudimos completar la acción. Intentá de nuevo.';
};

export default function OrganizationSupportWidget() {
  const location = useLocation();
  const eventId = location.pathname.match(/^\/event\/([^/]+)/)?.[1] || null;
  const [open, setOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [view, setView] = useState('home');
  const [cases, setCases] = useState([]);
  const [caseDetail, setCaseDetail] = useState(null);
  const [description, setDescription] = useState('');
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const openerRef = useRef(null);
  const closeButtonRef = useRef(null);

  const loadCases = useCallback(async () => {
    const response = await api.get('/api/organization/billing/cases');
    setCases(response.data?.data?.cases || []);
  }, []);

  useEffect(() => {
    if (!open) return;
    setError('');
    loadCases().catch((loadError) => setError(errorMessage(loadError)));
  }, [open, loadCases]);

  useEffect(() => {
    const openFromNavigation = (event) => {
      openerRef.current = event.detail?.opener || document.activeElement;
      setView('home');
      setOpen(true);
    };
    window.addEventListener('identifikte:open-support', openFromNavigation);
    return () => window.removeEventListener('identifikte:open-support', openFromNavigation);
  }, []);

  const closePanel = useCallback(() => {
    setOpen(false);
    window.requestAnimationFrame(() => openerRef.current?.focus?.());
  }, []);

  useEffect(() => {
    if (open) closeButtonRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape' && !guideOpen) closePanel();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [closePanel, guideOpen, open]);

  const openCase = async (id) => {
    setBusy(true);
    setError('');
    try {
      const response = await api.get(`/api/organization/billing/cases/${id}`);
      setCaseDetail(response.data?.data);
      setView('detail');
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const createCase = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api.post('/api/organization/billing/cases', {
        category: 'other',
        description,
      });
      setNotice('Listo, enviamos tu consulta a soporte. Vas a poder seguirla desde “Tus casos”.');
      setDescription('');
      await loadCases();
      setView('home');
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const sendReply = async (event) => {
    event.preventDefault();
    if (!caseDetail?.case?.id) return;
    setBusy(true);
    setError('');
    try {
      await api.post(`/api/organization/billing/cases/${caseDetail.case.id}/messages`, { message: reply });
      const response = await api.get(`/api/organization/billing/cases/${caseDetail.case.id}`);
      setCaseDetail(response.data?.data);
      setReply('');
      await loadCases();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const openPanel = (event) => {
    openerRef.current = event.currentTarget;
    setView('home');
    setOpen(true);
  };

  return (
    <>
      <button type="button" onClick={openPanel} aria-label="Abrir soporte de IdentifiKte" aria-hidden={open || undefined} tabIndex={open ? -1 : undefined} className={`fixed bottom-5 right-5 z-[75] flex h-14 w-14 items-center justify-center rounded-full bg-brand-primary text-on-brand shadow-lg shadow-black/30 transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background md:bottom-6 md:right-6 ${open ? 'pointer-events-none opacity-0' : ''}`}><LifeBuoy size={24} aria-hidden="true" /></button>
      {open && <div inert={guideOpen} className="fixed inset-0 z-[80] flex items-end justify-center bg-black/30 p-3 md:items-end md:justify-end md:p-6" onClick={closePanel}>
        <div aria-hidden="true" className="absolute inset-0 cursor-default" />
        <section id="organization-support-panel" role="dialog" aria-modal={!guideOpen || undefined} aria-hidden={guideOpen || undefined} aria-labelledby="organization-support-title" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => {
          if (event.key !== 'Tab') return;
          const focusable = [...event.currentTarget.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')];
          const first = focusable[0]; const last = focusable[focusable.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
        }} className="relative flex max-h-[min(calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-1.5rem),680px)] w-full flex-col overflow-hidden rounded-2xl border border-border bg-surface text-text-primary shadow-2xl shadow-black/40 md:max-h-[min(76dvh,680px)] md:w-[min(400px,calc(100vw-3rem))]">
        <header className="flex items-start justify-between gap-3 border-b border-border-subtle bg-[radial-gradient(ellipse_at_top_right,rgba(0,232,135,0.12),transparent_55%)] p-4">
          <div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-primary/15 text-brand-primary"><LifeBuoy size={20} /></span><div><h2 id="organization-support-title" className="font-bold">Soporte de IdentifiKte</h2><p className="mt-1 text-xs text-text-secondary">Ayuda para tu organización</p></div></div>
          <button ref={closeButtonRef} type="button" onClick={closePanel} aria-label="Cerrar soporte" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-text-secondary hover:bg-background hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"><X size={18} /></button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {error && <p role="alert" className="mb-3 rounded-lg border border-danger/30 bg-danger/10 p-3 text-xs text-danger">{error}</p>}
          {notice && <p role="status" className="mb-3 rounded-lg border border-brand-primary/25 bg-brand-primary/10 p-3 text-xs text-text-primary">{notice}</p>}

          {view === 'home' && <>
            <p className="text-sm font-semibold">¿En qué podemos ayudarte?</p>
            <p className="mt-1 text-xs leading-5 text-text-secondary">Consultas de tu organización y seguimiento de casos.</p>
            <button type="button" onClick={() => { setDescription(''); setError(''); setView('new'); }} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-primary px-4 text-sm font-bold text-on-brand hover:brightness-105"><MessageCircle size={16} />Crear un caso de soporte</button>
            <button type="button" onClick={() => setGuideOpen(true)} className="mt-2 flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold text-text-primary hover:bg-background"><BookOpen size={16} />Guía para organizar tu evento</button>
            <div className="mt-4 flex items-center justify-between"><h3 className="text-sm font-bold">Tus casos</h3><button type="button" onClick={() => loadCases().catch((loadError) => setError(errorMessage(loadError)))} className="text-xs font-semibold text-brand-primary hover:underline">Actualizar</button></div>
            {cases.length ? <div className="mt-2 max-h-32 divide-y divide-border-subtle overflow-y-auto rounded-xl border border-border-subtle">{cases.map((item) => <button key={item.id} type="button" onClick={() => void openCase(item.id)} className="block min-h-14 w-full px-3 py-2 text-left hover:bg-background" disabled={busy}><span className="flex items-center justify-between gap-2"><span className="truncate text-xs font-semibold">{item.event_name || 'Consulta de la organización'} · {categoryLabels[item.category] || 'Consulta'}</span><span className="shrink-0 text-[10px] text-text-muted">{statusLabels[item.status] || 'En seguimiento'}</span></span><span className="mt-1 block text-[10px] text-text-muted">Actualizado {dateTime(item.updated_at)}</span></button>)}</div> : <p className="mt-2 rounded-xl border border-dashed border-border px-3 py-2.5 text-center text-xs text-text-muted">Todavía no tenés casos abiertos.</p>}
            <p className="mt-3 text-[11px] leading-4 text-text-muted">¿Necesitás ayuda con un cobro? Abrí <Link to="/finance/payments" onClick={() => setOpen(false)} className="font-semibold text-brand-primary hover:underline">Pagos online</Link>.</p>
          </>}

          {view === 'new' && <form onSubmit={createCase}>
            <button type="button" onClick={() => { setError(''); setView('home'); }} className="text-xs font-semibold text-brand-primary hover:underline">← Volver a mis casos</button>
            <h3 className="mt-3 text-sm font-bold">Contanos qué necesitás</h3>
            <p className="mt-1 text-xs leading-5 text-text-secondary">Para un problema ligado a un pago, usá la ayuda de esa operación en Pagos online.</p>
            <label className="mt-4 grid gap-1.5 text-xs font-semibold text-text-secondary">Mensaje<textarea required minLength={5} maxLength={4000} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Describí brevemente el problema o la consulta…" className="min-h-32 rounded-xl border border-border bg-input-background p-3 text-sm font-normal text-text-primary placeholder:text-text-muted" /></label>
            <p className="mt-2 text-[11px] text-text-muted">No incluyas contraseñas, tokens ni datos de tarjetas.</p>
            <button type="submit" disabled={busy || description.trim().length < 5} className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-primary px-4 text-sm font-bold text-on-brand disabled:opacity-50"><Send size={15} />{busy ? 'Enviando…' : 'Enviar a soporte'}</button>
          </form>}

          {view === 'detail' && caseDetail && <>
            <button type="button" onClick={() => { setError(''); setView('home'); setCaseDetail(null); }} className="text-xs font-semibold text-brand-primary hover:underline">← Volver a mis casos</button>
            <h3 className="mt-3 text-sm font-bold">Conversación con soporte</h3>
            <p className="mt-1 text-xs text-text-secondary">{statusLabels[caseDetail.case.status] || 'En seguimiento'} · desde {dateTime(caseDetail.case.created_at)}</p>
            <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">{caseDetail.messages.map((message) => <article key={message.id} className="rounded-xl bg-background p-3"><p className="text-[10px] font-semibold text-text-muted">{message.author_name || (message.author_role === 'superadmin' ? 'Soporte IdentifiKte' : 'Tu organización')} · {dateTime(message.created_at)}</p><p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-text-primary">{message.message}</p></article>)}</div>
            {caseDetail.case.status !== 'closed' && <form onSubmit={sendReply} className="mt-3"><label className="grid gap-1.5 text-xs font-semibold text-text-secondary">Responder<textarea required maxLength={4000} value={reply} onChange={(event) => setReply(event.target.value)} className="min-h-20 rounded-xl border border-border bg-input-background p-3 text-sm font-normal text-text-primary" /></label><button type="submit" disabled={busy || !reply.trim()} className="mt-2 min-h-10 rounded-xl bg-brand-primary px-4 text-xs font-bold text-on-brand disabled:opacity-50">{busy ? 'Enviando…' : 'Enviar respuesta'}</button></form>}
          </>}
        </div>
      </section>
      </div>}
      <GuideModal isOpen={guideOpen} onClose={() => setGuideOpen(false)} eventId={eventId} />
    </>
  );
}
