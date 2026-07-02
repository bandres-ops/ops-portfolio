const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

const resolveTenant = async (req, res, next) => {
  try {
    let { domain, slug } = req.query;

    if (!domain && !slug) {
      domain = req.headers['x-forwarded-host'] || req.hostname;
    }

    if (!domain && !slug) {
      throw new AppError('No se pudo determinar la organización a partir del Host', 400);
    }

    let query;
    let params;

    if (domain) {
      query = `SELECT name, slug, domain, branding FROM organizations WHERE domain = $1`;
      params = [domain];
    } else {
      query = `SELECT name, slug, domain, branding FROM organizations WHERE slug = $1`;
      params = [slug];
    }

    const result = await db.query(query, params);

    if (result.rows.length === 0) {
      throw new AppError('Organización no encontrada', 404);
    }

    // Return the organization details with default empty branding if null
    const org = result.rows[0];
    res.json({
      success: true,
      data: {
        name: org.name,
        slug: org.slug,
        domain: org.domain,
        branding: org.branding || {}
      }
    });

  } catch (error) {
    next(error);
  }
};

module.exports = {
  resolveTenant,
};
