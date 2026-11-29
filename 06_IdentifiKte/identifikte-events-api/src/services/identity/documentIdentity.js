const { extractCardPersonalData } = require('../../../../shared/cardData.cjs');
const normalizeDocument = value => String(value ?? '').normalize('NFKC').trim().toUpperCase().replace(/[.\s-]/g,'');
const documentFrom = row => extractCardPersonalData(row.additional_data || {}).document_number;
const linkedDocumentValues = rows => [...new Set(rows.map(row=>normalizeDocument(documentFrom(row))).filter(Boolean))];
const documentConflict = rows => linkedDocumentValues(rows).length>1;
module.exports = { normalizeDocument,documentFrom,linkedDocumentValues,documentConflict };
