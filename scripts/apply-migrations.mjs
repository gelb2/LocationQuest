import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';

const [option, web, worker, applied, ...extra] = process.argv.slice(2);
const byHand = option === '--sql', roles = { web, worker };
if ((option !== undefined && (!['--apply', '--sql'].includes(option) || [web, worker].some(role => !/^[a-z_][a-z0-9_]*$/u.test(role ?? '')))) ||
    byHand !== /^\d+$/u.test(applied ?? '') || extra.length || (!byHand && !process.env.DATABASE_URL) || process.env.VERCEL) {
  throw new Error(`사용법: DATABASE_URL=<DB 소유자의 직접 연결> node scripts/apply-migrations.mjs [--apply <웹 역할> <사진 검사 역할>]
SQL 편집기: node scripts/apply-migrations.mjs --sql <웹 역할> <사진 검사 역할> <적용된 판본>`);
}
const folder = new URL('../db/migrations/', import.meta.url);
const pendingAfter = async version => (await readdir(folder)).filter(name => /^\d{3}_.*\.sql$/u.test(name) && Number(name.slice(0, 3)) > version).sort();
const migration = name => readFile(new URL(name, folder), 'utf8');

/** The grant file without its psql variables. */
async function grants() {
  const text = await readFile(new URL('../db/runtime-grants.sql', import.meta.url), 'utf8');
  return text.replace(/^\\set .*\n/mu, '').replace(/:(["'])lq_(web|worker)_role\1/gu, (_, mark, role) => mark + roles[role] + mark);
}

if (byHand) {
  console.log(`DO $$ BEGIN
  IF (SELECT max(version) FROM schema_migrations) IS DISTINCT FROM ${applied} THEN RAISE EXCEPTION '적용된 판본이 ${applied}이 아닙니다.'; END IF;
END $$;`);
  for (const name of await pendingAfter(applied)) console.log('-- ' + name + '\n' + await migration(name));
  console.log(await grants() + '\nSELECT max(version) AS version FROM schema_migrations;');
} else {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 10_000 });
  await client.connect();
  try {
    await applyPending(client);
  } finally {
    await client.end();
  }
}

async function appliedVersion(client) {
  const { rows: [found] } = await client.query(`SELECT to_regclass('schema_migrations') IS NOT NULL AS recorded, to_regclass('accounts') IS NULL AS blank,
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quest_issues' AND column_name = 'cancel_reason') AS at24`);
  if (found.recorded) return (await client.query('SELECT max(version) AS version FROM schema_migrations')).rows[0].version;
  if (found.blank) return 0;
  // Versions before 025 were not recorded.
  if (found.at24) return 24;
  throw new Error('024보다 오래된 DB입니다. 적용한 판본을 확인한 뒤 024까지 직접 적용하세요.');
}

async function applyPending(client) {
  // One run at a time. The lock ends with the connection.
  await client.query('SELECT pg_advisory_lock(710113629)');
  const version = await appliedVersion(client);
  const pending = await pendingAfter(version);
  console.log(JSON.stringify({ applied: version, pending }));
  if (!option) return;
  for (const name of pending) {
    await client.query(await migration(name));
    console.log(name + ' 적용');
  }
  await client.query(await grants());
  console.log('실행 권한 적용');
}
