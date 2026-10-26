import { describe, expect, it, vi } from 'vitest';
const { parseCsv, movementHash, payloadHash, importSettlementCsv } = require('../../src/services/mercadoPagoFeeReportService');

const headers = 'SOURCE_ID;USER_ID;EXTERNAL_REFERENCE;TRANSACTION_TYPE;TRANSACTION_AMOUNT;TRANSACTION_CURRENCY;TRANSACTION_DATE;SETTLEMENT_NET_AMOUNT;SETTLEMENT_CURRENCY;SETTLEMENT_DATE;MKP_FEE_AMOUNT';
const row = '998877;12345;reg-1;SETTLEMENT;1000.00;ARS;2026-10-01T10:00:00Z;950.00;ARS;2026-10-02T10:00:00Z;-50.00';

describe('Mercado Pago settlement report parser', () => {
  it('parses documented semicolon-delimited settlement rows and ignores extra PII columns', () => {
    const parsed = parseCsv(Buffer.from(`${headers};PAYER_NAME\n${row};Sensitive Person`));
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({ sourceId: '998877', sellerId: '12345', externalReference: 'reg-1', transactionType: 'SETTLEMENT', marketplaceFeeAmount: '-50.00' });
    expect(JSON.stringify(parsed)).not.toContain('Sensitive Person');
  });

  it('accepts localized decimal commas in semicolon reports', () => {
    const parsed = parseCsv(`${headers}\n998877;12345;reg-1;SETTLEMENT;1.000,00;ARS;2026-10-01T10:00:00Z;950,00;ARS;2026-10-02T10:00:00Z;-50,00`);
    expect(parsed[0].transactionAmount).toBe('1000.00');
    expect(parsed[0].marketplaceFeeAmount).toBe('-50.00');
  });

  it('rejects missing reconciliation columns and malformed financial fields', () => {
    expect(() => parseCsv('SOURCE_ID;USER_ID\n1;2')).toThrow(/columnas requeridas/i);
    expect(() => parseCsv(`${headers}\n998877;12345;reg-1;SETTLEMENT;nope;ARS;2026-10-01;950;ARS;2026-10-02;-50`)).toThrow(/Importe inválido/i);
  });

  it('produces a stable organization-scoped movement key', () => {
    const [movement] = parseCsv(`${headers}\n${row}`);
    expect(movementHash('org-a', movement)).toBe(movementHash('org-a', movement));
    expect(movementHash('org-a', movement)).not.toBe(movementHash('org-b', movement));
  });

  it('flags changed financial values for the same provider operation instead of counting a second movement', () => {
    const [original] = parseCsv(`${headers}\n${row}`);
    const [changed] = parseCsv(`${headers}\n${row.replace('-50.00', '-45.00')}`);
    expect(movementHash('org-a', original)).toBe(movementHash('org-a', changed));
    expect(payloadHash('org-a', original)).not.toBe(payloadHash('org-a', changed));
  });

  it('confirms an exact payment match and appends the reported marketplace fee once', async () => {
    const client = { query: vi.fn()
      .mockResolvedValueOnce({ rows: [{ mp_user_id: '12345' }] })
      .mockResolvedValueOnce({ rowCount: 0, rows: [] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'import-1' }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'reg-1', event_id: 'event-1', currency: 'ARS', expected_amount: '1000.00' }] })
      .mockResolvedValueOnce({ rowCount: 0, rows: [] })
      .mockResolvedValueOnce({ rowCount: 0, rows: [] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'movement-1' }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'ledger-1' }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) };
    const result = await importSettlementCsv({ client, organizationId: 'org-1', actorId: 'user-1', buffer: Buffer.from(`${headers}\n${row}`) });
    expect(result).toMatchObject({ id: 'import-1', totalRows: 1, matchedRows: 1, pendingRows: 0, duplicateFile: false });
    const ledgerCall = client.query.mock.calls.find(([sql]) => String(sql).includes('INSERT INTO financial_ledger_entries'));
    expect(ledgerCall[1]).toEqual(expect.arrayContaining(['org-1', 'reg-1', 'mercadopago', '998877', 'ARS', 0, 50, 'confirmed']));
  });

  it('refuses a report from a different Mercado Pago seller before creating an import', async () => {
    const client = { query: vi.fn().mockResolvedValueOnce({ rows: [{ mp_user_id: 'another-seller' }] }) };
    await expect(importSettlementCsv({ client, organizationId: 'org-1', actorId: 'user-1', buffer: Buffer.from(`${headers}\n${row}`) })).rejects.toThrow(/vendedor distinto/i);
    expect(client.query).toHaveBeenCalledTimes(1);
  });
});
