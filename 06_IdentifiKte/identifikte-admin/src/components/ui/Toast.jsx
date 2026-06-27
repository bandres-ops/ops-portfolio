import { useEffect, useState } from 'react';

export const Toast = ({ message, type = 'info', duration = 3000, onClose }) => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    setIsVisible(true);
    
    if (duration > 0) {
      const timer = setTimeout(() => {
        setIsVisible(false);
        setTimeout(onClose, 240); // Wait for transition-slow to finish
      }, duration);
      return () => clearTimeout(timer);
    }
  }, [duration, onClose]);

  const typeClasses = {
    info: 'bg-surface-elevated border-semantic-info text-text-primary',
    success: 'bg-surface-elevated border-semantic-success text-semantic-success',
    warning: 'bg-surface-elevated border-semantic-warning text-semantic-warning',
    error: 'bg-surface-elevated border-semantic-error text-semantic-error',
  };

  const motionClasses = isVisible 
    ? 'translate-y-0 opacity-100 scale-100' 
    : 'translate-y-4 opacity-0 scale-95 pointer-events-none';

  return (
    <div 
      role="alert"
      className={`fixed bottom-4 right-4 z-toast flex items-center p-4 rounded-lg border shadow-lg transition-all duration-slow ease-standard ${typeClasses[type]} ${motionClasses}`}
    >
      <span className="font-medium text-sm tracking-tight">{message}</span>
    </div>
  );
};
