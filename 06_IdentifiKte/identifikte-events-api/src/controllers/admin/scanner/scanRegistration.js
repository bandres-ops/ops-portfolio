const { normalizeScannerCode } = require('../../../services/controllerSupport/admin/normalizeScannerCode.js');
const { AppError } = require('../../../middleware/errorHandler');
const { classifyScannerCode } = require('../../../services/scannerQrParser');
const db = require('../../../config/database');
const {
  scanPermanentParticipantCredential,
} = require('../../../services/controllerSupport/admin/scanPermanentParticipantCredential.js');
const scanRegistration = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const { code, clientScanId, offlineScannedAt } = req.body;
    const staffId = req.eventAccess?.staffId;
    const normalizedCode = normalizeScannerCode(code);
    const offlineScanTimestamp = offlineScannedAt ? new Date(offlineScannedAt) : null;

    if (!normalizedCode) {
      throw new AppError('Codigo QR requerido', 400, 'VALIDATION_ERROR');
    }

    if (
      offlineScanTimestamp &&
      (Number.isNaN(offlineScanTimestamp.getTime()) ||
        offlineScanTimestamp.getTime() > Date.now() + 5 * 60 * 1000 ||
        offlineScanTimestamp.getTime() < Date.now() - 48 * 60 * 60 * 1000)
    ) {
      throw new AppError('La fecha del escaneo sin conexión no es válida.', 400, 'INVALID_OFFLINE_SCAN_TIME');
    }

    const scannerCode = classifyScannerCode(normalizedCode);
    if (scannerCode.type === 'unknown') {
      throw new AppError('Formato de QR no válido o obsoleto.', 400, 'INVALID_QR_FORMAT');
    }
    if (scannerCode.type === 'registration') {
      return res.json({
        success: true,
        data: {
          status: 'kit_only',
          message: 'El QR del correo es para retirar el kit. Para ingresar presentá tu carnet vigente.',
        },
      });
    }
    if (scannerCode.type === 'participant' && scannerCode.malformed) {
      return res.json({ success: true, data: { status: 'invalid', message: 'QR inválido o no reconocido' } });
    }

    const eventResult = await db.pool.query(
      `
      SELECT 
        e.id, 
        e.name, 
        e.settings, 
        o.id as org_id,
        e.organization_id as event_org_id,
        o.name as org_name, 
        o.branding as org_branding
      FROM events e
      LEFT JOIN organizations o ON e.organization_id = o.id
      WHERE e.id = $1
    `,
      [eventId]
    );
    const eventRow = eventResult.rows[0];

    if (scannerCode.type === 'participant') {
      if (!eventRow?.event_org_id) {
        return res.json({
          success: true,
          data: { status: 'invalid', message: 'QR inválido o no reconocido' },
        });
      }
      const data = await scanPermanentParticipantCredential({
        eventId,
        eventRow,
        token: scannerCode.token,
        staffId,
        clientScanId,
        offlineScanTimestamp,
        req,
      });
      return res.json({ success: true, data });
    }

    return res.json({ success: true, data: { status: 'invalid', message: 'Presentá tu carnet vigente.' } });
  } catch (err) {
    next(err);
  }
};
module.exports = { scanRegistration };
