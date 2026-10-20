const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { verifyQrPayload } = require('../services/qrCrypto');
const { resolveActiveCredential } = require('../services/participantCredentialService');
const { normalizeScannerCode, classifyScannerCode } = require('../services/scannerQrParser');

const actorId = (req) => req.user?.id;
const orgId = (req) => req.eventAccess?.organizationId || req.user?.organizationId;
const eventId = (req) => req.params.eventId;
const fail = (message, status = 400, code = 'VALIDATION_ERROR') => { throw new AppError(message, status, code); };
const emitAttendanceUpdate = (req, controlId, registrationId = null, status = 'UPDATED') => {
  req.app.get('io')?.to(`event:${eventId(req)}:attendance`).emit('attendance.updated', {
    eventId: eventId(req), controlId, registrationId, status,
  });
};
const recordHistory = (client, { organizationId, eventId: event, controlId, registrationId = null, action, previousState = null, newState = null, reason = null, source = null, actor }) => client.query(
  `INSERT INTO attendance_control_history
   (organization_id, event_id, control_id, registration_id, action, previous_state, new_state, reason, source, actor_id)
   VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
  [organizationId, event, controlId, registrationId, action, previousState, newState, reason, source, actor],
);

const getControl = async (client, organizationId, event, controlId, { lock = false } = {}) => {
  const result = await client.query(
    `SELECT id, organization_id, event_id, name, position, status, archived_at,
            created_by, opened_at, opened_by, closed_at, closed_by, created_at, updated_at
     FROM attendance_controls WHERE id=$1 AND organization_id=$2 AND event_id=$3 ${lock === true ? 'FOR UPDATE' : (lock || '')}`,
    [controlId, organizationId, event],
  );
  if (!result.rows[0]) fail('Control no encontrado', 404, 'ATTENDANCE_CONTROL_NOT_FOUND');
  return result.rows[0];
};

const eligibleSql = `r.event_id=$1 AND r.organization_id=$2 AND r.payment_status='paid' AND r.deleted_at IS NULL`;

const listControls = async (req, res, next) => {
  try {
    const result = await db.withTenantTransaction(orgId(req), async (client) => client.query(
      `SELECT c.id,c.name,c.position,c.status,c.archived_at,c.opened_at,c.closed_at,
         count(*) FILTER (WHERE rr.is_active)::int AS expected,
         count(*) FILTER (WHERE rr.is_active AND p.is_active)::int AS present,
         count(*) FILTER (WHERE rr.is_active AND (p.id IS NULL OR NOT p.is_active))::int AS pending,
         max(p.recorded_at) FILTER (WHERE rr.is_active AND p.is_active) AS last_checkin_at,
         c.updated_at
       FROM attendance_controls c
       LEFT JOIN attendance_control_roster rr ON rr.control_id=c.id
       LEFT JOIN attendance_control_presence p ON p.control_id=rr.control_id AND p.registration_id=rr.registration_id
       WHERE c.organization_id=$1 AND c.event_id=$2 AND c.archived_at IS NULL
       GROUP BY c.id ORDER BY c.position,c.created_at`, [orgId(req), eventId(req)],
    ));
    res.json({ success: true, data: { items: result.rows } });
  } catch (error) { next(error); }
};

const createControl = async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const position = Number(req.body.position);
    if (!name || name.length > 160 || !Number.isInteger(position) || position < 1) return fail('Nombre y posición válidos requeridos');
    const result = await db.withTenantTransaction(orgId(req), async (client) => {
      const inserted = await client.query(
        `INSERT INTO attendance_controls (organization_id,event_id,name,position,created_by)
         VALUES ($1,$2,$3,$4,$5) RETURNING *`, [orgId(req), eventId(req), name, position, actorId(req)],
      );
      const row = inserted.rows[0];
      await recordHistory(client, { organizationId: orgId(req), eventId: eventId(req), controlId: row.id, action: 'CONTROL_CREATED', newState: 'DRAFT', actor: actorId(req) });
      return row;
    });
    emitAttendanceUpdate(req, result.id, null, 'CONTROL_CREATED');
    res.status(201).json({ success: true, data: { control: result } });
  } catch (error) { next(error.code === '23505' ? new AppError('Ya existe un control con esa posición.', 409, 'ATTENDANCE_POSITION_CONFLICT') : error); }
};

const updateControl = async (req, res, next) => {
  try {
    const result = await db.withTenantTransaction(orgId(req), async (client) => {
      const control = await getControl(client, orgId(req), eventId(req), req.params.controlId, { lock: true });
      if (control.status !== 'DRAFT' || control.archived_at) fail('Solo se puede editar un control DRAFT', 409, 'INVALID_CONTROL_STATE');
      const name = req.body.name === undefined ? control.name : String(req.body.name).trim();
      const position = req.body.position === undefined ? control.position : Number(req.body.position);
      if (!name || name.length > 160 || !Number.isInteger(position) || position < 1) fail('Nombre y posición válidos requeridos');
      const updated = await client.query(
        `UPDATE attendance_controls SET name=$1,position=$2,updated_at=NOW()
         WHERE id=$3 AND organization_id=$4 AND event_id=$5 RETURNING *`,
        [name, position, control.id, orgId(req), eventId(req)],
      );
      await recordHistory(client, { organizationId: orgId(req), eventId: eventId(req), controlId: control.id, action: 'CONTROL_UPDATED', previousState: 'DRAFT', newState: 'DRAFT', reason: `name=${name};position=${position}`, actor: actorId(req) });
      return updated.rows[0];
    });
    emitAttendanceUpdate(req, result.id, null, 'CONTROL_UPDATED');
    res.json({ success: true, data: { control: result } });
  } catch (error) { next(error.code === '23505' ? new AppError('Ya existe un control con esa posición.', 409, 'ATTENDANCE_POSITION_CONFLICT') : error); }
};

const archiveControl = async (req, res, next) => {
  try {
    await db.withTenantTransaction(orgId(req), async (client) => {
      const control = await getControl(client, orgId(req), eventId(req), req.params.controlId, { lock: true });
      if (control.status !== 'DRAFT' || control.archived_at) fail('Solo se puede archivar un control DRAFT', 409, 'INVALID_CONTROL_STATE');
      await client.query(`UPDATE attendance_controls SET archived_at=NOW(),archived_by=$1,updated_at=NOW() WHERE id=$2`, [actorId(req), control.id]);
      await recordHistory(client, { organizationId: orgId(req), eventId: eventId(req), controlId: control.id, action: 'CONTROL_ARCHIVED', previousState: 'DRAFT', newState: 'ARCHIVED', actor: actorId(req) });
    });
    emitAttendanceUpdate(req, req.params.controlId, null, 'CONTROL_ARCHIVED');
    res.json({ success: true, data: { archived: true } });
  } catch (error) { next(error); }
};

const openControl = async (req, res, next) => {
  try {
    const result = await db.withTenantTransaction(orgId(req), async (client) => {
      const control = await getControl(client, orgId(req), eventId(req), req.params.controlId, { lock: true });
      if (control.status !== 'DRAFT' || control.archived_at) fail('El control no está en estado DRAFT', 409, 'INVALID_CONTROL_STATE');
      await client.query(
        `INSERT INTO attendance_control_roster (organization_id,event_id,control_id,registration_id,included_by)
         SELECT r.organization_id,r.event_id,$3,r.id,$4 FROM registrations_base r
         WHERE ${eligibleSql} ORDER BY r.id ON CONFLICT (control_id,registration_id) DO NOTHING`,
        [eventId(req), orgId(req), control.id, actorId(req)],
      );
      const opened = await client.query(
        `UPDATE attendance_controls SET status='OPEN',opened_at=NOW(),opened_by=$1,updated_at=NOW()
         WHERE id=$2 AND status='DRAFT' RETURNING *`, [actorId(req), control.id],
      );
      await recordHistory(client, { organizationId: orgId(req), eventId: eventId(req), controlId: control.id, action: 'CONTROL_OPENED', previousState: 'DRAFT', newState: 'OPEN', actor: actorId(req) });
      return opened.rows[0];
    });
    emitAttendanceUpdate(req, result.id, null, 'CONTROL_OPENED');
    res.json({ success: true, data: { control: result } });
  } catch (error) { next(error); }
};

const closeControl = async (req, res, next) => {
  try {
    const result = await db.withTenantTransaction(orgId(req), async (client) => {
      const control = await getControl(client, orgId(req), eventId(req), req.params.controlId, { lock: true });
      if (control.status !== 'OPEN') fail('Solo un control OPEN se puede cerrar', 409, 'INVALID_CONTROL_STATE');
      const closed = await client.query(`UPDATE attendance_controls SET status='CLOSED',closed_at=NOW(),closed_by=$1,updated_at=NOW() WHERE id=$2 RETURNING *`, [actorId(req), control.id]);
      await recordHistory(client, { organizationId: orgId(req), eventId: eventId(req), controlId: control.id, action: 'CONTROL_CLOSED', previousState: 'OPEN', newState: 'CLOSED', actor: actorId(req) });
      return closed.rows[0];
    });
    emitAttendanceUpdate(req, result.id, null, 'CONTROL_CLOSED');
    res.json({ success: true, data: { control: result } });
  } catch (error) { next(error); }
};

const getSummary = async (req, res, next) => {
  try {
    const summary = await db.withTenantTransaction(orgId(req), async (client) => {
      await getControl(client, orgId(req), eventId(req), req.params.controlId);
      const result = await client.query(
        `SELECT count(*) FILTER (WHERE rr.is_active)::int expected,
          count(*) FILTER (WHERE rr.is_active AND p.is_active)::int present,
          count(*) FILTER (WHERE rr.is_active AND (p.id IS NULL OR NOT p.is_active))::int pending
         FROM attendance_control_roster rr LEFT JOIN attendance_control_presence p
          ON p.control_id=rr.control_id AND p.registration_id=rr.registration_id
         WHERE rr.control_id=$1`, [req.params.controlId],
      );
      const row = result.rows[0];
      return { ...row, percentage: row.expected ? Math.round((row.present * 10000) / row.expected) / 100 : 0 };
    });
    res.json({ success: true, data: { summary } });
  } catch (error) { next(error); }
};

const listRoster = async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const status = ['PRESENT', 'PENDING'].includes(String(req.query.status || '').toUpperCase()) ? String(req.query.status).toUpperCase() : null;
    const search = String(req.query.search || '').trim().slice(0, 100);
    const result = await db.withTenantTransaction(orgId(req), async (client) => {
      await getControl(client, orgId(req), eventId(req), req.params.controlId);
      return client.query(
        `SELECT rr.registration_id AS id,r.full_name,r.ticket_type,
          CASE WHEN p.is_active THEN 'PRESENT' ELSE 'PENDING' END AS attendance_status,
          p.recorded_at
         FROM attendance_control_roster rr JOIN registrations_base r ON r.id=rr.registration_id
         LEFT JOIN attendance_control_presence p ON p.control_id=rr.control_id AND p.registration_id=rr.registration_id
         WHERE rr.control_id=$1 AND rr.is_active
           AND ($2::text IS NULL OR CASE WHEN p.is_active THEN 'PRESENT' ELSE 'PENDING' END=$2)
           AND ($3='' OR r.full_name ILIKE '%' || $3 || '%')
         ORDER BY r.full_name,r.id LIMIT $4 OFFSET $5`,
        [req.params.controlId, status, search, limit, offset],
      );
    });
    res.json({ success: true, data: { items: result.rows, limit, offset } });
  } catch (error) { next(error); }
};

const getRegistrationAttendance = async (req, res, next) => {
  try {
    const result = await db.withTenantTransaction(orgId(req), async (client) => {
      await getControl(client, orgId(req), eventId(req), req.params.controlId);
      const subject = await client.query(
        `SELECT r.id,r.full_name,r.ticket_type
         FROM attendance_control_roster current_roster
         JOIN registrations_base r ON r.id=current_roster.registration_id
          AND r.organization_id=current_roster.organization_id AND r.event_id=current_roster.event_id
         WHERE current_roster.control_id=$1 AND current_roster.registration_id=$2 AND current_roster.is_active`,
        [req.params.controlId, req.params.registrationId],
      );
      if (!subject.rows[0]) fail('Inscripción no disponible en el padrón activo de este control', 404, 'ROSTER_ENTRY_NOT_FOUND');
      const history = await client.query(
        `SELECT c.id AS control_id,c.name,c.position,c.status,
                COALESCE(rr.is_active,FALSE) AS expected,
                CASE WHEN p.is_active THEN 'PRESENT' WHEN rr.is_active THEN 'PENDING' ELSE 'NOT_INCLUDED' END AS attendance_status,
                p.recorded_at
         FROM attendance_controls c
         LEFT JOIN attendance_control_roster rr ON rr.control_id=c.id AND rr.registration_id=$3
         LEFT JOIN attendance_control_presence p ON p.control_id=c.id AND p.registration_id=$3
         WHERE c.organization_id=$1 AND c.event_id=$2 AND c.archived_at IS NULL
         ORDER BY c.position,c.created_at`,
        [orgId(req), eventId(req), req.params.registrationId],
      );
      return { participant: { ...subject.rows[0], registration_id: subject.rows[0].id }, controls: history.rows };
    });
    res.json({ success: true, data: result });
  } catch (error) { next(error); }
};

const listAttendanceIncidents = async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const status = ['PENDING_REVIEW', 'IN_CONTACT', 'LOCATED_VERIFIED', 'RESOLVED'].includes(String(req.query.status || '').toUpperCase()) ? String(req.query.status).toUpperCase() : null;
    const controlId = req.query.controlId || null;
    const result = await db.withTenantTransaction(orgId(req), async (client) => client.query(
      `SELECT i.id,i.control_id,i.registration_id,i.reason,i.notes,i.status,i.reported_by,
              i.created_at,i.updated_at,i.resolved_by,i.resolved_at,
              c.name AS control_name,c.position AS control_position,r.full_name,r.ticket_type,
              reporter.full_name AS reported_by_name,
              (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                'id',h.id,'action',h.action,'previousStatus',h.previous_status,'newStatus',h.new_status,
                'note',h.note,'actorId',h.actor_id,'occurredAt',h.occurred_at
              ) ORDER BY h.occurred_at,h.id),'[]'::jsonb)
               FROM attendance_control_incident_history h WHERE h.incident_id=i.id) AS history
       FROM attendance_control_incidents i
       JOIN attendance_controls c ON c.id=i.control_id AND c.organization_id=i.organization_id AND c.event_id=i.event_id
       JOIN registrations_base r ON r.id=i.registration_id AND r.organization_id=i.organization_id AND r.event_id=i.event_id
       LEFT JOIN users reporter ON reporter.id=i.reported_by
       WHERE i.organization_id=$1 AND i.event_id=$2
         AND ($3::text IS NULL OR i.status=$3)
         AND ($4::uuid IS NULL OR i.control_id=$4)
       ORDER BY CASE i.status WHEN 'PENDING_REVIEW' THEN 0 WHEN 'IN_CONTACT' THEN 1 WHEN 'LOCATED_VERIFIED' THEN 2 ELSE 3 END,i.updated_at DESC
       LIMIT $5 OFFSET $6`,
      [orgId(req), eventId(req), status, controlId, limit, offset],
    ));
    res.json({ success: true, data: { items: result.rows, limit, offset } });
  } catch (error) { next(error); }
};

const createAttendanceIncident = async (req, res, next) => {
  try {
    const reason = String(req.body.reason || '').trim();
    const notes = String(req.body.notes || '').trim();
    const created = await db.withTenantTransaction(orgId(req), async (client) => {
      const control = await getControl(client, orgId(req), eventId(req), req.params.controlId, { lock: true });
      const roster = await client.query(
        `SELECT rr.is_active,COALESCE(p.is_active,FALSE) AS is_present
         FROM attendance_control_roster rr
         LEFT JOIN attendance_control_presence p ON p.control_id=rr.control_id AND p.registration_id=rr.registration_id
         WHERE rr.control_id=$1 AND rr.registration_id=$2 FOR UPDATE OF rr`,
        [control.id, req.body.registrationId],
      );
      if (!roster.rows[0]?.is_active) fail('La inscripción no pertenece al padrón activo de este control', 404, 'ROSTER_ENTRY_NOT_FOUND');
      if (roster.rows[0].is_present) fail('La persona ya tiene check-in en este control', 409, 'ATTENDANCE_ALREADY_RECORDED');
      const inserted = await client.query(
        `INSERT INTO attendance_control_incidents
          (organization_id,event_id,control_id,registration_id,reported_by,reason,notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT DO NOTHING RETURNING *`,
        [orgId(req), eventId(req), control.id, req.body.registrationId, actorId(req), reason, notes || null],
      );
      let issue = inserted.rows[0];
      if (issue) {
        await client.query(
          `INSERT INTO attendance_control_incident_history
            (incident_id,organization_id,event_id,actor_id,action,new_status,note)
           VALUES ($1,$2,$3,$4,'CREATED','PENDING_REVIEW',$5)`,
          [issue.id, orgId(req), eventId(req), actorId(req), notes || reason],
        );
      } else {
        const existing = await client.query(
          `SELECT * FROM attendance_control_incidents
           WHERE organization_id=$1 AND event_id=$2 AND control_id=$3 AND registration_id=$4 AND status<>'RESOLVED'`,
          [orgId(req), eventId(req), control.id, req.body.registrationId],
        );
        issue = existing.rows[0];
      }
      return { issue, created: Boolean(inserted.rowCount) };
    });
    if (created.created) emitAttendanceUpdate(req, req.params.controlId, req.body.registrationId, 'INCIDENT_CREATED');
    res.status(created.created ? 201 : 200).json({ success: true, data: created });
  } catch (error) { next(error); }
};

const updateAttendanceIncident = async (req, res, next) => {
  try {
    const incident = await db.withTenantTransaction(orgId(req), async (client) => {
      const current = await client.query(
        `SELECT id,control_id,registration_id,status FROM attendance_control_incidents
         WHERE id=$1 AND organization_id=$2 AND event_id=$3 FOR UPDATE`,
        [req.params.incidentId, orgId(req), eventId(req)],
      );
      if (!current.rows[0]) fail('Incidencia de asistencia no encontrada', 404, 'ATTENDANCE_INCIDENT_NOT_FOUND');
      const previous = current.rows[0];
      const status = req.body.status;
      if (previous.status === 'RESOLVED' && status !== 'RESOLVED') fail('Una incidencia resuelta no se puede reabrir desde esta vista', 409, 'ATTENDANCE_INCIDENT_RESOLVED');
      if (status === previous.status && !String(req.body.note || '').trim()) fail('Elegí un nuevo estado o agregá una observación', 400, 'NO_ATTENDANCE_INCIDENT_CHANGE');
      const updated = await client.query(
        `UPDATE attendance_control_incidents
         SET status=$1::varchar,notes=CASE WHEN $2::varchar='' THEN notes ELSE $2::varchar END,
             resolved_by=CASE WHEN $1::varchar='RESOLVED' THEN $3::uuid ELSE NULL END,
             resolved_at=CASE WHEN $1::varchar='RESOLVED' THEN NOW() ELSE NULL END,
             updated_at=NOW()
         WHERE id=$4 RETURNING *`,
        [status, String(req.body.note || '').trim(), actorId(req), previous.id],
      );
      await client.query(
        `INSERT INTO attendance_control_incident_history
          (incident_id,organization_id,event_id,actor_id,action,previous_status,new_status,note)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [previous.id, orgId(req), eventId(req), actorId(req), status === previous.status ? 'NOTE_ADDED' : 'STATUS_UPDATED', previous.status, status, String(req.body.note || '').trim() || null],
      );
      return updated.rows[0];
    });
    emitAttendanceUpdate(req, incident.control_id, incident.registration_id, 'INCIDENT_UPDATED');
    res.json({ success: true, data: { incident } });
  } catch (error) { next(error); }
};

const listRosterCandidates = async (req, res, next) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const search = String(req.query.search || '').trim().slice(0, 100);
    const result = await db.withTenantTransaction(orgId(req), async (client) => {
      const control = await getControl(client, orgId(req), eventId(req), req.params.controlId);
      if (control.status !== 'OPEN') fail('Solo se pueden buscar altas para un control OPEN', 409, 'INVALID_CONTROL_STATE');
      return client.query(
        `SELECT r.id,r.full_name,r.ticket_type
         FROM registrations_base r
         LEFT JOIN attendance_control_roster rr ON rr.control_id=$3 AND rr.registration_id=r.id
         WHERE ${eligibleSql} AND (rr.id IS NULL OR rr.is_active=FALSE)
           AND ($4='' OR r.full_name ILIKE '%' || $4 || '%')
         ORDER BY r.full_name,r.id LIMIT $5 OFFSET $6`,
        [eventId(req), orgId(req), control.id, search, limit, offset],
      );
    });
    res.json({ success: true, data: { items: result.rows, limit, offset } });
  } catch (error) { next(error); }
};

const addRoster = async (req, res, next) => {
  try {
    const reason = String(req.body.reason || '').trim();
    if (!reason || reason.length > 500) fail('Indica el motivo del alta tardía', 400, 'REASON_REQUIRED');
    const result = await db.withTenantTransaction(orgId(req), async (client) => {
      const control = await getControl(client, orgId(req), eventId(req), req.params.controlId, { lock: true });
      if (control.status !== 'OPEN') fail('Solo se puede agregar al roster de un control OPEN', 409, 'INVALID_CONTROL_STATE');
      const reg = await client.query(`SELECT id FROM registrations_base r WHERE r.id=$3 AND ${eligibleSql} FOR SHARE OF r`, [eventId(req), orgId(req), req.body.registrationId]);
      if (!reg.rows[0]) fail('Inscripción no elegible para este evento', 404, 'REGISTRATION_NOT_ELIGIBLE');
      const inserted = await client.query(
        `INSERT INTO attendance_control_roster (organization_id,event_id,control_id,registration_id,included_by)
         VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (control_id,registration_id) DO UPDATE SET
           is_active=TRUE,included_at=NOW(),included_by=EXCLUDED.included_by,
           excluded_at=NULL,excluded_by=NULL,exclusion_reason=NULL,updated_at=NOW()
         WHERE attendance_control_roster.is_active=FALSE
         RETURNING id`,
        [orgId(req), eventId(req), control.id, req.body.registrationId, actorId(req)],
      );
      if (inserted.rowCount) await recordHistory(client, { organizationId: orgId(req), eventId: eventId(req), controlId: control.id, registrationId: req.body.registrationId, action: 'ROSTER_ADDED', newState: 'EXPECTED', reason, actor: actorId(req) });
      return { added: inserted.rowCount === 1 };
    });
    if (result.added) emitAttendanceUpdate(req, req.params.controlId, req.body.registrationId, 'ROSTER_ADDED');
    res.json({ success: true, data: result });
  } catch (error) { next(error); }
};

const excludeRoster = async (req, res, next) => {
  try {
    const reason = String(req.body.reason || '').trim();
    if (!reason || reason.length > 500) fail('El motivo de exclusión es obligatorio', 400, 'REASON_REQUIRED');
    await db.withTenantTransaction(orgId(req), async (client) => {
      const control = await getControl(client, orgId(req), eventId(req), req.params.controlId, { lock: true });
      if (control.status !== 'OPEN') fail('Solo se puede excluir del roster de un control OPEN', 409, 'INVALID_CONTROL_STATE');
      const presence = await client.query(`SELECT id FROM attendance_control_presence WHERE control_id=$1 AND registration_id=$2 AND is_active FOR UPDATE`, [control.id, req.params.registrationId]);
      if (presence.rows[0]) fail('Primero debe revertirse la presencia con una corrección administrativa', 409, 'PRESENCE_MUST_BE_REVOKED_FIRST');
      const updated = await client.query(
        `UPDATE attendance_control_roster SET is_active=FALSE,excluded_at=NOW(),excluded_by=$1,exclusion_reason=$2,updated_at=NOW()
         WHERE control_id=$3 AND registration_id=$4 AND is_active RETURNING id`,
        [actorId(req), reason, control.id, req.params.registrationId],
      );
      if (!updated.rowCount) fail('Inscripción no activa en el roster', 404, 'ROSTER_ENTRY_NOT_FOUND');
      await recordHistory(client, { organizationId: orgId(req), eventId: eventId(req), controlId: control.id, registrationId: req.params.registrationId, action: 'ROSTER_EXCLUDED', previousState: 'EXPECTED', newState: 'EXCLUDED', reason, actor: actorId(req) });
    });
    emitAttendanceUpdate(req, req.params.controlId, req.params.registrationId, 'ROSTER_EXCLUDED');
    res.json({ success: true, data: { excluded: true } });
  } catch (error) { next(error); }
};

const markPresence = async (req, res, next) => {
  try {
    const outcome = await db.withTenantTransaction(orgId(req), async (client) => {
      const control = await getControl(client, orgId(req), eventId(req), req.params.controlId, { lock: true });
      if (!['OPEN', 'CLOSED'].includes(control.status)) fail('El control todavía no está abierto', 409, 'INVALID_CONTROL_STATE');
      const registrationId = req.params.registrationId;
      const roster = await client.query(`SELECT is_active FROM attendance_control_roster WHERE control_id=$1 AND registration_id=$2 FOR UPDATE`, [control.id, registrationId]);
      if (!roster.rows[0]?.is_active) fail('Inscripción fuera del roster activo', 409, 'NOT_IN_ACTIVE_ROSTER');
      const presence = await client.query(`SELECT id,is_active FROM attendance_control_presence WHERE control_id=$1 AND registration_id=$2 FOR UPDATE`, [control.id, registrationId]);
      const isActive = Boolean(presence.rows[0]?.is_active);
      if (req.body.present && !isActive) {
        if (control.status === 'CLOSED' && !String(req.body.reason || '').trim()) fail('El motivo de corrección es obligatorio', 400, 'REASON_REQUIRED');
        const eligible = await client.query(`SELECT id FROM registrations_base r WHERE r.id=$3 AND ${eligibleSql} FOR SHARE OF r`, [eventId(req), orgId(req), registrationId]);
        if (!eligible.rows[0]) fail('Inscripción ya no habilitada', 409, 'REGISTRATION_NOT_ELIGIBLE');
        if (presence.rows[0]) await client.query(`UPDATE attendance_control_presence SET is_active=TRUE,recorded_at=NOW(),recorded_by=$1,source='MANUAL',updated_at=NOW() WHERE id=$2`, [actorId(req), presence.rows[0].id]);
        else await client.query(`INSERT INTO attendance_control_presence (organization_id,event_id,control_id,registration_id,recorded_by,source) VALUES ($1,$2,$3,$4,$5,'MANUAL')`, [orgId(req), eventId(req), control.id, registrationId, actorId(req)]);
        await recordHistory(client, { organizationId: orgId(req), eventId: eventId(req), controlId: control.id, registrationId, action: 'PRESENCE_RECORDED', previousState: 'PENDING', newState: 'PRESENT', reason: String(req.body.reason || '').trim() || null, source: 'MANUAL', actor: actorId(req) });
      } else if (!req.body.present && isActive) {
        const reason = String(req.body.reason || '').trim();
        if (!reason) fail('El motivo de corrección es obligatorio', 400, 'REASON_REQUIRED');
        await client.query(`UPDATE attendance_control_presence SET is_active=FALSE,updated_at=NOW() WHERE id=$1`, [presence.rows[0].id]);
        await recordHistory(client, { organizationId: orgId(req), eventId: eventId(req), controlId: control.id, registrationId, action: 'PRESENCE_REVOKED', previousState: 'PRESENT', newState: 'PENDING', reason, source: 'MANUAL', actor: actorId(req) });
      } else return { status: isActive ? 'already_present' : 'already_pending' };
      return { status: req.body.present ? 'present' : 'pending' };
    });
    if (outcome.status === 'present' || outcome.status === 'pending') emitAttendanceUpdate(req, req.params.controlId, req.params.registrationId, outcome.status.toUpperCase());
    res.json({ success: true, data: outcome });
  } catch (error) { next(error); }
};

const scanControl = async (req, res, next) => {
  try {
    const code = normalizeScannerCode(req.body.code);
    const parsed = classifyScannerCode(code);
    if (!code || !['registration', 'participant'].includes(parsed.type) || parsed.malformed) {
      return res.json({ success: true, data: { status: 'invalid', message: 'QR inválido o no reconocido' } });
    }
    const result = await db.withTenantTransaction(orgId(req), async (client) => {
      const control = await getControl(client, orgId(req), eventId(req), req.params.controlId, { lock: 'FOR SHARE' });
      if (control.status !== 'OPEN') return { status: control.status === 'CLOSED' ? 'control_closed' : 'control_not_open' };
      let registrationId;
      let source;
      if (parsed.type === 'participant') {
        const credential = await resolveActiveCredential({ client, organizationId: orgId(req), token: parsed.token });
        if (!credential) return { status: 'invalid', message: 'QR inválido o no reconocido' };
        const matches = await client.query(
          `SELECT id FROM registrations_base WHERE event_id=$1 AND organization_id=$2 AND participant_profile_id=$3 AND deleted_at IS NULL ORDER BY created_at,id LIMIT 2`,
          [eventId(req), orgId(req), credential.participant_profile_id],
        );
        if (matches.rowCount !== 1) return { status: matches.rowCount ? 'ambiguous_registration' : 'no_registration', message: matches.rowCount ? 'No se pudo resolver una inscripción única' : 'Participante reconocido, pero sin inscripción para este evento' };
        registrationId = matches.rows[0].id;
        source = 'QR_P1';
      } else {
        const event = await client.query(`SELECT settings FROM events WHERE id=$1 AND organization_id=$2`, [eventId(req), orgId(req)]);
        const secret = event.rows[0]?.settings?.qr_secret;
        const payload = secret ? verifyQrPayload(code, secret) : null;
        if (!payload?.valid || payload.eventId !== eventId(req)) return { status: 'invalid', message: 'QR inválido o no reconocido' };
        registrationId = payload.registrationId;
        source = code.startsWith('idk:v2:') ? 'QR_V2' : 'QR_V1';
        const matches = await client.query(`SELECT id FROM registrations_base WHERE id=$1 AND event_id=$2 AND organization_id=$3 AND qr_code=$4 AND deleted_at IS NULL`, [registrationId, eventId(req), orgId(req), code]);
        if (!matches.rowCount) return { status: 'invalid', message: 'QR inválido o no reconocido' };
      }
      const eligible = await client.query(`SELECT id,full_name,ticket_type FROM registrations_base r WHERE r.id=$3 AND ${eligibleSql} FOR SHARE OF r`, [eventId(req), orgId(req), registrationId]);
      if (!eligible.rowCount) return { status: 'unpaid', message: 'La inscripción no está habilitada para este evento' };
      // Serialize scans for the same roster entry. Concurrent scanners otherwise
      // race through the read and can hit the tenant-aware unique constraint on
      // attendance_control_presence before ON CONFLICT resolves the narrower key.
      const roster = await client.query(`SELECT is_active FROM attendance_control_roster WHERE control_id=$1 AND registration_id=$2 FOR UPDATE`, [control.id, registrationId]);
      if (!roster.rows[0]?.is_active) return { status: 'not_in_roster', message: 'La inscripción no está en el roster de este control' };
      const existingPresence = await client.query(
        `SELECT id,is_active FROM attendance_control_presence WHERE organization_id=$1 AND event_id=$2 AND control_id=$3 AND registration_id=$4 FOR UPDATE`,
        [orgId(req), eventId(req), control.id, registrationId],
      );
      if (existingPresence.rows[0]) return { status: 'already_present', registration: { id: eligible.rows[0].id, full_name: eligible.rows[0].full_name, ticket_type: eligible.rows[0].ticket_type } };
      const prior = req.body.clientScanId ? await client.query(`SELECT id,is_active,registration_id FROM attendance_control_presence WHERE organization_id=$1 AND event_id=$2 AND control_id=$3 AND client_scan_id=$4`, [orgId(req), eventId(req), control.id, req.body.clientScanId]) : { rows: [] };
      if (prior.rows[0]) {
        if (prior.rows[0].registration_id !== registrationId) return { status: 'invalid', message: 'Identificador de escaneo ya utilizado' };
        return { status: prior.rows[0].is_active ? 'valid' : 'already_present', idempotent: true, registration: { id: eligible.rows[0].id, full_name: eligible.rows[0].full_name, ticket_type: eligible.rows[0].ticket_type } };
      }
      await client.query('SAVEPOINT attendance_presence_insert');
      let inserted;
      try {
        inserted = await client.query(
        `INSERT INTO attendance_control_presence (organization_id,event_id,control_id,registration_id,recorded_by,source,client_scan_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (control_id,registration_id) DO NOTHING RETURNING id,recorded_at`,
        [orgId(req), eventId(req), control.id, registrationId, actorId(req), source, req.body.clientScanId || null],
        );
        await client.query('RELEASE SAVEPOINT attendance_presence_insert');
      } catch (insertError) {
        await client.query('ROLLBACK TO SAVEPOINT attendance_presence_insert');
        await client.query('RELEASE SAVEPOINT attendance_presence_insert');
        if (insertError.code === '23505' && req.body.clientScanId) return { status: 'already_present', idempotent: true };
        throw insertError;
      }
      if (!inserted.rowCount) return { status: 'already_present', registration: { id: eligible.rows[0].id, full_name: eligible.rows[0].full_name, ticket_type: eligible.rows[0].ticket_type } };
      await recordHistory(client, { organizationId: orgId(req), eventId: eventId(req), controlId: control.id, registrationId, action: 'PRESENCE_RECORDED', previousState: 'PENDING', newState: 'PRESENT', source, actor: actorId(req) });
      return { status: 'valid', recordedAt: inserted.rows[0].recorded_at, registration: { id: eligible.rows[0].id, full_name: eligible.rows[0].full_name, ticket_type: eligible.rows[0].ticket_type } };
    });
    if (result.status === 'valid' && !result.idempotent) emitAttendanceUpdate(req, req.params.controlId, result.registration?.id, 'PRESENT');
    res.json({ success: true, data: result });
  } catch (error) { next(error); }
};

module.exports = { listControls, createControl, updateControl, archiveControl, openControl, closeControl, getSummary, listRoster, getRegistrationAttendance, listAttendanceIncidents, createAttendanceIncident, updateAttendanceIncident, listRosterCandidates, addRoster, excludeRoster, markPresence, scanControl };
