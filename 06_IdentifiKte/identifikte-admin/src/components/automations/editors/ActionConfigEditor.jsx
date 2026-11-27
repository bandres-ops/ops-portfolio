import InternalAlertEditor from './InternalAlertEditor.jsx';
import IncidentActionEditor from './IncidentActionEditor.jsx';
import InternalNotificationEditor from './InternalNotificationEditor.jsx';
import CoordinatorsActionEditor from './CoordinatorsActionEditor.jsx';
import WebhookActionEditor from './WebhookActionEditor.jsx';
import EmailActionEditor from './EmailActionEditor.jsx';
const editors = {
  CREATE_INTERNAL_ALERT: InternalAlertEditor,
  CREATE_INCIDENT: IncidentActionEditor,
  CREATE_INTERNAL_NOTIFICATION: InternalNotificationEditor,
  NOTIFY_COORDINATORS: CoordinatorsActionEditor,
  SEND_WEBHOOK: WebhookActionEditor,
  SEND_EMAIL: EmailActionEditor,
};
export default function ActionConfigEditor({ type, config, onConfigChange, emailProps, webhookEndpoints }) {
  const Editor = editors[type];
  if (!Editor) return null;
  return (
    <Editor
      config={config}
      onConfigChange={onConfigChange}
      {...(type === 'SEND_EMAIL' ? emailProps : {})}
      {...(type === 'SEND_WEBHOOK' ? { webhookEndpoints } : {})}
    />
  );
}
