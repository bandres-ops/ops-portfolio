import { useEffect, useState } from 'react';
import { X, Copy, Check, ChevronDown, ChevronUp, Clock } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { getActionLabel, getEntityLabel, getBadgeVariant } from './auditConstants';
import { useToast } from '../../context/ToastContext';

const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('es-AR', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date);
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

  if (!log) return null;

  const handleCopy = (text, type) => {
    navigator.clipboard.writeText(text);
    if (type === 'id') {
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } else {
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
      toast.success('JSON copiado al portapapeles');
    }
  };

  const changedFields = log.details?.changed_fields || [];
  const hasChanges = Array.isArray(changedFields) && changedFields.some((change) => change && typeof change === 'object' && ('before' in change || 'after' in change));
  const details = log.details && typeof log.details === 'object' ? log.details : {};
  const action = String(log.action || '').toLowerCase();
  const isFinancialDecision = ['refund', 'cancel', 'reject', 'chargeback'].some((term) => action.includes(term));
  const amount = details.amount ?? details.refund_amount ?? details.ticket_price ?? null;
  const reason = details.reason || details.motive || details.refund_reason || details.manual_reason || null;
  const failed = details.success === false || details.error || /failed|error|reject/i.test(String(details.result || details.outcome || ''));
  const requiresReview = /(password|plan|support|emergency|delete|suspend|revoke|archive|toggle|reset|refund|chargeback)/i.test(action);

  return (
    <div className="fixed inset-0 z-[9999] flex justify-end bg-black/60 backdrop-blur-sm transition-opacity duration-300" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div 
        className="w-full max-w-[520px] bg-surface border-l border-border h-full shadow-2xl flex flex-col slide-in-from-right-full"
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border bg-surface-elevated/30">
          <div className="flex items-center gap-3">
            <div className={`w-2 h-10 rounded-full ${log.status === 'error' ? 'bg-danger' : log.status === 'warning' ? 'bg-warning' : 'bg-success'}`} />
            <div>
              <h2 id="detail-title" className="text-lg font-bold text-text-primary flex items-center gap-2">
                {getActionLabel(log.action)}
                <Badge variant={getBadgeVariant(log.action)} className="ml-2 scale-90 origin-left">
                  {failed ? 'Fallido' : requiresReview ? 'Requiere revisión' : 'Registrado'}
                </Badge>
              </h2>
              <div className="flex items-center gap-1.5 text-xs text-text-secondary mt-1">
                <Clock size={12} />
                {formatDateTime(log.timestamp)}
              </div>
            </div>
          </div>
          <button onClick={onClose} className="grid h-11 w-11 place-items-center rounded-lg text-text-secondary transition-colors hover:bg-surface-overlay hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary" aria-label="Cerrar detalle">
            <X size={20} />
          </button>
        </div>
        
        <div className="p-6 flex-1 overflow-y-auto space-y-6 custom-scrollbar">
          
          {/* Main Summary */}
          <div className="bg-background rounded-xl border border-border p-5 space-y-4 shadow-sm">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-text-muted uppercase tracking-wider mb-1">Usuario</label>
                <div className="text-sm font-medium text-text-primary">{log.user_name || log.user_email || 'Sistema'}</div>
                {log.role && <div className="text-[11px] text-text-secondary mt-0.5 uppercase">{log.role}</div>}
              </div>
              <div>
                <label className="block text-[11px] font-bold text-text-muted uppercase tracking-wider mb-1">Entidad Afectada</label>
                <div className="text-sm font-medium text-text-primary">{getEntityLabel(log.entity)}</div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-text-muted">Organización</label>
                <div className="text-sm font-medium text-text-primary">{log.organization_name || 'Plataforma'}</div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-text-muted">Evento</label>
                <div className="text-sm font-medium text-text-primary">{log.event_name || 'Sin evento vinculado'}</div>
              </div>
            </div>
          </div>

          {isFinancialDecision && (amount !== null || reason) && (
            <div className="rounded-xl border border-border bg-background p-5">
              <h3 className="text-sm font-bold text-text-primary">Detalle de la decisión</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {amount !== null && <div><p className="text-xs text-text-secondary">Importe</p><p className="mt-1 text-base font-semibold text-text-primary">${Number(amount).toLocaleString('es-AR')}</p></div>}
                {reason && <div><p className="text-xs text-text-secondary">Motivo</p><p className="mt-1 text-sm text-text-primary">{reason}</p></div>}
              </div>
            </div>
          )}

          {hasChanges && (
          <div>
            <h3 className="text-sm font-bold text-text-primary mb-3 flex items-center gap-2">
              Cambios Realizados
            </h3>
            
            {typeof changedFields[0] === 'object' ? (
              <div className="bg-background border border-border rounded-xl overflow-hidden divide-y divide-border-subtle">
                {changedFields.map((change, idx) => (
                  <div key={idx} className="p-3">
                    <div className="text-xs font-bold text-text-primary mb-2 bg-surface-elevated px-2 py-1 inline-block rounded">
                      {change.label || change.field}
                    </div>
                    <div className="grid grid-cols-[1fr_auto_1fr] gap-3 items-center text-sm">
                      <div className="bg-danger/5 border border-danger/10 text-text-secondary p-2 rounded truncate break-all">
                        {change.before !== undefined ? String(change.before) : 'Sin valor'}
                      </div>
                      <div className="text-text-muted">→</div>
                      <div className="bg-success/5 border border-success/10 text-text-primary font-medium p-2 rounded truncate break-all">
                        {change.after !== undefined ? String(change.after) : 'Sin valor'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
          )}

          {/* Technical Info Accordion */}
          <div className="border border-border rounded-xl overflow-hidden bg-background">
            <button 
              className="w-full p-4 flex items-center justify-between bg-surface-elevated/30 hover:bg-surface-overlay transition-colors text-sm font-bold text-text-primary"
              onClick={() => setShowTechnical(!showTechnical)}
            >
              <span>Información Técnica</span>
              {showTechnical ? <ChevronUp size={16} className="text-text-muted" /> : <ChevronDown size={16} className="text-text-muted" />}
            </button>
            {showTechnical && (
              <div className="p-4 pt-2 grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-border-subtle">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-text-muted uppercase tracking-wider mb-1">ID del registro</label>
                  <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-surface px-3 py-2">
                    <code className="mr-3 truncate text-xs text-text-secondary font-mono">{log.entity_id || log.id || '—'}</code>
                    <button onClick={() => handleCopy(log.entity_id || log.id, 'id')} className="shrink-0 p-1 text-text-muted hover:text-brand-primary" title="Copiar ID" aria-label="Copiar ID del registro">
                      {copiedId ? <Check size={14} className="text-success" /> : <Copy size={14} />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-text-muted uppercase tracking-wider mb-1">Dirección IP</label>
                  <code className="text-xs text-text-secondary font-mono">{log.ip || '—'}</code>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-text-muted uppercase tracking-wider mb-1">Navegador / Dispositivo</label>
                  <p className="text-xs text-text-secondary line-clamp-2" title={log.user_agent}>{log.user_agent || '—'}</p>
                </div>
              </div>
            )}
          </div>

          {/* Payload Accordion */}
          <div className="border border-border rounded-xl overflow-hidden bg-background">
            <button 
              className="w-full p-4 flex items-center justify-between bg-surface-elevated/30 hover:bg-surface-overlay transition-colors text-sm font-bold text-text-primary"
              onClick={() => setShowPayload(!showPayload)}
            >
              <span>Payload Original (JSON)</span>
              {showPayload ? <ChevronUp size={16} className="text-text-muted" /> : <ChevronDown size={16} className="text-text-muted" />}
            </button>
            {showPayload && (
              <div className="relative border-t border-border-subtle">
                <div className="absolute top-2 right-2">
                  <button 
                    onClick={() => handleCopy(JSON.stringify(log.details || {}, null, 2), 'json')}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 bg-surface border border-border rounded-lg text-xs font-medium text-text-primary hover:bg-surface-elevated transition-colors"
                  >
                    {copiedJson ? <Check size={14} className="text-success" /> : <Copy size={14} />}
                    {copiedJson ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
                <pre className="p-4 max-h-[300px] overflow-y-auto bg-[#0F1115] text-[#A7AFAC] text-[11px] font-mono whitespace-pre-wrap break-words custom-scrollbar">
                  {JSON.stringify(log.details || {}, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
