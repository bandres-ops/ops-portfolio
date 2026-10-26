const crypto = require('node:crypto');
const { recordReconciliationAdjustment } = require('./financialLedgerService');

const REQUIRED_COLUMNS = [
  'SOURCE_ID', 'USER_ID', 'EXTERNAL_REFERENCE', 'TRANSACTION_TYPE',
  'TRANSACTION_AMOUNT', 'TRANSACTION_CURRENCY', 'TRANSACTION_DATE',
  'SETTLEMENT_NET_AMOUNT', 'SETTLEMENT_CURRENCY', 'SETTLEMENT_DATE', 'MKP_FEE_AMOUNT',
];

const parseCsv = (input) => {
  const text = Buffer.isBuffer(input) ? input.toString('utf8').replace(/^\uFEFF/, '') : String(input || '').replace(/^\uFEFF/, '');
  if (!text.trim() || text.length > 5 * 1024 * 1024) throw Object.assign(new Error('El archivo está vacío o supera el límite permitido.'), { status: 400 });
  const rows = [];
  let row = []; let cell = ''; let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell.length === 0) quoted = true;
    else if (char === ';' || char === ',') {
      // MP settlement exports are semicolon separated. A comma-only file is also accepted.
      if (char === ',' && text.includes(';')) cell += char;
      else { row.push(cell.trim()); cell = ''; }
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell.trim()); cell = '';
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else cell += char;
  }
  if (quoted) throw Object.assign(new Error('El CSV tiene una celda entrecomillada sin cerrar.'), { status: 400 });
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  if (rows.length < 2 || rows.length > 5001) throw Object.assign(new Error('El reporte debe contener entre 1 y 5.000 movimientos.'), { status: 400 });
  const headers = rows.shift().map((header) => header.trim().toUpperCase());
  const missing = REQUIRED_COLUMNS.filter((column) => !headers.includes(column));
  if (missing.length) throw Object.assign(new Error(`El reporte no tiene las columnas requeridas: ${missing.join(', ')}.`), { status: 400 });
  const index = Object.fromEntries(headers.map((header, i) => [header, i]));
  return rows.map((values, rowIndex) => {
    const get = (key) => String(values[index[key]] || '').trim();
    const decimal = (value, field, required = true) => {
      if (!value && !required) return null;
      const normalized = value.replace(/\s/g, '').replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(',', '.');
      if (!/^-?\d+(?:\.\d{1,2})?$/.test(normalized)) throw Object.assign(new Error(`Importe inválido en la fila ${rowIndex + 2} (${field}).`), { status: 400 });
      if (!Number.isSafeInteger(Math.round(Number(normalized) * 100))) throw Object.assign(new Error(`El importe supera la precisión segura en la fila ${rowIndex + 2} (${field}).`), { status: 400 });
      return normalized;
    };
    const date = (value, field) => {
      if (!value || Number.isNaN(Date.parse(value))) throw Object.assign(new Error(`Fecha inválida en la fila ${rowIndex + 2} (${field}).`), { status: 400 });
      return new Date(value).toISOString();
    };
    return {
      sourceId: get('SOURCE_ID'), sellerId: get('USER_ID'), externalReference: get('EXTERNAL_REFERENCE'),
      transactionType: get('TRANSACTION_TYPE').toUpperCase(),
      transactionAmount: decimal(get('TRANSACTION_AMOUNT'), 'TRANSACTION_AMOUNT'),
      transactionCurrency: get('TRANSACTION_CURRENCY').toUpperCase(),
      transactionDate: date(get('TRANSACTION_DATE'), 'TRANSACTION_DATE'),
      settlementNetAmount: decimal(get('SETTLEMENT_NET_AMOUNT'), 'SETTLEMENT_NET_AMOUNT', false),
      settlementCurrency: get('SETTLEMENT_CURRENCY').toUpperCase(),
      settlementDate: get('SETTLEMENT_DATE') ? date(get('SETTLEMENT_DATE'), 'SETTLEMENT_DATE') : null,
      marketplaceFeeAmount: decimal(get('MKP_FEE_AMOUNT'), 'MKP_FEE_AMOUNT', false) || '0',
    };
  });
};

const movementHash = (organizationId, movement) => crypto.createHash('sha256').update([
  organizationId, movement.sellerId, movement.sourceId, movement.externalReference,
  movement.transactionType, movement.transactionCurrency,
  movement.transactionDate,
].join('|')).digest('hex');
const payloadHash = (organizationId, movement) => crypto.createHash('sha256').update([
  organizationId, movement.sellerId, movement.sourceId, movement.externalReference,
  movement.transactionType, movement.transactionAmount, movement.transactionCurrency,
  movement.transactionDate, movement.settlementNetAmount, movement.settlementCurrency,
  movement.settlementDate, movement.marketplaceFeeAmount,
].join('|')).digest('hex');

const importSettlementCsv = async ({ client, organizationId, actorId, buffer }) => {
  const movements = parseCsv(buffer).sort((left, right) => Date.parse(left.transactionDate) - Date.parse(right.transactionDate));
  const seller = await client.query('SELECT mp_user_id FROM billing_details WHERE organization_id=$1', [organizationId]);
  const sellerId = seller.rows[0]?.mp_user_id == null ? null : String(seller.rows[0].mp_user_id);
  if (!sellerId) throw Object.assign(new Error('Conectá la cuenta de Mercado Pago antes de importar un reporte.'), { status: 409 });
  if (movements.some((movement) => !movement.sellerId || movement.sellerId !== sellerId)) {
    throw Object.assign(new Error('El reporte contiene un vendedor distinto de la cuenta de Mercado Pago conectada. No se importó ninguna fila.'), { status: 409 });
  }
  const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');
  const existing = await client.query('SELECT id,total_rows,matched_rows,pending_rows FROM mercadopago_fee_report_imports WHERE organization_id=$1 AND file_sha256=$2', [organizationId, fileHash]);
  if (existing.rowCount) return { ...existing.rows[0], duplicateFile: true };
  const created = await client.query(`INSERT INTO mercadopago_fee_report_imports (organization_id,uploaded_by,file_sha256,format,total_rows)
    VALUES ($1,$2,$3,'account_settlement_v1',$4) ON CONFLICT (organization_id,file_sha256) DO NOTHING RETURNING id`, [organizationId, actorId, fileHash, movements.length]);
  if (!created.rowCount) {
    const duplicateImport = await client.query('SELECT id,total_rows AS "totalRows",matched_rows AS "matchedRows",pending_rows AS "pendingRows" FROM mercadopago_fee_report_imports WHERE organization_id=$1 AND file_sha256=$2', [organizationId, fileHash]);
    return { ...duplicateImport.rows[0], duplicateFile: true };
  }
  const importId = created.rows[0].id;
  let matchedRows = 0; let pendingRows = 0;
  const seenHashes = new Map();
  const duplicateIndexes = new Set();
  const conflictIndexes = new Set();
  movements.forEach((movement, index) => {
    const hash = movementHash(organizationId, movement); const payload = payloadHash(organizationId, movement);
    if (!seenHashes.has(hash)) seenHashes.set(hash, { payload, index });
    else if (seenHashes.get(hash).payload === payload) duplicateIndexes.add(index);
    else { conflictIndexes.add(index); conflictIndexes.add(seenHashes.get(hash).index); }
  });
  for (const [movementIndex, movement] of movements.entries()) {
    const hash = movementHash(organizationId, movement);
    const payload = payloadHash(organizationId, movement);
    const supportedType = ['SETTLEMENT', 'REFUND', 'CHARGEBACK'].includes(movement.transactionType);
    let registration = null;
    {
      const match = await client.query(`SELECT r.id,r.event_id,r.organization_id,r.currency,r.payment_provider,r.provider_payment_id,r.payment_id,
          COALESCE(r.buyer_total,r.ticket_price)::numeric AS expected_amount
        FROM registrations_base r WHERE r.organization_id=$1 AND LOWER(r.payment_provider)='mercadopago'
          AND (($2<>'' AND (r.provider_payment_id=$2 OR r.payment_id=$2)) OR ($3<>'' AND r.id::text=$3))
        ORDER BY CASE WHEN r.id::text=$3 THEN 0 ELSE 1 END LIMIT 2`, [organizationId, movement.sourceId, movement.externalReference]);
      if (match.rowCount === 1 || (match.rowCount > 1 && match.rows[0].id.toString() === movement.externalReference && match.rows[1].id.toString() !== movement.externalReference)) registration = match.rows[0];
    }
    const priorMatch = await client.query("SELECT payload_hash FROM mercadopago_fee_report_movements WHERE organization_id=$1 AND movement_hash=$2 AND match_status='matched' LIMIT 1", [organizationId, hash]);
    const conflictingPayload = conflictIndexes.has(movementIndex) || (priorMatch.rowCount > 0 && priorMatch.rows[0].payload_hash !== payload);
    const duplicate = !conflictingPayload && (duplicateIndexes.has(movementIndex) || (priorMatch.rowCount > 0 && priorMatch.rows[0].payload_hash === payload));
    let amountConsistent = false;
    let matchReason = conflictingPayload ? 'report_conflict' : duplicate ? 'duplicate' : !supportedType ? 'unsupported_transaction' : !registration ? 'payment_not_found' : null;
    if (!conflictingPayload && registration && supportedType && (registration.currency?.toUpperCase() !== movement.transactionCurrency || movement.settlementCurrency !== movement.transactionCurrency)) matchReason = 'currency_mismatch';
    if (registration && supportedType && !matchReason) {
      const absoluteAmountCents = Math.round(Math.abs(Number(movement.transactionAmount)) * 100);
      const expectedCents = Math.round(Number(registration.expected_amount) * 100);
      if (movement.transactionType === 'SETTLEMENT') amountConsistent = absoluteAmountCents === expectedCents;
      else if (absoluteAmountCents > 0 && absoluteAmountCents <= expectedCents) {
        const priorReversals = await client.query(`SELECT COALESCE(SUM(ABS(transaction_amount)) FILTER (WHERE transaction_type IN ('REFUND','CHARGEBACK')),0) AS amount,
            COUNT(*) FILTER (WHERE transaction_type='SETTLEMENT')::int AS settlement_count
          FROM mercadopago_fee_report_movements WHERE organization_id=$1 AND registration_id=$2 AND match_status='matched'
          AND transaction_type IN ('SETTLEMENT','REFUND','CHARGEBACK')`, [organizationId, registration.id]);
        const hasSettlement = Number(priorReversals.rows[0]?.settlement_count || 0) > 0;
        const withinPaidAmount = Math.round(Number(priorReversals.rows[0]?.amount || 0) * 100) + absoluteAmountCents <= expectedCents;
        amountConsistent = hasSettlement && withinPaidAmount;
        if (!hasSettlement) matchReason = 'settlement_not_found';
        else if (!withinPaidAmount) matchReason = 'reversal_exceeds_payment';
      }
      if (!amountConsistent && !matchReason) matchReason = 'amount_mismatch';
    }
    const matched = Boolean(registration && supportedType && !duplicate && amountConsistent);
    const status = duplicate ? 'duplicate' : matched ? 'matched' : supportedType ? 'pending' : 'unsupported';
    if (matched) await client.query(`UPDATE mercadopago_fee_report_movements SET match_status='superseded',match_reason='reconciled_later'
      WHERE organization_id=$1 AND movement_hash=$2 AND match_status IN ('pending','duplicate','unsupported')`, [organizationId, hash]);
    const savedMovement = await client.query(`INSERT INTO mercadopago_fee_report_movements
      (organization_id,import_id,movement_hash,payload_hash,provider_payment_id,external_reference,seller_user_id,transaction_type,transaction_amount,transaction_currency,transaction_date,settlement_net_amount,settlement_currency,settlement_date,marketplace_fee_amount,registration_id,match_status,match_reason)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
      ON CONFLICT (organization_id,movement_hash) WHERE match_status='matched' DO NOTHING RETURNING id`, [organizationId, importId, hash, payload, movement.sourceId || null, movement.externalReference || null, movement.sellerId, movement.transactionType, movement.transactionAmount, movement.transactionCurrency, movement.transactionDate, movement.settlementNetAmount, movement.settlementCurrency || null, movement.settlementDate, movement.marketplaceFeeAmount, registration?.id || null, status, matchReason]);
    if (!matched) { pendingRows += 1; continue; }
    if (!savedMovement.rowCount) {
      const winner = await client.query("SELECT payload_hash FROM mercadopago_fee_report_movements WHERE organization_id=$1 AND movement_hash=$2 AND match_status='matched' LIMIT 1", [organizationId, hash]);
      const concurrentConflict = winner.rows[0]?.payload_hash !== payload;
      await client.query(`INSERT INTO mercadopago_fee_report_movements
        (organization_id,import_id,movement_hash,payload_hash,provider_payment_id,external_reference,seller_user_id,transaction_type,transaction_amount,transaction_currency,transaction_date,settlement_net_amount,settlement_currency,settlement_date,marketplace_fee_amount,registration_id,match_status,match_reason)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`, [organizationId, importId, hash, payload, movement.sourceId || null, movement.externalReference || null, movement.sellerId, movement.transactionType, movement.transactionAmount, movement.transactionCurrency, movement.transactionDate, movement.settlementNetAmount, movement.settlementCurrency || null, movement.settlementDate, movement.marketplaceFeeAmount, registration?.id || null, concurrentConflict ? 'pending' : 'duplicate', concurrentConflict ? 'report_conflict' : 'duplicate']);
      pendingRows += 1; continue;
    }
    matchedRows += 1;
    const feeDelta = (-Number(movement.marketplaceFeeAmount)).toFixed(2);
    await recordReconciliationAdjustment({
      client, organizationId, eventId: registration.event_id, registrationId: registration.id,
      provider: 'mercadopago', providerPaymentId: movement.sourceId, currency: movement.transactionCurrency,
      amount: 0, platformFee: feeDelta, platformFeeStatus: 'confirmed',
      occurredAt: new Date(movement.transactionDate),
      reason: `Comisión conciliada desde reporte Mercado Pago (${movement.transactionType})`,
      idempotencyKey: `mp-report-fee:${hash}`,
    });
  }
  await client.query('UPDATE mercadopago_fee_report_imports SET matched_rows=$2,pending_rows=$3 WHERE id=$1 AND organization_id=$4', [importId, matchedRows, pendingRows, organizationId]);
  return { id: importId, totalRows: movements.length, matchedRows, pendingRows, duplicateFile: false };
};

module.exports = { parseCsv, movementHash, payloadHash, importSettlementCsv };
