import { createContext, useContext, useState, useCallback, useMemo, useEffect } from 'react';
import { CheckCircle, AlertCircle, AlertTriangle, X, Info } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.map(t => t.id === id ? { ...t, isLeaving: true } : t));
    
    // Actually remove from DOM after exit animation completes
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 200); // Matches duration-base
  }, []);

  const addToast = useCallback((message, type = 'success', duration = 4000) => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, type, isLeaving: false }]);

    setTimeout(() => {
      removeToast(id);
    }, duration);
  }, [removeToast]);

  const success = useCallback((msg, dur) => addToast(msg, 'success', dur), [addToast]);
  const error = useCallback((msg, dur) => addToast(msg, 'error', dur), [addToast]);
  const warning = useCallback((msg, dur) => addToast(msg, 'warning', dur), [addToast]);
  const info = useCallback((msg, dur) => addToast(msg, 'info', dur), [addToast]);

  const contextValue = useMemo(() => ({
    addToast, success, error, warning, info, removeToast
  }), [addToast, success, error, warning, info, removeToast]);

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </ToastContext.Provider>
  );
}

function ToastContainer({ toasts, onRemove }) {
  return (
    <div 
      aria-live="polite" 
      role="status" 
      className="fixed top-6 right-6 z-[9999] flex flex-col gap-3 pointer-events-none w-[calc(100vw-48px)] max-w-[400px]"
    >
      {toasts.map((toast) => {
        let Icon = CheckCircle;
        let colorClasses = 'bg-surface-elevated border-semantic-success text-semantic-success border-l-semantic-success';
        
        if (toast.type === 'error') {
          Icon = AlertCircle;
          colorClasses = 'bg-surface-elevated border-semantic-error text-semantic-error border-l-semantic-error';
        } else if (toast.type === 'warning') {
          Icon = AlertTriangle;
          colorClasses = 'bg-surface-elevated border-semantic-warning text-semantic-warning border-l-semantic-warning';
        } else if (toast.type === 'info') {
          Icon = Info;
          colorClasses = 'bg-surface-elevated border-brand-primary text-brand-primary border-l-brand-primary';
        }

        const animationState = toast.isLeaving 
          ? 'opacity-0 translate-x-4 scale-95' 
          : 'opacity-100 translate-x-0 scale-100';

        return (
          <div 
            key={toast.id} 
            className={`pointer-events-auto flex items-center gap-3 p-3.5 px-4 rounded-xl shadow-lg border border-l-4 transition-all duration-base ease-standard ${animationState} ${colorClasses}`}
          >
            <div className="flex items-center justify-center shrink-0">
              <Icon size={18} />
            </div>
            <div className="text-[13.5px] font-medium leading-relaxed flex-1 pr-3 text-text-primary">
              {toast.message}
            </div>
            <button 
              type="button" 
              className="flex items-center justify-center p-1 rounded-md opacity-60 hover:opacity-100 hover:bg-surface-overlay transition-colors text-text-secondary hover:text-text-primary" 
              onClick={() => onRemove(toast.id)}
              aria-label="Cerrar notificación"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};
