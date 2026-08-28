const { LRUCache } = require('lru-cache');
const db = require('../config/database');
const { tenantStore } = require('./tenantContext');
const { evaluateCustomDomainServing } = require('../services/customDomainService');

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

const normalizeHost = (value) => String(value || '').trim().toLowerCase().replace(/\.$/, '');

// Use LRUCache to prevent Memory Leak / DoS by bounding the cache size
const domainCache = new LRUCache({
  max: 5000,
  ttl: CACHE_TTL_MS,
});

const rejectCustomDomain = (res) => res.status(404)
  .set('Cache-Control', 'no-store')
  .set('X-Robots-Tag', 'noindex, nofollow')
  .json({
    success: false,
    error: {
      code: 'CUSTOM_DOMAIN_UNAVAILABLE',
      message: 'Este dominio no está disponible.',
    },
  });

const domainTenantResolver = async (req, res, next) => {
  const host = normalizeHost(req.hostname);
  try {
    // SECURITY FIX: Rely on Express's req.hostname which safely handles X-Forwarded-Host 
    // only when 'trust proxy' is configured correctly, preventing Host spoofing.
    if (!host) return tenantStore.run({ scope: 'public' }, () => next());

    let organizationId = null;

    // Check cache
    const cached = domainCache.get(host);
    if (cached && cached.kind === 'slug' && (Date.now() - cached.timestamp < CACHE_TTL_MS)) {
      organizationId = cached.organizationId;
    } else {
      // Look up in DB
      const result = await tenantStore.run({ scope: 'public', publicDomain: host }, () => db.query(
        `
          SELECT id, slug, custom_domain, custom_domain_status,
                 custom_domain_verified_at, status, deleted_at
          FROM organizations
          WHERE LOWER(custom_domain) = $1
             OR (slug = $1 AND $1 NOT LIKE '%.%')
          LIMIT 1
        `,
        [host]
      ));

      const candidate = result.rows[0];
      const isCustomDomain = candidate?.custom_domain && normalizeHost(candidate.custom_domain) === host;

      if (isCustomDomain) {
        const eligibility = await evaluateCustomDomainServing({ domainRecord: candidate, client: db });
        if (!eligibility.allowed) return rejectCustomDomain(res);
        organizationId = candidate.id;
      } else if (candidate?.id && !host.includes('.')) {
        organizationId = candidate.id;
      }

      // Update cache (even if null, to cache misses and prevent DDoS)
      domainCache.set(host, {
        organizationId,
        kind: isCustomDomain ? 'custom' : 'slug',
        timestamp: Date.now()
      });
    }

    if (organizationId) {
      // If we found a matching tenant, we run the request within that tenant's context
      const context = {
        scope: 'tenant',
        organizationId,
        isSuperadmin: false,
        globalAuthorization: false,
      };

      return tenantStore.run(context, () => {
        next();
      });
    }

    // No matching tenant found for this host, proceed normally
    tenantStore.run({ scope: 'public' }, () => next());
  } catch (err) {
    // A hostname with a dot may be a custom domain. Do not fall through to a
    // public/default tenant when its serving entitlement cannot be verified.
    if (host.includes('.')) return rejectCustomDomain(res);
    tenantStore.run({ scope: 'public' }, () => next());
  }
};

module.exports = {
  domainTenantResolver,
  invalidateDomainCache: (domain) => {
    const normalized = normalizeHost(domain);
    if (normalized) domainCache.delete(normalized);
  },
  normalizeHost,
};
