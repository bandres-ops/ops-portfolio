const { randomUUID } = require('crypto');
const { AppError } = require('../middleware/errorHandler');
const { recordAuditLog } = require('./auditLogger');
const { cardTemplateLayoutSchema } = require('../validation/cardTemplateSchemas');

const audit = (client, { actor, organizationId, action, id, details = {} }) => recordAuditLog({
  userId: actor.id, role: actor.role, action, entity: 'card_template', entityId: id,
  organizationId, details, client,
});
const notFound = () => new AppError('Plantilla no encontrada.', 404, 'CARD_TEMPLATE_NOT_FOUND');
const translateDuplicateTemplateName = (error) => {
  if (error?.code === '23505' && error?.constraint === 'card_templates_name_org_unique') {
    throw new AppError('Ya existe una plantilla con ese nombre en la organización.', 409, 'CARD_TEMPLATE_NAME_TAKEN');
  }
  throw error;
};
const loadTemplate = async (client, organizationId, templateId, lock = false) => {
  const result = await client.query(`SELECT t.*, v.version_number AS active_version_number
    FROM card_templates t LEFT JOIN card_template_versions v
      ON v.id=t.active_version_id AND v.template_id=t.id AND v.organization_id=t.organization_id
    WHERE t.id=$1 AND t.organization_id=$2 ${lock ? 'FOR UPDATE OF t' : ''}`, [templateId, organizationId]);
  if (!result.rows[0]) throw notFound();
  return result.rows[0];
};
const shapeTemplate = (row) => ({
  id: row.id, organization_id: row.organization_id, name: row.name, status: row.status,
  draft_layout: row.draft_layout, active_version_id: row.active_version_id,
  active_version_number: row.active_version_number,
  created_by: row.created_by, created_at: row.created_at, updated_at: row.updated_at,
});

const list = async ({ client, organizationId }) => {
  const result = await client.query(`SELECT t.*, v.version_number AS active_version_number,
      COALESCE(v.width_mm,(t.draft_layout->>'width_mm')::numeric) AS width_mm,
      COALESCE(v.height_mm,(t.draft_layout->>'height_mm')::numeric) AS height_mm,
      COALESCE(v.orientation,t.draft_layout->>'orientation') AS orientation
    FROM card_templates t LEFT JOIN card_template_versions v
      ON v.id=t.active_version_id AND v.template_id=t.id AND v.organization_id=t.organization_id
    WHERE t.organization_id=$1 ORDER BY t.updated_at DESC,t.id`, [organizationId]);
  return { templates: result.rows.map((row) => ({ ...shapeTemplate(row), width_mm: row.width_mm, height_mm: row.height_mm, orientation: row.orientation })) };
};
const get = async ({ client, organizationId, templateId }) => {
  const row = await loadTemplate(client, organizationId, templateId);
  const versions = await client.query(`SELECT id, version_number, width_mm, height_mm, orientation, bleed_mm,
      safe_margin_mm, front_layout, back_layout, created_by, created_at
    FROM card_template_versions WHERE organization_id=$1 AND template_id=$2 ORDER BY version_number DESC`, [organizationId, templateId]);
  return { ...shapeTemplate(row), versions: versions.rows };
};
const getActive = async ({ client, organizationId }) => {
  const result = await client.query(`SELECT t.name AS template_name,v.* FROM card_templates t
    JOIN card_template_versions v ON v.id=t.active_version_id AND v.template_id=t.id AND v.organization_id=t.organization_id
    WHERE t.organization_id=$1 AND t.status='ACTIVE' ORDER BY t.updated_at DESC LIMIT 1`, [organizationId]);
  return result.rows[0] || null;
};
const create = async ({ client, organizationId, actor, name, layout }) => {
  const parsed = cardTemplateLayoutSchema.parse(layout);
  let result;
  try {
    result = await client.query(`INSERT INTO card_templates(organization_id,name,draft_layout,created_by)
      VALUES($1,$2,$3::jsonb,$4) RETURNING *`, [organizationId, name, JSON.stringify(parsed), actor.id]);
  } catch (error) { translateDuplicateTemplateName(error); }
  await audit(client, { actor, organizationId, action: 'card_template.created', id: result.rows[0].id });
  return shapeTemplate(result.rows[0]);
};
const update = async ({ client, organizationId, actor, templateId, name, layout }) => {
  const current = await loadTemplate(client, organizationId, templateId, true);
  if (current.status === 'ARCHIVED') throw new AppError('Una plantilla archivada no se puede editar.', 409, 'CARD_TEMPLATE_ARCHIVED');
  const parsed = cardTemplateLayoutSchema.parse(layout);
  let result;
  try {
    result = await client.query(`UPDATE card_templates SET name=COALESCE($1,name), draft_layout=$2::jsonb,
      updated_at=NOW() WHERE id=$3 AND organization_id=$4 RETURNING *`, [name || null, JSON.stringify(parsed), templateId, organizationId]);
  } catch (error) { translateDuplicateTemplateName(error); }
  await audit(client, { actor, organizationId, action: 'card_template.draft_updated', id: templateId });
  return shapeTemplate(result.rows[0]);
};
const publish = async ({ client, organizationId, actor, templateId }) => {
  const template = await loadTemplate(client, organizationId, templateId, true);
  if (template.status === 'ARCHIVED') throw new AppError('No se puede publicar una plantilla archivada.', 409, 'CARD_TEMPLATE_ARCHIVED');
  const layout = cardTemplateLayoutSchema.parse(template.draft_layout);
  const nextVersion = await client.query('SELECT COALESCE(MAX(version_number),0)+1 AS n FROM card_template_versions WHERE organization_id=$1 AND template_id=$2', [organizationId, templateId]);
  const versionNumber = Number(nextVersion.rows[0].n);
  const id = randomUUID();
  const inserted = await client.query(`INSERT INTO card_template_versions(
    id,organization_id,template_id,version_number,width_mm,height_mm,orientation,bleed_mm,safe_margin_mm,front_layout,back_layout,created_by
  ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12)
  RETURNING id,organization_id,template_id,version_number,width_mm,height_mm,orientation,bleed_mm,safe_margin_mm,front_layout,back_layout,created_by,created_at`, [
    id, organizationId, templateId, versionNumber, layout.width_mm, layout.height_mm, layout.orientation,
    layout.bleed_mm, layout.safe_margin_mm, JSON.stringify(layout.front), layout.back ? JSON.stringify(layout.back) : null, actor.id,
  ]);
  await client.query(`UPDATE card_templates SET active_version_id=$1,status='ACTIVE',updated_at=NOW()
    WHERE id=$2 AND organization_id=$3`, [id, templateId, organizationId]);
  await audit(client, { actor, organizationId, action: 'card_template.published', id: templateId, details: { version_number: versionNumber } });
  return inserted.rows[0];
};
const archive = async ({ client, organizationId, actor, templateId }) => {
  await loadTemplate(client, organizationId, templateId, true);
  const result = await client.query(`UPDATE card_templates SET status='ARCHIVED',updated_at=NOW()
    WHERE id=$1 AND organization_id=$2 RETURNING *`, [templateId, organizationId]);
  await audit(client, { actor, organizationId, action: 'card_template.archived', id: templateId });
  return shapeTemplate(result.rows[0]);
};
const remove = async ({ client, organizationId, actor, templateId }) => {
  await loadTemplate(client, organizationId, templateId, true);
  const references = await client.query(`SELECT
      EXISTS (SELECT 1 FROM card_template_versions WHERE organization_id=$1 AND template_id=$2) AS has_versions,
      EXISTS (SELECT 1 FROM card_print_jobs WHERE organization_id=$1 AND template_id=$2) AS has_print_jobs`, [organizationId, templateId]);
  if (references.rows[0].has_versions || references.rows[0].has_print_jobs) {
    throw new AppError('Esta plantilla tiene versiones o trabajos de impresión asociados. Archivala para conservar el historial.', 409, 'CARD_TEMPLATE_HAS_HISTORY');
  }
  await audit(client, { actor, organizationId, action: 'card_template.deleted', id: templateId });
  await client.query('DELETE FROM card_templates WHERE id=$1 AND organization_id=$2', [templateId, organizationId]);
  return { id: templateId, deleted: true };
};
const getVersion = async ({ client, organizationId, templateId, versionId }) => {
  const result = await client.query(`SELECT id,organization_id,template_id,version_number,width_mm,height_mm,orientation,
    bleed_mm,safe_margin_mm,front_layout,back_layout,created_by,created_at FROM card_template_versions
    WHERE id=$1 AND template_id=$2 AND organization_id=$3`, [versionId, templateId, organizationId]);
  if (!result.rows[0]) throw notFound();
  return result.rows[0];
};

module.exports = { list, get, getActive, create, update, publish, archive, remove, getVersion };
