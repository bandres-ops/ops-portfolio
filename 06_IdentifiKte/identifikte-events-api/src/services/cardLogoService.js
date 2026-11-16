const axios = require('axios');
const https = require('https');
const { assertAllowedWebhookUrl, safeDnsLookup } = require('./outboundWebhookDeliveryService');
const sharp = require('sharp');
const db = require('../config/database');
const StorageFactory = require('./storage/StorageFactory');
const { AppError } = require('../middleware/errorHandler');
const MAX_BYTES = 5 * 1024 * 1024;
const readImage = async stream => {
  const chunks = []; let size = 0;
  for await (const chunk of stream) { size += chunk.length; if (size > MAX_BYTES) throw new Error('Logo exceeds size limit'); chunks.push(chunk); }
  return Buffer.concat(chunks);
};
const legacyPublicUrl = (logoUrl, storage) => {
  try {
    const candidate = new URL(logoUrl);
    let prefix = '/'; let configuredOrigin = false;
    if (storage) {
      const base = new URL(storage.getPublicUrl(''));
      prefix = base.pathname.endsWith('/') ? base.pathname : base.pathname + '/';
      configuredOrigin = candidate.origin === base.origin && candidate.pathname.startsWith(prefix);
    }
    if (candidate.protocol !== 'https:' || (candidate.port && candidate.port !== '443') || candidate.username || candidate.password || candidate.search || candidate.hash) return null;
    const publicR2 = /^pub-[a-f0-9]{32}\.r2\.dev$/i.test(candidate.hostname);
    if (!configuredOrigin && !publicR2) return null;
    const key = configuredOrigin ? candidate.pathname.slice(prefix.length) : candidate.pathname.slice(1);
    // Only the legacy, publicly served upload namespace is eligible. Never fetch arbitrary URLs or private storage keys.
    return /^uploads\/file-\d+-\d+\.(?:png|jpe?g|webp)$/i.test(key) ? candidate.href : null;
  } catch { return null; }
};
const fetchPublicLogo = async url => {
  assertAllowedWebhookUrl(url);
  const agent = new https.Agent({ lookup: safeDnsLookup, autoSelectFamily: false });
  const response = await axios.get(url, { responseType: 'stream', maxRedirects: 0, proxy: false, httpsAgent: agent, timeout: 10000, signal: AbortSignal.timeout(10000) });
  if (Number(response.headers['content-length'] || 0) > MAX_BYTES) { response.data.destroy(); throw new Error('Logo exceeds size limit'); }
  return response.data;
};
const getOrganizationLogoDataUri = async ({ organizationId, branding, database = db, storage = null, fetchImage = fetchPublicLogo }) => {
  const logoUrl = branding?.logo_url;
  if (typeof logoUrl !== 'string' || !logoUrl.trim()) return null;
  try {
    let adapter = storage;
    if (!adapter) {
      try { adapter = StorageFactory.getInstance(); }
      catch (error) { if (!legacyPublicUrl(logoUrl, null)) throw error; }
    }
    const files = await database.withTenantTransaction(organizationId, client => client.query(`SELECT storage_provider,object_key FROM stored_files
      WHERE organization_id=$1 AND classification='PUBLIC_ASSET' AND event_id IS NULL AND registration_id IS NULL AND attendee_id IS NULL
        AND mime_type IN ('image/png','image/jpeg','image/webp') AND size_bytes BETWEEN 1 AND 5242880`, [organizationId]));
    const provider = StorageFactory.resolveProvider();
    const file = adapter && files.rows.find(item => item.storage_provider === provider && adapter.getPublicUrl(item.object_key) === logoUrl);
    let raw;
    if (file) raw = await readImage(await adapter.getStream(file.object_key));
    else {
      const publicUrl = legacyPublicUrl(logoUrl, adapter);
      if (!publicUrl) throw new Error('Unregistered logo is outside trusted legacy storage');
      raw = await readImage(await fetchImage(publicUrl));
    }
    const metadata = await sharp(raw, { limitInputPixels: 20000000 }).metadata();
    if (!['png','jpeg','webp'].includes(metadata.format) || !metadata.width || !metadata.height) throw new Error('Unsupported logo image');
    // Preserve the source resolution; only cap exceptionally large images. Text, icons and QR remain vectors.
    const png = await sharp(raw, { limitInputPixels: 20000000 }).rotate().resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
    if (png.length > MAX_BYTES) throw new Error('Converted logo exceeds size limit');
    return 'data:image/png;base64,' + png.toString('base64');
  } catch {
    throw new AppError('No pudimos cargar el logo de la organización para el PDF. Revisá el logo en Identidad visual y reintentá este mismo trabajo.', 409, 'CARD_PRINT_LOGO_UNAVAILABLE');
  }
};
module.exports = { getOrganizationLogoDataUri, legacyPublicUrl };
