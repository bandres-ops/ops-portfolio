const NETWORK_ERROR_CODES = new Set(['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT']);

export const isConnectivityFailure = (error) => {
  if (error?.response) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  if (NETWORK_ERROR_CODES.has(error?.code)) return true;
  if (error?.message === 'Network Error') return true;
  return Boolean(error?.request);
};
