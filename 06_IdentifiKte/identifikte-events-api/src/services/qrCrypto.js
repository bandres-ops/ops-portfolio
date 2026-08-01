const crypto = require('crypto');

// Generate the QR payload with an HMAC signature
// format: idk:v1:{eventId}:{registrationId}:{signature}
const generateQrPayload = (eventId, registrationId, secret) => {
  if (!eventId || !registrationId || !secret) {
    throw new Error('eventId, registrationId, and secret are required to generate QR payload');
  }
  
  const dataToSign = `${eventId}:${registrationId}`;
  const hmac = crypto.createHmac('sha256', secret);
  hmac.update(dataToSign);
  
  // Use a truncated base64 string for the signature to keep QR code size small and scannable
  // 16 bytes (22 chars in base64) is plenty of security against random guessing
  const signature = hmac.digest('base64').substring(0, 22).replace(/\+/g, '-').replace(/\//g, '_');
  
  return `idk:v1:${eventId}:${registrationId}:${signature}`;
};

// Verify the QR payload signature
const verifyQrPayload = (payload, secret) => {
  if (!payload || typeof payload !== 'string') return { valid: false, reason: 'Payload vacio o no es string' };
  
  const parts = payload.split(':');
  if (parts.length !== 5) return { valid: false, reason: `Formato invalido: tiene ${parts.length} partes, esperaba 5` };
  if (parts[0] !== 'idk' || parts[1] !== 'v1') return { valid: false, reason: 'Prefijo idk:v1 faltante' };
  
  const eventId = parts[2];
  const registrationId = parts[3];
  const signature = parts[4];
  
  const expectedPayload = generateQrPayload(eventId, registrationId, secret);
  
  if (payload !== expectedPayload) {
    const secPrefix = secret ? secret.substring(0, 4) : 'null';
    return { valid: false, reason: `Firma incorrecta (S:${secPrefix}, E:${expectedPayload.substring(expectedPayload.length - 10)}, G:${payload.substring(payload.length - 10)})`, eventId };
  }
  
  return {
    valid: true,
    eventId,
    registrationId,
    signature
  };
};

module.exports = {
  generateQrPayload,
  verifyQrPayload
};
