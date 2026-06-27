import { Plus, Trash2 } from 'lucide-react';

export default function SectionNavigationEditor({ navigation, sections, currentSectionId, allFields, onChange }) {
  const nav = navigation || { rules: [], default: 'submit' };
  const otherSections = sections.filter((s) => s.id !== currentSectionId);
  const inputFields = allFields.filter((f) => ['text', 'select', 'radio', 'checkbox'].includes(f.type));

  const updateDefault = (value) => onChange({ ...nav, default: value });

  const addRule = () => {
    const newRule = {
      if: { field: inputFields[0]?.key || '', equals: '' },
      goTo: otherSections[0]?.id || '',
    };
    onChange({ ...nav, rules: [...nav.rules, newRule] });
  };

  const updateRule = (index, patch) => {
    const next = nav.rules.map((r, i) => (i === index ? { ...r, ...patch } : r));
    onChange({ ...nav, rules: next });
  };

  const removeRule = (index) => {
    onChange({ ...nav, rules: nav.rules.filter((_, i) => i !== index) });
  };

  return (
    <div className="flex flex-col gap-4 p-4 mt-4 bg-surface-white border border-dashed border-border-default rounded-xl">
      <div className="flex flex-col gap-1 mb-2">
        <span className="text-sm font-bold text-text-primary">Lógica de navegación</span>
        <span className="text-xs text-text-secondary">
          Al final de esta sección, ¿a dónde ir?
        </span>
      </div>

      {nav.rules.length > 0 && (
        <div className="flex flex-col gap-2 pb-4 mb-2 border-b border-border-light">
          {nav.rules.map((rule, index) => (
            <div key={index} className="flex flex-wrap items-center gap-2 p-2 bg-surface-base border border-border-light rounded-lg">
              <span className="text-xs font-semibold text-text-primary">Si</span>
              <select
                className="h-8 px-2 bg-surface-white border border-border-default rounded-md text-xs text-text-primary focus:outline-none focus:border-brand-primary max-w-[150px] cursor-pointer"
                value={rule.if?.field || ''}
                onChange={(e) => updateRule(index, { if: { ...rule.if, field: e.target.value } })}
              >
                <option value="">(campo)</option>
                {inputFields.map((f) => (
                  <option key={f.key} value={f.key}>{f.label}</option>
                ))}
              </select>
              <span className="text-xs font-semibold text-text-primary">= </span>
              <input
                className="h-8 px-2 w-24 bg-surface-white border border-border-default rounded-md text-xs text-text-primary focus:outline-none focus:border-brand-primary"
                type="text"
                placeholder="valor"
                value={rule.if?.equals || ''}
                onChange={(e) => updateRule(index, { if: { ...rule.if, equals: e.target.value } })}
              />
              <span className="text-xs font-semibold text-text-primary">→ ir a</span>
              <select
                className="h-8 px-2 bg-surface-white border border-border-default rounded-md text-xs text-text-primary focus:outline-none focus:border-brand-primary max-w-[150px] cursor-pointer"
                value={rule.goTo || ''}
                onChange={(e) => updateRule(index, { goTo: e.target.value })}
              >
                <option value="">(sección)</option>
                {otherSections.map((s) => (
                  <option key={s.id} value={s.id}>{s.title}</option>
                ))}
                <option value="__submit__">Enviar formulario</option>
              </select>
              <button
                type="button"
                className="flex items-center justify-center w-8 h-8 ml-auto text-semantic-error rounded-md hover:bg-semantic-error/10 transition-colors"
                onClick={() => removeRule(index)}
                title="Eliminar regla"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs font-semibold text-text-primary">Por defecto (sino cumple ninguna regla):</span>
        <select
          className="h-8 px-2 bg-surface-white border border-border-default rounded-md text-xs text-text-primary focus:outline-none focus:border-brand-primary max-w-[200px] cursor-pointer"
          value={nav.default === 'submit' ? '__submit__' : nav.default}
          onChange={(e) => {
            const val = e.target.value;
            updateDefault(val === '__submit__' ? 'submit' : val);
          }}
        >
          {sections.findIndex((s) => s.id === currentSectionId) < sections.length - 1 && (
            <option value="next">→ Siguiente sección</option>
          )}
          {otherSections.map((s) => (
            <option key={s.id} value={s.id}>→ {s.title}</option>
          ))}
          <option value="__submit__">Enviar formulario</option>
        </select>
      </div>

      <button 
        type="button" 
        className="inline-flex items-center self-start gap-1.5 px-3 py-1.5 mt-2 text-xs font-bold text-brand-primary bg-surface-white border border-dashed border-border-dark rounded-lg hover:bg-brand-primary/5 hover:border-brand-primary transition-colors"
        onClick={addRule}
      >
        <Plus size={14} />
        Añadir regla condicional
      </button>
    </div>
  );
}
