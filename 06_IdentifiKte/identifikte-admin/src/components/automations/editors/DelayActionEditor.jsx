import { Field } from './automationFields.jsx';
import { compactClass } from './automationFields.jsx';
export default function DelayActionEditor({ config, onConfigChange, delayCapabilities }) {
  return (
    <div className="mt-3 grid gap-3 sm:grid-cols-3">
      <Field label="Modo">
        <select
          value={config.mode}
          onChange={(e) => onConfigChange({ ...config, mode: e.target.value })}
          className={compactClass}
        >
          <option value="RELATIVE">Durante un tiempo</option>
          <option value="EVENT_TIME_OFFSET">En relación al inicio del evento</option>
        </select>
      </Field>
      {config.mode === 'RELATIVE' ? (
        <>
          <Field label="Cantidad">
            <input
              type="number"
              min="1"
              value={config.amount || ''}
              onChange={(e) => onConfigChange({ ...config, amount: Number(e.target.value) })}
              className={compactClass}
            />
          </Field>
          <Field label="Unidad">
            <select
              value={config.unit || 'MINUTES'}
              onChange={(e) => onConfigChange({ ...config, unit: e.target.value })}
              className={compactClass}
            >
              {(delayCapabilities?.units || ['MINUTES', 'HOURS', 'DAYS']).map((unit) => (
                <option key={unit} value={unit}>
                  {unit.toLowerCase()}
                </option>
              ))}
            </select>
          </Field>
        </>
      ) : (
        <>
          <Field label="Referencia">
            <select
              value={config.reference || 'EVENT_START'}
              onChange={(e) => onConfigChange({ ...config, reference: e.target.value })}
              className={compactClass}
            >
              <option value="EVENT_START">Inicio del evento</option>
            </select>
          </Field>
          <Field label="Minutos antes/después">
            <input
              type="number"
              value={Math.round((config?.offsetSeconds || 0) / 60)}
              onChange={(e) =>
                onConfigChange({
                  ...config,
                  offsetSeconds: Number(e.target.value) * 60,
                })
              }
              className={compactClass}
            />
          </Field>
        </>
      )}
    </div>
  );
}
