import { AlertCircle } from 'lucide-react';
import { Dialog } from '../../components/ui/Dialog';
import { Button } from '../../components/ui/Button';

export default function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Confirmar',
  confirmVariant = 'danger',
  loading = false,
  onConfirm,
  onClose,
}) {
  return (
    <Dialog 
      isOpen={true} 
      onClose={() => !loading && onClose()} 
      title={title}
    >
      <p className="text-text-secondary text-sm mt-4">
        {message}
      </p>
      <div className="pt-6 flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose} disabled={loading}>
          Cancelar
        </Button>
        <Button
          variant={confirmVariant === 'danger' ? 'danger' : 'primary'}
          onClick={onConfirm}
          isLoading={loading}
        >
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
