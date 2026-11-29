import { afterEach, describe, expect, it, vi } from 'vitest';
const db = require('../../src/config/database');
const { executeMarkPaid } = require('../../src/services/admin/operations/markPaid');
afterEach(() => vi.restoreAllMocks());

describe('existing paid registrations remain unchanged', () => {
  it.each(['paid', 'manual_approved'])('does not change commission, participant identity or QR on a repeated %s approval', async (status) => {
    const registration = { id: 'already-paid', payment_status: status, qr_code: 'existing-issued-credential', identifikte_fee_amount: 0 };
    const query = vi.fn(async (sql) => ({ rows: sql.includes('SELECT') ? [registration] : [] }));
    vi.spyOn(db.pool, 'connect').mockResolvedValue({ query, release: vi.fn() });
    const reply = vi.fn();
    const fail = vi.fn();
    await executeMarkPaid({ params: { eventId: 'event', regId: registration.id }, body: {} }, { reply, fail });
    expect(fail).not.toHaveBeenCalled();
    expect(reply.mock.calls[0][0].data).toMatchObject({ registration, qrGenerated: false, qrEmailQueued: false, deliveryMethod: 'already_paid' });
    expect(query.mock.calls.some(([sql]) => /^\s*(UPDATE|INSERT)\b/.test(sql))).toBe(false);
    expect(query).toHaveBeenCalledWith('ROLLBACK');
  });
});
