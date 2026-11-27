import { Keyboard } from 'lucide-react';
import { Loader } from '../ui/Loader';
import { RESULT_META } from '../../utils/scanner/scannerPresentation.js';
import { formatDateTime } from '../../utils/scanner/scannerPresentation.js';
import { ChevronRight } from 'lucide-react';
import { History } from 'lucide-react';
export default function ScannerSearchPanel({
  manualCode,
  handleSearch,
  isSearching,
  searchResults,
  openParticipantModal,
  maskEmail,
  recentScans,
}) {
  return (
    <div className="absolute bottom-0 left-0 right-0 z-30 bg-[#1A1E1F] border-t border-[#30383A] rounded-t-[24px] shadow-[0_-10px_40px_rgba(0,0,0,0.5)] flex flex-col max-h-[55dvh] min-h-[30dvh]">
      {/* Drag handle */}
      <div className="w-full flex justify-center py-4">
        <div className="w-12 h-1.5 bg-[#30383A] rounded-full" />
      </div>

      <div className="flex-1 flex flex-col px-5 pb-5 overflow-hidden gap-5">
        {/* SEARCH INPUT */}
        <div className="relative shrink-0">
          <Keyboard className="absolute left-4 top-1/2 -translate-y-1/2 text-[#747D79]" size={18} />
          <input
            type="text"
            placeholder="Ingresar DNI o nombre manualmente"
            value={manualCode}
            onChange={(e) => handleSearch(e.target.value)}
            className="w-full pl-12 pr-4 py-3.5 bg-[#121416] text-[#F5F7F6] border border-[#30383A] rounded-xl focus:outline-none focus:border-[#22B982] text-base placeholder-[#747D79]"
          />
        </div>

        {/* LISTS */}
        <div className="flex-1 overflow-y-auto min-h-0 custom-scrollbar pr-1 -mr-1">
          {manualCode.length >= 3 ? (
            <div className="flex flex-col gap-1.5">
              <div className="text-xs font-bold text-[#A7AFAC] uppercase tracking-wider mb-2 px-1 flex justify-between">
                Resultados
                {isSearching && <Loader size={14} className="text-[#22B982]" decorative />}
              </div>
              {searchResults.length > 0 ? (
                searchResults.map((reg) => (
                  <div
                    key={reg.id}
                    onClick={() => openParticipantModal(reg)}
                    className="flex items-center justify-between py-3 border-b border-[#30383A] active:bg-[#121416] transition-colors cursor-pointer"
                  >
                    <div className="flex flex-col overflow-hidden">
                      <span className="font-bold text-[#F5F7F6] truncate">{reg.full_name}</span>
                      <span className="text-xs text-[#A7AFAC] truncate">{maskEmail(reg.email)}</span>
                    </div>
                    <div className="flex flex-col items-end shrink-0 ml-2">
                      <span
                        className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                          reg.checked_in ? 'bg-[#22B982]/10 text-[#22B982]' : 'bg-[#30383A]/50 text-[#A7AFAC]'
                        }`}
                      >
                        {reg.checked_in ? 'ACREDITADO' : 'PENDIENTE'}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-8 text-center text-[#747D79] text-sm">No encontramos resultados</div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <div className="text-[11px] font-bold text-[#A7AFAC] uppercase tracking-wider mb-2 px-1">
                Últimos escaneos
              </div>
              {recentScans.length > 0 ? (
                recentScans.map((scan) => (
                  <div
                    key={scan.id}
                    onClick={() => scan.registration && openParticipantModal(scan.registration)}
                    className="flex items-center justify-between py-3 border-b border-[#30383A] active:bg-[#121416] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div
                        className={`w-1.5 h-8 rounded-full shrink-0 ${
                          RESULT_META[scan.status]?.color || 'bg-gray-500'
                        }`}
                      />
                      <div className="flex flex-col overflow-hidden">
                        <span className="font-bold text-[#F5F7F6] truncate">
                          {scan.registration?.full_name || 'Desconocido'}
                        </span>
                        <span className="text-xs text-[#747D79] truncate">
                          {formatDateTime(scan.scannedAt)}
                        </span>
                      </div>
                    </div>
                    <ChevronRight size={18} className="text-[#747D79] shrink-0" />
                  </div>
                ))
              ) : (
                <div className="flex flex-col items-center justify-center py-8 text-[#747D79]">
                  <History size={28} className="mb-2 opacity-50" />
                  <span className="text-sm text-[#A7AFAC]">No hay escaneos recientes</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
