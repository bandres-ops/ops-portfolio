import ActionMessageFields from './ActionMessageFields.jsx';
import { Field } from './automationFields.jsx';
import { compactClass } from './automationFields.jsx';
export default function InternalAlertEditor({ config, onConfigChange }) {
  return (
    <>
      <ActionMessageFields config={config} onConfigChange={onConfigChange} messageField="message" />
      <Field label="Severidad">
        <select
          value={config.severity || 'WARNING'}
          onChange={(e) => onConfigChange({ ...config, severity: e.target.value })}
          className={compactClass}
        >
          <option>INFO</option>
          <option>WARNING</option>
          <option>HIGH</option>
          <option>CRITICAL</option>
        </select>
      </Field>
    </>
  );
}
