const db = require('../config/database');
const { verifyQrPayload } = require('./qrCrypto');

const listOwnedProfiles = async (attendeeId) => {
  return db.withAttendeePublicTransaction(attendeeId, [], async (client) => {
    const identities = await client.query('SELECT id FROM participant_identities WHERE attendee_id=$1 ORDER BY id', [attendeeId]);
    const identityIds = identities.rows.map((identity) => identity.id);
    if (!identityIds.length) return [];
    await client.query(`SELECT set_config('app.attendee_identity_ids',$1,true)`, [`{${identityIds.join(',')}}`]);
    const profiles = await client.query(
      `SELECT p.id,p.organization_id,p.participant_identity_id,p.full_name
       FROM organization_participant_profiles p
       WHERE p.participant_identity_id=ANY($1::uuid[])
       ORDER BY p.organization_id,p.created_at,p.id`, [identityIds]
    );
    return profiles.rows;
  });
};

const listOwnedOrganizations = async (attendeeId) => {
  const profiles = await listOwnedProfiles(attendeeId);
  const byOrg = new Map();
  for (const profile of profiles) {
    if (!byOrg.has(profile.organization_id)) byOrg.set(profile.organization_id, []);
    byOrg.get(profile.organization_id).push(profile);
  }

  const organizations = [];
  for (const [organizationId, ownedProfiles] of byOrg) {
    const identityIds = ownedProfiles.map((profile) => profile.participant_identity_id);
    const org = await db.withAttendeeTenantTransaction(organizationId, attendeeId, async (client) => {
      const result = await client.query('SELECT id, name, branding FROM organizations WHERE id = $1', [organizationId]);
      return result.rows[0] || null;
    }, identityIds);
    if (!org) continue;
    const branding = org.branding && typeof org.branding === 'object' ? org.branding : {};
    organizations.push({
      id: org.id,
      name: org.name,
      logo: branding.logo_url || branding.logoUrl || null,
      profiles: ownedProfiles.map((profile) => ({ id: profile.id, displayName: profile.full_name })),
    });
  }
  return organizations;
};

const listOwnedEvents = async (attendeeId) => {
  const profiles = await listOwnedProfiles(attendeeId);
  const byOrg = new Map();
  for (const profile of profiles) {
    if (!byOrg.has(profile.organization_id)) byOrg.set(profile.organization_id, []);
    byOrg.get(profile.organization_id).push(profile.id);
  }

  const events = [];
  for (const [organizationId, profileIds] of byOrg) {
    const identityIds = profiles.filter((profile) => profile.organization_id === organizationId).map((profile) => profile.participant_identity_id);
    const rows = await db.withAttendeeTenantTransaction(organizationId, attendeeId, async (client) => {
      const result = await client.query(
        `SELECT r.id AS registration_id, r.payment_status, r.checked_in, r.created_at AS registration_created_at,
                e.id AS event_id, e.name AS event_name, e.slug AS event_slug, e.start_date, e.end_date,
                e.location, e.settings->>'coverImage' AS cover_image, o.name AS organization_name,
                COALESCE(o.branding->>'logo_url',o.branding->>'logoUrl') AS organization_logo
         FROM registrations_base r
         JOIN events_base e ON e.id = r.event_id AND e.organization_id = r.organization_id
         JOIN organizations o ON o.id=r.organization_id
         WHERE r.participant_profile_id = ANY($1::uuid[])
           AND r.organization_id = $2 AND r.deleted_at IS NULL
         ORDER BY e.start_date DESC NULLS LAST, r.created_at DESC`,
        [profileIds, organizationId]
      );
      return result.rows;
    }, identityIds);
    events.push(...rows.map((row) => ({
      registrationId: row.registration_id,
      registrationStatus: row.checked_in ? 'CHECKED_IN' : String(row.payment_status || 'unknown').toUpperCase(),
      paymentStatus: row.payment_status,
      registeredAt: row.registration_created_at,
      event: {
        id: row.event_id,
        name: row.event_name,
        slug: row.event_slug,
        start: row.start_date,
        end: row.end_date,
        location: typeof row.location === 'string' ? row.location : row.location?.name || row.location?.address || null,
        coverImage: row.cover_image,
      },
      organization: { name: row.organization_name, logo: row.organization_logo },
    })));
  }
  return events.sort((a, b) => new Date(b.event.start || 0) - new Date(a.event.start || 0));
};

const getOwnedEventDetail = async (attendeeId, registrationId) => {
  const profiles = await listOwnedProfiles(attendeeId);
  const profileIds = profiles.map((profile) => profile.id);
  if (!profileIds.length) return null;
  const owner = await db.withAttendeePublicTransaction(attendeeId, profiles.map((profile) => profile.participant_identity_id), (client) => client.query(
    `SELECT organization_id FROM registrations_base
     WHERE id=$1 AND participant_profile_id=ANY($2::uuid[]) AND deleted_at IS NULL LIMIT 1`,
    [registrationId, profileIds]
  ));
  const organizationId = owner.rows[0]?.organization_id;
  if (!organizationId) return null;

  const identityIds = profiles.filter((profile) => profile.organization_id === organizationId).map((profile) => profile.participant_identity_id);
  return db.withAttendeeTenantTransaction(organizationId, attendeeId, async (client) => {
    const result = await client.query(
      `SELECT r.id AS registration_id, r.payment_status, r.checked_in, r.qr_code, r.participant_profile_id,
              e.id AS event_id, e.name AS event_name, e.slug AS event_slug, e.description,
              e.start_date, e.end_date, e.location, e.status AS event_status,
              e.settings->>'qr_secret' AS qr_secret,
              e.settings->>'coverImage' AS cover_image,
              o.name AS organization_name,COALESCE(o.branding->>'logo_url',o.branding->>'logoUrl') AS organization_logo,
              EXISTS (SELECT 1 FROM public_event_pages pp WHERE pp.event_id=e.id AND pp.organization_id=e.organization_id AND pp.is_published=TRUE) AS has_public_page
       FROM registrations_base r JOIN events_base e ON e.id=r.event_id AND e.organization_id=r.organization_id
       JOIN organizations o ON o.id=r.organization_id
       JOIN organization_participant_profiles p ON p.id=r.participant_profile_id AND p.organization_id=r.organization_id
       JOIN participant_identities i ON i.id=p.participant_identity_id
       WHERE r.id=$1 AND r.organization_id=$2 AND i.attendee_id=$3 AND r.deleted_at IS NULL
       LIMIT 1`,
      [registrationId, organizationId, attendeeId]
    );
    const row = result.rows[0];
    if (!row) return null;
    let qrMatchesRegistration = false;
    if (row.qr_code && row.qr_secret) {
      const verified = verifyQrPayload(row.qr_code, row.qr_secret);
      qrMatchesRegistration = verified.valid
        && verified.eventId === row.event_id
        && verified.registrationId === row.registration_id;
    }
    const eventNotEnded = !row.end_date || new Date(row.end_date).getTime() >= Date.now();
    const qrAvailable = row.payment_status === 'paid' && !row.checked_in && eventNotEnded
      && row.event_status === 'active' && qrMatchesRegistration;
    return {
      registration: {
        id: row.registration_id,
        status: row.checked_in ? 'CHECKED_IN' : String(row.payment_status || 'unknown').toUpperCase(),
        paymentStatus: row.payment_status,
        qrAvailable,
        ...(qrAvailable ? { eventQr: row.qr_code } : {}),
      },
      event: {
        id: row.event_id,
        name: row.event_name,
        slug: row.event_slug,
        description: row.description,
        start: row.start_date,
        end: row.end_date,
        location: typeof row.location === 'string' ? row.location : row.location?.name || row.location?.address || null,
        coverImage: row.cover_image,
        publicPageSlug: row.has_public_page ? row.event_slug : null,
        organization: { name: row.organization_name, logo: row.organization_logo },
      },
    };
  }, identityIds);
};

const listOwnedCards = async (attendeeId) => {
  const profiles = await listOwnedProfiles(attendeeId);
  const byOrg = new Map();
  for (const profile of profiles) {
    if (!byOrg.has(profile.organization_id)) byOrg.set(profile.organization_id, []);
    byOrg.get(profile.organization_id).push(profile);
  }
  const cards = [];
  for (const [organizationId, ownedProfiles] of byOrg) {
    const identityIds = ownedProfiles.map((profile) => profile.participant_identity_id);
    const rows = await db.withAttendeeTenantTransaction(organizationId, attendeeId, async (client) => {
      const result = await client.query(
        `SELECT o.name AS organization_name, o.branding, p.full_name, c.card_number, c.operational_status,
                c.issued_at, c.delivered_at, pc.status AS credential_status, pc.issued_at AS credential_issued_at,
                pc.revoked_at AS credential_revoked_at
         FROM participant_cards c
         JOIN organization_participant_profiles p ON p.id=c.participant_profile_id AND p.organization_id=c.organization_id
         JOIN participant_identities i ON i.id=p.participant_identity_id AND i.attendee_id=$1
         JOIN organizations o ON o.id=c.organization_id
         LEFT JOIN LATERAL (
           SELECT status, issued_at, revoked_at FROM participant_credentials
           WHERE organization_id=c.organization_id AND participant_profile_id=c.participant_profile_id
             AND credential_type='physical' ORDER BY issued_at DESC LIMIT 1
         ) pc ON TRUE
         WHERE c.organization_id=$2 AND c.participant_profile_id=ANY($3::uuid[])
         ORDER BY o.name, c.issued_at DESC`,
        [attendeeId, organizationId, ownedProfiles.map((profile) => profile.id)]
      );
      return result.rows;
    }, identityIds);
    cards.push(...rows.map((row) => {
      const branding = row.branding && typeof row.branding === 'object' ? row.branding : {};
      return {
        organization: { name: row.organization_name, logo: branding.logo_url || branding.logoUrl || null },
        participantName: row.full_name,
        card: {
          cardNumber: String(row.card_number).padStart(6, '0'),
          physicalStatus: row.operational_status,
          issuedAt: row.issued_at,
          deliveredAt: row.delivered_at,
        },
        credential: {
          status: row.credential_status || 'not_issued',
          issuedAt: row.credential_issued_at || null,
          revokedAt: row.credential_revoked_at || null,
        },
      };
    }));
  }
  return cards;
};

module.exports = { listOwnedProfiles, listOwnedOrganizations, listOwnedEvents, getOwnedEventDetail, listOwnedCards };
