import { describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ExcelJS = require('exceljs');
const { validateRegistrationImportUpload } = require('../../src/middleware/registrationImportUpload');

const validate = async (filename, mimetype, buffer) => {
  const next = vi.fn();
  await validateRegistrationImportUpload({ file: { originalname: filename, mimetype, buffer: Buffer.from(buffer), size: buffer.length } }, {}, next);
  return next.mock.calls[0]?.[0];
};

describe('registration import upload bounds', () => {
  it('allows bounded CSV and rejects malformed or oversized CSV structure', async () => {
    expect(await validate('registrations.csv', 'text/csv', Buffer.from('email,name\na@example.test,Ada\n'))).toBeUndefined();
    expect(await validate('registrations.csv', 'text/csv', Buffer.from('email,name\n"unfinished'))).toMatchObject({ code: 'INVALID_IMPORT_FILE' });
    expect(await validate('registrations.csv', 'text/csv', Buffer.from(`email,name\n${'x,'.repeat(101)}`))).toMatchObject({ code: 'INVALID_IMPORT_FILE' });
  });

  it('allows a bounded XLSX and rejects worksheets exceeding row limits before ExcelJS parsing', async () => {
    const valid = new ExcelJS.Workbook();
    const validSheet = valid.addWorksheet('Registrations');
    validSheet.addRow(['email', 'name']);
    validSheet.addRow(['a@example.test', 'Ada']);
    const validBuffer = await valid.xlsx.writeBuffer();
    expect(await validate('registrations.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', validBuffer)).toBeUndefined();

    const oversized = new ExcelJS.Workbook();
    oversized.addWorksheet('Registrations').getCell('A10001').value = 'outside limit';
    const oversizedBuffer = await oversized.xlsx.writeBuffer();
    expect(await validate('registrations.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', oversizedBuffer)).toMatchObject({ code: 'INVALID_IMPORT_FILE' });
  });
});
