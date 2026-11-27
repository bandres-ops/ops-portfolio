import { CheckCircle2 } from 'lucide-react';
import { ShieldAlert } from 'lucide-react';
import { XCircle } from 'lucide-react';
import { formatDateTime } from '../../utils/scanner/scannerPresentation.js';
import { Button } from '../ui/Button';
export default function ScannerResultOverlay({ overlayState, setOverlayState }) {
  return (
    overlayState && (
      <div className="absolute inset-0 z-50 flex items-end sm:items-center justify-center p-4 animate-in fade-in duration-200 bg-black/40 backdrop-blur-sm">
        <div
          className={`w-full max-w-sm rounded-3xl p-6 flex flex-col shadow-2xl bg-[#1A1E1F] border-2 animate-in slide-in-from-bottom-8 ${
            overlayState.type === 'success'
              ? 'border-[#22B982]'
              : overlayState.type === 'warning'
              ? 'border-[#F0A51B]'
              : 'border-[#EF5B5B]'
          }`}
        >
          <div className="flex flex-col items-center text-center mb-4">
            <div
              className={`w-16 h-16 rounded-full flex items-center justify-center mb-4 ${
                overlayState.type === 'success'
                  ? 'bg-[#22B982]/20 text-[#22B982]'
                  : overlayState.type === 'warning'
                  ? 'bg-[#F0A51B]/20 text-[#F0A51B]'
                  : 'bg-[#EF5B5B]/20 text-[#EF5B5B]'
              }`}
            >
              {overlayState.type === 'success' ? (
                <CheckCircle2 size={40} />
              ) : overlayState.type === 'warning' ? (
                <ShieldAlert size={40} />
              ) : (
                <XCircle size={40} />
              )}
            </div>

            <h2
              className={`text-2xl font-bold tracking-tight mb-2 ${
                overlayState.type === 'success'
                  ? 'text-[#22B982]'
                  : overlayState.type === 'warning'
                  ? 'text-[#F0A51B]'
                  : 'text-[#EF5B5B]'
              }`}
            >
              {overlayState.title}
            </h2>

            <p className="text-base text-[#F5F7F6] opacity-90">{overlayState.message}</p>
          </div>

          {overlayState.participantName && (
            <div className="bg-[#121416] border border-[#30383A] rounded-2xl p-4 my-2 flex flex-col items-center">
              <span className="text-sm font-semibold text-[#A7AFAC] uppercase tracking-widest mb-1">
                Asistente
              </span>
              <span className="text-lg font-bold text-[#F5F7F6] text-center">
                {overlayState.participantName}
              </span>
              {overlayState.meta && (
                <span className="text-sm text-[#22B982] font-semibold mt-1">{overlayState.meta}</span>
              )}
              {overlayState.type === 'success' && (
                <span className="text-xs text-[#747D79] mt-2">{formatDateTime(new Date())}</span>
              )}
            </div>
          )}

          {overlayState.type !== 'success' && (
            <Button
              className="w-full mt-4 min-h-[56px] text-lg font-bold"
              variant="secondary"
              onClick={() => setOverlayState(null)}
            >
              Escanear de nuevo
            </Button>
          )}
        </div>
      </div>
    )
  );
}
