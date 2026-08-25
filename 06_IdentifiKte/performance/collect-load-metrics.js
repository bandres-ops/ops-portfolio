/* Collects load-test telemetry from an isolated API/DB/Redis environment. */
const fs = require('fs');
const path = require('path');

const apiUrl = process.env.API_URL || 'http://127.0.0.1:5000';
const databaseUrl = process.env.LOAD_TEST_DATABASE_URL || '';
const redisUrl = process.env.LOAD_TEST_REDIS_URL || '';
const output = process.env.LOAD_METRICS_OUTPUT || path.resolve(process.cwd(), 'load-metrics.jsonl');
const intervalMs = Number(process.env.LOAD_METRICS_INTERVAL_MS || 5000);
const durationMs = Number(process.env.LOAD_METRICS_DURATION_MS || 60000);
const forbidden = /(neon\.tech|render\.com|upstash|resend\.com|mercadopago\.(com|com\.ar))/i;

if (forbidden.test(apiUrl) || forbidden.test(databaseUrl) || forbidden.test(redisUrl)) {
  throw new Error('Refusing external/production-looking load-test target');
}

const pg = databaseUrl ? require('../identifikte-events-api/node_modules/pg') : null;
const redis = redisUrl ? require('../identifikte-events-api/node_modules/redis') : null;
const db = pg ? new pg.Pool({ connectionString: databaseUrl, max: 2, connectionTimeoutMillis: 2000 }) : null;
const redisClient = redis ? redis.createClient({ url: redisUrl }) : null;

async function collect() {
  const sample = { timestamp: new Date().toISOString(), api: null, postgres: null, redis: null };
  try {
    const response = await fetch(`${apiUrl}/metrics`);
    sample.api = response.ok ? (await response.text()).split('\n').filter((line) =>
      /^identifikte_(process_cpu_usage_ratio|process_resident_memory_bytes|http_requests_total|http_errors_total)/.test(line)
    ) : { error: `http_${response.status}` };
  } catch { sample.api = { error: 'unavailable' }; }

  if (db) {
    try {
      const result = await db.query(`
        SELECT numbackends AS connections,
               xact_commit, xact_rollback, tup_returned, tup_fetched,
               blks_read, blks_hit
        FROM pg_stat_database WHERE datname = current_database()
      `);
      const active = await db.query("SELECT COUNT(*)::int AS active_connections FROM pg_stat_activity WHERE state = 'active'");
      let queryStats = null;
      try {
        const slow = await db.query(`
          SELECT queryid, calls, total_exec_time, rows
          FROM pg_stat_statements
          ORDER BY total_exec_time DESC LIMIT 20
        `);
        queryStats = slow.rows;
      } catch { queryStats = { unavailable: 'pg_stat_statements_not_enabled' }; }
      sample.postgres = { database: result.rows[0] || null, active_connections: active.rows[0]?.active_connections ?? null, query_stats: queryStats };
    } catch { sample.postgres = { error: 'unavailable' }; }
  }

  if (redisClient) {
    try {
      if (!redisClient.isOpen) await redisClient.connect();
      const info = await redisClient.info('stats');
      sample.redis = info.split('\r\n').filter((line) => /^(instantaneous_ops_per_sec|keyspace_hits|keyspace_misses|connected_clients):/.test(line));
    } catch { sample.redis = { error: 'unavailable' }; }
  }
  fs.appendFileSync(output, `${JSON.stringify(sample)}\n`, 'utf8');
}

(async () => {
  fs.writeFileSync(output, '', 'utf8');
  const deadline = Date.now() + durationMs;
  do {
    await collect();
    if (Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, intervalMs));
  } while (Date.now() < deadline);
  await db?.end();
  if (redisClient) await redisClient.quit().catch(() => {});
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
