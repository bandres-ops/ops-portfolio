import ScannerParticipantStatus from './ScannerParticipantStatus.jsx';
import ScannerMedicalFields from './ScannerMedicalFields.jsx';
import ScannerParticipantHeader from './ScannerParticipantHeader.jsx';
import { Dialog } from '../ui/Dialog';
import { API_BASE_URL } from '../../services/apiBaseUrl';

import { Button } from '../ui/Button';

export default function ScannerParticipantDialog({
  isModalOpen,
  setIsModalOpen,
  selectedParticipant,
  eventData,
  logo,
  formSchema,
  maskEmail,
  mappedCustomFields,
  showMedicalInfo,
  handleMedicalReveal,
  submitCode,
  scannerMode,
  setUndoConfirmOpen,
}) {
  return (
    <Dialog
      isOpen={isModalOpen}
      onClose={() => setIsModalOpen(false)}
      className="max-w-md w-full !p-0 overflow-hidden flex flex-col max-h-[90dvh] !bg-[#1A1E1F] border border-[#30383A] rounded-3xl shadow-2xl"
    >
      {selectedParticipant &&
        (() => {
          const getFullLogoUrl = (url) => {
            if (!url) return '';
            if (url.startsWith('/')) return `${API_BASE_URL}${url}`;
            return url;
          };

          const modalLogo =
            getFullLogoUrl(
              eventData?.settings?.logo_url ||
                eventData?.settings?.coverUrl ||
                eventData?.organization?.branding?.logo_url
            ) || logo;
          const isDefaultModalLogo = modalLogo === logo;

          const modalOrgName =
            eventData?.organization?.name || formSchema?.organizationName || 'Organización';
          const modalEventName = eventData?.name || 'Evento';

          return (
            <div className="flex flex-col h-full relative bg-[#1A1E1F] w-full">
              <ScannerParticipantHeader
                selectedParticipant={selectedParticipant}
                modalLogo={modalLogo}
                logo={logo}
                isDefaultModalLogo={isDefaultModalLogo}
                modalOrgName={modalOrgName}
                modalEventName={modalEventName}
                maskEmail={maskEmail}
              />

              <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-5">
                <ScannerParticipantStatus selectedParticipant={selectedParticipant} />

                <ScannerMedicalFields
                  mappedCustomFields={mappedCustomFields}
                  showMedicalInfo={showMedicalInfo}
                  handleMedicalReveal={handleMedicalReveal}
                />
              </div>

              <div className="p-5 bg-[#121416] border-t border-[#30383A] flex gap-3 relative z-20">
                {!selectedParticipant.checked_in ? (
                  <Button
                    className="flex-1 min-h-[50px] text-base"
                    variant="primary"
                    onClick={() =>
                      submitCode(
                        selectedParticipant.qrCodeValue || selectedParticipant.qr_code,
                        'manual'
                      ).then(() => setIsModalOpen(false))
                    }
                  >
                    {scannerMode === 'kits' ? 'Usar QR para retirar kit' : 'Validar Ingreso'}
                  </Button>
                ) : (
                  <Button
                    className="flex-1 min-h-[50px] text-base"
                    variant="secondary"
                    onClick={() => setUndoConfirmOpen(true)}
                  >
                    Deshacer Ingreso
                  </Button>
                )}
                <Button
                  className="flex-1 min-h-[50px] text-base"
                  variant="outline"
                  onClick={() => setIsModalOpen(false)}
                >
                  Cerrar
                </Button>
              </div>
            </div>
          );
        })()}
    </Dialog>
  );
}
