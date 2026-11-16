const { syncRegistrationProfileNames } = require('../services/participantProfileNameService');
const ExcelJS = require('exceljs');
const db = require('../config/database');
const { logger } = require('../config/logger');
const { Readable } = require('stream');
const { randomUUID } = require('node:crypto');
const { MAX_ROWS, MAX_COLUMNS, MAX_CELL_CHARS } = require('../middleware/registrationImportUpload');
const { normalizeCardNumber, resolveImportCardProfiles } = require('../services/importCardProfiles');
const { AppError } = require('../middleware/errorHandler');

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
    let profilesCreated = 0;

    const emails = [];
    const fullNames = [];
    const phones = [];
    const ticketTypes = [];
    const ticketPrices = [];
    const paymentStatuses = [];
    const cardNumbers = [];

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
      cardNumbers.push(normalizeCardNumber(row.card_number ?? row.numero_carnet ?? row.carnet));
    }

    if (emails.length > 0) {
      const client = await db.pool.connect();
      try {
        await client.query('BEGIN');
        const organizationId = req.eventAccess?.organizationId || req.user?.organizationId;
        if (!organizationId) throw new Error('Organization context is required to import registrations');
        await client.query(
          `SELECT pg_advisory_xact_lock(hashtextextended($1 || ':' || candidate.email, 0))
           FROM (SELECT unnest($2::text[]) AS email ORDER BY email) candidate`,
          [eventId, emails]
        );
        const existingResult = await client.query(
          `SELECT email, participant_profile_id FROM registrations
           WHERE event_id = $1 AND email = ANY($2::text[])`,
          [eventId, emails]
        );
        const existingProfiles = new Map(existingResult.rows.map((row) => [row.email, row.participant_profile_id]));
        const cardProfiles = await resolveImportCardProfiles({ client, organizationId, cardNumbers });
        const existingEmails = new Set(existingResult.rows.map((row) => row.email));
        const identityIds = [];
        const profileIds = [];
        const profileNames = [];
        const profileEmails = [];
        const profilePhones = [];
        const participantProfileIds = emails.map((email, index) => {
          const selectedProfile = cardNumbers[index] ? cardProfiles.get(cardNumbers[index]) : null;
          if (existingProfiles.has(email)) {
            if (selectedProfile && selectedProfile !== existingProfiles.get(email)) throw new AppError('Una inscripción existente está vinculada a otro perfil. Corregí su vínculo explícitamente antes de importar.', 409, 'IMPORT_PROFILE_CONFLICT');
            return existingProfiles.get(email) || null;
          }
          if (selectedProfile) return selectedProfile;
          const identityId = randomUUID();
          const profileId = randomUUID();
          identityIds.push(identityId);
          profileIds.push(profileId);
          profileNames.push(fullNames[index]);
          profileEmails.push(email);
          profilePhones.push(phones[index]);
          profilesCreated++;
          return profileId;
        });

        if (identityIds.length > 0) {
          await client.query(
            `WITH people AS MATERIALIZED (
               SELECT * FROM unnest($1::uuid[], $2::uuid[], $3::text[], $4::text[], $5::text[])
                 AS p(identity_id, profile_id, full_name, email, phone)
             ), created_identities AS (
               INSERT INTO participant_identities (id, created_in_organization_id)
               SELECT identity_id, $6 FROM people RETURNING id
             ), created_profiles AS (
               INSERT INTO organization_participant_profiles (
                 id, organization_id, participant_identity_id, full_name, email, phone
               )
               SELECT p.profile_id, $6, i.id, p.full_name, p.email, p.phone
               FROM people p JOIN created_identities i ON i.id = p.identity_id
               RETURNING id
             ) SELECT COUNT(*)::int AS created FROM created_profiles`,
            [identityIds, profileIds, profileNames, profileEmails, profilePhones, organizationId]
          );
        }

        const result = await client.query(
          `INSERT INTO registrations (
             event_id, full_name, email, phone, ticket_type, ticket_price,
             payment_status, participant_profile_id, updated_at
           )
           SELECT $1, source.full_name, source.email, source.phone, source.ticket_type,
                  source.ticket_price, source.payment_status, source.participant_profile_id, NOW()
           FROM unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::numeric[], $7::text[], $8::uuid[])
             AS source(full_name, email, phone, ticket_type, ticket_price, payment_status, participant_profile_id)
           ON CONFLICT (event_id, email) WHERE deleted_at IS NULL
           DO UPDATE SET
             full_name = EXCLUDED.full_name,
             phone = COALESCE(EXCLUDED.phone, registrations.phone),
             ticket_type = COALESCE(EXCLUDED.ticket_type, registrations.ticket_type),
             ticket_price = COALESCE(EXCLUDED.ticket_price, registrations.ticket_price),
             payment_status = EXCLUDED.payment_status,
             participant_profile_id = COALESCE(registrations.participant_profile_id, EXCLUDED.participant_profile_id),
             updated_at = NOW()
           RETURNING email`,
          [eventId, fullNames, emails, phones, ticketTypes, ticketPrices, paymentStatuses, participantProfileIds]
        );
        await syncRegistrationProfileNames({ client, organizationId, profileIds: participantProfileIds.filter(Boolean) });
        for (const row of result.rows) {
          if (existingEmails.has(row.email)) updated++;
          else imported++;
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
    req.auditEventId = eventId;
    req.auditOrganizationId = req.eventAccess?.organizationId || req.user?.organizationId || null;
    req.auditDetails = { imported, updated, skipped, profiles_created: profilesCreated };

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

