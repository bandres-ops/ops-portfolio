import ActionMessageFields from './ActionMessageFields.jsx';
export default function CoordinatorsActionEditor({ config, onConfigChange }) {
  return <ActionMessageFields config={config} onConfigChange={onConfigChange} messageField="message" />;
}
