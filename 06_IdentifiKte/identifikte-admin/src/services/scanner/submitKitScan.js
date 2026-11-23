import api from '../api';
import { formatDateTime } from '../../utils/scanner/scannerPresentation.js';
export async function submitKitScan({
  setKitBusy,
  kitEmailCode,
  normalizedCode,
  showOverlay,
  eventId,
  setKitEmailCode,
}) {
  setKitBusy(true);
  if (!kitEmailCode) {
    if (!/^idk:v[12]:/.test(normalizedCode)) {
      showOverlay('error', 'Presentá el QR del correo', 'Primero escaneá el QR de la inscripción.');
      return;
    }
    const { data } = await api.post(`/api/events/${eventId}/kits/lookup`, { code: normalizedCode });
    const kit = data?.data;
    if (kit?.deliveredAt) {
      showOverlay(
        'warning',
        'Kit ya entregado',
        `Entregado el ${formatDateTime(kit.deliveredAt)}`,
        kit.registration?.full_name
      );
      return;
    }
    if (!kit?.cardNumber) {
      showOverlay(
        'error',
        'Falta preparar el carnet',
        'La organización debe emitir y preparar el carnet de este participante antes de entregar el kit.',
        kit?.registration?.full_name
      );
      return;
    }
    setKitEmailCode(normalizedCode);
    showOverlay(
      'warning',
      'Ahora escaneá el carnet',
      `Todavía no se registró la entrega. Buscá el carnet ${kit.cardNumber} y escanealo para confirmar.`,
      kit.registration?.full_name
    );
    return;
  }
  const { data } = await api.post(`/api/events/${eventId}/kits/deliver`, {
    code: kitEmailCode,
    cardCode: normalizedCode,
  });
  setKitEmailCode('');
  showOverlay(
    'success',
    'Kit entregado',
    'La entrega quedó registrada. El ingreso al evento se registra por separado.',
    data?.data?.registration?.full_name
  );
  return;
}
