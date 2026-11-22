const { AppError } = require('../../middleware/errorHandler');
const rethrowCheckoutFailure = ({ err }) => {
  if (err?.message && err.message.includes('SOLD_OUT_TRIGGER')) {
    throw new AppError('No hay cupos disponibles. El evento está lleno.', 409, 'SOLD_OUT');
  }

  if (err?.code === '23505') {
    throw new AppError(
      'Ya existe una inscripcion con ese email para este evento',
      409,
      'REGISTRATION_DUPLICATE'
    );
  }

  throw err;
};
module.exports = { rethrowCheckoutFailure };
