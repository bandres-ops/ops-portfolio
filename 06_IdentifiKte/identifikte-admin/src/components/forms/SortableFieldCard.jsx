import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ChevronDown, GripVertical, Hash, Lock, Mail, MapPin, Phone, Trash2, Type, UserRound } from 'lucide-react';
import { getFieldKindLabel, DISPLAY_FIELD_TYPES } from '../../utils/registrationFormSchema';
import DOMPurify from 'dompurify';

export default function SortableFieldCard({ field, index, onEdit, onDelete, canDelete = true }) {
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
  const typeIcon = {
    email: Mail,
    phone: Phone,
    number: Hash,
    textarea: Type,
    address: MapPin,
    text: UserRound,
  }[field.type] || Type;
  const FieldIcon = typeIcon;

  return (
    <div ref={setNodeRef} style={style} className={`flex w-full items-center overflow-hidden rounded-lg border bg-surface transition-all duration-base ${isDragging ? 'scale-[1.01] border-brand-primary shadow-lg' : 'border-border hover:border-border-strong hover:bg-surface-hover'}`}>
      <button type="button" className="flex min-w-0 flex-1 items-center text-left" onClick={() => onEdit(field, index)} aria-label={`Editar campo ${field.label}`}>
      <span
        className="flex h-12 w-10 shrink-0 items-center justify-center border-r border-border bg-background text-text-muted cursor-grab active:cursor-grabbing hover:bg-surface-overlay hover:text-text-secondary transition-colors"
        {...attributes} 
        {...listeners}
        onClick={(event) => event.stopPropagation()}
      >
        <GripVertical size={16} />
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5">
        <FieldIcon size={18} className="shrink-0 text-text-secondary" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          {isDisplay ? (
            <span className="block truncate text-sm font-semibold text-text-primary" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize((field.richText?.text || field.label || '').replace(/&nbsp;|\u00A0/g, ' ')) }} />
          ) : <strong className="block truncate text-sm font-semibold text-text-primary">{field.label}</strong>}
          <span className="mt-0.5 block text-xs text-text-secondary">{getFieldKindLabel(field.type)}</span>
        </span>
        {field.system && <span className="hidden items-center gap-1 rounded-md bg-surface-hover px-2 py-1 text-[11px] font-medium text-text-secondary sm:inline-flex"><Lock size={11} /> Sistema</span>}
        {!isDisplay && field.required && <span className="hidden rounded-md bg-brand-primary/10 px-2 py-1 text-[11px] font-medium text-brand-primary sm:inline-flex">Requerido</span>}
        <ChevronDown size={18} className="shrink-0 text-text-muted" aria-hidden="true" />
      </span>
      </button>
      <button type="button" onClick={() => onDelete(index)} aria-label={`Eliminar campo ${field.label}`} title={canDelete ? 'Eliminar campo' : 'No se puede eliminar este campo; seleccioná la acción para ver el motivo'} className="mr-2 grid h-10 w-10 shrink-0 place-items-center rounded-lg text-text-muted hover:bg-semantic-error/10 hover:text-semantic-error focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-primary"><Trash2 size={17} aria-hidden="true" /></button>
    </div>
  );
}
