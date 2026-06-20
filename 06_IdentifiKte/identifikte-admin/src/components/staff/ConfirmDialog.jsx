import { X } from 'lucide-react';

/**
 * Modal de confirmación genérico.
 * Props:
 *   - title: título del diálogo
 *   - message: mensaje de advertencia
 *   - confirmLabel: texto del botón de confirmación
 *   - confirmVariant: 'danger' | 'primary' (default: 'danger')
 *   - loading: deshabilita botones durante la operación
 *   - onConfirm(): callback al confirmar
 *   - onClose(): cierra el diálogo
 */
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
    <div
      className="modal-overlay"
      onMouseDown={(e) => e.target === e.currentTarget && !loading && onClose()}
    >
      <div
        className="modal-card card confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
      >
        <div className="modal-header">
          <div>
            <h2 id="confirm-title" className="modal-title">
              {title}
            </h2>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            disabled={loading}
            aria-label="Cerrar"
          >
            <X size={18} />
          </button>
        </div>

        <p className="confirm-message">{message}</p>

        <div className="modal-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={onClose}
            disabled={loading}
          >
            Cancelar
          </button>
          <button
            type="button"
            className={`btn-primary ${confirmVariant === 'danger' ? 'btn-danger' : ''}`}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? 'Procesando...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
