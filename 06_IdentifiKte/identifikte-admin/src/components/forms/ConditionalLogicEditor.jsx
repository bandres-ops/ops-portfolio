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
    <div className="builder-logic-editor" style={{ marginTop: '1rem', padding: '1rem', background: '#f9fafb', borderRadius: '4px', border: '1px solid #e5e7eb' }}>
      <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.875rem', fontWeight: '500' }}>Lógica Condicional</h4>
      <p style={{ margin: '0 0 1rem 0', fontSize: '0.75rem', color: '#6b7280' }}>
        Mostrar este campo solo si se cumple la siguiente condición:
      </p>
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
        <span style={{ fontSize: '0.875rem' }}>Si</span>
        <select
          className="input-field"
          value={showIf.field}
          onChange={handleFieldChange}
          style={{ flex: 1 }}
        >
          <option value="">(Mostrar siempre)</option>
          {logicFields.map((f) => (
            <option key={f.key} value={f.key}>
              {f.label} ({f.key})
            </option>
          ))}
        </select>
        <span style={{ fontSize: '0.875rem' }}>es igual a</span>
        <input
          className="input-field"
          type="text"
          value={showIf.equals}
          onChange={handleEqualsChange}
          placeholder="Valor exacto"
          style={{ flex: 1 }}
          disabled={!showIf.field}
        />
      </div>
    </div>
  );
}
