import { Field } from './automationFields.jsx';
import { compactClass } from './automationFields.jsx';
export default function WebhookActionEditor({ config, onConfigChange, webhookEndpoints }) {
  return (
    <Field label="Endpoint webhook">
      <select
        required
        value={config.webhookEndpointId || ''}
        onChange={(e) => onConfigChange({ ...config, webhookEndpointId: e.target.value })}
        className={compactClass}
      >
        <option value="">Seleccionar endpoint...</option>
        {webhookEndpoints.map((endpoint) => (
          <option key={endpoint.id} value={endpoint.id}>
            {endpoint.name || endpoint.url || endpoint.id}
          </option>
        ))}
      </select>
    </Field>
  );
}
