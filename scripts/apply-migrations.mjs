import { spawnSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';

const [option, webRole, workerRole, ...extra] = process.argv.slice(2);
if ((option !== undefined && (option !== '--apply' || !webRole || !workerRole)) || extra.length || !process.env.DATABASE_URL || process.env.VERCEL) {
  throw new Error('사용법: DATABASE_URL=<DB 소유자의 직접 연결> node scripts/apply-migrations.mjs [--apply <웹 역할> <사진 검사 역할>]');
}
const folder = new URL('../db/migrations/', import.meta.url);
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 10_000 });

async function appliedVersion() {
  const { rows: [found] } = await client.query(`SELECT to_regclass('schema_migrations') IS NOT NULL AS recorded, to_regclass('accounts') IS NULL AS blank,
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quest_issues' AND column_name = 'cancel_reason') AS at24`);
  if (found.recorded) return (await client.query('SELECT max(version) AS version FROM schema_migrations')).rows[0].version;
  if (found.blank) return 0;
  // Versions before 025 were not recorded.
  if (found.at24) return 24;
  throw new Error('024보다 오래된 DB입니다. 적용한 판본을 확인한 뒤 024까지 직접 적용하세요.');
}

await client.connect();
try {
  // One run at a time. The lock ends with the connection.
  await client.query('SELECT pg_advisory_lock(710113629)');
  const version = await appliedVersion();
  const pending = (await readdir(folder)).filter(name => /^\d{3}_.*\.sql$/u.test(name) && Number(name.slice(0, 3)) > version).sort();
  console.log(JSON.stringify({ applied: version, pending }));
  if (option) {
    for (const name of pending) {
      await client.query(await readFile(new URL(name, folder), 'utf8'));
      console.log(name + ' 적용');
    }
    const { host, port, user, password, database, ssl } = client.connectionParameters;
    const grants = spawnSync('psql', ['-Xq', '-v', 'lq_web_role=' + webRole, '-v', 'lq_worker_role=' + workerRole,
      '-f', new URL('../db/runtime-grants.sql', import.meta.url).pathname], {
      env: { PATH: process.env.PATH, PGHOST: host, PGPORT: String(port), PGUSER: user, PGPASSWORD: password ?? '', PGDATABASE: database,
        PGSSLMODE: ssl ? 'require' : 'prefer' }, encoding: 'utf8', stdio: ['ignore', 'ignore', 'pipe'],
    });
    if (grants.status !== 0) throw new Error('실행 권한을 적용하지 못했습니다. ' + (grants.error?.message ?? grants.stderr));
    console.log('실행 권한 적용');
  }
} finally {
  await client.end();
}
