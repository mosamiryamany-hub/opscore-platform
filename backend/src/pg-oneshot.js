'use strict';
/** Legacy one-shot metadata probe. Unscoped tenant SQL is intentionally disabled. */
const { createPostgresPool } = require('./adapters/postgres');
(async () => {
  const input = JSON.parse(process.argv[2] || '{}');
  const pool = createPostgresPool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const { type, sql, params } = input;
    if (type === 'ping') {
      const r = await pool.query('SELECT current_database() AS database, version() AS server_version');
      process.stdout.write(JSON.stringify({ ok: true, row: r.rows[0] }));
    } else {
      process.stdout.write(JSON.stringify({ ok: false, error: 'UNSCOPED_QUERY_REJECTED' }));
      process.exitCode = 1;
    }
  } catch (e) {
    process.stdout.write(JSON.stringify({ ok: false, error: String(e && e.message || e) }));
    process.exitCode = 1;
  } finally {
    await pool.end().catch(() => {});
  }
})();
