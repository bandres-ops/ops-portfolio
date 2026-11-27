import { formatDateTime } from '../../utils/scanner/scannerPresentation.js';
export default function ScannerParticipantStatus({ selectedParticipant }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between p-4 bg-[#121416] rounded-xl border border-[#30383A]">
        <div className="flex flex-col">
          <span className="text-xs font-bold text-[#747D79] uppercase tracking-wider mb-1">
            Estado de Ingreso
          </span>
          <span
            className={`text-lg font-black ${
              selectedParticipant.checked_in ? 'text-[#22B982]' : 'text-[#F5F7F6]'
            }`}
          >
            {selectedParticipant.checked_in ? 'ACREDITADO' : 'NO INGRESÓ'}
          </span>
        </div>
        {selectedParticipant.checked_in && (
          <div className="text-right">
            <span className="text-xs font-bold text-[#747D79] uppercase tracking-wider block mb-1">Hora</span>
            <span className="text-sm font-bold text-[#F5F7F6]">
              {formatDateTime(selectedParticipant.checked_in_at)}
            </span>
          </div>
        )}
      </div>
      {selectedParticipant.ticket_price !== undefined && selectedParticipant.ticket_price !== null && (
        <div className="flex items-center justify-between p-4 bg-[#121416] rounded-xl border border-[#30383A]">
          <div className="flex flex-col">
            <span className="text-xs font-bold text-[#747D79] uppercase tracking-wider mb-1">
              Monto Pagado
            </span>
            <span className="text-xl font-black text-[#F5F7F6]">
              $
              {Number(
                Number(selectedParticipant.ticket_price) > 0
                  ? selectedParticipant.ticket_price
                  : selectedParticipant.additional_data?.total_amount || 0
              ).toLocaleString('es-AR')}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
