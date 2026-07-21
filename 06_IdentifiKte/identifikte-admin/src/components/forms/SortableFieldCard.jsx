import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Edit3, Lock, Trash2, GripVertical } from 'lucide-react';
import { getFieldKindLabel, DISPLAY_FIELD_TYPES } from '../../utils/registrationFormSchema';
import DOMPurify from 'dompurify';

export default function SortableFieldCard({ field, index, onEdit, onDelete }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: field.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 1 : 0,
    opacity: isDragging ? 0.5 : 1,
    position: 'relative',
  };

  const isDisplay = DISPLAY_FIELD_TYPES.includes(field.type);

  return (
    <div 
      ref={setNodeRef} 
      style={style} 
      className={`flex bg-surface-white border rounded-xl overflow-hidden shadow-sm transition-all duration-base ${isDragging ? 'shadow-lg border-brand-primary scale-[1.01]' : 'border-border-default hover:border-border-dark'}`}
    >
      <div 
        className="flex items-center justify-center w-10 bg-surface-base text-text-tertiary cursor-grab active:cursor-grabbing border-r border-border-default hover:bg-surface-overlay hover:text-text-secondary transition-colors" 
        {...attributes} 
        {...listeners}
      >
        <GripVertical size={16} />
      </div>
      <div className="flex-1 p-4">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            {isDisplay ? (
              <div className="ql-render prose prose-sm max-w-none text-text-primary" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize((field.richText?.text || field.label || '').replace(/&nbsp;|\u00A0/g, ' ')) }} />
            ) : (
              <strong className="block mb-1 text-base font-bold text-text-primary">{field.label}</strong>
            )}
            {!isDisplay && <span className="text-xs text-text-secondary">{field.key} &middot; {getFieldKindLabel(field.type)}</span>}
            {isDisplay && <span className="text-xs text-text-secondary">{getFieldKindLabel(field.type)}</span>}
          </div>
          <div className="flex flex-col items-end gap-1.5">
            {field.system && <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-brand-primary/10 text-brand-primary"><Lock size={10} /> Sistema</span>}
            {!isDisplay && <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-surface-overlay text-text-secondary border border-border-default">{field.required ? 'Requerido' : 'Opcional'}</span>}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button 
            type="button" 
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border-default bg-surface-white text-text-secondary text-xs font-bold hover:bg-surface-overlay hover:text-text-primary transition-colors" 
            onClick={() => onEdit(field, index)}
          >
            <Edit3 size={14} /> Editar
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border-default bg-surface-white text-semantic-error text-xs font-bold hover:bg-semantic-error/10 hover:border-semantic-error/30 transition-colors"
            onClick={() => {
              if (field.system) {
                if (!window.confirm(`⚠️ ADVERTENCIA: Estás a punto de eliminar el campo de sistema "${field.label}".\n\nSi borras campos esenciales (como el Nombre o Email), el registro de participantes o las notificaciones automáticas podrían dejar de funcionar correctamente.\n\n¿Estás completamente seguro de continuar?`)) {
                  return;
                }
              }
              onDelete(index);
            }}
          >
            <Trash2 size={14} /> Eliminar
          </button>
        </div>
      </div>
    </div>
  );
}
