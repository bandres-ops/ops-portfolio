const db = require('../config/database');
const { pickupKit, getKitRegistration } = require('../services/kitPickupService');

const lookupKit = async (req, res, next) => {
  try {
    const organizationId = req.eventAccess?.organizationId || req.user?.organizationId;
    const data = await db.withTenantTransaction(organizationId, async (client) => {
      const registration = await getKitRegistration({ client, organizationId, eventId: req.params.eventId, code: req.body.code });
      const pickup = await client.query('SELECT delivered_at FROM registration_kit_pickups WHERE organization_id=$1 AND registration_id=$2', [organizationId, registration.id]);
      const card = await client.query(`SELECT card_number FROM participant_cards WHERE organization_id=$1 AND participant_profile_id=$2 AND operational_status <> 'CANCELLED'`, [organizationId, registration.participant_profile_id]);
      return { registration: { id: registration.id, full_name: registration.full_name }, cardNumber: card.rows[0] ? String(card.rows[0].card_number).padStart(6, '0') : null, deliveredAt: pickup.rows[0]?.delivered_at || null };
    });
    res.json({ success: true, data });
  } catch (error) { next(error); }
};

const deliverKit = async (req, res, next) => {
  try {
    const organizationId = req.eventAccess?.organizationId || req.user?.organizationId;
    const data = await db.withTenantTransaction(organizationId, (client) => pickupKit({
      client, organizationId, eventId: req.params.eventId, actorId: req.user.id,
      code: req.body.code, cardCode: req.body.cardCode,
    }));
    req.auditEntityId = data.registration.id;
    res.json({ success: true, data });
  } catch (error) { next(error); }
};

module.exports = { deliverKit, lookupKit };
