const { LRUCache } = require('lru-cache');
const db = require('../config/database');
const { tenantStore } = require('./tenantContext');

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

const normalizeHost = (value) => String(value || '').trim().toLowerCase().replace(/\.$/, '');

// Use LRUCache to prevent Memory Leak / DoS by bounding the cache size
const domainCache = new LRUCache({
  max: 5000,
  ttl: CACHE_TTL_MS,
});

const domainTenantResolver = async (req, res, next) => {
  try {
    // SECURITY FIX: Rely on Express's req.hostname which safely handles X-Forwarded-Host 
    // only when 'trust proxy' is configured correctly, preventing Host spoofing.
    const host = normalizeHost(req.hostname);

    if (!host) return tenantStore.run({ scope: 'public' }, () => next());

    let organizationId = null;

    // Check cache
    const cached = domainCache.get(host);
    if (cached && (Date.now() - cached.timestamp < CACHE_TTL_MS)) {
      organizationId = cached.organizationId;
    } else {
      // Look up in DB
      const result = await tenantStore.run({ scope: 'public', publicDomain: host }, () => db.query(
        `
          SELECT id
          FROM organizations
          WHERE (custom_domain = $1 AND custom_domain_status = 'ACTIVE')
             OR (slug = $1 AND $1 NOT LIKE '%.%')
          LIMIT 1
        `,
        [host]
      ));

      if (result.rows.length > 0) {
        organizationId = result.rows[0].id;
      }

      // Update cache (even if null, to cache misses and prevent DDoS)
      domainCache.set(host, {
        organizationId,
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
    // Failsafe: if DB is down or something, just proceed without tenant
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
