import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { createRequire } from 'node:module';
const { loadControllerWithFaults, cleanControllerTrace } = createRequire(import.meta.url)(
  '../helpers/controllerCharacterization.cjs'
);
const names = [
  'createManualRegistrationController',
  'getRegistrations',
  'markPaid',
  'resendRegistrationQr',
  'scanRegistration',
  'getOfflineScannerCache',
  'auditMedicalReveal',
  'cancelRegistration',
  'deleteRegistration',
  'getEventStats',
  'getRegistrationDetail',
  'refundRegistration',
  'getAdvancedEventAnalytics',
  'getEventCheckpoints',
  'updateEventCheckpoints',
  'getEventSettings',
  'updateEventSettings',
  'uploadEventLogo',
  'getEventAuditLogs',
  'getRegistrationHistory',
  'getRegistrationTransfersHistory',
  'rejectRegistration',
  'updateRegistrationEmail',
];
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T12:00:00.000Z'));
});
afterEach(() => vi.useRealTimers());
describe('admin controller failure compatibility', () => {
  it('preserves the public facade exports', () => {
    const { controller } = loadControllerWithFaults('admin');
    expect(Object.keys(controller)).toEqual([
      'createManualRegistrationController',
      'rejectRegistration',
      'updateRegistrationEmail',
      'getRegistrations',
      'getRegistrationDetail',
      'markPaid',
      'resendRegistrationQr',
      'scanRegistration',
      'getOfflineScannerCache',
      'cancelRegistration',
      'refundRegistration',
      'deleteRegistration',
      'getEventStats',
      'getAdvancedEventAnalytics',
      'getEventCheckpoints',
      'updateEventCheckpoints',
      'getEventSettings',
      'updateEventSettings',
      'uploadEventLogo',
      'auditMedicalReveal',
      'getEventAuditLogs',
      'getRegistrationHistory',
      'getRegistrationTransfersHistory',
      'REGISTRATION_HISTORY_ACTION_LABELS',
      'toRegistrationHistoryEvent',
    ]);
  });
  it.each(names)('preserves %s dependency failures and HTTP effects', async (name) => {
    const { controller, trace } = loadControllerWithFaults('admin');
    const request = {
      params: {
        eventId: 'event-1',
        regId: 'registration-1',
        id: 'user-1',
        organizationId: 'organization-1',
        userId: 'user-1',
      },
      query: {},
      body: {
        email: 'person@example.test',
        password: 'SyntheticPassword12!',
        token: 'synthetic-token',
        reason: 'Synthetic reason',
      },
      user: { id: 'actor-1', role: 'superadmin', organizationId: 'organization-1' },
      event: { id: 'event-1' },
      headers: {},
      get: () => undefined,
    };
    expect(typeof controller[name]).toBe('function');
    const effects = [];
    const response = {
      status(code) {
        effects.push(['status', code]);
        return this;
      },
      json(body) {
        effects.push(['json', body]);
        return this;
      },
      cookie(...args) {
        effects.push(['cookie', ...args]);
        return this;
      },
      clearCookie(...args) {
        effects.push(['clearCookie', ...args]);
        return this;
      },
    };
    const errorValue = (e) => ({ message: e?.message, code: e?.code, statusCode: e?.statusCode });
    try {
      await controller[name](request, response, (error) => effects.push(['next', errorValue(error)]));
    } catch (error) {
      effects.push(['reject', errorValue(error)]);
    }
    expect(cleanControllerTrace({ trace, effects, audit: request.auditDetails })).toMatchSnapshot();
  });
});
