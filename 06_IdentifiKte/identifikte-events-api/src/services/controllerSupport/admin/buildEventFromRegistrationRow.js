const buildEventFromRegistrationRow = (row) => ({
  id: row.event_id,
  name: row.event_name,
  slug: row.event_slug,
  start_date: row.event_start_date,
  end_date: row.event_end_date,
  location: row.event_location,
  settings: row.event_settings,
});
module.exports = { buildEventFromRegistrationRow };
