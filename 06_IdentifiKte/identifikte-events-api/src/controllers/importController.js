const ExcelJS = require('exceljs');
const db = require('../config/database');
const { logger } = require('../config/logger');
const { Readable } = require('stream');
const { MAX_ROWS, MAX_COLUMNS, MAX_CELL_CHARS } = require('../middleware/registrationImportUpload');

async function importRegistrations(req, res, next) {
  try {
    const { eventId } = req.params;
    const file = req.file;

    if (!file) {
      return res.status(400).json({ error: { message: 'No se subió ningún archivo.' } });
    }

    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(file.buffer);
    } catch (err) {
      try {
        const stream = Readable.from(file.buffer);
        await workbook.csv.read(stream);
      } catch (err2) {
        return res.status(400).json({ error: { message: 'El archivo no tiene un formato válido (.csv, .xlsx).' } });
      }
    }

    const worksheet = workbook.worksheets[0];
    if (!worksheet || worksheet.rowCount <= 1 || worksheet.rowCount > MAX_ROWS || worksheet.columnCount > MAX_COLUMNS) {
      return res.status(400).json({ error: { message: 'El archivo está vacío o no tiene encabezados.' } });
    }

    let invalidCell = false;
    worksheet.eachRow((row) => row.eachCell({ includeEmpty: false }, (cell) => {
      const value = typeof cell.value === 'string' ? cell.value : cell.value?.text;
      if (typeof value === 'string' && value.length > MAX_CELL_CHARS) invalidCell = true;
    }));
    if (invalidCell) return res.status(400).json({ error: { message: 'El archivo supera los límites permitidos.' } });

    const rawData = [];
    // ExcelJS is 1-indexed, and arrays returned by .values also have empty 0th element
    const headersRow = worksheet.getRow(1).values;
    const headers = headersRow.slice(1).map(h => typeof h === 'object' ? h?.richText?.[0]?.text : h);

    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const rowData = {};
      const rowValues = row.values.slice(1);
      headers.forEach((header, index) => {
        if (header) {
          const val = rowValues[index];
          rowData[header] = typeof val === 'object' ? (val?.richText?.[0]?.text || val?.text || val?.result || val) : val;
        }
      });
      rawData.push(rowData);
    });

    if (!rawData || rawData.length === 0) {
      return res.status(400).json({ error: { message: 'El archivo no tiene datos.' } });
    }

    // Clean up headers (lowercase, trim)
    const data = rawData.map(row => {
      const cleanRow = {};
      for (const [key, value] of Object.entries(row)) {
        const cleanKey = key.trim().toLowerCase();
        // If it's a string, trim it
        cleanRow[cleanKey] = typeof value === 'string' ? value.trim() : value;
      }
      return cleanRow;
    });

    let imported = 0;
    let updated = 0;
    let skipped = 0;

    const emails = [];
    const fullNames = [];
    const phones = [];
    const ticketTypes = [];
    const ticketPrices = [];
    const paymentStatuses = [];

    for (const row of data) {
      // Find email column
      const email = row.email || row.correo || row['correo electrónico'] || row['mail'];
      // Find name column
      const fullName = row.full_name || row.nombre || row['nombre completo'] || row.name;

      if (!email || !fullName) {
        skipped++;
        continue;
      }

      const phone = row.phone || row.telefono || row.teléfono || row.celular || null;
      const ticketType = row.ticket_type || row.tipo || row['tipo de entrada'] || null;
      let ticketPrice = row.ticket_price || row.precio || row.price || 0;
      if (isNaN(parseFloat(ticketPrice))) ticketPrice = 0;
      
      let paymentStatus = row.payment_status || row.estado_pago || row.estado || 'pending';
      paymentStatus = String(paymentStatus).toLowerCase();
      if (['pagado', 'paid', 'approved', 'aprobado'].includes(paymentStatus)) paymentStatus = 'paid';
      else if (['refunded', 'reembolsado', 'reembolso'].includes(paymentStatus)) paymentStatus = 'refunded';
      else paymentStatus = 'pending';

      emails.push(email);
      fullNames.push(fullName);
      phones.push(phone);
      ticketTypes.push(ticketType);
      ticketPrices.push(parseFloat(ticketPrice));
      paymentStatuses.push(paymentStatus);
    }

    if (emails.length > 0) {
      const client = await db.pool.connect();
      try {
        await client.query('BEGIN');
        
        const query = `
          INSERT INTO registrations (event_id, full_name, email, phone, ticket_type, ticket_price, payment_status, updated_at)
          SELECT $1, unnest($2::text[]), unnest($3::text[]), unnest($4::text[]), unnest($5::text[]), unnest($6::numeric[]), unnest($7::text[]), NOW()
          ON CONFLICT (event_id, email)
          DO UPDATE SET
            full_name = EXCLUDED.full_name,
            phone = COALESCE(EXCLUDED.phone, registrations.phone),
            ticket_type = COALESCE(EXCLUDED.ticket_type, registrations.ticket_type),
            ticket_price = COALESCE(EXCLUDED.ticket_price, registrations.ticket_price),
            payment_status = EXCLUDED.payment_status,
            updated_at = NOW()
          RETURNING (xmax = 0) AS is_insert;
        `;
        
        const result = await client.query(query, [
          eventId,
          fullNames,
          emails,
          phones,
          ticketTypes,
          ticketPrices,
          paymentStatuses
        ]);

        for (const row of result.rows) {
          if (row.is_insert) imported++;
          else updated++;
        }

        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }

    logger.info({ eventId, imported, updated, skipped }, 'Registrations imported');

    res.json({
      data: {
        imported,
        updated,
        skipped,
        message: `Importación exitosa. Creados: ${imported}, Actualizados: ${updated}, Omitidos: ${skipped}.`
      }
    });
  } catch (error) {
    logger.error({ error: error.message, stack: error.stack }, 'Error importing registrations');
    next(error);
  }
}

module.exports = {
  importRegistrations
};
