import { useEffect, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, ChevronUp, Clock, Copy, Info, X } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { auditActionExplanation, auditStatusLabel, detailsSummary, getActionLabel, getBadgeVariant, getEntityLabel } from './auditConstants';
import { useToast } from '../../context/ToastContext';

const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'medium' }).format(date);
};

const DETAIL_LABELS = {
  next_payment_status: 'Estado de pago', next_status: 'Nuevo estado', status: 'Estado',
  amount: 'Monto', method: 'Método', checkin_method: 'Método de ingreso', reason: 'Motivo',
  motive: 'Motivo', manual_reason: 'Justificación', cancel_reason: 'Motivo de cancelación',
  count: 'Cantidad', total: 'Total', records_count: 'Registros', action: 'Acción aplicada',
};
const formatDetailValue = (key, value) => {
  if (value == null || value === '') return 'Sin dato';
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  if (key === 'amount') return `$${Number(value).toLocaleString('es-AR')}`;
  if (['next_payment_status', 'next_status', 'status'].includes(key)) return auditStatusLabel(value);
  if (key === 'action') return getActionLabel(value);
  return String(value);
};

export function AuditDetailDrawer({ log, onClose }) {
  const toast = useToast();
  const [copiedId, setCopiedId] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [showTechnical, setShowTechnical] = useState(false);
  const [showPayload, setShowPayload] = useState(false);

  useEffect(() => {
    if (!log) return undefined;
    const handleEscape = (event) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [log, onClose]);

  const details = log?.details && typeof log.details === 'object' ? log.details : {};
  const detailRows = Object.entries(details)
    .filter(([key, value]) => DETAIL_LABELS[key] && value != null && value !== '')
    .map(([key, value]) => ({ label: DETAIL_LABELS[key], value: formatDetailValue(key, value) }));

  if (!log) return null;

  const handleCopy = async (value, type) => {
    await navigator.clipboard.writeText(String(value));
    if (type === 'id') {
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 2000);
    } else {
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 2000);
      toast.success('JSON copiado al portapapeles');
    }
  };

  const changedFields = Array.isArray(details.changed_fields) ? details.changed_fields : [];
  const structuredChanges = changedFields.filter((change) => change && typeof change === 'object' && ('before' in change || 'after' in change));
  const failed = log.execution_status === 'failed';
  const requiresReview = Boolean(log.attention_reason);

  return <div className="fixed inset-0 z-[9999] flex justify-end bg-black/65 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="flex h-full w-full max-w-[560px] flex-col border-l border-border bg-surface shadow-2xl slide-in-from-right-full" role="dialog" aria-modal="true" aria-labelledby="detail-title">
      <header className="flex items-center justify-between border-b border-border bg-surface-elevated/30 p-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className={`h-11 w-1.5 shrink-0 rounded-full ${failed ? 'bg-danger' : requiresReview ? 'bg-warning' : 'bg-success'}`} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><h2 id="detail-title" className="text-lg font-bold text-text-primary">{getActionLabel(log.action)}</h2><Badge variant={getBadgeVariant(log.action)}>{failed ? 'Fallido' : requiresReview ? 'Requiere revisión' : 'Registrado'}</Badge></div>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-text-secondary"><Clock size={12} />{formatDateTime(log.timestamp)}</p>
          </div>
        </div>
        <button onClick={onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-text-secondary hover:bg-surface-overlay hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary" aria-label="Cerrar detalle"><X size={20} /></button>
      </header>

      <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto p-5">
        <section className="rounded-xl border border-brand-primary/20 bg-brand-primary/[.045] p-4"><div className="flex gap-3"><Info size={20} className="mt-0.5 shrink-0 text-brand-primary" /><div><h3 className="text-sm font-bold text-text-primary">Qué ocurrió</h3><p className="mt-1 text-sm leading-6 text-text-secondary">{auditActionExplanation(log.action, details)}</p></div></div></section>

        {requiresReview && <section className="rounded-xl border border-warning/30 bg-warning/[.06] p-4"><div className="flex gap-3"><AlertTriangle size={20} className="mt-0.5 shrink-0 text-warning" /><div><h3 className="text-sm font-bold text-warning">Por qué requiere atención</h3><p className="mt-1 text-sm leading-6 text-text-secondary">{log.attention_reason}</p></div></div></section>}

        <section className="rounded-xl border border-border bg-background p-4">
          <h3 className="mb-4 text-sm font-bold text-text-primary">Contexto de la acción</h3>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-4">{[
            ['Actor', log.user_name || log.user_email || 'Sistema'], ['Rol', log.role || 'Sistema'],
            ['Organización', log.organization_name || 'Plataforma'], ['Recurso', log.event_name || getEntityLabel(log.entity)],
          ].map(([label, value]) => <div key={label}><dt className="text-[10px] font-bold uppercase tracking-wider text-text-muted">{label}</dt><dd className="mt-1 text-sm font-medium text-text-primary">{value}</dd></div>)}</dl>
        </section>

        <section className="rounded-xl border border-border bg-background p-4">
          <h3 className="text-sm font-bold text-text-primary">Detalle comprensible</h3><p className="mt-1 text-xs text-text-secondary">{detailsSummary(details)}</p>
          {detailRows.length > 0 ? <dl className="mt-4 divide-y divide-border-subtle rounded-lg border border-border-subtle">{detailRows.map((row) => <div key={row.label} className="grid grid-cols-[140px_1fr] gap-3 px-3 py-2.5 text-sm"><dt className="text-text-muted">{row.label}</dt><dd className="font-medium capitalize text-text-primary">{row.value}</dd></div>)}</dl> : <p className="mt-3 rounded-lg bg-surface-elevated/40 px-3 py-3 text-xs text-text-secondary">No se registraron datos descriptivos adicionales. Los identificadores técnicos están disponibles debajo.</p>}
        </section>

        {structuredChanges.length > 0 && <section><h3 className="mb-3 text-sm font-bold text-text-primary">Cambios realizados</h3><div className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border bg-background">{structuredChanges.map((change, index) => <div key={`${change.field || 'change'}-${index}`} className="p-3"><p className="mb-2 text-xs font-bold text-text-primary">{change.label || change.field}</p><div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-xs"><span className="rounded bg-danger/5 p-2 text-text-secondary">{String(change.before ?? 'Sin valor')}</span><span className="text-text-muted">→</span><span className="rounded bg-success/5 p-2 font-medium text-text-primary">{String(change.after ?? 'Sin valor')}</span></div></div>)}</div></section>}

        <section className="overflow-hidden rounded-xl border border-border bg-background">
          <button type="button" className="flex w-full items-center justify-between p-4 text-sm font-bold text-text-primary hover:bg-surface-overlay" onClick={() => setShowTechnical((value) => !value)}><span>Información técnica</span>{showTechnical ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</button>
          {showTechnical && <div className="grid gap-4 border-t border-border-subtle p-4 sm:grid-cols-2"><div className="sm:col-span-2"><p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">Código de acción</p><code className="text-xs text-text-secondary">{log.action || '—'}</code></div><div className="sm:col-span-2"><p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">ID del registro</p><div className="flex items-center justify-between rounded-lg border border-border-subtle bg-surface px-3 py-2"><code className="mr-3 truncate text-xs text-text-secondary">{log.entity_id || log.id || '—'}</code><button onClick={() => handleCopy(log.entity_id || log.id, 'id')} className="p-1 text-text-muted hover:text-brand-primary" aria-label="Copiar ID">{copiedId ? <Check size={14} className="text-success" /> : <Copy size={14} />}</button></div></div><div><p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">Duración</p><p className="text-xs text-text-secondary">{details.duration_ms != null ? `${details.duration_ms} ms` : 'No registrada'}</p></div><div><p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">Código HTTP</p><p className="text-xs text-text-secondary">{details.status_code || 'No registrado'}</p></div><div><p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">Dirección IP</p><code className="text-xs text-text-secondary">{log.ip || '—'}</code></div><div><p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">Dispositivo</p><p className="line-clamp-2 text-xs text-text-secondary" title={log.user_agent}>{log.user_agent || '—'}</p></div></div>}
        </section>

        <section className="overflow-hidden rounded-xl border border-border bg-background">
          <button type="button" className="flex w-full items-center justify-between p-4 text-sm font-bold text-text-primary hover:bg-surface-overlay" onClick={() => setShowPayload((value) => !value)}><span>Payload original (JSON)</span>{showPayload ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</button>
          {showPayload && <div className="relative border-t border-border-subtle"><button onClick={() => handleCopy(JSON.stringify(details, null, 2), 'json')} className="absolute right-2 top-2 flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-text-primary">{copiedJson ? <Check size={14} className="text-success" /> : <Copy size={14} />}{copiedJson ? 'Copiado' : 'Copiar'}</button><pre className="custom-scrollbar max-h-[300px] overflow-y-auto whitespace-pre-wrap break-words bg-[#0F1115] p-4 pt-12 font-mono text-[11px] text-[#A7AFAC]">{JSON.stringify(details, null, 2)}</pre></div>}
        </section>
      </div>
    </div>
  </div>;
}
