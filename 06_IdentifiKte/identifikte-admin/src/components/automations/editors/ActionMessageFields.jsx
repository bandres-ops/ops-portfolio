import { Field } from './automationFields.jsx';
import { inputClass } from './automationFields.jsx';
export default function ActionMessageFields({ config, onConfigChange, messageField }) {
  return (
    <>
      <Field label="Título">
        <input
          value={config.title || ''}
          onChange={(e) => onConfigChange({ ...config, title: e.target.value })}
          className={inputClass}
          placeholder="Título para el equipo"
        />
      </Field>
      <Field label={messageField === 'description' ? 'Descripción' : 'Mensaje'}>
        <input
          value={config.message || config.description || ''}
          onChange={(e) =>
            onConfigChange({
              ...config,
              [messageField === 'description' ? 'description' : 'message']: e.target.value,
            })
          }
          className={inputClass}
          placeholder="Información útil"
        />
      </Field>
    </>
  );
}
