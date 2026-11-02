const PUBLIC_EMAIL_RESPONSE = Object.freeze({
  success: true,
  message: 'Si corresponde, podrás continuar o recibir instrucciones por correo.',
});

// Kept temporarily for backwards-compatible clients. This endpoint must never
// query account data or expose whether an attendee exists.
const checkEmailExists = (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.set('Pragma', 'no-cache');
  return res.status(202).json(PUBLIC_EMAIL_RESPONSE);
};

module.exports = {
  PUBLIC_EMAIL_RESPONSE,
  checkEmailExists,
};
