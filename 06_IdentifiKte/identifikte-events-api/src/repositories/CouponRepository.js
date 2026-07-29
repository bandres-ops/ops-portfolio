const BaseRepository = require('./BaseRepository');

class CouponRepository extends BaseRepository {
  async findByEventId(eventId, client = null) {
    const result = await this.query(
      `SELECT * FROM event_coupons WHERE event_id = $1 ORDER BY created_at DESC`,
      [eventId],
      client
    );
    return result.rows;
  }

  async findByCodeAndEvent(eventId, code, client = null) {
    const result = await this.query(
      `SELECT * FROM event_coupons WHERE event_id = $1 AND code = $2 LIMIT 1`,
      [eventId, code],
      client
    );
    return result.rows[0] || null;
  }

  async create(data, client = null) {
    const result = await this.query(
      `INSERT INTO event_coupons (event_id, code, discount_type, discount_value, usage_limit, valid_from, valid_until)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        data.event_id,
        data.code,
        data.discount_type,
        data.discount_value,
        data.usage_limit || null,
        data.valid_from || null,
        data.valid_until || null
      ],
      client
    );
    return result.rows[0];
  }

  async delete(eventId, couponId, client = null) {
    const result = await this.query(
      `DELETE FROM event_coupons WHERE id = $1 AND event_id = $2 RETURNING id`,
      [couponId, eventId],
      client
    );
    return result.rowCount > 0;
  }
}

module.exports = new CouponRepository();
