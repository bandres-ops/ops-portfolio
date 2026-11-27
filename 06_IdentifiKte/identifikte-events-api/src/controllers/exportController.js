const ExcelJS = require('exceljs');
const path = require('path');
const db = require('../config/database');
const { safeSpreadsheetText } = require('../utils/spreadsheetText');

const MAX_EXPORT_ROWS = 50000;
const DEFAULT_EXPORT_ROWS = 50000;
const CHUNK_SIZE = 2500;

const sanitizeFilenamePart = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'export';

const formatDateTime = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';

  const pad = (n) => String(n).padStart(2, '0');
  const day = pad(date.getDate());
  const month = pad(date.getMonth() + 1);
  const year = date.getFullYear();
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());

  return `${day}/${month}/${year} ${hours}:${minutes}`;
};

const STATUS_TRANSLATIONS = {
  paid: 'Pagado',
  pending: 'Pendiente',
  refunded: 'Reembolsado',
  cancelled: 'Cancelado',
  failed: 'Fallido',
  active: 'Activo',
  inactive: 'Inactivo',
  admin: 'Administrador',
  staff: 'Staff',
  organizer: 'Organizador',
};

const REPORT_TITLES = {
  inscripciones: 'IdentifiKte  |  Reporte de Participantes e Inscripciones',
  pagos: 'IdentifiKte  |  Reporte de Transacciones y Pagos',
  staff: 'IdentifiKte  |  Reporte del Equipo de Staff',
  checkins: 'IdentifiKte  |  Reporte de Asistencias y Check-In',
};

const XLSX_COLORS = {
  ink: 'FF061D2A',
  surface: 'FF0B2938',
  surfaceAlt: 'FF103545',
  primary: 'FF26E5A4',
  violet: 'FF9B73FF',
  text: 'FFF3F8FA',
  muted: 'FFA6B7BF',
  border: 'FF285061',
  success: 'FF26E5A4',
  warning: 'FFF4B63D',
  danger: 'FFFF6B6B',
};
const XLSX_LOGO_PATH = path.join(__dirname, '..', 'assets', 'identifikte-logo-fondo-oscuro.png');

const xlsxFill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const xlsxBorder = (color = XLSX_COLORS.border) => ({
  top: { style: 'thin', color: { argb: color } },
  bottom: { style: 'thin', color: { argb: color } },
  left: { style: 'thin', color: { argb: color } },
  right: { style: 'thin', color: { argb: color } },
});

const xlsxCurrency = (currency = 'ARS') => `${currency} #,##0;[Red]-${currency} #,##0`;

const buildEventRegistrationsWorkbook = async ({ rows, event }) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'IdentifiKte';
  workbook.company = 'IdentifiKte';
  workbook.created = new Date();
  workbook.subject = `Participantes e inscripciones · ${event.name}`;
  workbook.title = `Participantes · ${event.name}`;

  const participants = workbook.addWorksheet('Participantes', { views: [{ state: 'frozen', ySplit: 4, showGridLines: false }] });
  participants.properties.defaultRowHeight = 21;
  [31, 37, 20, 18, 18, 16, 19, 16, 23, 23, 18, 31].forEach((width, index) => { participants.getColumn(index + 1).width = width; });
  for (let row = 1; row <= 2; row += 1) {
    for (let column = 1; column <= 12; column += 1) participants.getCell(row, column).fill = xlsxFill(XLSX_COLORS.ink);
  }
  participants.mergeCells('C1:L1');
  participants.getCell('C1').value = 'Participantes e inscripciones';
  participants.getCell('C1').font = { name: 'Aptos Display', size: 18, bold: true, color: { argb: XLSX_COLORS.text } };
  participants.getCell('C1').alignment = { vertical: 'middle' };
  participants.mergeCells('A2:L2');
  const metadata = participants.getCell('A2');
  metadata.value = `${event.name} · ${rows.length.toLocaleString('es-AR')} registros · Exportado el ${formatDateTime(new Date())}`;
  metadata.font = { name: 'Aptos', size: 10, color: { argb: 'FFD5E7EC' } };
  metadata.alignment = { vertical: 'middle', indent: 1 };
  try {
    const logoId = workbook.addImage({ filename: XLSX_LOGO_PATH, extension: 'png' });
    participants.addImage(logoId, { tl: { col: 0.35, row: 0.18 }, ext: { width: 145, height: 41 } });
  } catch (_) { /* The workbook remains valid if the optional logo asset is unavailable. */ }
  participants.getRow(1).height = 38;
  participants.getRow(2).height = 24;
  participants.getRow(3).height = 10;

  const headers = rows.length > 0 ? Object.keys(rows[0]) : ['Nombre completo'];
  const headerRow = participants.getRow(4);
  headerRow.height = 28;
  headers.forEach((header, index) => {
    const cell = headerRow.getCell(index + 1);
    cell.value = header;
    cell.font = { name: 'Aptos', size: 10, bold: true, color: { argb: XLSX_COLORS.text } };
    cell.fill = xlsxFill('FF0E5B68');
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = xlsxBorder();
  });

  rows.forEach((rowObj, rowIndex) => {
    const row = participants.getRow(5 + rowIndex);
    row.height = 22;
    headers.forEach((header, columnIndex) => {
      const cell = row.getCell(columnIndex + 1);
      const value = rowObj[header];
      const normalized = String(value || '').trim();
      cell.value = value;
      cell.font = { name: 'Aptos', size: 10, color: { argb: 'FF15232B' } };
      cell.fill = xlsxFill(rowIndex % 2 ? 'FFF3F7F8' : 'FFFFFFFF');
      cell.border = xlsxBorder('FFD8E2E6');
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
      if (header === 'Importe') {
        cell.numFmt = xlsxCurrency(rowObj.Moneda || event.currency || 'ARS');
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      } else if (['Pagado', 'Sí'].includes(normalized)) {
        cell.font = { name: 'Aptos', size: 10, bold: true, color: { argb: 'FF087A55' } };
        cell.fill = xlsxFill('FFDDF8EB');
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (normalized === 'Pendiente') {
        cell.font = { name: 'Aptos', size: 10, bold: true, color: { argb: 'FF8B5A00' } };
        cell.fill = xlsxFill('FFFFF1CC');
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (['Cancelado', 'Reembolsado', 'No', 'Fallido'].includes(normalized)) {
        cell.font = { name: 'Aptos', size: 10, bold: true, color: { argb: 'FFB42318' } };
        cell.fill = xlsxFill('FFFFE4E1');
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (header.includes('Fecha')) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      }
    });
  });
  participants.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: headers.length } };
  return workbook;
};

const formatValue = (value) => {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return String(value);
};

const sendDownloadStream = async (res, { fetchChunk, totalLimit, sheetName, filenameBase, format, xlsxBuilder = null }) => {
  const safeBase = sanitizeFilenamePart(filenameBase);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `${safeBase}-${stamp}.${format === 'xlsx' ? 'xlsx' : 'csv'}`;

  // Fetch all rows
  const allRows = [];
  let fetched = 0;
  while (fetched < totalLimit) {
    const limit = Math.min(CHUNK_SIZE, totalLimit - fetched);
    const rows = await fetchChunk(limit, fetched);
    if (!rows || rows.length === 0) break;
    allRows.push(...rows);
    fetched += rows.length;
    if (rows.length < limit) break;
  }

  if (format === 'xlsx') {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    if (xlsxBuilder) {
      const workbook = await xlsxBuilder(allRows);
      await workbook.xlsx.write(res);
      return res.end();
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'IdentifiKte Events';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet(sheetName.slice(0, 31), {
      views: [{ state: 'frozen', xSplit: 0, ySplit: 4, showGridLines: true }],
    });

    const headers = allRows.length > 0 ? Object.keys(allRows[0]) : ['Información'];
    const columnCount = Math.max(headers.length, 1);

    // Row 1: Main Title Banner
    const titleRow = sheet.getRow(1);
    titleRow.height = 38;
    titleRow.getCell(1).value = REPORT_TITLES[sheetName] || 'IdentifiKte  |  Reporte de Eventos';
    titleRow.getCell(1).font = { name: 'Segoe UI', size: 15, bold: true, color: { argb: 'FFFFFFFF' } };
    titleRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } }; // Dark Slate 900
    titleRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    sheet.mergeCells(1, 1, 1, columnCount);

    // Row 2: Subtitle / Metadata Bar
    const metaRow = sheet.getRow(2);
    metaRow.height = 22;
    metaRow.getCell(1).value = `📅 Generado el: ${formatDateTime(new Date())}   •   👥 Total de registros: ${allRows.length}   •   IdentifiKte Events`;
    metaRow.getCell(1).font = { name: 'Segoe UI', size: 9.5, italic: true, color: { argb: 'FF475569' } };
    metaRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } }; // Slate 100
    metaRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    sheet.mergeCells(2, 1, 2, columnCount);

    // Row 3: Spacing Row
    const spacerRow = sheet.getRow(3);
    spacerRow.height = 10;

    // Row 4: Column Headers
    const headerRow = sheet.getRow(4);
    headerRow.height = 30;
    headers.forEach((header, index) => {
      const cell = headerRow.getCell(index + 1);
      cell.value = header;
      cell.font = { name: 'Segoe UI', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } }; // Royal Blue
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF1D4ED8' } },
        bottom: { style: 'medium', color: { argb: 'FF1E40AF' } },
        left: { style: 'thin', color: { argb: 'FF3B82F6' } },
        right: { style: 'thin', color: { argb: 'FF3B82F6' } },
      };
    });

    // Rows 5+: Data Rows
    allRows.forEach((rowObj, rowIndex) => {
      const dataRow = sheet.getRow(5 + rowIndex);
      dataRow.height = 24;
      const isEven = rowIndex % 2 === 0;
      const bgFill = isEven ? 'FFFFFFFF' : 'FFF8FAFC';

      headers.forEach((header, colIndex) => {
        const cell = dataRow.getCell(colIndex + 1);
        const value = rowObj[header];
        cell.value = value;
        cell.font = { name: 'Segoe UI', size: 10, color: { argb: 'FF1E293B' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgFill } };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        };

        const stringValue = String(value || '').trim();

        // Price formatting
        if (typeof value === 'number' || header.toLowerCase().includes('precio') || header.toLowerCase().includes('monto')) {
          if (typeof value === 'number') {
            cell.numFmt = headers.includes('Moneda') ? xlsxCurrency(rowObj.Moneda || 'ARS') : '$#,##0.00';
            cell.alignment = { vertical: 'middle', horizontal: 'right' };
          } else {
            cell.alignment = { vertical: 'middle', horizontal: 'right' };
          }
        }
        // Status pill highlight: Success (Pagado, Sí, Activo)
        else if (['Pagado', 'Sí', 'Activo'].includes(stringValue)) {
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FF166534' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        }
        // Status pill highlight: Warning (Pendiente)
        else if (['Pendiente'].includes(stringValue)) {
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FF854D0E' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF9C3' } };
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        }
        // Status pill highlight: Danger (Cancelado, Reembolsado, Inactivo, No, Fallido)
        else if (['Cancelado', 'Reembolsado', 'Inactivo', 'No', 'Fallido'].includes(stringValue)) {
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FF991B1B' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        }
        // Dates or short codes
        else if (
          header.toLowerCase().includes('fecha') ||
          header.toLowerCase().includes('check-in') ||
          header.toLowerCase().includes('actividad') ||
          header.toLowerCase().includes('rol') ||
          header.toLowerCase().includes('estado')
        ) {
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        }
        // Regular text
        else {
          cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
        }
      });
    });

    // Auto-calculate column widths
    headers.forEach((header, index) => {
      let maxLen = header.length;
      allRows.forEach((row) => {
        const valStr = String(row[header] || '');
        if (valStr.length > maxLen) maxLen = valStr.length;
      });
      sheet.getColumn(index + 1).width = Math.min(45, Math.max(16, maxLen + 4));
    });

    // Enable Excel auto-filters
    if (columnCount > 0) {
      sheet.autoFilter = {
        from: { row: 4, column: 1 },
        to: { row: 4, column: columnCount },
      };
    }

    await workbook.xlsx.write(res);
    return res.end();
  }

  // CSV Streaming Fallback
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.write('\ufeff');

  if (allRows.length > 0) {
    const headers = Object.keys(allRows[0]);
    res.write(headers.join(',') + '\n');
    const escapeCell = (value) => {
      const cell = safeSpreadsheetText(formatValue(value));
      const normalized = String(cell).replace(/[\r\n]+/g, ' ');
      if (/[",;]/.test(normalized)) return `"${normalized.replace(/"/g, '""')}"`;
      return normalized;
    };
    const lines = allRows.map((row) => headers.map((header) => escapeCell(row[header])).join(','));
    res.write(lines.join('\n') + '\n');
  }

  return res.end();
};

const normalizeQuery = (query = {}) => ({
  page: Math.max(1, Number(query.page) || 1),
  limit: Math.min(MAX_EXPORT_ROWS, Math.max(1, Number(query.limit) || DEFAULT_EXPORT_ROWS)),
  format: query.format === 'xlsx' ? 'xlsx' : 'csv',
  search: String(query.search || '').trim(),
  status: String(query.status || '').trim(),
  sort: String(query.sort || '').trim(),
  from: String(query.from || '').trim(),
  to: String(query.to || '').trim(),
});

const buildLikeClause = (fieldNames, value, params, idxRef) => {
  if (!value) return '';

  const placeholder = `$${idxRef.value++}`;
  params.push(`%${value}%`);
  return `(${fieldNames.map((field) => `${field} ILIKE ${placeholder}`).join(' OR ')})`;
};

const exportRegistrations = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const { page, limit, format, search, status, sort } = normalizeQuery(req.query);
    const offset = (page - 1) * limit;
    const params = [eventId];
    const idxRef = { value: 2 };
    const conditions = ['r.event_id = $1'];

    if (status) {
      conditions.push(`r.payment_status = $${idxRef.value++}`);
      params.push(status);
    }

    const searchClause = buildLikeClause(
      [
        'r.full_name',
        'r.email',
        'r.phone',
        'r.ticket_type',
        'r.qr_code',
        'COALESCE(r.notes, \'\')',
      ],
      search,
      params,
      idxRef
    );
    if (searchClause) conditions.push(searchClause);

    const sortMap = {
      created_at: 'r.created_at',
      full_name: 'r.full_name',
      email: 'r.email',
      payment_status: 'r.payment_status',
      checked_in: 'r.checked_in',
      ticket_price: 'r.ticket_price',
      paid_at: 'r.paid_at',
    };
    const sortColumn = sortMap[sort] || 'r.created_at';
    
    const limitIdx = idxRef.value++;
    const offsetIdx = idxRef.value++;

    const baseQuery = `
      SELECT
        r.id,
        r.full_name,
        r.email,
        r.phone,
        COALESCE(
          r.additional_data->>'document_number',
          r.additional_data->>'dni',
          r.additional_data->>'documento',
          r.additional_data->>'document'
        ) AS document_number,
        r.ticket_type,
        r.ticket_price,
        r.currency,
        r.payment_status,
        r.checked_in,
        r.checked_in_at,
        r.paid_at,
        r.created_at,
        r.qr_code,
        r.notes
      FROM registrations r
      WHERE ${conditions.join(' AND ')}
      ORDER BY ${sortColumn} DESC
      LIMIT $${limitIdx} OFFSET $${offsetIdx}
    `;

    const eventResult = await db.query(`
      SELECT e.name, e.start_date, e.location, COALESCE(o.name, '') AS organization_name,
        COALESCE(o.currency, 'ARS') AS currency
      FROM events e
      LEFT JOIN organizations o ON o.id = e.organization_id
      WHERE e.id = $1
      LIMIT 1
    `, [eventId]);
    const event = eventResult.rows[0] || { name: 'Evento', start_date: null, organization_name: '', currency: 'ARS' };

    const fetchChunk = async (chunkLimit, chunkOffset) => {
      const result = await db.query(baseQuery, [...params, chunkLimit, offset + chunkOffset]);
      return result.rows.map((row) => ({
        'Nombre completo': row.full_name,
        'Correo electrónico': row.email,
        'Teléfono': row.phone || '-',
        'Documento': row.document_number || '-',
        'Tipo de entrada': row.ticket_type || 'General',
        'Importe': row.ticket_price == null ? 0 : Number(row.ticket_price),
        'Moneda': row.currency || 'ARS',
        'Estado de pago': STATUS_TRANSLATIONS[row.payment_status] || row.payment_status || 'Pendiente',
        'Check-in': row.checked_in ? 'Sí' : 'No',
        'Fecha de check-in': formatDateTime(row.checked_in_at),
        'Fecha de registro': formatDateTime(row.created_at),
        'Notas': row.notes || '',
      }));
    };

    return sendDownloadStream(res, {
      fetchChunk,
      totalLimit: limit,
      sheetName: 'inscripciones',
      filenameBase: `inscripciones-${eventId}`,
      format,
      xlsxBuilder: (rows) => buildEventRegistrationsWorkbook({
        rows,
        event: {
          name: event.name || 'Evento',
          startDate: event.start_date,
          organizationName: event.organization_name,
          currency: event.currency || 'ARS',
        },
      }),
    });
  } catch (err) {
    next(err);
  }
};

const exportPayments = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const { page, limit, format, search, status, sort } = normalizeQuery(req.query);
    const offset = (page - 1) * limit;
    const params = [eventId];
    const idxRef = { value: 2 };
    const conditions = ['r.event_id = $1'];
    const paymentStatus = status || 'paid';
    conditions.push(`r.payment_status = $${idxRef.value++}`);
    params.push(paymentStatus);

    const searchClause = buildLikeClause(
      [
        'r.full_name',
        'r.email',
        'r.phone',
        'r.ticket_type',
        'r.payment_id',
        'r.qr_code',
      ],
      search,
      params,
      idxRef
    );
    if (searchClause) conditions.push(searchClause);

    const sortMap = {
      created_at: 'r.created_at',
      paid_at: 'r.paid_at',
      full_name: 'r.full_name',
      email: 'r.email',
      ticket_price: 'r.ticket_price',
    };
    const sortColumn = sortMap[sort] || 'r.paid_at';

    const limitIdx = idxRef.value++;
    const offsetIdx = idxRef.value++;

    const baseQuery = `
      SELECT
        r.id,
        r.full_name,
        r.email,
        r.phone,
        r.ticket_type,
        r.ticket_price,
        r.currency,
        r.payment_status,
        r.payment_id,
        r.paid_at,
        r.created_at,
        r.qr_code
      FROM registrations r
      WHERE ${conditions.join(' AND ')}
      ORDER BY ${sortColumn} DESC
      LIMIT $${limitIdx} OFFSET $${offsetIdx}
    `;

    const fetchChunk = async (chunkLimit, chunkOffset) => {
      const result = await db.query(baseQuery, [...params, chunkLimit, offset + chunkOffset]);
      return result.rows.map((row) => ({
        'Nombre Completo': row.full_name,
        'Correo Electrónico': row.email,
        'Teléfono': row.phone || '-',
        'Tipo de Entrada': row.ticket_type || 'General',
        'Monto': row.ticket_price == null ? 0 : Number(row.ticket_price),
        'Moneda': row.currency || 'ARS',
        'Estado de Pago': STATUS_TRANSLATIONS[row.payment_status] || row.payment_status || 'Pagado',
        'ID Transacción': row.payment_id || '-',
        'Fecha de Pago': formatDateTime(row.paid_at),
        'Fecha de Registro': formatDateTime(row.created_at),
      }));
    };

    return sendDownloadStream(res, {
      fetchChunk,
      totalLimit: limit,
      sheetName: 'pagos',
      filenameBase: `pagos-${eventId}`,
      format,
    });
  } catch (err) {
    next(err);
  }
};

const exportStaff = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const { page, limit, format, search, status } = normalizeQuery(req.query);
    const offset = (page - 1) * limit;
    const params = [eventId];
    const idxRef = { value: 2 };
    const conditions = ['s.event_id = $1'];

    if (status) {
      conditions.push(`s.status = $${idxRef.value++}`);
      params.push(status);
    }

    const searchClause = buildLikeClause(['s.full_name', 's.email', 's.role'], search, params, idxRef);
    if (searchClause) conditions.push(searchClause);

    const limitIdx = idxRef.value++;
    const offsetIdx = idxRef.value++;

    const baseQuery = `
      SELECT
        s.id,
        s.email,
        s.full_name,
        s.role,
        s.permissions,
        s.status,
        s.last_active,
        s.created_at,
        s.updated_at
      FROM staff s
      WHERE ${conditions.join(' AND ')}
      ORDER BY s.created_at ASC
      LIMIT $${limitIdx} OFFSET $${offsetIdx}
    `;

    const fetchChunk = async (chunkLimit, chunkOffset) => {
      const result = await db.query(baseQuery, [...params, chunkLimit, offset + chunkOffset]);
      return result.rows.map((row) => ({
        'Nombre Completo': row.full_name,
        'Correo Electrónico': row.email,
        'Rol': STATUS_TRANSLATIONS[row.role] || row.role || 'Staff',
        'Estado': STATUS_TRANSLATIONS[row.status] || row.status || 'Activo',
        'Última Actividad': formatDateTime(row.last_active),
        'Fecha Creación': formatDateTime(row.created_at),
      }));
    };

    return sendDownloadStream(res, {
      fetchChunk,
      totalLimit: limit,
      sheetName: 'staff',
      filenameBase: `staff-${eventId}`,
      format,
    });
  } catch (err) {
    next(err);
  }
};

const exportCheckins = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const { page, limit, format, search, from, to } = normalizeQuery(req.query);
    const offset = (page - 1) * limit;
    const params = [eventId];
    const idxRef = { value: 2 };
    const conditions = ['sc.event_id = $1'];

    if (from) {
      conditions.push(`sc.scanned_at >= $${idxRef.value++}`);
      params.push(from);
    }

    if (to) {
      conditions.push(`sc.scanned_at <= $${idxRef.value++}`);
      params.push(to);
    }

    const searchClause = buildLikeClause(
      [
        'reg.full_name',
        'reg.email',
        'reg.phone',
        'reg.ticket_type',
        'staff.full_name',
        'staff.email',
      ],
      search,
      params,
      idxRef
    );
    if (searchClause) conditions.push(searchClause);

    const limitIdx = idxRef.value++;
    const offsetIdx = idxRef.value++;

    const baseQuery = `
      SELECT
        sc.id,
        sc.scanned_at,
        sc.staff_id,
        staff.full_name AS staff_name,
        staff.email AS staff_email,
        reg.id AS registration_id,
        reg.full_name AS attendee_name,
        reg.email AS attendee_email,
        reg.phone AS attendee_phone,
        reg.ticket_type,
        reg.ticket_price,
        reg.payment_status,
        reg.checked_in,
        reg.checked_in_at
      FROM scans sc
      JOIN staff staff ON staff.id = sc.staff_id
      JOIN registrations reg ON reg.id = sc.registration_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY sc.scanned_at DESC
      LIMIT $${limitIdx} OFFSET $${offsetIdx}
    `;

    const fetchChunk = async (chunkLimit, chunkOffset) => {
      const result = await db.query(baseQuery, [...params, chunkLimit, offset + chunkOffset]);
      return result.rows.map((row) => ({
        'Asistente': row.attendee_name,
        'Correo Electrónico': row.attendee_email,
        'Teléfono': row.attendee_phone || '-',
        'Tipo de Entrada': row.ticket_type || 'General',
        'Precio': row.ticket_price == null ? 0 : Number(row.ticket_price),
        'Estado de Pago': STATUS_TRANSLATIONS[row.payment_status] || row.payment_status,
        'Escaneado Por (Staff)': row.staff_name,
        'Email Staff': row.staff_email,
        'Fecha y Hora Check-in': formatDateTime(row.scanned_at),
      }));
    };

    return sendDownloadStream(res, {
      fetchChunk,
      totalLimit: limit,
      sheetName: 'checkins',
      filenameBase: `checkins-${eventId}`,
      format,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  exportRegistrations,
  exportPayments,
  exportStaff,
  exportCheckins,
};
