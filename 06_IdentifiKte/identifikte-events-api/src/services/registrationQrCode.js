const crypto = require('crypto');
const QRCode = require('qrcode');
const { AppError } = require('../middleware/errorHandler');
const StorageFactory = require('./storage/StorageFactory');

const QR_GENERATION_ATTEMPTS = 5;

const buildQrCodeValue = (qrCode) => `identifikte:${qrCode}`;

const getQrKey = (qrCode) => `qr-codes/${qrCode}.png`;

const buildQrImageUrl = (qrCode) => StorageFactory.getInstance().getPublicUrl(getQrKey(qrCode));

const ensureQrImageBuffer = (qrCode) =>
  QRCode.toBuffer(buildQrCodeValue(qrCode), {
    type: 'png',
    errorCorrectionLevel: 'M',
    margin: 2,
    scale: 8,
  });

const ensureRegistrationQrCode = async (client, registration) => {
  if (!client?.query) {
    throw new Error('Database client is required to issue a QR code');
  }

  if (!registration?.id) {
    throw new AppError('Inscripcion no encontrada', 404, 'NOT_FOUND');
  }

  if (registration.payment_status !== 'paid') {
    throw new AppError('La inscripcion debe estar paga para generar el QR', 409, 'REGISTRATION_NOT_PAID');
  }

  if (registration.qr_code) {
    const qrCode = String(registration.qr_code);
    const qrKey = getQrKey(qrCode);
    const qrImageUrl = buildQrImageUrl(qrCode);
    
    const qrImageBuffer = await ensureQrImageBuffer(qrCode);
    await StorageFactory.getInstance().uploadBuffer(qrImageBuffer, qrKey, 'image/png');

    if (registration.qr_image_url !== qrImageUrl) {
      await client.query(
        `
          UPDATE registrations
          SET qr_image_url = $1,
              updated_at = NOW()
          WHERE id = $2
        `,
        [qrImageUrl, registration.id]
      );
    }

    return {
      qrCode,
      qrImageUrl,
      qrKey,
    };
  }

  for (let attempt = 1; attempt <= QR_GENERATION_ATTEMPTS; attempt += 1) {
    const qrCode = crypto.randomUUID().replace(/-/g, '');
    const qrKey = getQrKey(qrCode);
    const qrImageUrl = buildQrImageUrl(qrCode);

    try {
      const qrImageBuffer = await ensureQrImageBuffer(qrCode);
      await StorageFactory.getInstance().uploadBuffer(qrImageBuffer, qrKey, 'image/png');

      await client.query(
        `
          UPDATE registrations
          SET qr_code = $1,
              qr_image_url = $2,
              updated_at = NOW()
          WHERE id = $3
        `,
        [qrCode, qrImageUrl, registration.id]
      );

      return {
        qrCode,
        qrImageUrl,
        qrKey,
      };
    } catch (err) {
      try {
        await StorageFactory.getInstance().delete(qrKey);
      } catch {
        // Ignore deletion errors on cleanup
      }

      if (err?.code === '23505' && attempt < QR_GENERATION_ATTEMPTS) {
        continue;
      }

      throw err;
    }
  }

  throw new AppError('No se pudo generar un QR unico para la inscripcion', 500, 'QR_GENERATION_FAILED');
};

module.exports = {
  ensureRegistrationQrCode,
  buildQrCodeValue,
  buildQrImageUrl,
};
