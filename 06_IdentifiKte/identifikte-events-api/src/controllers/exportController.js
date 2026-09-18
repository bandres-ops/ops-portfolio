const ExcelJS = require('exceljs');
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
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  
  // Format to YYYY-MM-DD HH:mm for better readability in Excel
  const pad = (n) => String(n).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  
  return `${year}-${month}-${day} ${hours}:${minutes}`;
};

const STATUS_TRANSLATIONS = {
  paid: 'Pagado',
  pending: 'Pendiente',
  refunded: 'Reembolsado',
  cancelled: 'Cancelado'
};

const formatValue = (value) => {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return String(value);
};

const sendDownloadStream = async (res, { fetchChunk, totalLimit, sheetName, filenameBase, format }) => {
  const safeBase = sanitizeFilenamePart(filenameBase);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `${safeBase}-${stamp}.${format === 'xlsx' ? 'xlsx' : 'csv'}`;

  if (format === 'xlsx') {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    
    const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: res, useStyles: false, useSharedStrings: false });
    const sheet = workbook.addWorksheet(sheetName.slice(0, 31));
    let fetched = 0;
    let headersSet = false;

    while (fetched < totalLimit) {
      const limit = Math.min(CHUNK_SIZE, totalLimit - fetched);
      const rows = await fetchChunk(limit, fetched);
      if (!rows || rows.length === 0) break;

      if (!headersSet) {
        sheet.columns = Object.keys(rows[0]).map(key => ({ header: key, key: key }));
        headersSet = true;
      }
      
      for (const row of rows) {
        sheet.addRow(row).commit();
      }

      fetched += rows.length;
      if (rows.length < limit) break;
    }

    sheet.commit();
    await workbook.commit();
    return res.end();
  }

  // CSV Streaming
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.write('\ufeff');

  let fetched = 0;
  let headersWritten = false;

  const escapeCell = (value) => {
    const cell = formatValue(value);
    const normalized = String(cell).replace(/\r?\n/g, ' ');
    if (/[",;]/.test(normalized)) return `"${normalized.replace(/"/g, '""')}"`;
    return normalized;
  };

  while (fetched < totalLimit) {
    const limit = Math.min(CHUNK_SIZE, totalLimit - fetched);
    const rows = await fetchChunk(limit, fetched);
    if (!rows || rows.length === 0) break;

    const headers = Object.keys(rows[0]);
    if (!headersWritten) {
      res.write(headers.join(',') + '\n');
      headersWritten = true;
    }

    const lines = rows.map((row) => headers.map((header) => escapeCell(row[header])).join(','));
    res.write(lines.join('\n') + '\n');

    fetched += rows.length;
    if (rows.length < limit) break;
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

    const fetchChunk = async (chunkLimit, chunkOffset) => {
      const result = await db.query(baseQuery, [...params, chunkLimit, offset + chunkOffset]);
      return result.rows.map((row) => ({
        nombre: row.full_name,
        email: row.email,
        telefono: row.phone || '',
        tipo_entrada: row.ticket_type || '',
        precio: row.ticket_price == null ? '' : Number(row.ticket_price),
        estado_pago: STATUS_TRANSLATIONS[row.payment_status] || row.payment_status,
        check_in: row.checked_in ? 'Sí' : 'No',
        check_in_en: formatDateTime(row.checked_in_at),
        creado_en: formatDateTime(row.created_at),
        pagado_en: formatDateTime(row.paid_at),
        notas: row.notes || '',
      }));
    };

    return sendDownloadStream(res, {
      fetchChunk,
      totalLimit: limit,
      sheetName: 'inscripciones',
      filenameBase: `inscripciones-${eventId}`,
      format,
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
        id: row.id,
        nombre: row.full_name,
        email: row.email,
        telefono: row.phone || '',
        tipo_entrada: row.ticket_type || '',
        precio: row.ticket_price == null ? '' : Number(row.ticket_price),
        estado_pago: row.payment_status,
        payment_id: row.payment_id || '',
        pagado_en: formatDateTime(row.paid_at),
        creado_en: formatDateTime(row.created_at),
        qr_code: row.qr_code || '',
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
        s.updated_at,
        (SELECT row_to_json(loc) FROM (
           SELECT latitude, longitude, accuracy, timestamp
           FROM staff_locations sl
           WHERE sl.staff_id = s.id
           ORDER BY sl.timestamp DESC
           LIMIT 1
         ) loc) AS last_location
      FROM staff s
      WHERE ${conditions.join(' AND ')}
      ORDER BY s.created_at ASC
      LIMIT $${limitIdx} OFFSET $${offsetIdx}
    `;

    const fetchChunk = async (chunkLimit, chunkOffset) => {
      const result = await db.query(baseQuery, [...params, chunkLimit, offset + chunkOffset]);
      return result.rows.map((row) => ({
        id: row.id,
        nombre: row.full_name,
        email: row.email,
        rol: row.role,
        estado: row.status,
        permisos: formatValue(row.permissions),
        ultima_actividad: formatDateTime(row.last_active),
        creado_en: formatDateTime(row.created_at),
        actualizado_en: formatDateTime(row.updated_at),
        ultima_ubicacion: formatValue(row.last_location),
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
        'reg.qr_code',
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
        reg.checked_in_at,
        reg.qr_code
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
        id: row.id,
        escaneado_en: formatDateTime(row.scanned_at),
        staff: row.staff_name,
        staff_email: row.staff_email,
        registration_id: row.registration_id,
        asistente: row.attendee_name,
        email: row.attendee_email,
        telefono: row.attendee_phone || '',
        tipo_entrada: row.ticket_type || '',
        precio: row.ticket_price == null ? '' : Number(row.ticket_price),
        estado_pago: row.payment_status,
        checked_in: row.checked_in ? 'si' : 'no',
        checked_in_at: formatDateTime(row.checked_in_at),
        qr_code: row.qr_code || '',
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
