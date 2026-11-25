import { ChevronRight } from 'lucide-react';
export function Row({ icon: Icon, title, description, onClick, action }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-center gap-4 px-5 py-5 text-left hover:bg-surface-hover/55 md:px-6"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-elevated text-text-secondary group-hover:text-brand-primary">
        <Icon size={21} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-text-primary">{title}</span>
        <span className="mt-1 block text-sm leading-5 text-text-secondary">{description}</span>
      </span>
      {action || <ChevronRight className="text-text-muted" size={20} />}
    </button>
  );
}
