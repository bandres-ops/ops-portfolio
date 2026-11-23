import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { submitScannerCode } from '../submitScannerCode';
const mocks = vi.hoisted(() => ({ post: vi.fn(), mark: vi.fn(), validate: vi.fn() }));
vi.mock('../../api', () => ({ default: { post: mocks.post } }));
vi.mock('../../offlineScannerStore', () => ({
  isOfflineScannerSupported: () => true,
  markOfflineScannerCheckedIn: mocks.mark,
  validateOfflineScan: mocks.validate,
}));
vi.mock('../../../utils/scanner/scannerPresentation.js', async (importOriginal) => ({
  ...(await importOriginal()),
  formatDateTime: (value) => 'formatted:' + value,
}));
const date = '2026-11-20T12:00:00.000Z';
beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(date));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mocks.mark.mockResolvedValue();
  mocks.validate.mockResolvedValue({ status: 'connection_required' });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
function context() {
  const trace = [],
    state = { recentScans: [] };
  const ctx = {
    processingRef: { current: false },
    lastCodeRef: { current: '' },
    cooldownRef: { current: 0 },
    scannerMode: 'entry',
    kitEmailCode: '',
    eventId: 'event-1',
    offlineScope: { organizationId: 'org', userId: 'staff', eventId: 'event-1' },
    navigator: { onLine: true },
    showOverlay: (...args) => trace.push(['overlay', ...args]),
  };
  for (const name of [
    'KitBusy',
    'KitEmailCode',
    'RecentScans',
    'OfflineScannerStatus',
    'ManualCode',
    'SearchResults',
  ])
    ctx['set' + name] = (value) => {
      const key = name[0].toLowerCase() + name.slice(1);
      state[key] = typeof value === 'function' ? value(state[key]) : value;
      trace.push([key, state[key]]);
    };
  return { ctx, trace, state };
}
const registration = {
  id: 'reg-1',
  full_name: 'Synthetic Person',
  checked_in_at: date,
  ticket_type: { name: 'Entrada' },
};
describe('scanner request and result compatibility', () => {
  it.each([
    'valid',
    'already_used',
    'unpaid',
    'no_registration',
    'wrong_event',
    'invalid',
    'not_found',
    'unknown',
    '500',
    'network',
    'kit_lookup',
    'kit_deliver',
    'kit_duplicate',
    'kit_invalid',
    'cooldown',
    'busy',
    'empty',
    'legacy_mail',
  ])('matches original %s effects', async (scenario) => {
    const { ctx, trace, state } = context();
    let code = 'identifikte:idk:p1:permanent';
    mocks.post.mockResolvedValue({
      data: {
        data: {
          status: scenario,
          message: 'Mensaje',
          registration,
          participant: { full_name: 'Synthetic Person' },
          checkedInAt: date,
        },
      },
    });
    if (['500', 'network'].includes(scenario))
      mocks.post.mockRejectedValue(scenario === '500' ? { response: { status: 500 } } : new Error('network'));
    if (scenario.startsWith('kit_')) {
      ctx.scannerMode = 'kits';
      code = 'idk:v2:mail';
      if (scenario === 'kit_lookup')
        mocks.post.mockResolvedValue({ data: { data: { registration, cardNumber: '123' } } });
      if (scenario === 'kit_deliver') {
        ctx.kitEmailCode = 'idk:v2:mail';
        code = 'idk:p1:card';
      }
      if (scenario === 'kit_duplicate') {
        ctx.kitEmailCode = 'idk:v2:mail';
        mocks.post.mockRejectedValue({ response: { data: { error: { code: 'KIT_ALREADY_DELIVERED' } } } });
      }
      if (scenario === 'kit_invalid') code = 'not-a-mail-qr';
    }
    if (scenario === 'legacy_mail') code = 'idk:v1:mail';
    if (scenario === 'cooldown') {
      ctx.lastCodeRef.current = 'idk:p1:permanent';
      ctx.cooldownRef.current = Date.now() + 5000;
    }
    if (scenario === 'busy') ctx.processingRef.current = true;
    if (scenario === 'empty') code = ' ';
    await submitScannerCode(code, 'manual', ctx);
    expect({
      requests: mocks.post.mock.calls,
      marks: mocks.mark.mock.calls,
      offline: mocks.validate.mock.calls,
      trace,
      state,
      processing: ctx.processingRef.current,
      cooldown: ctx.cooldownRef.current,
      lastCode: ctx.lastCodeRef.current,
    }).toMatchSnapshot();
  });
});
