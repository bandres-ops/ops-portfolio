import { AlertCircle, RefreshCw } from 'lucide-react';

export default function PageErrorBanner({
  message,
  onRetry,
  retryLabel = 'Reintentar',
}) {
  if (!message) return null;

  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-6 p-3.5 px-4 rounded-xl border border-semantic-error/30 bg-semantic-error/10 text-semantic-error text-sm font-medium" role="alert">
      <div className="flex items-center gap-2.5 min-w-0">
        <AlertCircle size={18} className="shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry ? (
        <button 
          type="button" 
          className="inline-flex items-center gap-1.5 shrink-0 px-3 py-1.5 rounded-lg border border-semantic-error/20 bg-surface-white text-semantic-error text-xs font-bold hover:bg-semantic-error/10 transition-colors" 
          onClick={onRetry}
        >
          <RefreshCw size={14} />
          {retryLabel}
        </button>
      ) : null}
    </div>
  );
}
