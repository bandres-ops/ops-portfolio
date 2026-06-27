import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Edit3, Lock, Trash2, GripVertical } from 'lucide-react';
import { getFieldKindLabel, DISPLAY_FIELD_TYPES } from '../../utils/registrationFormSchema';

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
    <div ref={setNodeRef} style={style} className={`builder-field-card ${isDragging ? 'is-dragging' : ''}`}>
      <div className="builder-field-card-drag-handle" {...attributes} {...listeners}>
        <GripVertical size={16} />
      </div>
      <div className="builder-field-card-content">
        <div className="builder-field-card-head">
          <div>
            <strong>{field.label}</strong>
            {!isDisplay && <span>{field.key} &middot; {getFieldKindLabel(field.type)}</span>}
            {isDisplay && <span>{getFieldKindLabel(field.type)}</span>}
          </div>
          <div className="builder-field-card-badges">
            {field.system && <span className="builder-lock"><Lock size={12} /> Sistema</span>}
            {!isDisplay && <span className="builder-pill">{field.required ? 'Requerido' : 'Opcional'}</span>}
          </div>
        </div>

        <div className="builder-field-card-actions">
          <button type="button" className="builder-mini-btn" onClick={() => onEdit(field, index)}>
            <Edit3 size={14} /> Editar
          </button>
          {!field.system && (
            <button
              type="button"
              className="builder-mini-btn builder-mini-btn-danger"
              onClick={() => onDelete(index)}
            >
              <Trash2 size={14} /> Eliminar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
