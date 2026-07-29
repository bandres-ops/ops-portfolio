/**
 * Extracts the error message from an API response, or returns the fallback message.
 * @param {Error} err - The error object caught from a try-catch block.
 * @param {string} fallbackMessage - The default message to display if the API doesn't provide one.
 * @returns {string} The error message.
 */
export const getErrorMessage = (err, fallbackMessage = 'Ocurrio un error inesperado.') => {
  return err?.response?.data?.error?.message || fallbackMessage;
};
