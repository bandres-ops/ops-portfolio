import { Plus, Trash2 } from 'lucide-react';
import './SectionNavigationEditor.css';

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

  const getSectionLabel = (id) => {
    const sec = sections.find((s) => s.id === id);
    return sec ? sec.title : id;
  };

  return (
    <div className="section-nav-editor">
      <div className="section-nav-header">
        <span className="section-nav-title">Lógica de navegación</span>
        <span className="section-nav-subtitle">
          Al final de esta sección, ¿a dónde ir?
        </span>
      </div>

      {nav.rules.length > 0 && (
        <div className="section-nav-rules">
          {nav.rules.map((rule, index) => (
            <div key={index} className="section-nav-rule">
              <span className="section-nav-rule-label">Si</span>
              <select
                className="section-nav-select"
                value={rule.if?.field || ''}
                onChange={(e) => updateRule(index, { if: { ...rule.if, field: e.target.value } })}
              >
                <option value="">(campo)</option>
                {inputFields.map((f) => (
                  <option key={f.key} value={f.key}>{f.label}</option>
                ))}
              </select>
              <span className="section-nav-rule-label">= </span>
              <input
                className="section-nav-input"
                type="text"
                placeholder="valor"
                value={rule.if?.equals || ''}
                onChange={(e) => updateRule(index, { if: { ...rule.if, equals: e.target.value } })}
              />
              <span className="section-nav-rule-label">→ ir a</span>
              <select
                className="section-nav-select"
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
                className="section-nav-remove"
                onClick={() => removeRule(index)}
                title="Eliminar regla"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="section-nav-default">
        <span className="section-nav-rule-label">Por defecto (sino cumple ninguna regla):</span>
        <select
          className="section-nav-select"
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

      <button type="button" className="section-nav-add-rule" onClick={addRule}>
        <Plus size={14} />
        Añadir regla condicional
      </button>
    </div>
  );
}
