import { createContext, useContext, useState, useCallback, useMemo } from 'react';
import { CheckCircle, AlertCircle, AlertTriangle, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((message, type = 'success', duration = 4000) => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, type }]);

    setTimeout(() => {
      removeToast(id);
    }, duration);
  }, [removeToast]);

  const success = useCallback((msg, dur) => addToast(msg, 'success', dur), [addToast]);
  const error = useCallback((msg, dur) => addToast(msg, 'error', dur), [addToast]);
  const warning = useCallback((msg, dur) => addToast(msg, 'warning', dur), [addToast]);

  const contextValue = useMemo(() => ({
    addToast, success, error, warning, removeToast
  }), [addToast, success, error, warning, removeToast]);

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </ToastContext.Provider>
  );
}

function ToastContainer({ toasts, onRemove }) {
  return (
    <div className="fixed top-6 right-6 z-[9999] flex flex-col gap-3 pointer-events-none w-[calc(100vw-48px)] max-w-[400px]">
      {toasts.map((toast) => {
        let Icon = CheckCircle;
        let colorClasses = 'bg-semantic-success/95 border-semantic-success/30 text-semantic-success border-l-semantic-success';
        if (toast.type === 'error') {
          Icon = AlertCircle;
          colorClasses = 'bg-semantic-error/95 border-semantic-error/30 text-semantic-error border-l-semantic-error';
        } else if (toast.type === 'warning') {
          Icon = AlertTriangle;
          colorClasses = 'bg-semantic-warning/95 border-semantic-warning/30 text-semantic-warning border-l-semantic-warning';
        }

        return (
          <div key={toast.id} className={`pointer-events-auto flex items-center gap-3 p-3.5 px-4 rounded-xl shadow-lg border border-l-4 backdrop-blur-md transition-all duration-300 animate-in slide-in-from-right-4 ${colorClasses}`}>
            <div className="flex items-center justify-center shrink-0">
              <Icon size={18} />
            </div>
            <div className="text-[13.5px] font-medium leading-relaxed flex-1 pr-3">{toast.message}</div>
            <button 
              type="button" 
              className="flex items-center justify-center p-1 rounded-md opacity-60 hover:opacity-100 hover:bg-slate-900/10 transition-all text-current" 
              onClick={() => onRemove(toast.id)}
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
