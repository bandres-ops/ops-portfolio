const deliverySources = [
  `SELECT 'alert'::text AS source_type,a.id,a.organization_id,a.event_id,
    'Alerta operativa'::text AS title,a.status,
    CASE a.severity WHEN 'CRITICAL' THEN 'urgent' WHEN 'WARNING' THEN 'high' ELSE 'normal' END AS priority,
    a.created_at AS occurred_at,NULL::timestamptz AS next_attempt_at,0::int AS attempts,s.user_id AS source_assignee,NULL::uuid AS related_id
    FROM internal_alerts a LEFT JOIN staff s ON s.id=a.assigned_staff_id AND s.organization_id=a.organization_id
    WHERE a.status IN ('OPEN','ACKNOWLEDGED')`,
  `SELECT 'email'::text AS source_type,j.id,j.organization_id,COALESCE(r.event_id,e.id) AS event_id,
    'Correo con envío fallido o reintento'::text AS title,j.status,
    CASE WHEN j.status='failed' THEN 'high' ELSE 'normal' END AS priority,
    j.created_at AS occurred_at,j.available_at AS next_attempt_at,j.attempts,NULL::uuid AS source_assignee,r.id AS related_id
    FROM (SELECT jobs.*,ROW_NUMBER() OVER(PARTITION BY organization_id,job_type,
      CASE WHEN job_type='registration_qr' THEN COALESCE(payload->'registration'->>'id',payload->>'registrationId',id::text) ELSE id::text END
      ORDER BY created_at DESC,id DESC) AS latest FROM email_jobs jobs
      WHERE ($1::uuid IS NULL OR organization_id=$1)) j
    LEFT JOIN registrations r ON r.organization_id=j.organization_id AND r.id::text=COALESCE(j.payload->'registration'->>'id',j.payload->>'registrationId') AND r.deleted_at IS NULL
    LEFT JOIN events e ON e.organization_id=j.organization_id AND e.id::text=COALESCE(j.payload->'event'->>'id',j.payload->>'eventId') AND e.deleted_at IS NULL
    WHERE j.latest=1 AND (j.status='failed' OR (j.status IN ('pending','processing') AND j.attempts>0))`,
  `SELECT 'webhook',id,organization_id,NULL::uuid,'Entrega de webhook',status,
    CASE WHEN status='DEAD' THEN 'high' ELSE 'normal' END,created_at,next_attempt_at,attempt_count,NULL::uuid,webhook_endpoint_id
    FROM webhook_deliveries WHERE status IN ('FAILED','RETRYING','DEAD')`,
  `SELECT 'connector',id,organization_id,source_event_id,'Ejecución de integración',status,
    CASE WHEN status IN ('FAILED','DEAD') THEN 'high' ELSE 'normal' END,created_at,next_retry_at,attempt_count,NULL::uuid,connector_installation_id
    FROM connector_executions WHERE status IN ('RETRYING','FAILED','DEAD')`,
  `SELECT 'automation',id,organization_id,event_id,'Ejecución de automatización',status,
    CASE WHEN status IN ('FAILED','PARTIALLY_FAILED') THEN 'high' ELSE 'normal' END,created_at,next_retry_at,attempt,NULL::uuid,automation_rule_id
    FROM automation_executions WHERE status IN ('RETRYING','FAILED','PARTIALLY_FAILED')`,
  `SELECT 'report_workflow',id,organization_id,event_id,'Preparación del informe final',status,
    CASE WHEN status='FAILED' THEN 'high' ELSE 'normal' END,created_at,next_attempt_at,attempt_count,NULL::uuid,NULL::uuid
    FROM post_event_report_workflows WHERE status IN ('RETRYING','FAILED','WAITING_FOR_DATA')`,
  `SELECT 'report_delivery',d.id,d.organization_id,d.event_id,'Envío del informe final',d.status,
    CASE WHEN d.status='RETRYING' THEN 'normal' ELSE 'high' END,d.created_at,d.next_attempt_at,d.attempt_count,NULL::uuid,NULL::uuid
    FROM post_event_report_deliveries d WHERE d.status IN ('RETRYING','FAILED','DEAD','BLOCKED_NO_RECIPIENT')
    AND NOT EXISTS(SELECT 1 FROM post_event_report_deliveries newer WHERE newer.organization_id=d.organization_id
      AND newer.manual_resend_of_delivery_id=d.id AND newer.status IN ('SENT','DELIVERED'))`,
  // Notifications remain private to the current active staff recipient, including
  // for platform administrators. The inbox never becomes an organization-wide feed.
  `SELECT 'notification',n.id,n.organization_id,n.event_id,'Notificación sin leer','unread','normal',
    n.created_at,NULL::timestamptz,0,s.user_id,NULL::uuid
    FROM internal_notifications n JOIN staff s ON s.id=n.recipient_staff_id AND s.organization_id=n.organization_id
    WHERE n.read_at IS NULL AND s.status='active' AND s.user_id=$2::uuid`,
];
module.exports = { deliverySources };
