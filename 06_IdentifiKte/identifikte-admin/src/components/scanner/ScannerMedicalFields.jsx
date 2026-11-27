import { Button } from '../ui/Button';
import { AlertCircle } from 'lucide-react';
export default function ScannerMedicalFields({ mappedCustomFields, showMedicalInfo, handleMedicalReveal }) {
  return (
    mappedCustomFields.length > 0 && (
      <div className="mt-2">
        <h3 className="text-xs font-bold text-[#EF5B5B] uppercase tracking-widest mb-3 flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-[#EF5B5B] animate-pulse"></span>
          Información Médica / Emergencia
        </h3>

        {!showMedicalInfo ? (
          <Button
            variant="primary"
            className="w-full !bg-[#EF5B5B]/10 !text-[#EF5B5B] hover:!bg-[#EF5B5B]/20 !border border-[#EF5B5B]/30 font-bold uppercase text-sm min-h-[50px] flex items-center justify-center gap-2"
            onClick={handleMedicalReveal}
          >
            <AlertCircle size={16} />
            Revelar Información
          </Button>
        ) : (
          <div className="grid grid-cols-1 gap-2 animate-in fade-in duration-300">
            {mappedCustomFields.map((field, idx) => (
              <div
                key={idx}
                className="flex flex-col bg-[#EF5B5B]/5 p-3 rounded-xl border border-[#EF5B5B]/20"
              >
                <div className="flex justify-between items-start">
                  <span className="text-[10px] font-bold text-[#EF5B5B]/80 uppercase tracking-wider mb-1">
                    {field.label}
                  </span>
                </div>
                <span className="text-sm font-medium text-[#F5F7F6]">
                  {Array.isArray(field.value) ? field.value.join(', ') : String(field.value)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    )
  );
}
