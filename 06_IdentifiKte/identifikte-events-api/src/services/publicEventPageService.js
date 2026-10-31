const db = require('../config/database');
const { randomUUID } = require('node:crypto');
const { AppError } = require('../middleware/errorHandler');
const { calculateRoute } = require('./routeRoutingService');

const DEFAULT_CONTENT = Object.freeze({
  publicDescription: '',
  schedule: [],
  publicLocation: '',
  coverPosition: { x: 50, y: 50 },
  showEndDate: false,
  route: null,
  points: [],
  contacts: [],
  announcements: [],
});
const POINT_TYPES = new Set(['departure', 'arrival', 'route_stop', 'rest', 'hydration', 'medical', 'bathroom', 'food', 'meeting', 'information', 'other']);
const CONTACT_TYPES = new Set(['coordination', 'medical', 'emergency', 'information', 'other']);

const fail = (message, status = 400, code = 'VALIDATION_ERROR') => { throw new AppError(message, status, code); };
const cleanText = (value, max, { required = false } = {}) => {
  const text = String(value ?? '').trim();
  if (required && !text) fail('Falta un campo obligatorio.');
  if (text.length > max) fail('Un campo supera la longitud permitida.');
  return text;
};
const listInput = (value, label, max) => {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > max) fail(`${label} debe ser una lista válida.`);
  if (value.some((item) => !item || typeof item !== 'object' || Array.isArray(item))) fail(`${label} contiene un elemento inválido.`);
  return value;
};
const safeUrl = (value) => {
  if (!value) return '';
  const text = cleanText(value, 1000);
  if (text.startsWith('/') && !text.startsWith('//')) {
    const url = new URL(text, 'https://identifikte.invalid');
    if (url.origin === 'https://identifikte.invalid' && url.pathname.startsWith('/uploads/') && !url.search && !url.hash) return url.pathname;
    fail('La imagen debe usar una URL HTTPS válida.');
  }
  let url;
  try { url = new URL(text); } catch { fail('La imagen debe usar una URL HTTPS válida.'); }
  if (url.protocol !== 'https:') fail('La imagen debe usar una URL HTTPS válida.');
  return url.toString();
};
const normalizeContent = (input = {}) => {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('Contenido de página inválido.');
  const allowed = new Set(['publicDescription', 'schedule', 'publicLocation', 'coverImage', 'coverPosition', 'showEndDate', 'route', 'points', 'contacts', 'announcements']);
  if (Object.keys(input).some((key) => !allowed.has(key))) fail('El contenido incluye campos no permitidos.');
  const schedule = listInput(input.schedule, 'Horarios', 100).map((item) => ({
    label: cleanText(item.label, 120, { required: true }),
    time: cleanText(item.time, 80),
    description: cleanText(item.description, 500),
  }));
  const points = listInput(input.points, 'Puntos', 250).map((item, index) => {
    if (!POINT_TYPES.has(item.type)) fail('Tipo de punto inválido.');
    if (item.lat === '' || item.lng === '' || item.lat === undefined || item.lng === undefined) fail('Las coordenadas del punto son obligatorias.');
    const lat = Number(item.lat); const lng = Number(item.lng);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) fail('Coordenadas de punto inválidas.');
    return { id: cleanText(item.id || randomUUID(), 80), name: cleanText(item.name, 120, { required: true }), type: item.type,
      publicDescription: cleanText(item.publicDescription, 1000), lat, lng, displayOrder: Number.isInteger(Number(item.displayOrder)) ? Number(item.displayOrder) : index + 1,
      address: cleanText(item.address, 1000), schedule: cleanText(item.schedule, 100), visible: item.visible !== false };
  });
  const contacts = listInput(input.contacts, 'Contactos', 50).map((item, index) => {
    if (!CONTACT_TYPES.has(item.type)) fail('Tipo de contacto inválido.');
    const phone = cleanText(item.phone, 80, { required: true });
    return { id: cleanText(item.id || randomUUID(), 80), label: cleanText(item.label, 120, { required: true }), type: item.type,
      phone, description: cleanText(item.description, 500),
      displayOrder: Number.isInteger(Number(item.displayOrder)) ? Number(item.displayOrder) : index + 1, visible: item.visible !== false };
  });
  const announcements = listInput(input.announcements, 'Avisos', 200).map((item, index) => {
    const status = item.status === undefined ? 'DRAFT' : item.status;
    if (!['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(status)) fail('Estado de aviso inválido.');
    const expiresAt = item.expiresAt ? new Date(item.expiresAt) : null;
    if (expiresAt && Number.isNaN(expiresAt.getTime())) fail('Fecha de expiración inválida.');
    return { id: cleanText(item.id || randomUUID(), 80), title: cleanText(item.title, 160, { required: true }),
      message: cleanText(item.message, 5000, { required: true }), status, publishedAt: item.publishedAt || null,
      expiresAt: expiresAt?.toISOString() || null, createdBy: item.createdBy || null, createdAt: item.createdAt || null,
      updatedAt: item.updatedAt || null, displayOrder: Number.isInteger(Number(item.displayOrder)) ? Number(item.displayOrder) : index + 1 };
  });
  if (input.route !== undefined && input.route !== null && (typeof input.route !== 'object' || Array.isArray(input.route))) fail('Ruta inválida.');
  const route = input.route ? {
    origin: cleanText(input.route.origin, 1000), destination: cleanText(input.route.destination, 1000),
    waypoints: Array.isArray(input.route.waypoints) ? input.route.waypoints.map((point) => {
      if (point.lat === '' || point.lng === '' || point.lat === undefined || point.lng === undefined) fail('Las coordenadas del waypoint son obligatorias.');
      const lng = Number(point.lng); const lat = Number(point.lat);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) fail('Waypoint inválido.');
      return { id: cleanText(point.id || randomUUID(), 80), name: cleanText(point.name, 120), address: cleanText(point.address, 1000), lat, lng };
    }) : [],
    geometry: input.route.geometry?.type === 'LineString' && Array.isArray(input.route.geometry.coordinates)
      && input.route.geometry.coordinates.length >= 2 && input.route.geometry.coordinates.length <= 10000
      && input.route.geometry.coordinates.every((point) => Array.isArray(point) && point.length >= 2
        && Number.isFinite(Number(point[0])) && Number(point[0]) >= -180 && Number(point[0]) <= 180
        && Number.isFinite(Number(point[1])) && Number(point[1]) >= -90 && Number(point[1]) <= 90)
      ? input.route.geometry : null,
    distanceMeters: Number.isFinite(Number(input.route.distanceMeters)) ? Number(input.route.distanceMeters) : null,
    durationSeconds: Number.isFinite(Number(input.route.durationSeconds)) ? Number(input.route.durationSeconds) : null,
    provider: cleanText(input.route.provider, 40), calculatedAt: input.route.calculatedAt || null,
  } : null;
  const position = input.coverPosition ?? DEFAULT_CONTENT.coverPosition;
  if (!position || typeof position !== 'object' || Array.isArray(position)) fail('La posición de portada es inválida.');
  const coverPosition = { x: Number(position.x), y: Number(position.y) };
  if (!Number.isFinite(coverPosition.x) || coverPosition.x < 0 || coverPosition.x > 100
    || !Number.isFinite(coverPosition.y) || coverPosition.y < 0 || coverPosition.y > 100) fail('La posición de portada es inválida.');
  return { publicDescription: cleanText(input.publicDescription, 10000), schedule, publicLocation: cleanText(input.publicLocation, 1000),
    coverImage: safeUrl(input.coverImage), coverPosition, showEndDate: input.showEndDate === true, route, points, contacts, announcements };
};

const toPublicSnapshotDto = (snapshot, publication) => {
  const event = snapshot?.event || {};
  const route = snapshot?.route;
  const geometry = route?.geometry?.type === 'LineString' && Array.isArray(route.geometry.coordinates)
    ? { type: 'LineString', coordinates: route.geometry.coordinates
      .filter((point) => Array.isArray(point) && point.length >= 2 && Number.isFinite(Number(point[0])) && Number.isFinite(Number(point[1])))
      .map((point) => [Number(point[0]), Number(point[1])]) }
    : null;
  const announcements = Array.isArray(snapshot?.announcements) ? snapshot.announcements : [];

  return {
    event: {
      name: event.name || '',
      description: event.description || '',
      startDate: event.startDate || null,
      endDate: event.endDate || null,
      showEndDate: event.showEndDate === true,
      location: event.location || '',
      organizationName: event.organizationName || '',
      coverImage: event.coverImage || '',
      coverPosition: event.coverPosition || DEFAULT_CONTENT.coverPosition,
      price: event.price != null && Number.isFinite(Number(event.price)) ? Number(event.price) : null,
      currency: event.currency || 'ARS',
      hasAddons: event.hasAddons === true,
      ticketTypes: (Array.isArray(event.ticketTypes) ? event.ticketTypes : []).map((ticket) => ({
        id: ticket.id || '', name: ticket.name || '', description: ticket.description || '',
        price: Number(ticket.price) || 0, currency: ticket.currency || event.currency || 'ARS',
      })),
    },
    schedule: (Array.isArray(snapshot?.schedule) ? snapshot.schedule : []).map((item) => ({
      label: item.label || '', time: item.time || '', description: item.description || '',
    })),
    route: route ? {
      origin: route.origin || '', destination: route.destination || '',
      waypoints: (Array.isArray(route.waypoints) ? route.waypoints : []).map((point) => ({
        id: point.id || '', name: point.name || '', address: point.address || '', lat: Number(point.lat), lng: Number(point.lng),
      })),
      geometry,
      distanceMeters: Number.isFinite(Number(route.distanceMeters)) ? Number(route.distanceMeters) : null,
      durationSeconds: Number.isFinite(Number(route.durationSeconds)) ? Number(route.durationSeconds) : null,
      provider: route.provider || '', calculatedAt: route.calculatedAt || null,
    } : null,
    points: (Array.isArray(snapshot?.points) ? snapshot.points : []).map((point) => ({
      id: point.id, name: point.name || '', type: point.type || '', publicDescription: point.publicDescription || '',
      lat: Number(point.lat), lng: Number(point.lng), displayOrder: Number(point.displayOrder) || 0, address: point.address || '', schedule: point.schedule || '',
    })),
    contacts: (Array.isArray(snapshot?.contacts) ? snapshot.contacts : []).map((contact) => ({
      id: contact.id, label: contact.label || '', type: contact.type || '', phone: contact.phone || '',
      description: contact.description || '', displayOrder: Number(contact.displayOrder) || 0,
    })),
    announcements: announcements
      .filter((item) => !item.expiresAt || new Date(item.expiresAt) > new Date())
      .map((item) => ({ id: item.id, title: item.title || '', message: item.message || '',
        publishedAt: item.publishedAt || null, expiresAt: item.expiresAt || null })),
    publication: { publishedAt: publication.publishedAt, revision: Number(publication.publishedRevision) },
  };
};

const ensurePage = async (client, organizationId, eventId, actorId) => {
  const event = await client.query('SELECT id FROM events_base WHERE id=$1 AND organization_id=$2 AND deleted_at IS NULL', [eventId, organizationId]);
  if (!event.rowCount) throw new AppError('Evento no encontrado.', 404, 'NOT_FOUND');
  await client.query(`INSERT INTO public_event_pages (organization_id,event_id,created_by,updated_by)
    VALUES ($1,$2,$3,$3) ON CONFLICT (event_id) DO NOTHING`, [organizationId, eventId, actorId]);
  return client.query('SELECT * FROM public_event_pages WHERE event_id=$1 AND organization_id=$2 FOR UPDATE', [eventId, organizationId]);
};

const getAdminPage = ({ organizationId, eventId }) => db.withTenantTransaction(organizationId, async (client) => {
  const result = await client.query('SELECT * FROM public_event_pages WHERE event_id=$1 AND organization_id=$2', [eventId, organizationId]);
  const row = result.rows[0];
  return { draft: row?.draft_content || DEFAULT_CONTENT, publishedAt: row?.published_at || null,
    publishedRevision: Number(row?.published_revision || 0), draftRevision: Number(row?.draft_revision || 0),
    isPublished: Boolean(row?.is_published), publishedSnapshot: row?.published_snapshot || null, updatedAt: row?.updated_at || null };
});

const saveDraft = ({ organizationId, eventId, actorId, content }) => db.withTenantTransaction(organizationId, async (client) => {
  const normalized = normalizeContent(content);
  const pageResult = await ensurePage(client, organizationId, eventId, actorId);
  const page = pageResult.rows[0];
  const existing = normalizeContent(page.draft_content);
  if (normalized.route?.geometry && JSON.stringify(normalized.route.geometry) !== JSON.stringify(existing.route?.geometry || null)) {
    throw new AppError('La geometría solo puede cambiar al calcular la ruta con OSRM.', 400, 'PUBLIC_ROUTE_GEOMETRY_READ_ONLY');
  }
  const oldNotices = new Map(existing.announcements.map((item) => [item.id, item]));
  const now = new Date().toISOString();
  normalized.announcements = normalized.announcements.map((item) => {
    const prior = oldNotices.get(item.id);
    return { ...item, createdBy: prior?.createdBy || actorId, createdAt: prior?.createdAt || now,
      publishedAt: item.status === 'PUBLISHED' ? (prior?.status === 'PUBLISHED' ? prior.publishedAt : now) : null, updatedAt: now };
  });
  const result = await client.query(`UPDATE public_event_pages SET draft_content=$1::jsonb,draft_revision=draft_revision+1,
    updated_by=$2,updated_at=NOW() WHERE event_id=$3 AND organization_id=$4
    RETURNING draft_content,draft_revision,published_revision,published_at`, [JSON.stringify(normalized), actorId, eventId, organizationId]);
  return { draft: result.rows[0].draft_content, draftRevision: Number(result.rows[0].draft_revision),
    publishedRevision: Number(result.rows[0].published_revision), publishedAt: result.rows[0].published_at };
});

const calculateDraftRoute = async ({ organizationId, eventId, actorId, route }) => {
  const points = [route.originPoint, ...(route.waypoints || []), route.destinationPoint].map((point) => ({ lat: point.lat, lng: point.lng }));
  const calculated = await calculateRoute({ points });
  return db.withTenantTransaction(organizationId, async (client) => {
    const rowResult = await ensurePage(client, organizationId, eventId, actorId);
    const row = rowResult.rows[0];
    const content = normalizeContent(row.draft_content);
    content.route = { origin: cleanText(route.origin, 1000), destination: cleanText(route.destination, 1000),
      waypoints: [route.originPoint, ...(route.waypoints || []), route.destinationPoint].map((point) => ({ id: cleanText(point.id || randomUUID(), 80), name: cleanText(point.name, 120), address: cleanText(point.address, 1000), lat: Number(point.lat), lng: Number(point.lng) })),
      ...calculated, calculatedAt: new Date().toISOString() };
    const updated = await client.query(`UPDATE public_event_pages SET draft_content=$1::jsonb,draft_revision=draft_revision+1,updated_by=$2,updated_at=NOW()
      WHERE id=$3 RETURNING draft_content,draft_revision,published_revision,published_at`, [JSON.stringify(content), actorId, row.id]);
    return { ...updated.rows[0], draft: updated.rows[0].draft_content, route: content.route };
  });
};

const publish = ({ organizationId, eventId, actorId }) => db.withTenantTransaction(organizationId, async (client) => {
  const pageResult = await ensurePage(client, organizationId, eventId, actorId);
  const page = pageResult.rows[0];
  const eventResult = await client.query(`SELECT e.name,e.description,e.start_date,e.end_date,e.location,e.settings,o.name AS organization_name
    FROM events_base e JOIN organizations o ON o.id=e.organization_id
    WHERE e.id=$1 AND e.organization_id=$2 AND e.deleted_at IS NULL`, [eventId, organizationId]);
  const event = eventResult.rows[0];
  if (!event) throw new AppError('Evento no encontrado.', 404, 'NOT_FOUND');
  const settings = event.settings || {};
  const ticketTypes = Array.isArray(settings.ticket_types) ? settings.ticket_types.map((ticket) => ({
    id: ticket.id, name: ticket.name, description: ticket.description, price: Number(ticket.price) || 0, currency: ticket.currency || settings.currency || 'ARS',
  })) : [];
  const configuredAddons = settings.addons || settings.add_ons || [];
  const hasAddons = (Array.isArray(configuredAddons) && configuredAddons.length > 0)
    || (Array.isArray(settings.ticket_types) && settings.ticket_types.some((ticket) => {
      const extras = ticket?.addons || ticket?.add_ons;
      return Array.isArray(extras) && extras.length > 0;
    }));
  const content = normalizeContent(page.draft_content);
  const storedLocation = typeof event.location === 'string' ? event.location : [event.location?.address, event.location?.city, event.location?.state, event.location?.country].filter(Boolean).join(', ') || event.location?.name || '';
  const snapshot = { event: { name: event.name, description: content.publicDescription || event.description || '', startDate: event.start_date,
    endDate: event.end_date, showEndDate: content.showEndDate === true, location: content.publicLocation || storedLocation,
    organizationName: event.organization_name, coverImage: content.coverImage, coverPosition: content.coverPosition,
    price: settings.price != null && Number.isFinite(Number(settings.price)) ? Number(settings.price) : null,
    currency: settings.currency || 'ARS', hasAddons, ticketTypes },
    schedule: content.schedule, route: content.route, points: content.points.filter((item) => item.visible).sort((a,b) => a.displayOrder-b.displayOrder),
    contacts: content.contacts.filter((item) => item.visible).sort((a,b) => a.displayOrder-b.displayOrder),
    announcements: content.announcements.filter((item) => item.status === 'PUBLISHED' && (!item.expiresAt || new Date(item.expiresAt) > new Date()))
      .sort((a,b) => a.displayOrder-b.displayOrder).map(({ id, title, message, publishedAt, expiresAt }) => ({ id, title, message, publishedAt, expiresAt })),
  };
  const updated = await client.query(`UPDATE public_event_pages SET published_snapshot=$1::jsonb,is_published=TRUE,published_at=NOW(),
    published_revision=draft_revision,updated_by=$2,updated_at=NOW() WHERE id=$3
    RETURNING published_at,published_revision,draft_revision`, [JSON.stringify(snapshot), actorId, page.id]);
  return { isPublished: true, publishedAt: updated.rows[0].published_at, publishedRevision: Number(updated.rows[0].published_revision), draftRevision: Number(updated.rows[0].draft_revision) };
});

const unpublish = ({ organizationId, eventId, actorId }) => db.withTenantTransaction(organizationId, async (client) => {
  const result = await client.query(`UPDATE public_event_pages SET is_published=FALSE,updated_by=$1,updated_at=NOW()
    WHERE event_id=$2 AND organization_id=$3 RETURNING draft_revision`, [actorId, eventId, organizationId]);
  if (!result.rowCount) throw new AppError('Página no encontrada.', 404, 'NOT_FOUND');
  return { isPublished: false, draftRevision: Number(result.rows[0].draft_revision) };
});

const getPublicPage = async (slug) => db.withPublicTransaction(async (client) => {
  const result = await client.query(`SELECT p.published_snapshot,p.published_at,p.published_revision
    FROM events_base e JOIN public_event_pages p ON p.event_id=e.id AND p.organization_id=e.organization_id
    WHERE (
        e.slug=$1 OR (
          trim(both '-' from regexp_replace(
            lower(translate(e.name, 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun')),
            '[^a-z0-9]+', '-', 'g'
          )) || '-' || right(e.id::text, 6)
        )=$1
        OR (
          right(e.id::text, 6) = lower(right($1, 6))
          AND $1 ~* '-[0-9a-f]{6}$'
        )
      ) AND e.status IN ('active','finished','cancelled') AND e.deleted_at IS NULL
      AND p.is_published=TRUE AND p.published_snapshot IS NOT NULL LIMIT 1`, [slug]);
  if (!result.rowCount) throw new AppError('Página del evento no encontrada.', 404, 'NOT_FOUND');
  const row = result.rows[0];
  return toPublicSnapshotDto(row.published_snapshot, { publishedAt: row.published_at, publishedRevision: row.published_revision });
});

module.exports = { DEFAULT_CONTENT, normalizeContent, toPublicSnapshotDto, getAdminPage, saveDraft, calculateDraftRoute, publish, unpublish, getPublicPage };

          )
      ) AND e.status IN ('active','finished','cancelled') AND e.deleted_at IS NULL
      AND p.is_published=TRUE AND p.published_snapshot IS NOT NULL LIMIT 1`, [slug]);
  if (!result.rowCount) throw new AppError('Página del evento no encontrada.', 404, 'NOT_FOUND');
  const row = result.rows[0];
  return toPublicSnapshotDto(row.published_snapshot, { publishedAt: row.published_at, publishedRevision: row.published_revision });
});

module.exports = { DEFAULT_CONTENT, normalizeContent, toPublicSnapshotDto, getAdminPage, saveDraft, calculateDraftRoute, publish, unpublish, getPublicPage };

        )
      ) AND e.status IN ('active','finished','cancelled') AND e.deleted_at IS NULL
      AND p.is_published=TRUE AND p.published_snapshot IS NOT NULL LIMIT 1`, [slug]);
  if (!result.rowCount) throw new AppError('Página del evento no encontrada.', 404, 'NOT_FOUND');
  const row = result.rows[0];
  return toPublicSnapshotDto(row.published_snapshot, { publishedAt: row.published_at, publishedRevision: row.published_revision });
});

module.exports = { DEFAULT_CONTENT, normalizeContent, toPublicSnapshotDto, getAdminPage, saveDraft, calculateDraftRoute, publish, unpublish, getPublicPage };

          )
      ) AND e.status IN ('active','finished','cancelled') AND e.deleted_at IS NULL
      AND p.is_published=TRUE AND p.published_snapshot IS NOT NULL LIMIT 1`, [slug]);
  if (!result.rowCount) throw new AppError('Página del evento no encontrada.', 404, 'NOT_FOUND');
  const row = result.rows[0];
  return toPublicSnapshotDto(row.published_snapshot, { publishedAt: row.published_at, publishedRevision: row.published_revision });
});

module.exports = { DEFAULT_CONTENT, normalizeContent, toPublicSnapshotDto, getAdminPage, saveDraft, calculateDraftRoute, publish, unpublish, getPublicPage };
