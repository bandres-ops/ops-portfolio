import React, { useMemo, memo } from 'react';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { ShieldAlert, CheckCircle, ExternalLink, User, Calendar, CreditCard, AlertCircle } from 'lucide-react';
import { MediaPreview } from '../ui/MediaPreview';

const PAY_STATUS = {
  paid:    { label: 'Pagado',   variant: 'success' },
  pending: { label: 'Pendiente', variant: 'warning' },
  failed:  { label: 'Fallido',   variant: 'error' },
  refunded:{ label: 'Reembolso', variant: 'error' },
};

const PaymentConfirmationModal = memo(function PaymentConfirmationModal({ isOpen, onClose, onConfirm, registration, eventName, currentUser, loading, eventPrice }) {
  const receiptUrl = useMemo(() => {
    if (!registration) return null;
    const additionalData = registration.additional_data || {};
    
    for (const [key, value] of Object.entries(additionalData)) {
      if (typeof value === 'string' && (value.startsWith('http://') || value.startsWith('https://') || value.startsWith('/uploads'))) {
        return value;
      } else if (typeof value === 'object' && value !== null && value.url) {
        return value.url;
      }
    }
    return null;
  }, [registration]);

  if (!isOpen || !registration) return null;

  const currentStatus = PAY_STATUS[registration.payment_status] || PAY_STATUS.pending;

  return (
    <Dialog isOpen={isOpen} onClose={onClose} title="Confirmar Pago y Enviar QR" className="max-w-2xl">
      <div className="space-y-6">
        {/* Warning Alert */}
        <div className="bg-warning/10 border border-warning/20 rounded-xl p-4 flex gap-3">
          <ShieldAlert className="text-warning shrink-0 mt-0.5" size={20} />
          <div>
            <h4 className="text-sm font-bold text-text-primary mb-2">Atención: Acción Irreversible</h4>
            <ul className="space-y-1.5 text-sm text-text-secondary">
              <li className="flex items-center gap-2"><CheckCircle size={14} className="text-semantic-success" /> Cambia el estado a Pagado</li>
              <li className="flex items-center gap-2"><CheckCircle size={14} className="text-semantic-success" /> Genera el código QR de acceso</li>
              <li className="flex items-center gap-2"><CheckCircle size={14} className="text-semantic-success" /> Envía el correo electrónico al participante</li>
              <li className="flex items-center gap-2"><CheckCircle size={14} className="text-semantic-success" /> Queda registrada en auditoría bajo tu usuario</li>
            </ul>
          </div>
        </div>

        {/* Data Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-surface-elevated border border-border-default rounded-xl p-4 space-y-4">
            <div>
              <div className="flex items-center gap-1.5 text-text-tertiary mb-1">
                <User size={12} />
                <span className="text-[10px] font-bold uppercase tracking-wider">Participante</span>
              </div>
              <div className="text-text-primary text-sm font-bold">{registration.full_name}</div>
              <div className="text-text-secondary text-xs">{registration.email}</div>
            </div>
            
            <div>
              <div className="flex items-center gap-1.5 text-text-tertiary mb-1">
                <Calendar size={12} />
                <span className="text-[10px] font-bold uppercase tracking-wider">Evento</span>
              </div>
              <div className="text-text-primary text-sm font-medium">{eventName}</div>
            </div>
            
            <div className="flex gap-6">
              <div>
                <div className="flex items-center gap-1.5 text-text-tertiary mb-1">
                  <CreditCard size={12} />
                  <span className="text-[10px] font-bold uppercase tracking-wider">Monto a Verificar</span>
                </div>
                <div className="text-text-primary text-lg font-black">${Number(eventPrice || 0).toLocaleString('es-AR')}</div>
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-text-tertiary mb-1">
                  <ShieldAlert size={12} />
                  <span className="text-[10px] font-bold uppercase tracking-wider">Estado Actual</span>
                </div>
                <Badge variant={currentStatus.variant}>{currentStatus.label}</Badge>
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1.5 text-text-tertiary mb-1">
                <ShieldAlert size={12} />
                <span className="text-[10px] font-bold uppercase tracking-wider">Aprobado por</span>
              </div>
              <div className="text-text-primary text-sm font-medium">{currentUser?.full_name || currentUser?.email || 'Tú'}</div>
            </div>
          </div>

          {/* Receipt Preview */}
          <div className="bg-surface-elevated border border-border-default rounded-xl p-4 flex flex-col">
             <div className="flex items-center gap-1.5 text-text-tertiary mb-3">
                <ExternalLink size={12} />
                <span className="text-[10px] font-bold uppercase tracking-wider">Comprobante Adjunto</span>
              </div>
              <div className="flex-1 flex flex-col items-center justify-center bg-surface-base rounded-lg border border-border-subtle p-2 min-h-[160px]">
                {receiptUrl ? (
                  <MediaPreview url={receiptUrl} alt="Comprobante" className="max-h-[180px] w-auto mx-auto" />
                ) : (
                  <div className="text-center text-text-tertiary">
                    <AlertCircle size={24} className="mx-auto mb-2 opacity-50" />
                    <span className="text-xs">No se adjuntó comprobante</span>
                  </div>
                )}
              </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-3 pt-4 border-t border-border-default">
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button 
            variant="primary" 
            onClick={() => onConfirm(registration.id)} 
            isLoading={loading}
          >
            Confirmar Pago y Enviar QR
          </Button>
        </div>
      </div>
    </Dialog>
  );
});

export default PaymentConfirmationModal;
