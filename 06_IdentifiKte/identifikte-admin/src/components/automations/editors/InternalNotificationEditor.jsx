import ActionMessageFields from './ActionMessageFields.jsx';
import { Field } from './automationFields.jsx';
import { compactClass } from './automationFields.jsx';
export default function InternalNotificationEditor({ config, onConfigChange }) {
  return (
    <>
      <ActionMessageFields config={config} onConfigChange={onConfigChange} messageField="message" />
      <Field label="Destinatarios">
        <select
          value={config.target || 'EVENT_ADMINS'}
          onChange={(e) => onConfigChange({ ...config, target: e.target.value })}
          className={compactClass}
        >
          <option value="EVENT_ADMINS">Administradores del evento</option>
          <option value="EVENT_STAFF">Staff del evento</option>
        </select>
      </Field>
    </>
  );
}
