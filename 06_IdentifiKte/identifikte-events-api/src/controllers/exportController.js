const ExcelJS = require('exceljs');
const path = require('path');
const db = require('../config/database');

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

const addSummaryMetric = (sheet, startColumn, label, value, detail, color = XLSX_COLORS.primary) => {
  sheet.mergeCells(8, startColumn, 8, startColumn + 2);
  sheet.mergeCells(9, startColumn, 10, startColumn + 2);
  sheet.mergeCells(11, startColumn, 11, startColumn + 2);
  for (let row = 8; row <= 11; row += 1) {
    for (let column = startColumn; column <= startColumn + 2; column += 1) {
      const cell = sheet.getCell(row, column);
      cell.fill = xlsxFill(XLSX_COLORS.surfaceAlt);
      cell.border = xlsxBorder();
    }
  }
  const labelCell = sheet.getCell(8, startColumn);
  labelCell.value = label;
  labelCell.font = { name: 'Aptos', size: 10, bold: true, color: { argb: XLSX_COLORS.muted } };
  labelCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  const valueCell = sheet.getCell(9, startColumn);
  valueCell.value = value;
  valueCell.font = { name: 'Aptos Display', size: 22, bold: true, color: { argb: color } };
  valueCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  const detailCell = sheet.getCell(11, startColumn);
  detailCell.value = detail;
  detailCell.font = { name: 'Aptos', size: 9, color: { argb: XLSX_COLORS.muted } };
  detailCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
};

const styleDetailSheet = (sheet, rows) => {
  const headers = rows.length > 0 ? Object.keys(rows[0]) : ['Información'];
  sheet.views = [{ state: 'frozen', xSplit: 0, ySplit: 5, showGridLines: false }];
  sheet.mergeCells(1, 1, 1, headers.length);
  const title = sheet.getCell('A1');
  title.value = `IdentifiKte  |  ${REPORT_TITLES.inscripciones.replace('IdentifiKte  |  ', '')}`;
  title.font = { name: 'Aptos Display', size: 18, bold: true, color: { argb: XLSX_COLORS.text } };
  title.fill = xlsxFill(XLSX_COLORS.ink);
  title.alignment = { vertical: 'middle', indent: 1 };
  sheet.getRow(1).height = 34;
  sheet.mergeCells(2, 1, 2, headers.length);
  const metadata = sheet.getCell('A2');
  metadata.value = `Listado operativo · ${rows.length.toLocaleString('es-AR')} registros · Generado el ${formatDateTime(new Date())}`;
  metadata.font = { name: 'Aptos', size: 10, color: { argb: XLSX_COLORS.muted } };
  metadata.fill = xlsxFill(XLSX_COLORS.surface);
  metadata.alignment = { vertical: 'middle', indent: 1 };
  sheet.getRow(2).height = 22;
  sheet.getRow(3).height = 9;

  const headerRow = sheet.getRow(4);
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
    const row = sheet.getRow(5 + rowIndex);
    row.height = 22;
    headers.forEach((header, columnIndex) => {
      const cell = row.getCell(columnIndex + 1);
      const value = rowObj[header];
      const normalized = String(value || '').trim();
      cell.value = value;
      cell.font = { name: 'Aptos', size: 10, color: { argb: 'FF15232B' } };
      cell.fill = xlsxFill(rowIndex % 2 ? 'FFF4F8F9' : 'FFFFFFFF');
      cell.border = xlsxBorder('FFD8E2E6');
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
      if (typeof value === 'number') {
        cell.numFmt = xlsxCurrency('ARS');
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      } else if (['Pagado', 'Sí', 'Activo'].includes(normalized)) {
        cell.font = { name: 'Aptos', size: 10, bold: true, color: { argb: 'FF087A55' } };
        cell.fill = xlsxFill('FFDDF8EB');
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (['Pendiente'].includes(normalized)) {
        cell.font = { name: 'Aptos', size: 10, bold: true, color: { argb: 'FF8B5A00' } };
        cell.fill = xlsxFill('FFFFF1CC');
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (['Cancelado', 'Reembolsado', 'Inactivo', 'No', 'Fallido'].includes(normalized)) {
        cell.font = { name: 'Aptos', size: 10, bold: true, color: { argb: 'FFB42318' } };
        cell.fill = xlsxFill('FFFFE4E1');
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (header.toLowerCase().includes('fecha') || header === 'Check-in') {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      }
    });
  });
  headers.forEach((header, index) => {
    const longest = Math.max(header.length, ...rows.map((row) => String(row[header] || '').length));
    sheet.getColumn(index + 1).width = Math.min(42, Math.max(14, longest + 3));
  });
  sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: headers.length } };
};

const buildEventRegistrationsWorkbook = async ({ rows, event }) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'IdentifiKte';
  workbook.company = 'IdentifiKte';
  workbook.created = new Date();
  workbook.subject = `Reporte del evento ${event.name}`;
  workbook.title = `Reporte del evento · ${event.name}`;

  const summary = workbook.addWorksheet('Resumen', { views: [{ showGridLines: false }] });
  summary.properties.defaultRowHeight = 19;
  [5, 16, 16, 5, 16, 16, 5, 16, 16, 5, 16, 16].forEach((width, index) => { summary.getColumn(index + 1).width = width; });
  for (let row = 1; row <= 5; row += 1) for (let column = 1; column <= 12; column += 1) summary.getCell(row, column).fill = xlsxFill(XLSX_COLORS.ink);
  summary.mergeCells('A1:L1');
  summary.mergeCells('B2:L2');
  summary.mergeCells('B3:L3');
  summary.mergeCells('B4:L4');
  const title = summary.getCell('B2');
  title.value = 'Reporte del evento';
  title.font = { name: 'Aptos Display', size: 28, bold: true, color: { argb: XLSX_COLORS.text } };
  const subtitle = summary.getCell('B3');
  subtitle.value = event.name;
  subtitle.font = { name: 'Aptos Display', size: 15, bold: true, color: { argb: XLSX_COLORS.primary } };
  const meta = summary.getCell('B4');
  meta.value = `${event.organizationName || 'IdentifiKte'} · ${event.startDate ? formatDateTime(event.startDate).slice(0, 10) : 'Fecha a confirmar'} · Generado el ${formatDateTime(new Date())}`;
  meta.font = { name: 'Aptos', size: 10, color: { argb: XLSX_COLORS.muted } };
  try {
    const logoId = workbook.addImage({ filename: XLSX_LOGO_PATH, extension: 'png' });
    summary.addImage(logoId, { tl: { col: 0.35, row: 0.35 }, ext: { width: 160, height: 45 } });
  } catch (_) { /* The workbook remains valid if the optional logo asset is unavailable. */ }
  summary.getRow(1).height = 24;
  summary.getRow(2).height = 30;
  summary.getRow(3).height = 24;

  const paidRows = rows.filter((row) => row['Estado de Pago'] === 'Pagado');
  const checkedInRows = rows.filter((row) => row['Check-in'] === 'Sí');
  const processedVolume = paidRows.reduce((total, row) => total + Number(row.Precio || 0), 0);
  addSummaryMetric(summary, 1, 'INSCRIPCIONES', rows.length, 'Personas registradas');
  addSummaryMetric(summary, 4, 'ENTRADAS PAGADAS', paidRows.length, `${rows.length ? ((paidRows.length / rows.length) * 100).toFixed(1) : '0.0'}% del total`, XLSX_COLORS.primary);
  addSummaryMetric(summary, 7, 'CHECK-INS', checkedInRows.length, `${rows.length ? ((checkedInRows.length / rows.length) * 100).toFixed(1) : '0.0'}% de las inscripciones`, XLSX_COLORS.violet);
  addSummaryMetric(summary, 10, 'VOLUMEN PROCESADO', processedVolume, 'Pagos confirmados', XLSX_COLORS.primary);
  summary.getCell('J9').numFmt = xlsxCurrency(event.currency || 'ARS');

  summary.mergeCells('A14:F14');
  summary.getCell('A14').value = 'Resumen por tipo de entrada';
  summary.getCell('A14').font = { name: 'Aptos Display', size: 15, bold: true, color: { argb: XLSX_COLORS.text } };
  summary.getCell('A14').fill = xlsxFill(XLSX_COLORS.surface);
  summary.mergeCells('A15:F15');
  summary.getCell('A15').value = 'Desglose calculado a partir de las inscripciones incluidas en esta exportación.';
  summary.getCell('A15').font = { name: 'Aptos', size: 9, color: { argb: XLSX_COLORS.muted } };
  summary.getCell('A15').fill = xlsxFill(XLSX_COLORS.surface);
  const ticketGroups = new Map();
  rows.forEach((row) => {
    const key = row['Tipo de Entrada'] || 'General';
    const current = ticketGroups.get(key) || { type: key, issued: 0, paid: 0, checkedIn: 0, revenue: 0 };
    current.issued += 1;
    if (row['Estado de Pago'] === 'Pagado') { current.paid += 1; current.revenue += Number(row.Precio || 0); }
    if (row['Check-in'] === 'Sí') current.checkedIn += 1;
    ticketGroups.set(key, current);
  });
  const ticketHeaders = ['Tipo', 'Emitidas', 'Pagadas', 'Check-in', 'Ingresos'];
  ticketHeaders.forEach((header, index) => {
    const cell = summary.getCell(17, index + 1);
    cell.value = header; cell.font = { name: 'Aptos', size: 10, bold: true, color: { argb: XLSX_COLORS.text } }; cell.fill = xlsxFill('FF0E5B68'); cell.alignment = { vertical: 'middle', horizontal: index ? 'center' : 'left' }; cell.border = xlsxBorder();
  });
  [...ticketGroups.values()].forEach((group, index) => {
    const row = summary.getRow(18 + index);
    [group.type, group.issued, group.paid, group.checkedIn, group.revenue].forEach((value, column) => {
      const cell = row.getCell(column + 1); cell.value = value; cell.font = { name: 'Aptos', size: 10, color: { argb: XLSX_COLORS.text } }; cell.fill = xlsxFill(index % 2 ? 'FF102F3D' : XLSX_COLORS.surface); cell.border = xlsxBorder(); cell.alignment = { vertical: 'middle', horizontal: column ? 'center' : 'left' };
      if (column === 4) cell.numFmt = xlsxCurrency(event.currency || 'ARS');
    });
  });
  const totalRow = summary.getRow(18 + ticketGroups.size);
  ['Total', rows.length, paidRows.length, checkedInRows.length, processedVolume].forEach((value, column) => {
    const cell = totalRow.getCell(column + 1); cell.value = value; cell.font = { name: 'Aptos', size: 11, bold: true, color: { argb: XLSX_COLORS.primary } }; cell.fill = xlsxFill('FF123C49'); cell.border = xlsxBorder(XLSX_COLORS.primary); cell.alignment = { vertical: 'middle', horizontal: column ? 'center' : 'left' }; if (column === 4) cell.numFmt = xlsxCurrency(event.currency || 'ARS');
  });
  summary.getColumn(1).width = 25; summary.getColumn(2).width = 14; summary.getColumn(3).width = 14; summary.getColumn(4).width = 14; summary.getColumn(5).width = 22;
  summary.mergeCells('A25:L25');
  summary.getCell('A25').value = 'IdentifiKte · Reporte operativo generado con datos reales del evento.';
  summary.getCell('A25').font = { name: 'Aptos', size: 9, italic: true, color: { argb: XLSX_COLORS.muted } };

  const registrations = workbook.addWorksheet('Inscripciones');
  styleDetailSheet(registrations, rows);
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
            cell.numFmt = '$#,##0.00';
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
      const cell = formatValue(value);
      const normalized = String(cell).replace(/\r?\n/g, ' ');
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
        r.ticket_type,
        r.ticket_price,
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
        'Nombre Completo': row.full_name,
        'Correo Electrónico': row.email,
        'Teléfono': row.phone || '-',
        'Tipo de Entrada': row.ticket_type || 'General',
        'Precio': row.ticket_price == null ? 0 : Number(row.ticket_price),
        'Estado de Pago': STATUS_TRANSLATIONS[row.payment_status] || row.payment_status || 'Pendiente',
        'Check-in': row.checked_in ? 'Sí' : 'No',
        'Fecha Check-in': formatDateTime(row.checked_in_at),
        'Fecha Registro': formatDateTime(row.created_at),
        'Fecha Pago': formatDateTime(row.paid_at),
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
