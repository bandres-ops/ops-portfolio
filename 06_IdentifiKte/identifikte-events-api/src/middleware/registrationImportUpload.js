const path = require('node:path');
const zlib = require('node:zlib');
const { AppError } = require('./errorHandler');

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 10_000;
const MAX_COLUMNS = 100;
const MAX_CELL_CHARS = 10_000;
const reject = () => { throw new AppError('El archivo de importación no es válido o supera los límites permitidos.', 400, 'INVALID_IMPORT_FILE'); };

const validateCsv = (buffer) => {
  let rows = 1;
  let columns = 1;
  let cellChars = 0;
  let quoted = false;
  let atCellStart = true;
  let afterQuote = false;
  for (let i = 0; i < buffer.length; i += 1) {
    const char = buffer[i];
    if (quoted && char === 34) {
      if (buffer[i + 1] === 34) { i += 1; cellChars += 1; continue; }
      quoted = false;
      afterQuote = true;
      continue;
    }
    if (afterQuote && (char === 32 || char === 9)) continue;
    if (!quoted && char === 34) {
      if (!atCellStart || afterQuote) reject();
      quoted = true;
      atCellStart = false;
    } else if (!quoted && char === 44) {
      columns += 1; cellChars = 0; atCellStart = true; afterQuote = false;
    } else if (!quoted && (char === 10 || char === 13)) {
      if (char === 13 && buffer[i + 1] === 10) i += 1;
      rows += 1; columns = 1; cellChars = 0; atCellStart = true; afterQuote = false;
    } else {
      if (afterQuote) reject();
      cellChars += 1;
      atCellStart = false;
      if (cellChars > MAX_CELL_CHARS) reject();
    }
    if (columns > MAX_COLUMNS || rows > MAX_ROWS) reject();
  }
  if (quoted) reject();
};

const getZipEntries = (buffer) => {
  const minimum = Math.max(0, buffer.length - 65_557);
  let eocd = -1;
  for (let offset = buffer.length - 22; offset >= minimum; offset -= 1) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) { eocd = offset; break; }
  }
  if (eocd < 0 || eocd + 22 + buffer.readUInt16LE(eocd + 20) !== buffer.length) reject();
  const count = buffer.readUInt16LE(eocd + 10);
  const directorySize = buffer.readUInt32LE(eocd + 12);
  let offset = buffer.readUInt32LE(eocd + 16);
  if (count === 0xffff || directorySize === 0xffffffff || offset === 0xffffffff || count > 500 || offset + directorySize > eocd) reject();
  const entries = [];
  for (let index = 0; index < count; index += 1) {
    if (offset + 46 > eocd || buffer.readUInt32LE(offset) !== 0x02014b50) reject();
    const flags = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    if ((flags & 1) !== 0 || compressedSize === 0xffffffff || uncompressedSize === 0xffffffff) reject();
    const fileName = buffer.subarray(offset + 46, offset + 46 + nameLength).toString('utf8');
    const compressionMethod = buffer.readUInt16LE(offset + 10);
    const localOffset = buffer.readUInt32LE(offset + 42);
    entries.push({ fileName, compressedSize, uncompressedSize, compressionMethod, localOffset });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  if (offset !== buffer.readUInt32LE(eocd + 16) + directorySize) reject();
  return entries;
};

const validateXlsxSheetBounds = (buffer, entries) => {
  for (const entry of entries) {
    if (!/^xl\/worksheets\/sheet\d+\.xml$/.test(entry.fileName)) continue;
    if (![0, 8].includes(entry.compressionMethod) || buffer.readUInt32LE(entry.localOffset) !== 0x04034b50) reject();
    const nameLength = buffer.readUInt16LE(entry.localOffset + 26);
    const extraLength = buffer.readUInt16LE(entry.localOffset + 28);
    const dataStart = entry.localOffset + 30 + nameLength + extraLength;
    const dataEnd = dataStart + entry.compressedSize;
    if (dataEnd > buffer.length) reject();
    const compressed = buffer.subarray(dataStart, dataEnd);
    const xml = entry.compressionMethod === 0
      ? compressed
      : zlib.inflateRawSync(compressed, { maxOutputLength: Math.min(entry.uncompressedSize + 1, 10 * 1024 * 1024) });
    if (xml.length !== entry.uncompressedSize) reject();
    const text = xml.toString('utf8');
    for (const row of text.matchAll(/<row\b[^>]*\br="(\d+)"/g)) if (Number(row[1]) > MAX_ROWS) reject();
    for (const cell of text.matchAll(/<c\b[^>]*\br="([A-Z]+)(\d+)"/g)) {
      let column = 0;
      for (const char of cell[1]) column = column * 26 + char.charCodeAt(0) - 64;
      if (column > MAX_COLUMNS || Number(cell[2]) > MAX_ROWS) reject();
    }
  }
};

const validateRegistrationImportUpload = async (req, _res, next) => {
  try {
    const file = req.file;
    if (!file) return next();
    if (!file.buffer || file.size > MAX_BYTES) reject();
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext === '.csv') {
      if (!['text/csv', 'application/csv', 'application/vnd.ms-excel', 'application/octet-stream'].includes(String(file.mimetype || '').toLowerCase()) || file.buffer.includes(0)) reject();
      validateCsv(file.buffer);
      return next();
    }
    if (ext !== '.xlsx' || !['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/octet-stream'].includes(String(file.mimetype || '').toLowerCase()) || file.buffer.length < 4 || file.buffer.readUInt32LE(0) !== 0x04034b50) reject();
    const entries = getZipEntries(file.buffer);
    let expanded = 0;
    for (const entry of entries) {
      expanded += entry.uncompressedSize;
      if (entry.uncompressedSize > 10 * 1024 * 1024 || expanded > 20 * 1024 * 1024
        || (entry.compressedSize > 0 && entry.uncompressedSize / entry.compressedSize > 100)) reject();
    }
    validateXlsxSheetBounds(file.buffer, entries);
    return next();
  } catch (error) {
    return next(error instanceof AppError ? error : new AppError('El archivo de importación no es válido o supera los límites permitidos.', 400, 'INVALID_IMPORT_FILE'));
  }
};

module.exports = { validateRegistrationImportUpload, MAX_ROWS, MAX_COLUMNS, MAX_CELL_CHARS };
