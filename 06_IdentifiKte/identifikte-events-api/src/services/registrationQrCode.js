const crypto = require('crypto');
const QRCode = require('qrcode');
const { AppError } = require('../middleware/errorHandler');
const StorageFactory = require('./storage/StorageFactory');
const { generateQrPayload } = require('./qrCrypto');

const QR_GENERATION_ATTEMPTS = 5;

const buildQrCodeValue = (qrCode) => `identifikte:${qrCode}`;

const getQrKey = (qrCode) => {
  // Use a hash for the filename to keep it clean, since qrCode is now a long string with colons
  const hash = crypto.createHash('md5').update(qrCode).digest('hex');
  return `qr-codes/${hash}.png`;
};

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
    throw new AppError('La inscripcion debe estar paga para generar el QR', 403, 'FORBIDDEN');
  }

  if (registration.qr_code && (String(registration.qr_code).startsWith('idk:v1:') || String(registration.qr_code).startsWith('idk:v2:'))) {
    const qrCode = String(registration.qr_code);
    const qrKey = getQrKey(qrCode);
    const qrImageUrl = buildQrImageUrl(qrCode);
    
    const qrImageBuffer = await ensureQrImageBuffer(qrCode);
    await StorageFactory.getInstance().uploadBuffer(qrImageBuffer, qrKey, 'image/png');

    if (registration.qr_image_url !== qrImageUrl) {
      const updateResult = await client.query(
        `
          UPDATE registrations
          SET qr_image_url = $1,
              updated_at = NOW()
          WHERE id = $2 AND payment_status = 'paid'
        `,
        [qrImageUrl, registration.id]
      );

      if (updateResult.rowCount === 0) {
         throw new AppError('TOCTOU abortado: el estado de la inscripción cambió y ya no está pagada.', 403, 'FORBIDDEN');
      }
    }

    return {
      qrCode,
      qrImageUrl,
      qrKey,
    };
  }

  for (let attempt = 1; attempt <= QR_GENERATION_ATTEMPTS; attempt += 1) {
    // Generate HMAC payload
    const eventResult = await client.query('SELECT settings FROM events WHERE id = $1', [registration.event_id]);
    const event = eventResult.rows[0];
    let secret = event?.settings?.qr_secret;
    
    if (!secret) {
      // Generate a new secure secret for this specific event
      secret = crypto.randomBytes(32).toString('hex');
      const updatedSettings = {
        ...(event?.settings || {}),
        qr_secret: secret
      };
      
      const updateEventResult = await client.query(
        `UPDATE events SET settings = $1, updated_at = NOW() WHERE id = $2`,
        [JSON.stringify(updatedSettings), registration.event_id]
      );

      if (updateEventResult.rowCount === 0) {
        throw new AppError('No se pudo guardar el secreto generado para el evento.', 500, 'QR_SECRET_UPDATE_FAILED');
      }
    }
    
    const qrCode = generateQrPayload(registration.event_id, registration.id, secret);
    const qrKey = getQrKey(qrCode);
    const qrImageUrl = buildQrImageUrl(qrCode);

    try {
      const qrImageBuffer = await ensureQrImageBuffer(qrCode);
      await StorageFactory.getInstance().uploadBuffer(qrImageBuffer, qrKey, 'image/png');

      const updateResult = await client.query(
        `
          UPDATE registrations
          SET qr_code = $1,
              qr_image_url = $2,
              updated_at = NOW()
          WHERE id = $3 AND payment_status = 'paid'
        `,
        [qrCode, qrImageUrl, registration.id]
      );

      if (updateResult.rowCount === 0) {
        // Rollback uploaded file
        try { await StorageFactory.getInstance().delete(qrKey); } catch (e) {}
        throw new AppError('TOCTOU abortado: el estado de la inscripción cambió y ya no está pagada.', 403, 'FORBIDDEN');
      }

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

const rotateRegistrationQrCode = async (client, registration) => {
  if (!client?.query) throw new Error('Database client is required to rotate a QR code');
  if (!registration?.id) throw new AppError('Inscripcion no encontrada', 404, 'NOT_FOUND');
  if (registration.payment_status !== 'paid') {
    throw new AppError('La inscripcion debe estar paga para rotar el QR', 403, 'FORBIDDEN');
  }
  const eventResult = await client.query('SELECT settings FROM events WHERE id = $1 FOR SHARE', [registration.event_id]);
  const secret = eventResult.rows[0]?.settings?.qr_secret;
  if (!secret) throw new AppError('Este evento no tiene secreto QR configurado', 500, 'MISSING_QR_SECRET');
  const nextGeneration = Number(registration.qr_generation || 1) + 1;
  const qrCode = generateQrPayload(registration.event_id, registration.id, secret, nextGeneration);
  const qrKey = getQrKey(qrCode);
  const qrImageUrl = buildQrImageUrl(qrCode);
  try {
    const qrImageBuffer = await ensureQrImageBuffer(qrCode);
    await StorageFactory.getInstance().uploadBuffer(qrImageBuffer, qrKey, 'image/png');
    const updateResult = await client.query(
      `UPDATE registrations_base
       SET qr_code = $1, qr_image_url = $2, qr_generation = $3, updated_at = NOW()
       WHERE id = $4 AND payment_status = 'paid'
       RETURNING id, qr_generation`,
      [qrCode, qrImageUrl, nextGeneration, registration.id]
    );
    if (updateResult.rowCount !== 1) throw new AppError('La rotación del QR fue abortada porque la inscripción cambió', 409, 'QR_ROTATION_ABORTED');
    return { qrCode, qrImageUrl, qrKey, generation: nextGeneration };
  } catch (error) {
    try { await StorageFactory.getInstance().delete(qrKey); } catch (_) { /* best effort cleanup */ }
    throw error;
  }
};

module.exports = {
  ensureRegistrationQrCode,
  buildQrCodeValue,
  buildQrImageUrl,
  getQrKey,
  rotateRegistrationQrCode,
};
