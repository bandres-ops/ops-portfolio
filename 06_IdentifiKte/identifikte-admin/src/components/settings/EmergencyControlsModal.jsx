import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, AlertTriangle, X } from 'lucide-react';
import { Button } from '../ui/Button';

const groups = [
  {
    title: 'Inscripciones y ventas',
    description: 'Evita nuevas altas y compras.',
    items: [
      ['pauseRegistrations', 'Pausar nuevas inscripciones', 'Los formularios de inscripción dejarán de estar disponibles.'],
      ['pauseSales', 'Pausar nuevas ventas', 'No se podrán realizar nuevas compras de entradas.'],
    ],
  },
  {
    title: 'Acceso y operación',
    description: 'Controla el ingreso y las operaciones del equipo.',
    items: [
      ['pauseCheckouts', 'Pausar nuevos check-ins', 'No se podrán registrar nuevos ingresos al evento.'],
      ['pauseManualOperations', 'Pausar operaciones manuales', 'Se deshabilitarán altas, ediciones y otras operaciones manuales.'],
    ],
  },
];

function PauseSwitch({ id, checked, onChange, disabled, label, description }) {
  return <label htmlFor={id} className="flex min-h-[59px] cursor-pointer items-center gap-4 border-t border-border-subtle py-2.5 first:border-t-0">
    <input id={id} type="checkbox" role="switch" checked={checked} onChange={onChange} disabled={disabled} className="peer sr-only" />
    <span aria-hidden="true" className={`relative h-6 w-11 shrink-0 rounded-full ring-1 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-brand-primary peer-disabled:opacity-50 ${checked ? 'bg-semantic-warning ring-semantic-warning' : 'bg-input-background ring-border-strong'}`}>
      <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-text-primary shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
    </span>
    <span className="min-w-0"><span className="block text-sm font-medium text-text-primary">{label}</span><span className="mt-0.5 block text-xs leading-5 text-text-secondary">{description}</span></span>
  </label>;
}

export default function EmergencyControlsModal({ open, onClose, onSubmit, flags, setFlags, reason, setReason, acknowledged, setAcknowledged, loading, error, active, history }) {
  const modalRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    modalRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); onCloseRef.current(); }
      if (event.key !== 'Tab' || !modalRef.current) return;
      const focusable = [...modalRef.current.querySelectorAll('button:not([disabled]), input:not([disabled]), textarea:not([disabled])')];
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === modalRef.current)) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  const canSubmit = reason.trim().length >= 5 && Object.values(flags).some(Boolean) && acknowledged;

  return createPortal(<div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5">
    <div className="absolute inset-0 bg-black/75 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
    <div ref={modalRef} role="dialog" aria-modal="true" aria-labelledby="emergency-dialog-title" aria-describedby="emergency-dialog-description" tabIndex={-1} className="relative flex max-h-[calc(100dvh-24px)] w-full max-w-[704px] flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-2xl outline-none sm:max-h-[calc(100dvh-40px)]">
      <div className="flex shrink-0 items-start gap-4 px-6 pb-5 pt-7">
        <AlertTriangle size={44} className="mt-0.5 shrink-0 text-semantic-warning" aria-hidden="true" />
        <div className="min-w-0 flex-1"><h2 id="emergency-dialog-title" className="text-2xl font-bold text-text-primary">Acciones de emergencia</h2><p id="emergency-dialog-description" className="mt-1 text-sm text-text-secondary">Pausá temporalmente funciones del evento.</p></div>
        <button type="button" onClick={onClose} aria-label="Cerrar controles de emergencia" className="-mr-2 -mt-2 rounded-lg p-2 text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary focus-visible:outline-2 focus-visible:outline-brand-primary"><X size={24} /></button>
      </div>
      <div className="min-h-0 overflow-y-auto px-6 pb-6">
        <div className="flex gap-4 rounded-lg border border-semantic-warning/70 bg-semantic-warning/10 p-4 text-semantic-warning"><AlertCircle size={22} className="shrink-0" aria-hidden="true" /><div><p className="text-sm font-bold">Estas acciones afectan la operación en curso.</p><p className="mt-0.5 text-xs">Podés reanudarlas después.</p></div></div>
        {history && <div className="mt-4">{history}</div>}
        {!active && <form id="emergency-pause-form" onSubmit={onSubmit} className="mt-4 space-y-4">
          {groups.map((group) => <fieldset key={group.title} disabled={loading} className="rounded-lg border border-border p-4"><legend className="sr-only">{group.title}</legend><div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><h3 className="text-sm font-semibold text-text-primary">{group.title}</h3><p className="text-xs text-text-secondary">{group.description}</p></div>{group.items.map(([key, label, description]) => <PauseSwitch key={key} id={`emergency-${key}`} checked={flags[key]} disabled={loading} onChange={(event) => setFlags((current) => ({ ...current, [key]: event.target.checked }))} label={label} description={description} />)}</fieldset>)}
          <div><label htmlFor="emergency-pause-reason" className="mb-1.5 block text-sm font-medium text-text-primary">Motivo de la pausa <span className="text-semantic-warning">*</span></label><textarea id="emergency-pause-reason" required minLength={5} maxLength={200} rows={2} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Ej. Condiciones climáticas, incidente de seguridad, indicación de la organización..." className="w-full resize-y rounded-lg border border-border bg-input-background px-3 py-2.5 text-sm text-text-primary outline-none placeholder:text-text-muted focus:border-semantic-warning" /><p className="mt-0.5 text-right text-xs text-text-muted">{reason.length}/200</p></div>
          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-text-primary"><input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} className="h-5 w-5 accent-amber-500" />Entiendo que estas funciones dejarán de estar disponibles. <span className="text-semantic-warning">*</span></label>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        </form>}
        {active && error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
      </div>
      <div className="flex shrink-0 justify-end gap-3 border-t border-border-subtle px-6 py-4"><Button type="button" variant="secondary" onClick={onClose} disabled={loading}>Cancelar</Button>{!active && <Button type="submit" form="emergency-pause-form" isLoading={loading} disabled={!canSubmit} className="border-semantic-warning/40 bg-semantic-warning text-black hover:brightness-110" leftIcon={<AlertTriangle size={16} />}>Activar pausa</Button>}</div>
    </div>
  </div>, document.body);
}
