import api from './api';
import { getPendingOfflineScans, settleOfflineScan } from './offlineScannerStore';

const terminalResults = new Set(['invalid', 'already_used', 'unpaid', 'no_registration', 'kit_only']);
// Only explicit, understood scan rejections are terminal. Authentication,
// authorization, rate limits, missing configuration and unknown errors may recover.
const terminalRequestErrors = new Set([
  'INVALID_QR_FORMAT',
  'INVALID_QR_PAYLOAD',
  'INVALID_OFFLINE_SCAN_TIME',
]);
const inFlight = new Map();

const isTerminalRequestError = (response) =>
  response?.status === 400 &&
  response.data?.success === false &&
  terminalRequestErrors.has(response.data.error?.code);

export function classifyOfflineScanResponse(response) {
  if (response?.status >= 200 && response.status < 300 && response.data?.success === true) {
    const result = response.data.data;
    if (result?.status === 'valid' && typeof result.registration?.id === 'string' && result.registration.id) {
      return { status: 'synced', message: result.message || null };
    }
    if (terminalResults.has(result?.status)) {
      return { status: 'conflict', message: result.message || `Resolución del servidor: ${result.status}` };
    }
  }
  if (isTerminalRequestError(response)) {
    return { status: 'conflict', message: response.data.error.message || response.data.error.code };
  }
  return null;
}

const scopeKey = (scope) =>
  JSON.stringify({
    organizationId: scope?.organizationId,
    userId: scope?.userId,
    eventId: scope?.eventId,
  });

async function processPendingScans(scope, isCurrent) {
  const eventId = scope?.eventId;
  const scans = await getPendingOfflineScans(scope);
  for (const scan of scans) {
    if (!isCurrent()) break;
    let response;
    try {
      response = await api.post(`/api/events/${eventId}/scanner/scan`, {
        code: scan.code,
        clientScanId: scan.id,
        offlineScannedAt: scan.scanned_at,
      });
    } catch (error) {
      response = error?.response;
    }
    const resolution = classifyOfflineScanResponse(response);
    // Preserve the row and UUID, and stop this pass on any uncertain result.
    // The next existing startup/online sync can safely retry the same operation.
    if (!resolution) break;
    // Storage failures must propagate, never be mistaken for HTTP rejections.
    await settleOfflineScan(scope, scan.id, resolution.status, resolution.message);
  }
}

export function syncPendingOfflineScans(scope, isCurrent = () => true) {
  const key = scopeKey(scope);
  if (inFlight.has(key)) return inFlight.get(key);
  const task = processPendingScans(scope, isCurrent).finally(() => inFlight.delete(key));
  inFlight.set(key, task);
  return task;
}
