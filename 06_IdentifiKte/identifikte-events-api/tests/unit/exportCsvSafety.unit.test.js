import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import Module from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Exercise the actual download boundary without widening the production exports.
const filename = path.resolve('src/controllers/exportController.js');
const fixture = new Module(filename);
fixture.filename = filename;
fixture.paths = Module._nodeModulePaths(path.dirname(filename));
fixture._compile(`${readFileSync(filename, 'utf8')}\nmodule.exports.downloadFixture = sendDownloadStream;`, filename);
const require = createRequire(import.meta.url);
const ExcelJS = require('exceljs');

describe('general registration CSV output', () => {
  it('neutralizes formulas and controls while preserving numbers and quoted text', async () => {
    const texts = ['=1+1', '+SUM(1)', '-CMD', '@SUM(1)', '\t=1+1', '\r=1+1', '  =1+1', 'Ana, "María"', 'Ana Paula'];
    let csv = '';
    const res = { setHeader() {}, write(value) { csv += value; }, end() {} };
    await fixture.exports.downloadFixture(res, {
      fetchChunk: async (_limit, offset) => offset ? [] : texts.map((full_name) => ({ full_name, amount: -12.5 })),
      totalLimit: texts.length, sheetName: 'test', filenameBase: 'test', format: 'csv',
    });
    const workbook = new ExcelJS.Workbook();
    const { Readable } = require('node:stream');
    const sheet = await workbook.csv.read(Readable.from(csv.replace(/^\uFEFF/, '')));
    for (let index = 0; index < 7; index += 1) expect(String(sheet.getCell(index + 2, 1).value)).toMatch(/^'/);
    expect(sheet.getCell(9, 1).value).toBe('Ana, "María"');
    expect(sheet.getCell(10, 1).value).toBe('Ana Paula');
    expect(Number(sheet.getCell(2, 2).value)).toBe(-12.5);
  });
});
