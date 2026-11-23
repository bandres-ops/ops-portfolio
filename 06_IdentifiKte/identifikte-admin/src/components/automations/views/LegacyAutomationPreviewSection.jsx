import { ChevronDown } from 'lucide-react';
import { ChevronRight } from 'lucide-react';
export default function LegacyAutomationPreviewSection({ setPreviewOpen, previewOpen, preview }) {
  return (
    <section className="rounded-2xl border border-border bg-background p-4">
      <button
        type="button"
        className="flex w-full items-center justify-between text-left"
        onClick={() => setPreviewOpen(!previewOpen)}
      >
        <span className="text-sm font-semibold text-text-primary">Vista previa</span>
        {previewOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
      </button>
      {previewOpen && (
        <p className="mt-3 text-sm leading-6 text-text-secondary">
          Cuando ocurra <strong className="text-text-primary">{preview}</strong>.
        </p>
      )}
    </section>
  );
}
