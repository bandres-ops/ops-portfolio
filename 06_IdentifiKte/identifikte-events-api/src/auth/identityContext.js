const createAuthError = (code, message) => {
  const error = new Error(message);
  error.code = code;
  error.statusCode = 401;
  return error;
};

const requireAttendeeContext = (req) => {
  if (!req?.attendee?.id) {
    throw createAuthError('ATTENDEE_CONTEXT_REQUIRED', 'Contexto de asistente requerido');
  }
  return req.attendee;
};

module.exports = { requireAttendeeContext };
