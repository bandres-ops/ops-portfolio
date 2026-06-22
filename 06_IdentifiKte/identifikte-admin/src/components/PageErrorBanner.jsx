import { AlertCircle, RefreshCw } from 'lucide-react';
import './PageErrorBanner.css';

export default function PageErrorBanner({
  message,
  onRetry,
  retryLabel = 'Reintentar',
}) {
  if (!message) return null;

  return (
    <div className="page-error-banner" role="alert">
      <div className="page-error-content">
        <AlertCircle size={18} />
        <span>{message}</span>
      </div>
      {onRetry ? (
        <button type="button" className="page-error-retry btn-secondary" onClick={onRetry}>
          <RefreshCw size={15} />
          {retryLabel}
        </button>
      ) : null}
    </div>
  );
}
