const crypto = require('crypto');

// Generate the QR payload with an HMAC signature
// format: idk:v1:{eventId}:{registrationId}:{signature}
const generateQrPayload = (eventId, registrationId, secret, generation = 1) => {
  if (!eventId || !registrationId || !secret) {
    throw new Error('eventId, registrationId, and secret are required to generate QR payload');
  }
  
  const normalizedGeneration = Number(generation);
  if (!Number.isInteger(normalizedGeneration) || normalizedGeneration < 1) {
    throw new Error('generation must be a positive integer');
  }
  const version = normalizedGeneration === 1 ? 'v1' : 'v2';
  const dataToSign = version === 'v1'
    ? `${eventId}:${registrationId}`
    : `${eventId}:${registrationId}:${normalizedGeneration}`;
  const hmac = crypto.createHmac('sha256', secret);
  hmac.update(dataToSign);
  
  // Use a truncated base64 string for the signature to keep QR code size small and scannable
  // 16 bytes (22 chars in base64) is plenty of security against random guessing
  const signature = hmac.digest('base64').substring(0, 22).replace(/\+/g, '-').replace(/\//g, '_');
  
  return version === 'v1'
    ? `idk:v1:${eventId}:${registrationId}:${signature}`
    : `idk:v2:${eventId}:${registrationId}:${normalizedGeneration}:${signature}`;
};

// Verify the QR payload signature
const verifyQrPayload = (payload, secret) => {
  if (!payload || typeof payload !== 'string') return { valid: false, reason: 'Payload vacio o no es string' };
  
  const parts = payload.split(':');
  const isV2 = parts[1] === 'v2';
  if ((isV2 && parts.length !== 6) || (!isV2 && parts.length !== 5)) {
    return { valid: false, reason: 'Formato QR inválido' };
  }
  if (parts[0] !== 'idk' || !['v1', 'v2'].includes(parts[1])) return { valid: false, reason: 'Prefijo QR no válido' };
  
  const eventId = parts[2];
  const registrationId = parts[3];
  const generation = isV2 ? Number(parts[4]) : 1;
  const signature = isV2 ? parts[5] : parts[4];
  if (!Number.isInteger(generation) || generation < 1) return { valid: false, reason: 'Generación QR inválida', eventId };
  
  const expectedPayload = generateQrPayload(eventId, registrationId, secret, generation);

  // Constant-time comparison to avoid leaking the signature via timing.
  const payloadBuffer = Buffer.from(payload, 'utf8');
  const expectedBuffer = Buffer.from(expectedPayload, 'utf8');
  const signatureMatches = payloadBuffer.length === expectedBuffer.length
    && crypto.timingSafeEqual(payloadBuffer, expectedBuffer);

  if (!signatureMatches) {
    return { valid: false, reason: 'Firma incorrecta', eventId };
  }
  
  return {
    valid: true,
    eventId,
    registrationId,
    generation,
    signature
  };
};

module.exports = {
  generateQrPayload,
  verifyQrPayload
};
