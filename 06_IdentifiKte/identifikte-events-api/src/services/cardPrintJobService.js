const { loadPersonalData } = require('./cardDataService');
const crypto = require('crypto');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const cardService = require('./participantCardService');
const { recordAuditLog } = require('./auditLogger');
const { keyFromEnvironment, encryptPayload, decryptPayload } = require('./cardPrintVault');
const cardPrintRenderer = require('./cardPrintRenderer');
const StorageFactory = require('./storage/StorageFactory');
const sharp = require('sharp');

const MAX_CARDS_PER_JOB = 25;
const VAULT_TTL_MS = 60 * 60 * 1000;
const safeError = (code, status = 409) => new AppError('No se pudo completar el trabajo de impresión.', status, code);
const writeAudit = ({ client, organizationId, actor, action, jobId, details = {} }) => recordAuditLog({
  userId: actor.id, role: actor.role, action, entity: 'card_print_job', entityId: jobId,
  organizationId, details, client,
});
const writeJobHistory = ({ client, organizationId, jobId, actorId = null, action = 'EXPIRED', metadata = {} }) => client.query(
  `INSERT INTO card_print_job_history(organization_id,job_id,actor_id,action,metadata) VALUES($1,$2,$3,$4,$5::jsonb)`,
  [organizationId, jobId, actorId, action, JSON.stringify(metadata)],
);
const streamBuffer = async (stream, maxBytes) => {
  const chunks = []; let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('organization logo too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
};
const getOrganizationLogoDataUri = async ({ organizationId, branding }) => {
  const logoUrl = branding?.logo_url;
  if (typeof logoUrl !== 'string' || !logoUrl) return null;
  try {
    const files = await db.withTenantTransaction(organizationId, (client) => client.query(`SELECT storage_provider,object_key,mime_type,size_bytes
      FROM stored_files WHERE organization_id=$1 AND classification='PUBLIC_ASSET' AND event_id IS NULL
        AND registration_id IS NULL AND attendee_id IS NULL AND mime_type IN ('image/png','image/jpeg','image/webp')
        AND size_bytes BETWEEN 1 AND 5242880`, [organizationId]));
    const storage = StorageFactory.getInstance();
    const file = files.rows.find((candidate) => {
      // Organization logos are uploaded through the active provider used by StorageFactory.
      return candidate.storage_provider === (process.env.STORAGE_PROVIDER || 'local').toLowerCase() && storage.getPublicUrl(candidate.object_key) === logoUrl;
    });
    if (!file) return null;
    const raw = await streamBuffer(await storage.getStream(file.object_key), 5 * 1024 * 1024);
    const metadata = await sharp(raw, { limitInputPixels: 20_000_000 }).metadata();
    if (!['png','jpeg','webp'].includes(metadata.format) || !metadata.width || !metadata.height || metadata.width * metadata.height > 20_000_000) return null;
    const png = await sharp(raw, { limitInputPixels: 20_000_000 })
      .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
      .png().toBuffer();
    if (png.length > 1024 * 1024) return null;
    return `data:image/png;base64,${png.toString('base64')}`;
  } catch { return null; }
};
const normalizeIds = (ids) => {
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > MAX_CARDS_PER_JOB
      || ids.some((id) => typeof id !== 'string') || new Set(ids).size !== ids.length) {
    throw new AppError(`Selecciona entre 1 y ${MAX_CARDS_PER_JOB} participantes sin duplicados.`, 400, 'CARD_PRINT_SELECTION_INVALID');
  }
  return [...ids].sort();
};
const fingerprint = (ids, templateId, versionId, confirmReplacements) => crypto.createHash('sha256')
  .update(JSON.stringify({ ids, templateId, versionId, confirmReplacements })).digest('hex');

const resolveTemplate = async (client, organizationId, templateId, versionId) => {
  const result = await client.query(`SELECT t.id AS template_id,t.name,v.id AS version_id,v.version_number,v.width_mm,v.height_mm,
      v.orientation,v.bleed_mm,v.safe_margin_mm,v.front_layout,v.back_layout
    FROM card_templates t JOIN card_template_versions v ON v.template_id=t.id AND v.organization_id=t.organization_id
    WHERE t.id=$1 AND t.organization_id=$2 AND t.status='ACTIVE' AND v.id=$3`, [templateId, organizationId, versionId]);
  if (!result.rows[0]) throw new AppError('Selecciona una versión publicada de tu organización.', 404, 'CARD_TEMPLATE_VERSION_NOT_FOUND');
  return result.rows[0];
};

const classify = async ({ client, organizationId, profileIds }) => {
  const result = await client.query(`SELECT p.id,p.full_name,c.id AS card_id,c.card_number,c.operational_status,
      pc.id AS active_credential_id,
      EXISTS (SELECT 1 FROM card_print_job_items i JOIN card_print_jobs j ON j.id=i.job_id AND j.organization_id=i.organization_id
        WHERE i.organization_id=p.organization_id AND i.participant_profile_id=p.id
          AND i.status IN ('PENDING','ISSUED','REPLACED','READY','FAILED')
          AND ((j.status='DRAFT' AND j.created_at>NOW()-INTERVAL '1 hour') OR
            (j.status IN ('PREPARING','READY','FAILED') AND j.expires_at>NOW()))) AS has_open_print_job
    FROM organization_participant_profiles p
    LEFT JOIN participant_cards c ON c.organization_id=p.organization_id AND c.participant_profile_id=p.id
    LEFT JOIN participant_credentials pc ON pc.organization_id=p.organization_id AND pc.participant_profile_id=p.id
      AND pc.credential_type='physical' AND pc.status='active'
    WHERE p.organization_id=$1 AND p.id=ANY($2::uuid[])
    ORDER BY p.id`, [organizationId, profileIds]);
  if (result.rows.length !== profileIds.length) throw new AppError('Uno o más perfiles no están disponibles.', 404, 'PARTICIPANT_PROFILE_NOT_FOUND');
  return result.rows.map((row) => {
    let classification; let operation = null;
    if (row.has_open_print_job) classification = 'BLOCKED_INVALID';
    else if (row.operational_status === 'CANCELLED') classification = 'BLOCKED_CANCELLED';
    else if (row.card_id || row.active_credential_id) { classification = 'NEEDS_REPLACE'; operation = 'REPLACE'; }
    else { classification = 'NEEDS_ISSUE'; operation = 'ISSUE'; }
    return { profileId: row.id, classification, operation };
  });
};

const preflight = async ({ organizationId, profileIds, templateId, templateVersionId }) => {
  const ids = normalizeIds(profileIds);
  return db.withTenantTransaction(organizationId, async (client) => {
    await resolveTemplate(client, organizationId, templateId, templateVersionId);
    const participants = await classify({ client, organizationId, profileIds: ids });
    const counts = participants.reduce((total, item) => ({ ...total, [item.classification]: (total[item.classification] || 0) + 1 }), {});
    return { participants, total: ids.length, counts, replacementsRequireConfirmation: (counts.NEEDS_REPLACE || 0) > 0, maximum: MAX_CARDS_PER_JOB };
  });
};

const createJob = async ({ organizationId, actor, profileIds, templateId, templateVersionId, idempotencyKey, confirmReplacements = false }) => {
  const ids = normalizeIds(profileIds);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey || '')) {
    throw new AppError('La clave de idempotencia no es válida.', 400, 'CARD_PRINT_IDEMPOTENCY_KEY_INVALID');
  }
  return db.withTenantTransaction(organizationId, async (client) => {
    // Serialize retries that share an idempotency key before checking for an
    // existing job. The unique index remains the final integrity guard.
    await client.query(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
      [`card-print-job:${organizationId}:${idempotencyKey}`],
    );
    await resolveTemplate(client, organizationId, templateId, templateVersionId);
    const hash = fingerprint(ids, templateId, templateVersionId, confirmReplacements === true);
    const prior = (await client.query(`SELECT id,actor_id,request_fingerprint FROM card_print_jobs WHERE organization_id=$1 AND idempotency_key=$2 FOR UPDATE`, [organizationId, idempotencyKey])).rows[0];
    if (prior) {
      if (prior.actor_id !== actor.id || prior.request_fingerprint !== hash) throw new AppError('La clave ya fue usada por otra solicitud.', 409, 'CARD_PRINT_IDEMPOTENCY_CONFLICT');
      return getJobWithClient(client, organizationId, prior.id);
    }
    const participants = await classify({ client, organizationId, profileIds: ids });
    const replacements = participants.filter((item) => item.classification === 'NEEDS_REPLACE').length;
    if (replacements && confirmReplacements !== true) throw new AppError('Confirma explícitamente los reemplazos de credencial.', 409, 'CARD_PRINT_REPLACEMENT_CONFIRMATION_REQUIRED');
    const actionable = participants.filter((item) => item.operation);
    if (!actionable.length) throw new AppError('No hay participantes disponibles para imprimir.', 409, 'CARD_PRINT_NO_ACTIONABLE_ITEMS');
    const inserted = await client.query(`INSERT INTO card_print_jobs(organization_id,template_id,template_version_id,actor_id,idempotency_key,request_fingerprint)
      VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(organization_id,idempotency_key) DO NOTHING RETURNING id`, [organizationId, templateId, templateVersionId, actor.id, idempotencyKey, hash]);
    const jobId = inserted.rows[0]?.id;
    const existing = jobId ? null : (await client.query(`SELECT id,actor_id,request_fingerprint FROM card_print_jobs WHERE organization_id=$1 AND idempotency_key=$2 FOR UPDATE`, [organizationId, idempotencyKey])).rows[0];
    if (existing) {
      if (existing.actor_id !== actor.id || existing.request_fingerprint !== hash) throw new AppError('La clave ya fue usada por otra solicitud.', 409, 'CARD_PRINT_IDEMPOTENCY_CONFLICT');
      return getJobWithClient(client, organizationId, existing.id);
    }
    for (const item of participants) {
      await client.query(`INSERT INTO card_print_job_items(organization_id,job_id,participant_profile_id,operation,status,error_code)
        VALUES($1,$2,$3,$4,$5,$6)`, [organizationId, jobId, item.profileId, item.operation || 'BLOCKED', item.operation ? 'PENDING' : 'BLOCKED', item.operation ? null : item.classification]);
    }
    await writeAudit({ client, organizationId, actor, action: 'card_print_job.created', jobId, details: { selected: ids.length, issue: participants.filter((item) => item.operation === 'ISSUE').length, replace: replacements, blocked: ids.length - actionable.length } });
    return getJobWithClient(client, organizationId, jobId);
  }).catch((error) => {
    if (error?.code === '23505' && error?.constraint === 'card_print_job_one_open_profile_idx') {
      throw new AppError('Uno de los perfiles ya tiene un trabajo de impresión abierto.', 409, 'CARD_PRINT_PROFILE_JOB_OPEN');
    }
    throw error;
  });
};

const getJobWithClient = async (client, organizationId, jobId) => {
  const job = await client.query(`SELECT j.id,j.organization_id,j.template_id,j.template_version_id,j.actor_id,j.status,j.created_at,j.updated_at,j.expires_at,j.completed_at,j.failure_code,
      v.back_layout IS NOT NULL AS has_back
    FROM card_print_jobs j JOIN card_template_versions v ON v.id=j.template_version_id AND v.template_id=j.template_id AND v.organization_id=j.organization_id
    WHERE j.id=$1 AND j.organization_id=$2`, [jobId, organizationId]);
  if (!job.rows[0]) throw new AppError('Trabajo no encontrado.', 404, 'CARD_PRINT_JOB_NOT_FOUND');
  const items = await client.query(`SELECT id,participant_profile_id,operation,status,error_code FROM card_print_job_items
    WHERE job_id=$1 AND organization_id=$2 ORDER BY created_at,id`, [jobId, organizationId]);
  return { ...job.rows[0], items: items.rows };
};
const getJob = ({ organizationId, jobId }) => db.withTenantTransaction(organizationId, async (client) => {
  await expireIfNeeded(client, organizationId, jobId, null);
  return getJobWithClient(client, organizationId, jobId);
});

const expireIfNeeded = async (client, organizationId, jobId, actor) => {
  const result = await client.query(`SELECT id,status,expires_at,created_at,failure_code FROM card_print_jobs WHERE id=$1 AND organization_id=$2 FOR UPDATE`, [jobId, organizationId]);
  const job = result.rows[0];
  if (!job) throw new AppError('Trabajo no encontrado.', 404, 'CARD_PRINT_JOB_NOT_FOUND');
  if (job.status === 'EXPIRED') return { ...job, expired: true };
  const draftExpired = job.status === 'DRAFT' && new Date(job.created_at).getTime() + VAULT_TTL_MS <= Date.now();
  if (draftExpired || (job.expires_at && new Date(job.expires_at).getTime() <= Date.now())) {
    await client.query(`DELETE FROM card_print_job_vault WHERE job_id=$1 AND organization_id=$2`, [jobId, organizationId]);
    await client.query(`UPDATE card_print_job_items SET status='EXPIRED',updated_at=NOW() WHERE job_id=$1 AND organization_id=$2 AND status IN ('PENDING','ISSUED','REPLACED','READY','FAILED')`, [jobId, organizationId]);
    await client.query(`UPDATE card_print_jobs SET status='EXPIRED',failure_code='MATERIAL_EXPIRED',updated_at=NOW() WHERE id=$1 AND organization_id=$2`, [jobId, organizationId]);
    await writeJobHistory({ client, organizationId, jobId, actorId: actor?.id || null });
    if (actor) await writeAudit({ client, organizationId, actor, action: 'card_print_job.expired', jobId });
    return { ...job, expired: true };
  }
  return job;
};

const prepare = async ({ organizationId, actor, jobId, req }) => {
  const start = Date.now();
  let initial;
  try {
    keyFromEnvironment();
    initial = await db.withTenantTransaction(organizationId, async (client) => {
      const expiry = await expireIfNeeded(client, organizationId, jobId, actor);
      if (expiry.expired) return { expired: true };
      if (expiry.failure_code === 'CREDENTIAL_CHANGED') throw new AppError('Las credenciales cambiaron; crea un nuevo trabajo explícito.', 409, 'CARD_PRINT_CREDENTIAL_CHANGED');
      if (expiry.status === 'COMPLETED') throw new AppError('El trabajo ya fue completado.', 409, 'CARD_PRINT_JOB_COMPLETED');
      if (expiry.status === 'READY') return getJobWithClient(client, organizationId, jobId);
      await client.query(`UPDATE card_print_jobs SET status='PREPARING',failure_code=NULL,expires_at=COALESCE(expires_at,NOW()+INTERVAL '1 hour'),updated_at=NOW() WHERE id=$1 AND organization_id=$2`, [jobId, organizationId]);
      return getJobWithClient(client, organizationId, jobId);
    });
    if (initial.expired) throw new AppError('El material temporal venció. Inicia un reemplazo explícito para imprimir nuevamente.', 410, 'CARD_PRINT_JOB_EXPIRED');
    for (const item of initial.items.filter((row) => ['PENDING','FAILED'].includes(row.status))) {
      await db.withTenantTransaction(organizationId, async (client) => {
        const locked = await client.query(`SELECT i.*,j.status AS job_status,j.expires_at FROM card_print_job_items i
          JOIN card_print_jobs j ON j.id=i.job_id AND j.organization_id=i.organization_id
          WHERE i.id=$1 AND i.job_id=$2 AND i.organization_id=$3 FOR UPDATE OF i,j`, [item.id, jobId, organizationId]);
        const row = locked.rows[0];
        if (!row || !['PENDING','FAILED'].includes(row.status) || row.job_status !== 'PREPARING') return;
        if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) throw safeError('CARD_PRINT_JOB_EXPIRED', 410);
        const operation = row.operation === 'ISSUE' ? cardService.issueCard : cardService.replaceCard;
        const issued = await operation({ client, organizationId, profileId: row.participant_profile_id, actor, req });
        const expiresAt = new Date(Date.now() + VAULT_TTL_MS);
        const envelope = encryptPayload({ payload: issued.qrPayload, organizationId, jobId, itemId: row.id, credentialId: issued.credential.id });
        await client.query(`UPDATE card_print_jobs SET expires_at=COALESCE(expires_at,$3),updated_at=NOW() WHERE id=$1 AND organization_id=$2`, [jobId, organizationId, expiresAt]);
        await client.query(`INSERT INTO card_print_job_vault(item_id,organization_id,job_id,credential_id,key_version,nonce,ciphertext,auth_tag,expires_at)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [row.id, organizationId, jobId, issued.credential.id, envelope.key_version, envelope.nonce, envelope.ciphertext, envelope.auth_tag, expiresAt]);
        await client.query(`UPDATE card_print_job_items SET participant_card_id=$1,credential_id=$2,status=$3,error_code=NULL,updated_at=NOW()
          WHERE id=$4 AND organization_id=$5`, [issued.card.id, issued.credential.id, row.operation === 'ISSUE' ? 'ISSUED' : 'REPLACED', row.id, organizationId]);
        await client.query(`UPDATE card_print_job_items SET status='READY',updated_at=NOW() WHERE id=$1 AND organization_id=$2`, [row.id, organizationId]);
      }).catch(async (error) => {
        const code = ['PARTICIPANT_CARD_CANCELLED','ACTIVE_PHYSICAL_CREDENTIAL_EXISTS','CARD_PRINT_VAULT_UNAVAILABLE'].includes(error?.code) ? error.code : 'ITEM_PREPARATION_FAILED';
        await db.withTenantTransaction(organizationId, (client) => client.query(`UPDATE card_print_job_items SET status='FAILED',error_code=$1,updated_at=NOW()
          WHERE id=$2 AND job_id=$3 AND organization_id=$4 AND status IN ('PENDING','FAILED')`, [code, item.id, jobId, organizationId]));
      });
    }
    const finished = await db.withTenantTransaction(organizationId, async (client) => {
      const expiry = await expireIfNeeded(client, organizationId, jobId, actor);
      if (expiry.expired) return { expired: true };
      const counts = await client.query(`SELECT COUNT(*) FILTER(WHERE status='READY') AS ready, COUNT(*) FILTER(WHERE status='FAILED') AS failed,
        COUNT(*) FILTER(WHERE status='BLOCKED') AS blocked FROM card_print_job_items WHERE job_id=$1 AND organization_id=$2`, [jobId, organizationId]);
      if (Number(counts.rows[0].failed)) await client.query(`UPDATE card_print_jobs SET status='FAILED',failure_code='ITEM_PREPARATION_FAILED',updated_at=NOW() WHERE id=$1 AND organization_id=$2`, [jobId, organizationId]);
      else await client.query(`UPDATE card_print_jobs SET status='READY',expires_at=COALESCE(expires_at,$3),updated_at=NOW() WHERE id=$1 AND organization_id=$2`, [jobId, organizationId, new Date(Date.now() + VAULT_TTL_MS)]);
      await writeAudit({ client, organizationId, actor, action: 'card_print_job.prepared', jobId, details: { ready: Number(counts.rows[0].ready), failed: Number(counts.rows[0].failed), blocked: Number(counts.rows[0].blocked), duration_ms: Date.now() - start } });
      return getJobWithClient(client, organizationId, jobId);
    });
    if (finished.expired) throw new AppError('El material temporal venció.', 410, 'CARD_PRINT_JOB_EXPIRED');
    return finished;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw safeError(error?.code || 'CARD_PRINT_PREPARATION_FAILED');
  }
};

const downloadPdf = async ({ organizationId, actor, jobId }) => {
  let renderStage = 'load';
  try {
    keyFromEnvironment();
    const material = await db.withTenantTransaction(organizationId, async (client) => {
      const expiry = await expireIfNeeded(client, organizationId, jobId, actor);
      if (expiry.expired) return { expired: true };
      const jobResult = await client.query(`SELECT j.*,v.width_mm,v.height_mm,v.orientation,v.bleed_mm,v.safe_margin_mm,v.front_layout,v.back_layout,o.name AS organization_name,o.branding
        FROM card_print_jobs j JOIN card_template_versions v ON v.id=j.template_version_id AND v.template_id=j.template_id AND v.organization_id=j.organization_id
        JOIN organizations o ON o.id=j.organization_id WHERE j.id=$1 AND j.organization_id=$2`, [jobId, organizationId]);
      const job = jobResult.rows[0];
      if (!job || !['READY','COMPLETED'].includes(job.status)) throw new AppError('El trabajo aún no está listo para descargar.', 409, 'CARD_PRINT_JOB_NOT_READY');
      const expected = await client.query(`SELECT COUNT(*)::int AS count FROM card_print_job_items
        WHERE job_id=$1 AND organization_id=$2 AND status IN ('READY','COMPLETED')`, [jobId, organizationId]);
      const items = await client.query(`SELECT i.id,i.participant_profile_id,i.participant_card_id,i.credential_id,p.full_name,p.card_data,c.card_number,s.key_version,s.nonce,s.ciphertext,s.auth_tag,s.expires_at
        FROM card_print_job_items i JOIN organization_participant_profiles p ON p.id=i.participant_profile_id AND p.organization_id=i.organization_id
        JOIN participant_cards c ON c.id=i.participant_card_id AND c.organization_id=i.organization_id
        JOIN participant_credentials pc ON pc.id=i.credential_id AND pc.organization_id=i.organization_id AND pc.status='active'
        JOIN card_print_job_vault s ON s.item_id=i.id AND s.organization_id=i.organization_id AND s.job_id=i.job_id AND s.credential_id=i.credential_id
        WHERE i.job_id=$1 AND i.organization_id=$2 AND i.status IN ('READY','COMPLETED') ORDER BY i.created_at,i.id`, [jobId, organizationId]);
      if (!Number(expected.rows[0].count) || Number(expected.rows[0].count) > MAX_CARDS_PER_JOB) throw safeError('CARD_PRINT_ITEMS_INVALID');
      const personalData = await loadPersonalData({ client, organizationId, profiles: items.rows.map(item => ({ id: item.participant_profile_id, card_data: item.card_data })) });
      for (const item of items.rows) item.personal_data = personalData.get(item.participant_profile_id);
      return { job, items: items.rows, expectedCount: Number(expected.rows[0].count) };
    });
    if (material.expired) throw new AppError('El material temporal venció.', 410, 'CARD_PRINT_JOB_EXPIRED');
    const rejectChangedCredentials = async () => {
      await db.withTenantTransaction(organizationId, async (client) => {
        await client.query(`UPDATE card_print_job_items i SET status='BLOCKED',error_code='CREDENTIAL_NOT_ACTIVE',updated_at=NOW()
          WHERE i.job_id=$1 AND i.organization_id=$2 AND i.status IN ('READY','COMPLETED')
            AND NOT EXISTS (SELECT 1 FROM participant_credentials c WHERE c.id=i.credential_id AND c.organization_id=i.organization_id AND c.status='active')`, [jobId, organizationId]);
        await client.query(`UPDATE card_print_jobs SET status='FAILED',failure_code='CREDENTIAL_CHANGED',updated_at=NOW() WHERE id=$1 AND organization_id=$2`, [jobId, organizationId]);
        await writeAudit({ client, organizationId, actor, action: 'card_print_job.failed', jobId, details: { failure_code: 'CREDENTIAL_CHANGED' } });
      });
      throw new AppError('Una credencial del trabajo dejó de estar activa. Ejecuta un nuevo preflight para continuar.', 409, 'CARD_PRINT_CREDENTIAL_CHANGED');
    };
    if (material.items.length !== material.expectedCount) await rejectChangedCredentials();
    const layout = { width_mm: Number(material.job.width_mm), height_mm: Number(material.job.height_mm), orientation: material.job.orientation, bleed_mm: Number(material.job.bleed_mm), safe_margin_mm: Number(material.job.safe_margin_mm), front: material.job.front_layout, back: material.job.back_layout };
    const branding = material.job.branding || {};
    renderStage = 'logo';
    const organizationLogo = await getOrganizationLogoDataUri({ organizationId, branding });
    const svgs = [];
    for (const item of material.items) {
      if (new Date(item.expires_at).getTime() <= Date.now()) throw new AppError('El material temporal venció.', 410, 'CARD_PRINT_JOB_EXPIRED');
      const qr = decryptPayload({ envelope: item, organizationId, jobId, itemId: item.id, credentialId: item.credential_id });
      const data = { organization: { name: material.job.organization_name, logo: organizationLogo, branding }, participant: { fullName: item.full_name, ...item.personal_data }, card: { cardNumber: String(item.card_number).padStart(6, '0') }, credential: { qr } };
      renderStage = 'svg_front';
      svgs.push(await cardPrintRenderer.renderCardSvg({ layout, sideName: 'front', data }));
      if (layout.back) {
        renderStage = 'svg_back';
        svgs.push(await cardPrintRenderer.renderCardSvg({ layout, sideName: 'back', data }));
      }
    }
    renderStage = 'pdf';
    const pdf = await cardPrintRenderer.pdfFromSvgs(svgs, { widthMm: layout.width_mm + 2 * layout.bleed_mm, heightMm: layout.height_mm + 2 * layout.bleed_mm });
    const activeCount = await db.withTenantTransaction(organizationId, (client) => client.query(`SELECT COUNT(*)::int AS count FROM card_print_job_items i
      JOIN participant_credentials c ON c.id=i.credential_id AND c.organization_id=i.organization_id AND c.status='active'
      WHERE i.job_id=$1 AND i.organization_id=$2 AND i.status IN ('READY','COMPLETED')`, [jobId, organizationId]));
    if (Number(activeCount.rows[0].count) !== material.expectedCount) await rejectChangedCredentials();
    renderStage = 'audit';
    await db.withTenantTransaction(organizationId, async (client) => {
      await writeAudit({ client, organizationId, actor, action: 'card_print_job.pdf_generated', jobId, details: { cards: material.items.length, pages: svgs.length } });
      await writeAudit({ client, organizationId, actor, action: 'card_print_job.downloaded', jobId, details: { cards: material.items.length, pages: svgs.length } });
      for (const item of material.items) {
        await client.query(`INSERT INTO participant_card_history(card_id,organization_id,action,actor_id,metadata)
          SELECT c.id,c.organization_id,'PRINTED',$3,$4::jsonb FROM participant_cards c
          JOIN participant_credentials pc ON pc.id=$5 AND pc.organization_id=c.organization_id
            AND pc.participant_profile_id=c.participant_profile_id AND pc.status='active'
          WHERE c.id=$1 AND c.organization_id=$2 AND NOT EXISTS (
            SELECT 1 FROM participant_card_history h WHERE h.card_id=c.id AND h.organization_id=c.organization_id
              AND h.metadata->>'stage'='PDF_DOWNLOADED' AND h.metadata->>'credential_id'=$5::text
              AND COALESCE(h.metadata->>'data_revision','')=COALESCE($4::jsonb->>'data_revision',''))`,
        [item.participant_card_id, organizationId, actor.id, JSON.stringify({ stage: 'PDF_DOWNLOADED', credential_id: item.credential_id, job_id: jobId, data_revision: item.card_data?._revision || '' }), item.credential_id]);
      }
    });
    return pdf;
  } catch (error) {
    if (error.code === 'CARD_PRINT_JOB_EXPIRED' || error instanceof AppError) throw error;
    await db.withTenantTransaction(organizationId, async (client) => {
      await client.query(`UPDATE card_print_jobs SET status='FAILED',failure_code=$3,updated_at=NOW() WHERE id=$1 AND organization_id=$2 AND status='READY'`, [jobId, organizationId, `PDF_${renderStage.toUpperCase()}_FAILED`]);
      await writeAudit({ client, organizationId, actor, action: 'card_print_job.failed', jobId, details: { failure_code: 'PDF_RENDER_FAILED' } });
    });
    throw safeError('CARD_PRINT_RENDER_FAILED');
  }
};

const complete = async ({ organizationId, actor, jobId }) => db.withTenantTransaction(organizationId, async (client) => {
  const job = await expireIfNeeded(client, organizationId, jobId, actor);
  if (job.expired) throw new AppError('El material temporal venció.', 410, 'CARD_PRINT_JOB_EXPIRED');
  const result = await client.query(`UPDATE card_print_jobs SET status='COMPLETED',completed_at=NOW(),updated_at=NOW()
    WHERE id=$1 AND organization_id=$2 AND status='READY' RETURNING id`, [jobId, organizationId]);
  if (!result.rows[0]) throw new AppError('El trabajo debe estar listo antes de marcarlo completado.', 409, 'CARD_PRINT_JOB_NOT_READY');
  await client.query(`UPDATE card_print_job_items SET status='COMPLETED',updated_at=NOW() WHERE job_id=$1 AND organization_id=$2 AND status='READY'`, [jobId, organizationId]);
  await writeAudit({ client, organizationId, actor, action: 'card_print_job.completed', jobId });
  return getJobWithClient(client, organizationId, jobId);
});

const expireDueJobs = async () => db.withGlobalTransaction(
  { actor: { type: 'worker', name: 'card-print-vault-expiry' }, reason: 'expire short-lived card print material' },
  async (client) => {
    const due = await client.query(`SELECT id,organization_id FROM card_print_jobs
      WHERE ((status IN ('PREPARING','READY','FAILED','COMPLETED') AND expires_at<=NOW())
        OR (status='DRAFT' AND created_at<=NOW()-INTERVAL '1 hour'))
      ORDER BY COALESCE(expires_at,created_at+INTERVAL '1 hour'),id FOR UPDATE SKIP LOCKED LIMIT 100`);
    for (const job of due.rows) {
      await client.query('DELETE FROM card_print_job_vault WHERE job_id=$1 AND organization_id=$2', [job.id, job.organization_id]);
      await client.query(`UPDATE card_print_job_items SET status='EXPIRED',updated_at=NOW()
        WHERE job_id=$1 AND organization_id=$2 AND status IN ('PENDING','ISSUED','REPLACED','READY','FAILED')`, [job.id, job.organization_id]);
      await client.query(`UPDATE card_print_jobs SET status='EXPIRED',failure_code='MATERIAL_EXPIRED',updated_at=NOW()
        WHERE id=$1 AND organization_id=$2`, [job.id, job.organization_id]);
      await writeJobHistory({ client, organizationId: job.organization_id, jobId: job.id });
    }
    return due.rows.length;
  },
);

module.exports = { MAX_CARDS_PER_JOB, VAULT_TTL_MS, normalizeIds, preflight, createJob, getJob, prepare, downloadPdf, complete, expireDueJobs, fingerprint, classify };
