import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, Users, Printer, RefreshCw, CreditCard, CheckCircle2, Ban } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import CardLayoutRenderer from '../features/cards/CardLayoutRenderer';
import { basicCardLayout } from '../features/cards/cardLayout';

const errorMessage = (error) => error?.response?.data?.message || 'No pudimos completar la acción.';

export default function ParticipantsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState(null);
  const [oneTimeCard, setOneTimeCard] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [branding, setBranding] = useState(null);
  const [activeTemplate, setActiveTemplate] = useState(null);
  const basicLayout = useMemo(() => basicCardLayout(), []);
  const loadList = useCallback(async () => {
    const response = await api.get('/api/organization/participants', { params: { search: query, page, limit: 25 } });
    setItems(response.data.data.participants || []);
    setTotal(response.data.data.total || 0);
  }, [query, page]);
  const loadDetail = useCallback(async (id) => {
    const response = await api.get(`/api/organization/participants/${id}`);
    setSelected(response.data.data);
  }, []);
  useEffect(() => { loadList().catch((e) => setError(errorMessage(e))); }, [loadList]);
  useEffect(() => { api.get('/api/organization/branding').then((response) => setBranding(response.data.data?.branding || null)).catch(() => {}); }, []);
  useEffect(() => { api.get('/api/organization/card-templates/active').then((response) => setActiveTemplate(response.data.data || null)).catch(() => setActiveTemplate(null)); }, []);

  const act = async (action, { reason } = {}) => {
    if (!selected?.participant?.id) return;
    setBusy(true); setError('');
    try {
      const response = await api.post(`/api/organization/participants/${selected.participant.id}/card/${action}`, { ...(reason ? { reason } : {}) });
      if (['issue', 'replace'].includes(action)) {
        setOneTimeCard({ card: response.data.data.card, credential: response.data.data.credential, qrPayload: response.data.data.qrPayload, participant: response.data.data.participant });
        await loadDetail(selected.participant.id);
      } else {
        setOneTimeCard(null);
        await loadDetail(selected.participant.id);
      }
      await loadList();
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };
  const printCard = async () => {
    if (!oneTimeCard) return;
    setBusy(true);
    try {
      await api.post(`/api/organization/participants/${selected.participant.id}/card/printed`, {});
      await loadDetail(selected.participant.id);
      window.print();
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };
  return (
    <div className="min-h-screen bg-background p-5 text-text-primary md:p-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-7 flex items-start gap-4"><div className="rounded-xl bg-brand-primary/10 p-3 text-brand-primary"><Users size={22} /></div><div><p className="text-xs font-bold uppercase tracking-widest text-brand-primary">Organización</p><h1 className="text-2xl font-bold">Participantes</h1><p className="mt-1 text-sm text-text-secondary">Perfiles y carnets permanentes de tu organización.</p></div></header>
        {error && <div role="alert" className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm">{error}</div>}
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(340px,0.85fr)]">
          <section className="rounded-2xl border border-border bg-surface p-4 md:p-6">
            <label className="mb-4 flex items-center gap-2 rounded-xl border border-border bg-background px-3"><Search size={17} className="text-text-secondary" /><input value={query} onChange={(e) => { setPage(1); setQuery(e.target.value); }} placeholder="Buscar nombre, email o teléfono" className="min-h-11 w-full bg-transparent text-sm outline-none" /></label>
            <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs uppercase text-text-secondary"><tr><th className="p-2">Participante</th><th className="p-2">Carnet</th><th className="p-2">Estado</th></tr></thead><tbody>{items.map((item) => <tr key={item.id} className="cursor-pointer border-t border-border hover:bg-surface-hover" onClick={() => { setOneTimeCard(null); loadDetail(item.id).catch((e) => setError(errorMessage(e))); }}><td className="p-3"><div className="font-semibold">{item.full_name}</div><div className="text-xs text-text-secondary">{item.email || item.phone || 'Sin contacto'}</div></td><td className="p-3 font-mono">{item.card_number || '—'}</td><td className="p-3">{item.card_status || (item.has_active_physical_credential ? 'Credencial existente' : 'Sin carnet')}</td></tr>)}</tbody></table></div>
            <div className="mt-4 flex items-center justify-between text-sm text-text-secondary"><span>{total} perfiles</span><div className="flex gap-2"><button className="rounded-lg border border-border px-3 py-2 disabled:opacity-40" disabled={page <= 1} onClick={() => setPage((n) => n - 1)}>Anterior</button><button className="rounded-lg border border-border px-3 py-2 disabled:opacity-40" disabled={page * 25 >= total} onClick={() => setPage((n) => n + 1)}>Siguiente</button></div></div>
          </section>
          <section className="rounded-2xl border border-border bg-surface p-4 md:p-6">
            {!selected ? <p className="text-sm text-text-secondary">Seleccioná un participante para ver su perfil y carnet.</p> : <>
              <h2 className="text-xl font-bold">{selected.participant.full_name}</h2><p className="mt-1 text-sm text-text-secondary">{[selected.participant.email, selected.participant.phone].filter(Boolean).join(' · ') || 'Sin datos de contacto'}</p>
              <div className="my-5 rounded-xl border border-border p-4"><div className="text-xs font-bold uppercase tracking-wider text-text-secondary">Carnet</div>{selected.card ? <><p className="mt-2 font-mono text-lg">N.º {selected.card.card_number}</p><p className="text-sm">Estado físico: {selected.card.operational_status}</p><p className="text-sm">Credencial p1: {selected.activeCredential?.status || 'sin credencial activa'}</p></> : <p className="mt-2 text-sm">{selected.existingCredentialRequiresReissue ? 'CREDENCIAL EXISTENTE — REQUIERE REEMISIÓN PARA IMPRIMIR CARNET' : 'Sin carnet emitido.'}</p>}</div>
              {oneTimeCard && <div className="print-card mb-5 text-slate-900">{activeTemplate ? <div className="flex flex-col gap-3">{[{ name: 'front', label: 'Frente' }, ...(activeTemplate.back_layout ? [{ name: 'back', label: 'Reverso' }] : [])].map((side) => <div key={side.name}><p className="mb-1 text-xs text-text-secondary">{side.label}</p><CardLayoutRenderer layout={{ width_mm: Number(activeTemplate.width_mm), height_mm: Number(activeTemplate.height_mm), orientation: activeTemplate.orientation, bleed_mm: Number(activeTemplate.bleed_mm), safe_margin_mm: Number(activeTemplate.safe_margin_mm), front: activeTemplate.front_layout, back: activeTemplate.back_layout }} sideName={side.name} data={{ organization: { name: user?.organizationName || user?.organization?.name || 'Organización', logo: branding?.logo_url || null }, participant: { fullName: oneTimeCard.participant.full_name }, card: { cardNumber: oneTimeCard.card.card_number }, credential: { qr: oneTimeCard.qrPayload } }} /></div>)}</div> : <CardLayoutRenderer layout={basicLayout} data={{ organization: { name: user?.organizationName || user?.organization?.name || "Organización", logo: branding?.logo_url || null }, participant: { fullName: oneTimeCard.participant.full_name }, card: { cardNumber: oneTimeCard.card.card_number }, credential: { qr: oneTimeCard.qrPayload } }} />}</div>}
              {oneTimeCard && <p className="mb-4 text-xs text-amber-700">El QR aparece una sola vez en esta sesión. Imprimí o guardá como PDF ahora. No se almacena; si se pierde, requiere reemplazar la credencial.</p>}
              <div className="flex flex-wrap gap-2">{!selected.card && !selected.existingCredentialRequiresReissue && <button disabled={busy} onClick={() => act('issue')} className="flex items-center gap-2 rounded-lg bg-brand-primary px-3 py-2 text-sm font-bold text-slate-950"><CreditCard size={16} />Emitir carnet</button>}{selected.existingCredentialRequiresReissue && <button disabled={busy} onClick={() => act('replace', { reason: 'Reemisión explícita para impresión de carnet' })} className="flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-2 text-sm font-bold text-black"><RefreshCw size={16} />Reemitir explícitamente</button>}{selected.card && selected.card.operational_status !== 'CANCELLED' && <><button disabled={busy || oneTimeCard} onClick={() => act('replace', { reason: 'Reimpresión solicitada por administración' })} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm"><RefreshCw size={16} />Reemplazar / reemitir</button><button disabled={busy || !oneTimeCard} onClick={printCard} className="flex items-center gap-2 rounded-lg bg-brand-primary px-3 py-2 text-sm font-bold text-slate-950 disabled:opacity-40"><Printer size={16} />Imprimir / guardar PDF</button><button disabled={busy || selected.card.operational_status === 'DELIVERED'} onClick={() => act('deliver')} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm"><CheckCircle2 size={16} />Marcar entregado</button>{selected.activeCredential && <button disabled={busy} onClick={() => { if (window.confirm('¿Revocar la credencial QR? El carnet seguirá existiendo.')) act('credential/revoke', { reason: 'Revocación administrativa' }); }} className="flex items-center gap-2 rounded-lg border border-amber-500/40 px-3 py-2 text-sm text-amber-700">Revocar credencial</button>}<button disabled={busy} onClick={() => { if (window.confirm('¿Cancelar el carnet y revocar la credencial física activa?')) act('cancel', { reason: 'Cancelación administrativa' }); }} className="flex items-center gap-2 rounded-lg border border-red-500/40 px-3 py-2 text-sm text-red-600"><Ban size={16} />Cancelar carnet</button></>}{oneTimeCard && !selected.card && <button disabled={busy} onClick={printCard} className="flex items-center gap-2 rounded-lg bg-brand-primary px-3 py-2 text-sm font-bold text-slate-950"><Printer size={16} />Imprimir / guardar PDF</button>}</div>
              {selected.credentials?.length > 0 && <div className="mt-5"><h3 className="font-semibold">Credenciales</h3><ul className="mt-2 space-y-1 text-sm text-text-secondary">{selected.credentials.map((c) => <li key={c.id}>{c.credential_type} · {c.status} · {new Date(c.issued_at).toLocaleString()}</li>)}</ul></div>}
              {selected.history?.length > 0 && <div className="mt-5"><h3 className="font-semibold">Historial del carnet</h3><ul className="mt-2 space-y-1 text-sm text-text-secondary">{selected.history.map((h) => <li key={h.id}>{h.action} · {new Date(h.occurred_at).toLocaleString()}</li>)}</ul></div>}
              <div className="mt-5"><h3 className="font-semibold">Inscripciones vinculadas</h3>{selected.events?.length ? <ul className="mt-2 space-y-1 text-sm text-text-secondary">{selected.events.map((event) => <li key={event.registration_id}>{event.event_name} · {new Date(event.created_at).toLocaleDateString()}</li>)}</ul> : <p className="mt-1 text-sm text-text-secondary">Sin historial vinculado.</p>}</div>
            </>}
          </section>
        </div>
      </div>
      <style>{'@media print { body * { visibility: hidden !important; } .print-card, .print-card * { visibility: visible !important; } .print-card { position: fixed; inset: 10mm auto auto 10mm; } .print-card svg { max-width: none !important; } }'}</style>
    </div>
  );
}
