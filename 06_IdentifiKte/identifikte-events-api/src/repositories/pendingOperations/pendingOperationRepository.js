const { financialSources } = require('./financialSources');
const { deliverySources } = require('./deliverySources');
const sourceSql = [...financialSources, ...deliverySources].join('\nUNION ALL\n');
const baseSql = `WITH sources AS (${sourceSql}), pending AS (
 SELECT s.*,o.name AS organization_name,e.name AS event_name,
 CASE WHEN a.source_id IS NOT NULL THEN a.assigned_to ELSE s.source_assignee END AS assigned_to,
 COALESCE(a.priority,s.priority) AS effective_priority,COALESCE(a.version,0) AS version
 FROM sources s JOIN organizations o ON o.id=s.organization_id AND o.deleted_at IS NULL
 LEFT JOIN events e ON e.id=s.event_id AND e.organization_id=s.organization_id AND e.deleted_at IS NULL
 LEFT JOIN pending_operation_assignments a ON a.organization_id=s.organization_id AND a.source_type=s.source_type AND a.source_id=s.id
 WHERE ($1::uuid IS NULL OR s.organization_id=$1)
), enriched AS (
 SELECT p.*,u.full_name AS assigned_name,u.status AS assigned_status FROM pending p LEFT JOIN users u ON u.id=p.assigned_to
)`;
const list = async (client, organizationId, actorId, filters) => {
  const parameters = [organizationId,actorId,filters.type || null,filters.priority || null,filters.assignee || null,filters.eventId || null,filters.limit,(filters.page-1)*filters.limit];
  const sql = `${baseSql}, filtered AS (SELECT * FROM enriched WHERE
    ($3::text IS NULL OR source_type=$3) AND ($4::text IS NULL OR effective_priority=$4)
    AND ($5::text IS NULL OR ($5='me' AND assigned_to=$2) OR ($5='unassigned' AND assigned_to IS NULL))
    AND ($6::uuid IS NULL OR event_id=$6)
  ), page AS (SELECT * FROM filtered ORDER BY
    CASE effective_priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
    occurred_at ASC,source_type,id LIMIT $7 OFFSET $8)
  SELECT (SELECT COUNT(*)::int FROM filtered) AS total,COALESCE((SELECT jsonb_agg(row_to_json(page)) FROM page),'[]'::jsonb) AS items`;
  return (await client.query(sql,parameters)).rows[0];
};
const find = async (client, organizationId, actorId, type, id) =>
  (await client.query(`${baseSql} SELECT * FROM enriched WHERE source_type=$3 AND id=$4::uuid`,[organizationId,actorId,type,id])).rows[0];
const assignees = async (client, organizationId, global) => (await client.query(
  `SELECT id,full_name,role FROM users WHERE status='active'
    AND ((organization_id=$1::uuid AND role IN ('admin','owner')) OR ($2::boolean AND role='superadmin'))
    ORDER BY full_name,id LIMIT 200`,[organizationId,global])).rows;
const save = async (client, row, actorId, input) => (await client.query(
  `INSERT INTO pending_operation_assignments(organization_id,source_type,source_id,assigned_to,priority,updated_by)
   SELECT $1,$2,$3,$4,$5,$6 WHERE $7::int=0
   ON CONFLICT (organization_id,source_type,source_id) DO NOTHING RETURNING version`,
  [row.organization_id,row.source_type,row.id,input.assignedTo,input.priority,actorId,input.version])).rows[0]
  || (await client.query(`UPDATE pending_operation_assignments SET assigned_to=$4,priority=$5,updated_by=$6,updated_at=NOW(),version=version+1
   WHERE organization_id=$1 AND source_type=$2 AND source_id=$3 AND version=$7 RETURNING version`,
  [row.organization_id,row.source_type,row.id,input.assignedTo,input.priority,actorId,input.version])).rows[0];
const history = (client,row,actorId,input) => client.query(
  `INSERT INTO pending_operation_history(organization_id,source_type,source_id,actor_id,before_data,after_data)
   VALUES($1,$2,$3,$4,$5::jsonb,$6::jsonb)`,[row.organization_id,row.source_type,row.id,actorId,
    JSON.stringify({ assignedTo: row.assigned_to,priority: row.effective_priority,version: row.version }),JSON.stringify(input)]);
module.exports = { list,find,assignees,save,history,baseSql };
