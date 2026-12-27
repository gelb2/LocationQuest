// 정본: [운영 DB 마이그레이션](../INFRASTRUCTURE-MIGRATION-CANON.md#운영-db-마이그레이션)
// Drizzle's migrator applies db/migrations in one transaction and records each file in drizzle.__drizzle_migrations.
// Before it, the same files run once in a transaction that is rolled back, to print the rows each file changes.
// The runtime grants follow on the same connection, under the same lock. The SQL editor gets the same steps as text.
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { missingOwner, onVercel, ownerConnection, ownerSource } from './owner-connection.mjs';

const usage = `사용법 (운영: vercel env run -e production -- node scripts/apply-migrations.mjs …, 로컬: DATABASE_URL=<DB 소유자의 직접 연결> …):
  node scripts/apply-migrations.mjs                                                  적용 상태와 남은 파일
  node scripts/apply-migrations.mjs --apply <웹 역할> <사진 검사 역할> [<지금 판본>]
  읽기만 하는 확인: node scripts/apply-migrations.mjs --check <웹 역할> <사진 검사 역할>
  쓰기 멈춤(계정 이전): node scripts/apply-migrations.mjs --freeze <웹 역할> <사진 검사 역할>
  SQL 편집기(2026-12-06 운영에서 쓰지 않음): node scripts/apply-migrations.mjs --sql <웹 역할> <사진 검사 역할> <지금 판본>
  드리즐 기준선 SQL: node scripts/apply-migrations.mjs --baseline <지금 판본>
  드리즐 기준선을 연결로 쓰기(드리즐 기록 없이 복원한 DB): node scripts/apply-migrations.mjs --write-baseline <지금 판본>`;
const [option, ...rest] = process.argv.slice(2);
const isRole = value => /^[a-z_][a-z0-9_]*$/u.test(value ?? ''), isNumber = value => /^\d+$/u.test(value ?? '');
const valid = option === undefined ? rest.length === 0
  : option === '--apply' ? isRole(rest[0]) && isRole(rest[1]) && (rest.length === 2 || (rest.length === 3 && isNumber(rest[2])))
  : option === '--check' || option === '--freeze' ? rest.length === 2 && isRole(rest[0]) && isRole(rest[1])
  : option === '--sql' ? rest.length === 3 && isRole(rest[0]) && isRole(rest[1]) && isNumber(rest[2])
  : option === '--baseline' || option === '--write-baseline' ? rest.length === 1 && isNumber(rest[0]) : false;
const online = option === undefined || ['--apply', '--check', '--freeze', '--write-baseline'].includes(option);
if (valid && online && missingOwner()) throw new Error(`${missingOwner()} 아무것도 바꾸지 않았습니다.`);
if (!valid || (online && !ownerConnection()) || onVercel) throw new Error(usage);

const folder = fileURLToPath(new URL('../db/migrations', import.meta.url));
const LOCK = 710113629, RECORD = 'drizzle.__drizzle_migrations';
/** 만들었다가 접어서 비워 둔 번호. 다음 파일은 이 번호를 건너뛴다. 073은 서울 장소 교체였다(2026-12-27). */
const retired = new Set([73]);
const after = number => retired.has(number + 1) ? after(number + 1) : number + 1;
const migrations = await readFolder();

/** The journal and its files, checked against the rules every migration follows. */
async function readFolder() {
  const { entries } = JSON.parse(await readFile(`${folder}/meta/_journal.json`, 'utf8'));
  const hashes = readMigrationFiles({ migrationsFolder: folder }).map(file => file.hash);
  const listed = new Set(entries.map(entry => entry.tag + '.sql'));
  const strays = (await readdir(folder)).filter(name => name.endsWith('.sql') && !listed.has(name));
  if (strays.length) throw new Error(`저널에 없는 파일: ${strays.join(', ')}. node scripts/new-migration.mjs로 만드세요.`);
  return Promise.all(entries.map(async (entry, index) => {
    const number = Number.parseInt(entry.tag, 10), text = await readFile(`${folder}/${entry.tag}.sql`, 'utf8');
    const problem = entry.idx !== index || number !== after(index ? Number.parseInt(entries[index - 1].tag, 10) : 0) || !new RegExp(`^${String(number).padStart(3, '0')}_[a-z0-9_]+$`, 'u').test(entry.tag)
      ? '번호는 앞 파일 다음 번호여야 합니다'
      : index && entry.when <= entries[index - 1].when ? 'when은 앞 파일보다 커야 합니다. 작으면 드리즐이 운영에서 건너뜁니다'
      : /^(BEGIN|COMMIT);/mu.test(text) ? 'BEGIN·COMMIT을 넣지 않습니다. 적용 도구가 트랜잭션 하나로 감쌉니다'
      : number > 25 && !text.includes(`INSERT INTO schema_migrations (version) VALUES (${number})`) ? `schema_migrations에 ${number}을 적어야 합니다` : '';
    if (problem) throw new Error(`${entry.tag}: ${problem}.`);
    return { tag: entry.tag, number, when: entry.when, hash: hashes[index], text };
  }));
}

const roles = { web: rest[0], worker: rest[1] };
/** The grant file without its psql variables. */
async function grants() {
  const text = await readFile(new URL('../db/runtime-grants.sql', import.meta.url), 'utf8');
  return text.replace(/^\\set .*\n/mu, '').replace(/:(["'])lq_(web|worker)_role\1/gu, (_, mark, role) => mark + roles[role] + mark);
}

/**
 * One transaction for the editor. It waits for any other run, refuses unless the database is where the step expects it,
 * and ends with a row `LQ_DONE_<step>_V<version>` that only appears when the transaction committed.
 * The Neon editor shows only a line per statement after a run of several, so `check` is one statement to run alone afterwards:
 * it reads the database and shows the same row only when the step's work is there, otherwise `LQ_NOT_DONE_<step>_V<version now>`.
 */
function step(id, body, version, conditions) {
  const opened = body.match(/^BEGIN;[ \t]*$/mu), closes = [...body.matchAll(/^COMMIT;[ \t]*$/gmu)];
  if (!opened || closes.length !== 1) throw new Error(`${id}: BEGIN과 COMMIT이 하나씩 있어야 합니다.`);
  const at = closes[0].index;
  const text = body.slice(0, at).replace(/^BEGIN;[ \t]*$/mu, () => `BEGIN;\nSELECT pg_advisory_xact_lock(${LOCK});`) +
    `SELECT set_config('lq.step_done', '${id}', false);\n` + body.slice(at);
  // An editor that keeps its session after a failed step would otherwise refuse everything until the aborted transaction ends.
  // Built with concat so the row itself never appears in the SQL text.
  const check = `SELECT CASE WHEN ${conditions.join('\n  AND ')}
  THEN concat('LQ_', 'DONE_', '${id}', '_V', ${version})
  ELSE concat('LQ_', 'NOT_DONE_', '${id}', '_V', (SELECT max(version) FROM schema_migrations)) END AS lq_done;`;
  return { id, expect: `LQ_DONE_${id}_V${version}`, check, sql: `-- lq:step ${id} expect LQ_DONE_${id}_V${version}
ROLLBACK;
SELECT set_config('lq.step_done', '', false);
${text.trim()}
SELECT concat('LQ_DONE_', current_setting('lq.step_done', true), '_V', max(version)) AS lq_done FROM schema_migrations;` };
}

/** What a database holds once every journal file up to `version` is applied and recorded. */
function recorded(version) {
  const done = migrations.filter(migration => migration.number <= version);
  return [`(SELECT max(version) FROM schema_migrations) = ${version}`, `(SELECT count(*) FROM ${RECORD}) = ${done.length}`,
    `(SELECT max(created_at) FROM ${RECORD}) = ${done.at(-1).when}`];
}

/** The grants step leaves this comment, so a check can tell the grants of this file at this version were committed. */
const grantsMark = (text, version) => `LQ grants V${version} ${createHash('sha256').update(text).digest('hex').slice(0, 12)}`;
const markOf = `obj_description(to_regclass('${RECORD}'), 'pg_class')`;

/** Refuses unless schema_migrations and the drizzle record both stand at `version`. */
function guard(version) {
  const last = migrations.find(migration => migration.number === version)?.when ?? null;
  return `DO $$ BEGIN
  IF to_regclass('${RECORD}') IS NULL THEN RAISE EXCEPTION '드리즐 기준선이 없습니다. apply-migrations.mjs --baseline의 SQL을 먼저 실행하세요.'; END IF;
  IF (SELECT max(version) FROM schema_migrations) IS DISTINCT FROM ${version} THEN RAISE EXCEPTION '적용된 판본이 ${version}이 아닙니다.'; END IF;
  IF (SELECT max(created_at) FROM ${RECORD}) IS DISTINCT FROM ${last} THEN RAISE EXCEPTION '드리즐 기록이 판본 ${version}과 다릅니다.'; END IF;
END $$;`;
}

/** The same work drizzle's migrator does for one file, and the grants afterwards, as editor steps. */
async function editorSteps(applied) {
  const steps = [];
  let version = applied;
  for (const migration of migrations.filter(item => item.number > applied)) {
    steps.push(step(migration.tag.slice(0, 3), `BEGIN;\n${guard(version)}\n${migration.text.trim()}
INSERT INTO ${RECORD} (hash, created_at) VALUES ('${migration.hash}', ${migration.when});\nCOMMIT;`, migration.number, recorded(migration.number)));
    version = migration.number;
  }
  const text = await grants(), mark = grantsMark(text, version);
  const body = text.replace(/^BEGIN;[ \t]*$/mu, () => `BEGIN;\n${guard(version)}`).replace(/^COMMIT;[ \t]*$/mu, () => `COMMENT ON TABLE ${RECORD} IS '${mark}';\nCOMMIT;`);
  steps.push(step('GRANTS', body, version, [`(SELECT max(version) FROM schema_migrations) = ${version}`, `${markOf} = '${mark}'`]));
  return steps;
}

/**
 * Records every journal file up to `version` as applied, for a database the earlier tool brought there or one restored from a dump
 * without the drizzle schema. Runs nothing else.
 */
function baseline(version) {
  const done = migrations.filter(migration => migration.number <= version);
  if (done.at(-1)?.number !== version) throw new Error(`저널에 ${version}번 파일이 없습니다.`);
  return step('BASELINE', `BEGIN;
DO $$ BEGIN
  IF (SELECT max(version) FROM schema_migrations) IS DISTINCT FROM ${version} THEN RAISE EXCEPTION '적용된 판본이 ${version}이 아닙니다.'; END IF;
  IF to_regclass('${RECORD}') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM ${RECORD}) THEN RAISE EXCEPTION '드리즐 기록이 이미 있습니다. 기준선은 한 번만 넣습니다.'; END IF;
  END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS drizzle;
CREATE TABLE IF NOT EXISTS ${RECORD} (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint);
INSERT INTO ${RECORD} (hash, created_at) VALUES
${done.map(migration => `  ('${migration.hash}', ${migration.when})`).join(',\n')};
COMMIT;`, version, recorded(version));
}

if (option === '--sql') {
  const applied = Number(rest[2]), steps = await editorSteps(applied);
  console.log(`-- 판본 ${applied}에서 ${migrations.at(-1).number}까지. 트랜잭션마다 끝 행이 LQ_DONE_… 값이면 커밋된 것이다. 편집기가 끝 행을 보여 주지 않으면 뒤따르는 -- lq:check 조회를 따로 실행해 같은 값을 확인한다. 나눠 실행: neon_sql.py <이 파일> --run --split`);
  for (const { id, sql, check } of steps) console.log(`${sql}\n-- lq:check ${id}\n${check}`);
} else if (option === '--baseline') {
  const { sql, check } = baseline(Number(rest[0]));
  console.log(`-- 드리즐 기준선. 판본 ${rest[0]}까지 적용된 DB에 그 파일들을 드리즐이 적용한 것으로 기록한다. 마이그레이션은 실행하지 않는다.`);
  console.log(`${sql}\n-- lq:check BASELINE\n${check}`);
} else {
  const url = ownerConnection();
  console.error(`연결: ${ownerSource()}`);
  let host = '';
  try { host = new URL(url).hostname; } catch { /* reported by the driver without the address */ }
  // Neon's pooler runs each statement on any server connection, so the session lock and the migration transaction would not hold.
  if (host.includes('-pooler')) throw new Error('풀 연결(-pooler)로는 적용하지 않습니다. Neon 소유자의 직접 연결을 쓰세요.');
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 15_000, application_name: 'locationquest-migrate' });
  // The driver's message can carry the user or host of the address.
  await client.connect().catch(error => { throw new Error(`DB에 연결하지 못했습니다 (${error.code ?? error.name}).`); });
  try {
    await (option === '--check' ? check(client) : option === '--freeze' ? freeze(client) : option === '--write-baseline' ? writeBaseline(client) : apply(client));
  } finally {
    await client.end();
  }
}

async function state(client) {
  const { rows: [found] } = await client.query(`SELECT to_regclass('schema_migrations') IS NOT NULL AS recorded, to_regclass('accounts') IS NULL AS blank,
    to_regclass('${RECORD}') IS NOT NULL AS drizzle,
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quest_issues' AND column_name = 'cancel_reason') AS at24`);
  // Versions before 025 were not recorded.
  const version = found.recorded ? (await client.query('SELECT max(version) AS version FROM schema_migrations')).rows[0].version
    : found.blank ? 0 : found.at24 ? 24 : null;
  if (version === null) throw new Error('024보다 오래된 DB입니다. 적용한 판본을 확인한 뒤 024까지 직접 적용하세요.');
  const { rows: [record] } = found.drizzle
    ? await client.query(`SELECT count(*)::integer AS count, max(created_at)::text AS last FROM ${RECORD}`) : { rows: [{ count: 0, last: null }] };
  // Drizzle applies every file whose journal time is after the newest one it recorded.
  const done = record.last === null ? [] : migrations.filter(migration => migration.when <= Number(record.last));
  const agree = record.count === done.length && (done.at(-1)?.number ?? 0) === (record.count ? version : 0);
  return { version, recorded: record.count, done, agree, pending: migrations.filter(migration => !done.includes(migration)) };
}

async function report(client, label) {
  const now = await state(client);
  const { rows } = await client.query(`SELECT r.rolname AS role, coalesce(array_to_string(s.setconfig, ' '), '') AS settings,
      count(c.oid) FILTER (WHERE has_any_column_privilege(r.oid, c.oid, 'SELECT'))::integer AS "readTables",
      count(c.oid) FILTER (WHERE has_table_privilege(r.oid, c.oid, 'INSERT, DELETE') OR has_any_column_privilege(r.oid, c.oid, 'INSERT, UPDATE'))::integer AS "writeTables",
      (SELECT count(*)::integer FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND has_function_privilege(r.oid, p.oid, 'EXECUTE')) AS functions
    FROM pg_roles r
    LEFT JOIN pg_db_role_setting s ON s.setrole = r.oid AND s.setdatabase = (SELECT oid FROM pg_database WHERE datname = current_database())
    LEFT JOIN pg_class c ON c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
    WHERE r.rolname IN ($1, $2) GROUP BY r.oid, r.rolname, s.setconfig ORDER BY r.rolname`, [roles.web, roles.worker]);
  console.log(JSON.stringify({ [label]: { version: now.version, drizzle: now.recorded, roles: rows } }));
  return { ...now, roles: rows };
}

/** Reads only, in read-only transactions: the connection, the version, the drizzle record and the runtime roles' rights. */
async function check(client) {
  await client.query('SET default_transaction_read_only = on');
  const { rows: [connection] } = await client.query(`SELECT current_setting('server_version') AS server,
    pg_has_role(current_user, (SELECT datdba FROM pg_database WHERE datname = current_database()), 'MEMBER') AS owner`);
  // A runtime login cannot read the drizzle record; the job needs the owner anyway.
  if (!connection.owner) throw new Error('DB 소유자의 연결이 아닙니다. 아무것도 바꾸지 않았습니다.');
  const now = await report(client, '지금');
  const { rows: [{ mark }] } = await client.query(`SELECT ${markOf} AS mark`);
  console.log(JSON.stringify({ server: connection.server, owner: connection.owner, pending: now.pending.map(item => item.tag),
    grants: mark === grantsMark(await grants(), now.version) ? 'db/runtime-grants.sql과 같음' : mark ?? '기록 없음' }));
  const problems = [
    now.version > 0 && !now.recorded && `드리즐 기준선이 없습니다(판본 ${now.version})`,
    now.recorded > 0 && !now.agree && `schema_migrations 판본 ${now.version}과 드리즐 기록 ${now.recorded}개가 다릅니다`,
    ...[roles.web, roles.worker].filter(name => !now.roles.some(row => row.role === name)).map(name => `실행 역할 ${name}이 없습니다`),
  ].filter(Boolean);
  if (problems.length) throw new Error(`${problems.join('. ')}. 아무것도 바꾸지 않았습니다.`);
  console.log(`확인: 판본 ${now.version}, 드리즐 기록 ${now.recorded}개, 남은 파일 ${now.pending.length}개. 아무것도 바꾸지 않았습니다.`);
}

/**
 * Stops the writes of the two runtime roles before the database is copied to another account: their write and function rights go,
 * then a share lock on every table waits for writes already under way. Reads stay. `--apply` gives the rights back.
 * [새 계정으로 옮기기](../INFRASTRUCTURE-MIGRATION-CANON.md#새-계정으로-옮기기)
 */
async function freeze(client) {
  const before = await report(client, '멈추기 전');
  if (before.roles.length !== 2) throw new Error('실행 역할 두 개가 모두 있어야 합니다. 아무것도 바꾸지 않았습니다.');
  const both = `"${roles.web}", "${roles.worker}"`;
  await client.query('BEGIN');
  await client.query(`REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON ALL TABLES IN SCHEMA public FROM ${both}`);
  await client.query(`REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM ${both}`);
  // The grants mark no longer holds: --check and the editor's grants check then say so.
  if (before.recorded) await client.query(`COMMENT ON TABLE ${RECORD} IS 'LQ writes frozen ${new Date().toISOString()}'`);
  await client.query('COMMIT');
  const { rows: [{ tables }] } = await client.query(`SELECT string_agg(oid::regclass::text, ', ') AS tables FROM pg_class
    WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p')`);
  await client.query('BEGIN');
  await client.query(`SET LOCAL lock_timeout = '30s'`);
  await client.query(`LOCK TABLE ${tables} IN SHARE MODE`);
  await client.query('COMMIT');
  const after = await report(client, '멈춘 뒤');
  // Functions PUBLIC may still run work with the caller's rights, which can no longer write. The owner's functions cannot run.
  const { rows: [{ definers }] } = await client.query(`SELECT count(*)::integer AS definers FROM pg_proc p, pg_roles r
    WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef AND r.rolname IN ($1, $2) AND has_function_privilege(r.oid, p.oid, 'EXECUTE')`,
    [roles.web, roles.worker]);
  if (after.roles.some(role => role.writeTables) || definers) throw new Error('쓰기 권한이 남았습니다.');
  console.log(`쓰기 멈춤: 판본 ${after.version}. 두 실행 역할은 읽기만 합니다. 되돌리기: npm run db:migrate -- ${after.version}`);
}

/** The baseline's SQL over the connection: the same checks, so it refuses a database at another version or with a record. */
async function writeBaseline(client) {
  const version = Number(rest[0]), { sql, expect } = baseline(version);
  const done = [].concat(await client.query(sql)).at(-1).rows[0]?.lq_done;
  if (done !== expect) throw new Error(`드리즐 기준선을 쓰지 못했습니다 (${done}).`);
  const { rows: [{ count }] } = await client.query(`SELECT count(*)::integer AS count FROM ${RECORD}`);
  console.log(`드리즐 기준선: 판본 ${version}까지 파일 ${count}개를 적용한 것으로 기록했습니다. 마이그레이션은 실행하지 않았습니다. 다음: npm run db:migrate -- ${version}`);
}

/** Every table's row count and a sum over its rows' digests (the backup command's), by name: rows moved inside a table show too. */
async function tableRows(client) {
  const { rows: tables } = await client.query(`SELECT relname FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p')
    AND NOT relispartition ORDER BY relname`);
  if (!tables.length) return new Map();
  const { rows } = await client.query(tables.map(({ relname }) => `SELECT ${pg.escapeLiteral(relname)} AS name, count(*)::bigint AS rows,
    coalesce(sum(('x' || left(md5(t::text), 15))::bit(60)::bigint), 0)::text AS digest FROM public.${pg.escapeIdentifier(relname)} t`).join(' UNION ALL '));
  return new Map(rows.map(row => [row.name, { rows: Number(row.rows), digest: row.digest }]));
}

/**
 * Runs the pending files in one transaction and rolls it back. For each file it prints the rows its own INSERT, UPDATE, DELETE and
 * MERGE statements touched, and every table whose rows changed: the count before and after, or `내용 바뀜` when only the contents did
 * (a DO block's work shows only there). The release keeps these lines in its output. A file that fails here fails the run before
 * drizzle starts.
 */
async function rehearse(client, pending) {
  await client.query('BEGIN');
  try {
    let before = await tableRows(client);
    for (const migration of pending) {
      const touched = {};
      try {
        for (const { command, rowCount } of [].concat(await client.query(migration.text))) {
          if (['INSERT', 'UPDATE', 'DELETE', 'MERGE'].includes(command)) touched[command] = (touched[command] ?? 0) + (rowCount ?? 0);
        }
      } catch (error) {
        throw new Error(`시험 실행에서 ${migration.tag}이 실패했습니다: ${error.message}. 아무것도 바꾸지 않았습니다.`);
      }
      const after = await tableRows(client);
      const changed = [...new Set([...before.keys(), ...after.keys()])].sort().flatMap(name => {
        const [was, now] = [before.get(name), after.get(name)];
        if (was?.rows !== now?.rows) return [`${name} ${was?.rows ?? '없음'}→${now?.rows ?? '없음'}`];
        return was.digest === now.digest ? [] : [`${name} ${now.rows}행 내용 바뀜`];
      });
      const statements = Object.entries(touched).map(([command, rows]) => `${command} ${rows}행`);
      console.log(`${migration.tag} 시험 실행: ${statements.join(', ') || '행을 바꾼 문장 없음'}. 행 수: ${changed.join(', ') || '그대로'}. 되돌렸습니다.`);
      before = after;
    }
  } finally {
    await client.query('ROLLBACK');
  }
}

async function apply(client) {
  // One run at a time, also against the editor's steps. The lock ends with the connection.
  await client.query(`SELECT pg_advisory_lock(${LOCK})`);
  const before = await state(client);
  console.log(JSON.stringify({ applied: before.version, recorded: before.recorded, pending: before.pending.map(item => item.tag) }));
  if (!option) return;
  if (before.version > 0 && !before.recorded) {
    throw new Error(`드리즐 기준선이 없습니다. 판본 ${before.version}까지 적용된 DB입니다. node scripts/apply-migrations.mjs --baseline ${before.version}의 SQL을 먼저 실행하세요.`);
  }
  if (!before.agree) throw new Error(`schema_migrations 판본 ${before.version}과 드리즐 기록 ${before.recorded}개가 다릅니다. 아무것도 바꾸지 않았습니다.`);
  const expected = rest[2] === undefined ? undefined : Number(rest[2]);
  if (expected !== undefined && before.version !== expected) {
    if (before.pending.length) throw new Error(`운영 DB 판본이 ${expected}이 아니라 ${before.version}입니다. 아무것도 바꾸지 않았습니다.`);
    console.log(`판본 ${before.version}: 마지막 파일까지 이미 적용돼 있습니다. 실행 권한만 다시 적용합니다.`);
  }
  await report(client, '적용 전');
  if (before.pending.length) await rehearse(client, before.pending);
  await migrate(drizzle(client), { migrationsFolder: folder, migrationsSchema: 'drizzle', migrationsTable: '__drizzle_migrations' });
  const migrated = await state(client);
  if (migrated.pending.length || !migrated.agree || migrated.version !== migrations.at(-1).number) {
    throw new Error(`드리즐 적용 뒤 판본 ${migrated.version}, 기록 ${migrated.recorded}개, 남은 파일 ${migrated.pending.length}개입니다. 실행 권한은 적용하지 않았습니다.`);
  }
  for (const migration of before.pending) console.log(migration.tag + ' 적용');
  const { sql, expect } = (await editorSteps(migrated.version)).at(-1);
  const done = [].concat(await client.query(sql)).at(-1).rows[0]?.lq_done;
  const { rows: [{ closed }] } = await client.query('SELECT now() = statement_timestamp() AS closed');
  if (done !== expect || !closed) throw new Error(`실행 권한을 끝까지 적용하지 못했습니다 (${done}).`);
  console.log('실행 권한 적용');
  // The super administrator `admin`, without a password, from 055 on. Calling it again changes nothing. OPERATOR-SECURITY-CANON.md#최고관리자-계정
  const { rows: [{ admin }] } = await client.query('SELECT ensure_admin_operator() AS admin');
  console.log({ created: '최고관리자 admin을 비밀번호 없이 만들었습니다', granted: '최고관리자 admin에 최고관리자 역할을 줬습니다',
    exists: '최고관리자 admin이 있습니다' }[admin]);
  await report(client, '적용 후');
}
