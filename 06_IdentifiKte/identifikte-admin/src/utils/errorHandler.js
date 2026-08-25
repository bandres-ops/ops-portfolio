import { getFeatureLabel } from '../services/featureEntitlementService';

const FEATURE_ERROR_CODES = new Set([
  'FEATURE_NOT_AVAILABLE',
  'FILE_UPLOADS_REQUIRED',
  'HISTORICAL_FILE_FIELD_PRESERVATION_REQUIRED',
  'HISTORICAL_FILE_FIELD_IMMUTABLE',
]);

export const isFeatureUnavailableError = (err) => FEATURE_ERROR_CODES.has(err?.response?.data?.error?.code);

export const getFeatureErrorMessage = (err) => {
  const feature = err?.response?.data?.error?.feature;
  return feature
    ? `La función ${getFeatureLabel(feature)} no está disponible en tu configuración actual.`
    : 'Esta función no está disponible en tu configuración actual.';
};

/**
 * Extracts the error message from an API response, or returns the fallback message.
 * @param {Error} err - The error object caught from a try-catch block.
 * @param {string} fallbackMessage - The default message to display if the API doesn't provide one.
 * @returns {string} The error message.
 */
export const getErrorMessage = (err, fallbackMessage = 'Ocurrio un error inesperado.') => {
  if (isFeatureUnavailableError(err)) return getFeatureErrorMessage(err);
  return err?.response?.data?.error?.message || fallbackMessage;
};
