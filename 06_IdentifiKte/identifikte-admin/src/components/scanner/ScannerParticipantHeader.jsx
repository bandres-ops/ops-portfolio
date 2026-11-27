export default function ScannerParticipantHeader({
  selectedParticipant,
  modalLogo,
  logo,
  isDefaultModalLogo,
  modalOrgName,
  modalEventName,
  maskEmail,
}) {
  return (
    <div
      className={`p-6 relative overflow-hidden ${
        selectedParticipant.checked_in
          ? 'bg-[#22B982]/10 border-b border-[#22B982]/20'
          : 'bg-[#121416] border-b border-[#30383A]'
      }`}
    >
      <div className="flex flex-col items-center text-center relative z-10 mb-6 mt-2">
        <div className="w-16 h-16 rounded-2xl shadow-md flex items-center justify-center overflow-hidden border border-[#30383A] bg-[#1A1E1F] mb-4">
          <img
            src={modalLogo}
            alt="Logo del evento"
            onError={(e) => {
              e.target.onerror = null;
              e.target.src = logo;
              e.target.className =
                'max-w-full max-h-full object-contain filter brightness-0 invert opacity-50';
            }}
            className={`max-w-full max-h-full object-contain ${
              isDefaultModalLogo ? 'filter brightness-0 invert opacity-50' : ''
            }`}
          />
        </div>
        <span className="text-[#A7AFAC] text-[10px] font-bold uppercase tracking-widest mb-1">
          {modalOrgName}
        </span>
        <h2 className="text-xl font-black text-[#F5F7F6] leading-tight">{modalEventName}</h2>
      </div>

      <div className="relative z-10 bg-[#1A1E1F] rounded-2xl p-4 border border-[#30383A] flex flex-col items-center">
        <span className="text-sm font-semibold text-[#A7AFAC] uppercase tracking-widest mb-1">Asistente</span>
        <h3 className="text-lg font-bold text-[#F5F7F6] text-center">{selectedParticipant.full_name}</h3>
        <p className="text-[#A7AFAC] text-sm text-center">{maskEmail(selectedParticipant.email)}</p>
      </div>
    </div>
  );
}
