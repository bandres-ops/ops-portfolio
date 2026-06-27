import React from 'react';
import { cn } from '../../utils/cn';
import { QRCodeSVG } from 'qrcode.react';

// Wrapper for Attendee Identity
// Offline-first, always available, passive rendering.
export const QrIdentityManager = ({ 
  qrData, 
  status = "valid", // valid, syncing, expired
  onForceRefresh
}) => {
  // Rendered purely for immediate identity access.
  // Attendee does NOT tap a button to check-in.

  return (
    <div className="flex flex-col items-center justify-center p-8 bg-surface-base rounded-16 border border-border-subtle shadow-2">
      <div className={cn(
        "relative p-4 bg-white rounded-12 transition-opacity duration-base",
        status === "expired" ? "opacity-40" : "opacity-100"
      )}>
        <QRCodeSVG 
          value={qrData || "invalid"} 
          size={200}
          level="Q"
        />
        
        {status === "syncing" && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/60 backdrop-blur-sm rounded-12">
            <span className="animate-spinner w-8 h-8 rounded-full border-4 border-brand-primary border-t-transparent" />
          </div>
        )}
      </div>

      <div className="mt-6 flex flex-col items-center gap-2">
        {status === "valid" && (
          <span className="px-3 py-1 bg-state-success/10 text-state-success text-12 font-medium rounded-full">
            Listo para acceso
          </span>
        )}
        {status === "expired" && (
          <div className="flex flex-col items-center gap-3">
            <span className="text-state-error text-14 font-medium">QR Expirado</span>
            <button 
              onClick={onForceRefresh}
              className="text-brand-primary text-14 font-medium hover:opacity-80 transition-opacity"
            >
              Re-sincronizar
            </button>
          </div>
        )}
        {status === "syncing" && (
          <span className="text-text-secondary text-12 font-medium">
            Verificando identidad...
          </span>
        )}
      </div>
    </div>
  );
};
