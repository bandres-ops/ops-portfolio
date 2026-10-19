import { useEffect, useRef } from 'react';
import { Button } from '../ui/Button';

export default function ConfirmFieldDeletionDialog({ field, onCancel, onConfirm }) {
  const cancelRef = useRef(null);

  useEffect(() => {
    cancelRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  const isSystemField = Boolean(field.system);
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
      <section role="alertdialog" aria-modal="true" aria-labelledby="delete-field-title" aria-describedby="delete-field-description" className="w-full max-w-md rounded-2xl border border-border bg-surface-elevated p-6 shadow-2xl">
        <h2 id="delete-field-title" className="text-lg font-bold text-text-primary">{isSystemField ? '¿Quitar este campo del formulario?' : '¿Eliminar este campo?'}</h2>
        <p id="delete-field-description" className="mt-3 text-sm leading-6 text-text-secondary">{isSystemField
          ? 'Este campo pertenece al sistema de IdentifiKte. Si lo quitás, ya no se solicitará en las nuevas inscripciones. Los datos de las inscripciones anteriores se conservarán.'
          : 'El campo dejará de aparecer en el formulario para nuevas inscripciones. Las respuestas de participantes existentes se conservarán.'}</p>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button ref={cancelRef} type="button" variant="secondary" onClick={onCancel}>Cancelar</Button>
          <Button type="button" variant="danger" onClick={onConfirm}>{isSystemField ? 'Quitar campo' : 'Eliminar campo'}</Button>
        </div>
      </section>
    </div>
  );
}
