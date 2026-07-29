const BaseRepository = require('./BaseRepository');

class EventRepository extends BaseRepository {
  async findActiveIdBySlug(slug, client = null) {
    const result = await this.query(
      `SELECT id FROM events_base WHERE slug = $1 AND status = 'active' LIMIT 1`,
      [slug],
      client
    );
    return result.rows[0]?.id || null;
  }
}

module.exports = new EventRepository();
