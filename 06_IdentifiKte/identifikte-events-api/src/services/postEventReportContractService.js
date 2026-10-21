const db = require('../config/database');
const operationalSummaryService = require('./operationalSummaryService');
const { isEventEnded } = require('./eventCompletion');

const REPORT_SCHEMA_VERSION = 'post_event_report.v1';
const CHECKIN_PEAK_BUCKET_MINUTES = 15;
const FINAL_EVENT_STATUSES = new Set(['finished', 'completed', 'cancelled', 'archived']);
const EXCLUDED_REGISTRATION_STATUSES = new Set(['failed', 'rejected', 'cancelled', 'canceled', 'refunded', 'charged_back', 'chargeback']);
const REALIZED_LEDGER_TYPES = new Set(['payment_approved', 'manual_payment_approval', 'refund', 'chargeback', 'cancellation']);
const REALIZED_REGISTRATION_STATUSES = new Set(['paid', 'manual_approved', 'refunded', 'cancelled', 'canceled', 'charged_back', 'chargeback']);

const asNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const asIso = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const ratio = (numerator, denominator) => denominator > 0 ? numerator / denominator : null;

const statusCounts = (registrations) => registrations.reduce((counts, registration) => {
  const status = String(registration.payment_status || 'pending').toLowerCase();
  counts[status] = (counts[status] || 0) + 1;
  return counts;
}, {});

const isFreeEvent = (event) => (
  String(event?.registration_mode || '').toLowerCase() === 'free'
  || (event?.price !== null && event?.price !== undefined && asNumber(event.price) === 0)
  || (event?.settings?.price !== null && event?.settings?.price !== undefined && asNumber(event.settings.price) === 0)
);

const isEligibleRegistration = (registration, freeEvent) => {
  const status = String(registration.payment_status || 'pending').toLowerCase();
  if (EXCLUDED_REGISTRATION_STATUSES.has(status)) return false;
  return freeEvent ? true : status === 'paid';
};

const getTimeZoneParts = (date, timeZone) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  return Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
};

const timeZoneOffsetMinutes = (date, timeZone) => {
  const parts = getTimeZoneParts(date, timeZone);
  const asUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
  return Math.round((asUtc - date.getTime()) / 60000);
};

const localBoundaryToDate = ({ parts, timeZone }) => {
  const targetUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), 0);
  let result = new Date(targetUtc);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    result = new Date(targetUtc - timeZoneOffsetMinutes(result, timeZone) * 60000);
  }
  return result;
};

const checkinPeak = (registrations, { timeZone = 'UTC' } = {}) => {
  const buckets = new Map();
  registrations.filter((registration) => registration.checked_in && registration.checked_in_at).forEach((registration) => {
    const capturedAt = new Date(registration.checked_in_at);
    if (Number.isNaN(capturedAt.getTime())) return;
    const parts = getTimeZoneParts(capturedAt, timeZone);
    const bucketMinute = Math.floor(Number(parts.minute) / CHECKIN_PEAK_BUCKET_MINUTES) * CHECKIN_PEAK_BUCKET_MINUTES;
    const key = `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${String(bucketMinute).padStart(2, '0')}`;
    const bucket = buckets.get(key) || { count: 0, parts: { ...parts, minute: String(bucketMinute).padStart(2, '0') } };
    bucket.count += 1;
    buckets.set(key, bucket);
  });

  const peak = [...buckets.values()].sort((left, right) => {
    if (right.count !== left.count) return right.count - left.count;
    return localBoundaryToDate({ parts: left.parts, timeZone }) - localBoundaryToDate({ parts: right.parts, timeZone });
  })[0];
  if (!peak) return { peakCount: 0, bucketStart: null, bucketEnd: null, bucketMinutes: CHECKIN_PEAK_BUCKET_MINUTES };
  const bucketStart = localBoundaryToDate({ parts: peak.parts, timeZone });
  return {
    peakCount: peak.count,
    bucketStart: bucketStart.toISOString(),
    bucketEnd: new Date(bucketStart.getTime() + CHECKIN_PEAK_BUCKET_MINUTES * 60000).toISOString(),
    bucketMinutes: CHECKIN_PEAK_BUCKET_MINUTES,
  };
};

const buildRegistrationAndAttendance = (event, registrations) => {
  const freeEvent = isFreeEvent(event);
  const counts = statusCounts(registrations);
  const eligible = registrations.filter((registration) => isEligibleRegistration(registration, freeEvent));
  const checkedIn = eligible.filter((registration) => registration.checked_in && registration.checked_in_at);
  return {
    registration: {
      primaryMetric: 'eligible',
      submitted: registrations.length,
      eligible: eligible.length,
      approved: counts.paid || 0,
      paid: counts.paid || 0,
      pending: counts.pending || 0,
      failed: counts.failed || 0,
      rejected: counts.rejected || 0,
      cancelled: (counts.cancelled || 0) + (counts.canceled || 0),
      refunded: counts.refunded || 0,
      chargebacks: (counts.charged_back || 0) + (counts.chargeback || 0),
      isFreeEvent: freeEvent,
      status: 'COMPLETE',
    },
    attendance: {
      primaryMetric: 'unique_checked_in_registrations',
      uniqueCheckedInRegistrations: checkedIn.length,
      eligibleRegistrations: eligible.length,
      attendanceRate: ratio(checkedIn.length, eligible.length),
      checkinPeak: checkinPeak(checkedIn, { timeZone: event.timezone || 'UTC' }),
      status: 'COMPLETE',
    },
  };
};

const buildFinance = (event, ledgerEntries, registrationsOrCount = []) => {
  if (isFreeEvent(event)) {
    return { status: 'NOT_APPLICABLE', currencies: [], reason: 'FREE_EVENT' };
  }
  // Older events can predate ledger instrumentation. Recover missing original
  // sales and reversals from registration rows, using registration_id to avoid
  // counting ledger-backed operations twice.
  const registrations = Array.isArray(registrationsOrCount) ? registrationsOrCount : [];
  const paidRegistrationCount = Array.isArray(registrationsOrCount)
    ? registrations.filter((registration) => ['paid', 'manual_approved'].includes(String(registration.payment_status || '').toLowerCase())).length
    : asNumber(registrationsOrCount);
  const entries = ledgerEntries.filter((entry) => (
    (REALIZED_LEDGER_TYPES.has(String(entry.entry_type)) || entry.entry_type === 'platform_fee')
    && String(entry.status || '').toLowerCase() !== 'failed'
  ));
  const registrationsById = new Map(registrations.filter((registration) => registration.id != null).map((registration) => [
    String(registration.id), String(registration.payment_status || '').toLowerCase(),
  ]));
  const byCurrency = new Map();
  const getCurrency = (currency) => {
    const normalizedCurrency = String(currency || event.currency || 'ARS').toUpperCase();
    const current = byCurrency.get(normalizedCurrency) || {
      currency: normalizedCurrency,
      ticketSalesGrossMinor: 0,
      refundsMinor: 0,
      cancellationsMinor: 0,
      chargebacksMinor: 0,
      ticketSalesNetMinor: 0,
      platformFeesChargedMinor: 0,
      recoveredSalesFromRegistrationsMinor: 0,
      recoveredReversalsFromRegistrationsMinor: 0,
    };
    byCurrency.set(normalizedCurrency, current);
    return current;
  };
  const approvalRegistrationIds = new Set();
  const reversalRegistrationIds = new Set();
  const normalizedReversalType = (entry) => {
    const registrationStatus = entry.registration_id ? registrationsById.get(String(entry.registration_id)) : null;
    if (registrationStatus === 'refunded' && ['refund', 'cancellation'].includes(entry.entry_type)) return 'refund';
    if (['cancelled', 'canceled'].includes(registrationStatus) && ['refund', 'cancellation'].includes(entry.entry_type)) return 'cancellation';
    return entry.entry_type;
  };
  entries.forEach((entry) => {
    const current = getCurrency(entry.currency);
    const baseAmount = Math.round(asNumber(entry.base_amount ?? entry.amount) * 100);
    const amount = Math.round(asNumber(entry.amount) * 100);
    if (['payment_approved', 'manual_payment_approval'].includes(entry.entry_type)) {
      current.ticketSalesGrossMinor += Math.max(0, baseAmount);
      if (entry.registration_id) approvalRegistrationIds.add(String(entry.registration_id));
    }
    const reversalType = normalizedReversalType(entry);
    if (['refund', 'cancellation', 'chargeback'].includes(reversalType) && entry.registration_id) {
      reversalRegistrationIds.add(`${reversalType}:${entry.registration_id}`);
    }
    if (reversalType === 'refund') current.refundsMinor += Math.abs(baseAmount);
    if (reversalType === 'cancellation') current.cancellationsMinor += Math.abs(baseAmount);
    if (reversalType === 'chargeback') current.chargebacksMinor += Math.abs(baseAmount);
    if (entry.entry_type === 'platform_fee') current.platformFeesChargedMinor += Math.abs(amount);
  });
  let recoveredRows = 0;
  registrations.forEach((registration) => {
    const status = String(registration.payment_status || '').toLowerCase();
    if (!REALIZED_REGISTRATION_STATUSES.has(status)) return;
    const current = getCurrency(registration.currency);
    const registrationId = registration.id == null ? null : String(registration.id);
    const baseAmount = Math.round(asNumber(registration.base_amount ?? registration.ticket_price) * 100);
    if (!registrationId || !approvalRegistrationIds.has(registrationId)) {
      current.ticketSalesGrossMinor += Math.max(0, baseAmount);
      current.recoveredSalesFromRegistrationsMinor += Math.max(0, baseAmount);
      recoveredRows += 1;
    }
    const reversalType = ['refunded'].includes(status) ? 'refund'
      : ['cancelled', 'canceled'].includes(status) ? 'cancellation'
        : ['charged_back', 'chargeback'].includes(status) ? 'chargeback' : null;
    const hasRecordedReversal = registrationId && (
      reversalRegistrationIds.has(`${reversalType}:${registrationId}`)
      || (reversalType === 'refund' && reversalRegistrationIds.has(`cancellation:${registrationId}`))
      || (reversalType === 'cancellation' && reversalRegistrationIds.has(`refund:${registrationId}`))
    );
    if (reversalType && !hasRecordedReversal) {
      const reversalAmount = Math.abs(baseAmount);
      if (reversalType === 'refund') current.refundsMinor += reversalAmount;
      if (reversalType === 'cancellation') current.cancellationsMinor += reversalAmount;
      if (reversalType === 'chargeback') current.chargebacksMinor += reversalAmount;
      current.recoveredReversalsFromRegistrationsMinor += reversalAmount;
      recoveredRows += 1;
    }
  });
  [...byCurrency.values()].forEach((current) => {
    current.ticketSalesNetMinor = current.ticketSalesGrossMinor - current.refundsMinor - current.cancellationsMinor - current.chargebacksMinor;
  });
  const currencies = [...byCurrency.values()];
  const missingLedger = recoveredRows > 0 || (paidRegistrationCount > 0 && !entries.some((entry) => ['payment_approved', 'manual_payment_approval'].includes(entry.entry_type)));
  const status = missingLedger ? 'PARTIAL' : 'COMPLETE';
  return {
    status,
    currencies,
    quality: status === 'PARTIAL' ? ['LEDGER_GAPS_RECONCILED_FROM_REGISTRATIONS'] : [],
    source: recoveredRows > 0 ? 'financial_ledger_entries_and_registrations' : 'financial_ledger_entries',
    detail: {
      currencyBasis: 'Cada moneda se calcula por separado. Ventas netas = ventas brutas − reembolsos − cancelaciones − contracargos.',
      recoveredRegistrationRows: recoveredRows,
      platformFeesAreSeparate: true,
    },
  };
};

const safeOperationalSummary = (summary) => {
  if (!summary?.snapshot || summary.snapshot.status !== 'FINALIZED') return null;
  return {
    snapshotId: summary.snapshot.id,
    snapshotVersion: summary.snapshot.version,
    metricSpecVersion: summary.snapshot.metricSpecVersion,
    sourceCutoffAt: summary.snapshot.sourceCutoffAt,
    qualityStatus: summary.snapshot.qualityStatus,
    summary: summary.snapshot.payload?.summary || {},
  };
};

const readinessFor = ({ event, operationalSummary, finance, now = new Date() }) => {
  if (!FINAL_EVENT_STATUSES.has(String(event.status || '').toLowerCase()) && !isEventEnded(event, now)) return { status: 'WAITING_FOR_EVENT_FINISH', reason: 'EVENT_NOT_FINISHED' };
  if (operationalSummary?.status === 'FINALIZING' || operationalSummary?.status === 'READY_TO_FINALIZE') return { status: 'WAITING_FOR_OPERATIONAL_SUMMARY', reason: 'OPERATIONAL_SUMMARY_NOT_FINALIZED' };
  if (!safeOperationalSummary(operationalSummary)) return { status: 'WAITING_FOR_OPERATIONAL_SUMMARY', reason: 'OPERATIONAL_SUMMARY_NOT_FINALIZED' };
  return { status: 'READY', reason: finance.status === 'PARTIAL' ? 'FINANCE_PARTIAL' : 'SOURCES_AVAILABLE' };
};

const buildContract = ({ event, registrations = [], ledgerEntries = [], operationalSummary = null, generatedAt = new Date() }) => {
  const { registration, attendance } = buildRegistrationAndAttendance(event, registrations);
  const finance = buildFinance(event, ledgerEntries, registrations);
  const operations = safeOperationalSummary(operationalSummary);
  const readiness = readinessFor({ event, operationalSummary, finance, now: generatedAt });
  const dataQuality = {
    status: [registration, attendance, finance, operations].some((section) => section?.status === 'PARTIAL' || section?.qualityStatus === 'PARTIAL')
      ? 'PARTIAL'
      : [registration, attendance, finance, operations].some((section) => section?.status === 'PENDING' || section?.qualityStatus === 'PENDING' || !section)
        ? 'PENDING'
        : 'COMPLETE',
    sections: {
      registration: registration.status,
      attendance: attendance.status,
      finance: finance.status,
      operations: operations?.qualityStatus || (readiness.status === 'READY' ? 'COMPLETE' : 'PENDING'),
    },
  };
  return {
    schemaVersion: REPORT_SCHEMA_VERSION,
    generatedAt: generatedAt.toISOString(),
    sourceCutoffAt: generatedAt.toISOString(),
    readiness,
    event: {
      id: event.id,
      name: event.name,
      organizationName: event.organization_name || null,
      timezone: event.timezone || 'UTC',
      startsAt: asIso(event.start_date),
      endsAt: asIso(event.end_date),
      currency: event.currency || event.settings?.currency || null,
      registrationMode: event.registration_mode || null,
    },
    registration,
    attendance,
    finance,
    operations,
    dataQuality,
  };
};

const loadInputs = async (client, organizationId, eventId) => {
  const [eventResult, registrationsResult, ledgerResult] = await Promise.all([
    client.query(`SELECT e.id, e.name, e.status,
                         e.start_date AT TIME ZONE 'UTC' AS start_date,
                         e.end_date AT TIME ZONE 'UTC' AS end_date, e.created_at,
                         e.registration_mode, e.settings, o.name AS organization_name,
                         o.currency
                    FROM events_base e
                    JOIN organizations o ON o.id = e.organization_id
                   WHERE e.id = $1 AND e.organization_id = $2 AND e.deleted_at IS NULL
                   LIMIT 1`, [eventId, organizationId]),
    client.query(`SELECT id, payment_status, checked_in, checked_in_at, currency,
                         base_amount, buyer_total, ticket_price
                    FROM registrations_base
                   WHERE organization_id = $1 AND event_id = $2 AND deleted_at IS NULL`, [organizationId, eventId]),
    client.query(`SELECT registration_id, entry_type, currency, amount, base_amount, status
                    FROM financial_ledger_entries
                   WHERE organization_id = $1 AND event_id = $2
                     AND entry_type IN ('payment_approved', 'manual_payment_approval', 'refund', 'chargeback', 'cancellation', 'platform_fee')`, [organizationId, eventId]),
  ]);
  const event = eventResult.rows[0] || null;
  if (!event) return null;
  return {
    event: {
      ...event,
      settings: event.settings || {},
      timezone: event.settings?.timezone || 'UTC',
      price: event.settings?.price,
    },
    registrations: registrationsResult.rows,
    ledgerEntries: ledgerResult.rows,
  };
};

const getPostEventReportContract = async ({ organizationId, eventId, now = new Date() }) => {
  const inputs = await db.withTenantTransaction(organizationId, (client) => loadInputs(client, organizationId, eventId));
  if (!inputs) return null;
  const operationalSummary = await operationalSummaryService.status({ organizationId, eventId, now });
  return buildContract({ ...inputs, operationalSummary, generatedAt: now });
};

module.exports = {
  REPORT_SCHEMA_VERSION,
  CHECKIN_PEAK_BUCKET_MINUTES,
  FINAL_EVENT_STATUSES,
  buildContract,
  buildRegistrationAndAttendance,
  buildFinance,
  checkinPeak,
  readinessFor,
  loadInputs,
  getPostEventReportContract,
};
