const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

const checkEmailExists = async (req, res, next) => {
  try {
    const { email } = req.query;

    if (!email) {
      return res.json({ success: true, data: { exists: false } });
    }

    const result = await db.query(
      `SELECT id FROM attendees WHERE email = $1 LIMIT 1`,
      [email.toLowerCase().trim()]
    );

    res.json({
      success: true,
      data: {
        exists: result.rows.length > 0
      }
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  checkEmailExists
};
