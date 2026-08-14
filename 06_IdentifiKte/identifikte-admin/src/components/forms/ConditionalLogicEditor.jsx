import { useState, useEffect } from 'react';

export default function ConditionalLogicEditor({ logic, formFields, onChange }) {
  const [showIf, setShowIf] = useState(logic?.showIf || { field: '', equals: '' });

  const handleFieldChange = (e) => {
    const newShowIf = { ...showIf, field: e.target.value };
    setShowIf(newShowIf);
    updateLogic(newShowIf);
  };

  const handleEqualsChange = (e) => {
    const newShowIf = { ...showIf, equals: e.target.value };
    setShowIf(newShowIf);
    updateLogic(newShowIf);
  };

  const updateLogic = (newShowIf) => {
    if (!newShowIf.field) {
      onChange(null);
    } else {
      onChange({ showIf: newShowIf });
    }
  };

  // Filter formFields to only those that can be used for logic (e.g. select, radio, text)
  const logicFields = formFields.filter(
    (f) => ['select', 'radio', 'text', 'checkbox'].includes(f.type)
  );

  return (
    <div className="builder-logic-editor mt-4 p-4 bg-background rounded-md border border-border overflow-hidden">
      <h4 className="m-0 mb-2 text-sm font-medium text-text-primary">Lógica Condicional</h4>
      <p className="m-0 mb-4 text-xs text-text-secondary">
        Mostrar este campo solo si se cumple la siguiente condición:
      </p>
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center w-full">
        <span className="text-sm text-text-primary whitespace-nowrap">Si</span>
        <select
          className="flex-1 min-w-0 px-3 py-2 text-sm bg-surface border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary text-text-primary"
          value={showIf.field}
          onChange={handleFieldChange}
        >
          <option value="">(Mostrar siempre)</option>
          {logicFields.map((f) => (
            <option key={f.key} value={f.key}>
              {f.label} ({f.key})
            </option>
          ))}
        </select>
        <span className="text-sm text-text-primary whitespace-nowrap">es igual a</span>
        <input
          className="flex-1 min-w-0 px-3 py-2 text-sm bg-surface border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary text-text-primary disabled:opacity-50"
          type="text"
          value={showIf.equals}
          onChange={handleEqualsChange}
          placeholder="Valor exacto"
          disabled={!showIf.field}
        />
      </div>
    </div>
  );
}
