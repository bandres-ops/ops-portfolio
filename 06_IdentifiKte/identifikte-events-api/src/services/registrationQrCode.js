const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const QRCode = require('qrcode');
const { AppError } = require('../middleware/errorHandler');

const QR_IMAGE_DIR = path.resolve(__dirname, '..', '..', 'uploads', 'qr-codes');
const QR_IMAGE_BASE_URL = '/uploads/qr-codes';
const QR_GENERATION_ATTEMPTS = 5;

const buildQrCodeValue = (qrCode) => `identifikte:${qrCode}`;

const buildQrImageUrl = (qrCode) => `${QR_IMAGE_BASE_URL}/${qrCode}.png`;

const buildQrImagePath = (qrCode) => path.join(QR_IMAGE_DIR, `${qrCode}.png`);

const ensureQrImageBuffer = (qrCode) =>
  QRCode.toBuffer(buildQrCodeValue(qrCode), {
    type: 'png',
    errorCorrectionLevel: 'M',
    margin: 2,
    scale: 8,
  });

const cleanupFile = async (filePath) => {
  try {
    await fs.unlink(filePath);
  } catch {
    // If the file never landed on disk we can safely ignore the cleanup error.
  }
};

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

  await fs.mkdir(QR_IMAGE_DIR, { recursive: true });

  if (registration.qr_code) {
    const qrCode = String(registration.qr_code);
    const qrImageUrl = buildQrImageUrl(qrCode);
    const qrImagePath = buildQrImagePath(qrCode);
    const qrImageBuffer = await ensureQrImageBuffer(qrCode);

    await fs.writeFile(qrImagePath, qrImageBuffer);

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
      qrImagePath,
    };
  }

  for (let attempt = 1; attempt <= QR_GENERATION_ATTEMPTS; attempt += 1) {
    const qrCode = crypto.randomUUID().replace(/-/g, '');
    const qrImageUrl = buildQrImageUrl(qrCode);
    const qrImagePath = buildQrImagePath(qrCode);

    try {
      const qrImageBuffer = await ensureQrImageBuffer(qrCode);
      await fs.writeFile(qrImagePath, qrImageBuffer);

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
        qrImagePath,
      };
    } catch (err) {
      await cleanupFile(qrImagePath);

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
