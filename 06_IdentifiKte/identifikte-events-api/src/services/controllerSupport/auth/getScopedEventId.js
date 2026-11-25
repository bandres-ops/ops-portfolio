const getScopedEventId = (user) => user.staff_event_id || user.admin_event_id || null;
module.exports = { getScopedEventId };
