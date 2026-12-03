import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { printItemStatus } from '../../features/cards/printHistoryLinks';
import { cardStatusLabel } from '../../utils/cardStatusLabels';

const normalize = (value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');

export default function PrintHistoryParticipants({ participants, selected, onToggle, onContinue, busy }) {
  const [search, setSearch] = useState('');
  const query = normalize(search.trim());
  const visible = participants.filter((item) => normalize(`${item.full_name} ${item.card_number ? String(item.card_number).padStart(6, '0') : ''}`).includes(query));
  return <section className="space-y-4" aria-label="Personas del lote">
    <label className="relative block"><span className="sr-only">Buscar en este lote</span><Search size={17} className="absolute left-3 top-3.5 text-text-muted" aria-hidden="true"/><input value={search} onChange={(event) => setSearch(event.target.value)} maxLength={160} placeholder="Buscar en este lote…" className="min-h-11 w-full rounded-xl border border-border bg-surface py-3 pl-10 pr-3 text-sm outline-none focus:ring-2 focus:ring-brand-primary"/></label>
    <p className="text-xs leading-5 text-text-secondary">Datos actuales. Seleccioná solo las personas que necesiten un nuevo carnet; continuar no emite ni reemplaza credenciales.</p>
    <ul className="divide-y divide-border-subtle">{visible.map((item) => <li key={item.item_id} className="py-4 first:pt-1">
      <div className="flex items-start gap-3"><input type="checkbox" aria-label={item.full_name} checked={selected.includes(item.participant_profile_id)} onChange={() => onToggle(item.participant_profile_id)} className="mt-3 h-4 w-4 shrink-0 accent-brand-primary"/>
        <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-primary/10 text-sm font-semibold text-brand-primary">{item.full_name?.split(/\s+/).slice(0, 2).map((word) => word[0]).join('')}</span>
        <div className="min-w-0 flex-1"><p className="font-semibold">{item.full_name}</p><p className="mt-1 text-xs text-text-secondary">{item.card_number ? `Carnet ${String(item.card_number).padStart(6, '0')} · ` : ''}{item.operational_status ? cardStatusLabel(item.operational_status) : 'Sin carnet'}</p>
          <p className="mt-1 text-xs text-text-muted">Preparación: {printItemStatus[item.status] || 'Requiere revisión'} · Entrega {item.operational_status === 'DELIVERED' ? 'confirmada' : 'sin confirmar'}</p>
          <Link to={`/participants?profileId=${item.participant_profile_id}`} className="mt-2 inline-block text-xs font-medium text-brand-primary hover:underline">Ver datos de esta persona</Link>
        </div>
      </div>
    </li>)}</ul>
    {!visible.length && <p className="py-8 text-center text-sm text-text-muted">No hay personas con esta búsqueda.</p>}
    <div className="sticky bottom-0 border-t border-border bg-background py-3"><button type="button" disabled={!selected.length || busy} onClick={onContinue} className="min-h-11 w-full rounded-xl border border-brand-primary/40 bg-brand-primary/10 px-4 text-sm font-semibold text-brand-primary disabled:opacity-40">Continuar con {selected.length} personas seleccionadas</button></div>
  </section>;
}
