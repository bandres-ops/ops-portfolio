const getCheckpointVisitSummaries = async (db, eventId) => {
  const { rows } = await db.query(
    `SELECT cv.checkpoint_id, cv.staff_id, s.full_name AS staff_name,
            MAX(cv.entered_at) AS last_crossed_at, COUNT(*)::int AS crossing_count
       FROM checkpoint_visits cv
       JOIN staff s ON s.id = cv.staff_id
      WHERE cv.event_id = $1
      GROUP BY cv.checkpoint_id, cv.staff_id, s.full_name
      ORDER BY cv.checkpoint_id, MAX(cv.entered_at) DESC`,
    [eventId]
  );

  const summaries = new Map();
  for (const row of rows) {
    const checkpointId = String(row.checkpoint_id);
    if (!summaries.has(checkpointId)) summaries.set(checkpointId, []);
    summaries.get(checkpointId).push({
      staffId: row.staff_id,
      staffName: row.staff_name,
      lastCrossedAt: row.last_crossed_at,
      crossingCount: Number(row.crossing_count),
    });
  }
  return summaries;
};

module.exports = { getCheckpointVisitSummaries };
