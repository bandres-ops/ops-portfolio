import ActionMessageFields from './ActionMessageFields.jsx';
import { Field } from './automationFields.jsx';
import { compactClass } from './automationFields.jsx';
export default function IncidentActionEditor({ config, onConfigChange }) {
  return (
    <>
      <ActionMessageFields config={config} onConfigChange={onConfigChange} messageField="description" />
      <>
        <Field label="Tipo">
          <select
            value={config.type || 'OTHER'}
            onChange={(e) => onConfigChange({ ...config, type: e.target.value })}
            className={compactClass}
          >
            {['MEDICAL', 'SECURITY', 'LOGISTICS', 'LOST_PERSON', 'VEHICLE', 'INFRASTRUCTURE', 'OTHER'].map(
              (value) => (
                <option key={value}>{value}</option>
              )
            )}
          </select>
        </Field>
        <Field label="Severidad">
          <select
            value={config.severity || 'MEDIUM'}
            onChange={(e) => onConfigChange({ ...config, severity: e.target.value })}
            className={compactClass}
          >
            {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </Field>
      </>
    </>
  );
}
