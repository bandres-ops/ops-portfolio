import { compactClass } from '../editors/automationFields.jsx';
import { Trash2 } from 'lucide-react';
export function Predicate({ node, fields, onChange, onRemove }) {
  const field = fields.find((item) => item.id === node.field) || fields[0];
  const operators = field?.allowedOperators || ['EQ', 'NEQ'];
  const values = Array.isArray(node.value) ? node.value.join(', ') : node.value ?? '';
  return (
    <div className="grid gap-2 rounded-lg bg-background p-3 sm:grid-cols-[minmax(0,1.25fr)_minmax(100px,.7fr)_minmax(0,1fr)_auto] sm:items-center">
      <select
        aria-label="Campo de condición"
        value={node.field}
        onChange={(e) =>
          onChange({
            ...node,
            field: e.target.value,
            operator: 'EQ',
            value: '',
          })
        }
        className={compactClass}
      >
        {fields.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Operador de condición"
        value={node.operator}
        onChange={(e) => onChange({ ...node, operator: e.target.value })}
        className={compactClass}
      >
        {operators.map((operator) => (
          <option key={operator} value={operator}>
            {{
              EQ: 'es',
              NEQ: 'no es',
              IN: 'está en',
              NOT_IN: 'no está en',
              GT: 'mayor que',
              GTE: 'mayor o igual a',
              LT: 'menor que',
              LTE: 'menor o igual a',
            }[operator] || operator}
          </option>
        ))}
      </select>
      {field?.dataType === 'ENUM' ? (
        <select
          aria-label="Valor de condición"
          value={node.value || ''}
          onChange={(e) => onChange({ ...node, value: e.target.value })}
          className={compactClass}
        >
          <option value="">Seleccionar...</option>
          {(field.values || []).map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      ) : (
        <input
          aria-label="Valor de condición"
          value={values}
          onChange={(e) =>
            onChange({
              ...node,
              value: ['IN', 'NOT_IN'].includes(node.operator)
                ? e.target.value
                    .split(',')
                    .map((item) => item.trim())
                    .filter(Boolean)
                : field?.dataType === 'NUMBER'
                ? Number(e.target.value)
                : e.target.value,
            })
          }
          placeholder={field?.dataType === 'ENTITY' ? 'ID seleccionado' : 'Valor'}
          className={compactClass}
        />
      )}
      <button
        type="button"
        aria-label="Quitar condición"
        onClick={onRemove}
        className="justify-self-end rounded p-2 text-danger hover:bg-danger/10"
      >
        <Trash2 size={15} />
      </button>
    </div>
  );
}
