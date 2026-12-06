// 정본: [시연 기록 넣기와 지우기](../DEMO-SCRIPT.md#시연-기록-넣기와-지우기)
import { createHash, randomBytes, scrypt } from 'node:crypto';
import { closeSync, openSync } from 'node:fs';
import tty from 'node:tty';
import { parseArgs } from 'node:util';
import pg from 'pg';
import { onVercel, ownerConnection, ownerSource } from './owner-connection.mjs';

const usage = `사용법
node scripts/demo-data.mjs                    지금 있는 시연 기록을 센다
node scripts/demo-data.mjs seed [--apply]     시연 참가자와 진행 기록을 넣는다. 이미 있으면 지우고 다시 넣는다
node scripts/demo-data.mjs remove [--apply]   시연 참가자와 그 기록을 모두 지운다
node scripts/demo-data.mjs password           시연 참가자 5명의 로그인 비밀번호를 정한다. 숨김 입력으로 두 번 묻고 바로 저장한다
--apply가 없으면 같은 일을 한 뒤 되돌린다(password는 바로 저장). --stdin은 비밀번호 두 줄을 표준 입력에서 읽는다. 운영 DB는 vercel env run -e production -- node scripts/demo-data.mjs …로 DB 소유자 연결을 받는다.`;

process.on('uncaughtException', error => {
  // A PostgreSQL error says what was refused. A connection error can carry the address, so only its code is printed.
  console.error(!error.code ? error.message : /^[0-9A-Z]{5}$/u.test(error.code) ? `DB가 거절했습니다(${error.code}). ${error.message}` : `DB에 연결하지 못했습니다(${error.code}).`);
  process.exitCode = 1;
});
const { values: options, positionals: [command = 'count', ...extra] } = parseArgs({ allowPositionals: true,
  options: { apply: { type: 'boolean' }, stdin: { type: 'boolean' } } });
const connectionString = ownerConnection();
if (extra.length || !['count', 'seed', 'remove', 'password'].includes(command) || !connectionString || onVercel) throw new Error(usage);

/** Every row this script writes hangs off these accounts. The same label always gives the same ID, so `remove` finds them again. */
const demoId = label => {
  const hex = createHash('sha1').update('locationquest-demo:' + label).digest('hex');
  return [hex.slice(0, 8), hex.slice(8, 12), '5' + hex.slice(13, 16), ((parseInt(hex[16], 16) & 3) | 8).toString(16) + hex.slice(17, 20), hex.slice(20, 32)].join('-');
};
const server = '00000000-0000-4000-8000-000000000015';
const minute = 60_000;

/**
 * Who found what, in course order. `day` counts back from today; 0 is the last two hours.
 * Courses are the published ones, found by name, so the course map, distance and stamps stay as players see them.
 */
const people = [
  ['시연 참가자 1', [['경안천 한 바퀴', 5, 2], ['경안천 한 바퀴', 3, 1], ['경안동 걷기', 4, 1]]],
  ['시연 참가자 2', [['경안천 한 바퀴', 6, 3], ['남한산성 성문 걷기', 3, 1]]],
  ['시연 참가자 3', [['경안천 한 바퀴', 3, 5], ['경안천 한 바퀴', 2, 4]]],
  ['시연 참가자 4', [['경안동 걷기', 3, 0], ['경안천 한 바퀴', 1, 0]]],
  ['시연 참가자 5', [['경안천 한 바퀴', 2, 0]]],
];
const accounts = people.map((_, index) => demoId('account:' + (index + 1)));

async function count(client) {
  const { rows: [row] } = await client.query(
    `SELECT count(DISTINCT account.account_id)::int AS participants, count(issue.issue_id)::int AS missions,
       count(issue.issue_id) FILTER (WHERE issue.state = 'approved')::int AS approved
     FROM accounts account LEFT JOIN program_participations joined USING (account_id) LEFT JOIN quest_issues issue USING (participation_id)
     WHERE account.account_id = ANY($1)`, [accounts]);
  return row;
}

/** The demo accounts and everything under them, children first. Rows of other accounts stay. */
async function remove(client) {
  const { rows: [{ files }] } = await client.query(
    `SELECT count(*)::int AS files FROM evidence_files JOIN quest_submissions USING (submission_id) JOIN quest_issues USING (issue_id)
     JOIN program_participations USING (participation_id) WHERE account_id = ANY($1)`, [accounts]);
  if (files) throw new Error('시연 계정에 사진 파일이 있습니다. 이 스크립트가 넣은 기록이 아니므로 지우지 않습니다.');
  const issues = `SELECT issue_id FROM quest_issues JOIN program_participations USING (participation_id) WHERE account_id = ANY($1)`;
  const joined = `SELECT participation_id FROM program_participations WHERE account_id = ANY($1)`;
  for (const statement of [
    `DELETE FROM test_reward_claims WHERE award_id IN (SELECT award_id FROM test_reward_awards WHERE issue_id IN (${issues}))`,
    `DELETE FROM test_reward_awards WHERE issue_id IN (${issues})`,
    `DELETE FROM quest_reviews WHERE issue_id IN (${issues})`,
    `DELETE FROM evidence_jobs WHERE submission_id IN (SELECT submission_id FROM quest_submissions WHERE issue_id IN (${issues}))`,
    `DELETE FROM quest_submissions WHERE issue_id IN (${issues})`,
    `DELETE FROM capture_requests WHERE issue_id IN (${issues})`,
    `DELETE FROM capture_sessions WHERE issue_id IN (${issues})`,
    `DELETE FROM quest_events WHERE issue_id IN (${issues})`,
    `DELETE FROM quest_start_requests WHERE issue_id IN (${issues})`,
    `DELETE FROM quest_skips WHERE issue_id IN (${issues})`,
    `DELETE FROM quest_missed_attempts WHERE issue_id IN (${issues})`,
    `DELETE FROM quest_issues WHERE issue_id IN (${issues})`,
    `DELETE FROM race_friends WHERE host_id IN (${joined}) OR guest_id IN (${joined})`,
    // A demo participant who logged in during the demo may have asked the AI chat.
    `DELETE FROM ai_tool_calls WHERE account_id = ANY($1)`,
    `DELETE FROM ai_chat_turns WHERE account_id = ANY($1)`,
    `DELETE FROM program_invite_redemptions WHERE participation_id IN (${joined})`,
    `DELETE FROM program_participations WHERE account_id = ANY($1)`,
    `DELETE FROM accounts WHERE account_id = ANY($1)`,
  ]) await client.query(statement, [accounts]);
}

/** The newest open edition of each named course, with its missions in order. */
async function courses(client) {
  const names = [...new Set(people.flatMap(([, walks]) => walks.map(([name]) => name)))];
  const { rows } = await client.query(
    `SELECT DISTINCT ON (program.name) program.name, program.program_id AS program, run.run_id AS run, (
       SELECT jsonb_agg(jsonb_build_object('definition', definition.definition_id, 'identity', definition.quest_identity_id,
         'copy', copy.body, 'seconds', definition.duration_seconds) ORDER BY slot.position)
       FROM course_slots slot JOIN quest_definitions definition USING (definition_id) JOIN quest_copy_variants copy USING (copy_id)
       WHERE slot.run_id = run.run_id) AS missions
     FROM programs program JOIN course_runs run USING (program_id)
     WHERE program.name = ANY($1) AND program.open_join AND run.paused_at IS NULL
     ORDER BY program.name, run.course_version DESC`, [names]);
  const found = new Map(rows.map(row => [row.name, row]));
  const missing = names.filter(name => !found.has(name));
  if (missing.length) throw new Error('공개 코스를 찾지 못했습니다: ' + missing.join(', '));
  return found;
}

/** Rows a mission leaves when its photo was taken within 15 m and the server approved it, with the times moved back. */
function plan(found, now) {
  const rows = { accounts: [], joined: [], missions: [] };
  people.forEach(([nickname, walks], index) => {
    const account = accounts[index], taken = new Map(), steps = new Map();
    // Day 0 ends 20 minutes ago, so every time is in the past. Earlier days start ten hours before this time of day. One photo point every 14 minutes.
    const today = walks.reduce((sum, [, many, day]) => sum + (day ? 0 : many), 0);
    const startOf = (day, step) => day ? now - day * 24 * 60 * minute + (step * 14 - 600) * minute : now - (today - step) * 14 * minute - 20 * minute;
    const joinedAt = new Date(startOf(Math.max(...walks.map(([, , day]) => day)), 0) - 30 * minute);
    rows.accounts.push({ account, nickname, created: joinedAt, password: ['s1', randomBytes(16), randomBytes(32)].map(part => part.toString('base64url')).join('.') });
    for (const [name, many, day] of walks) {
      const course = found.get(name), done = taken.get(name) ?? 0;
      if (done + many > course.missions.length) throw new Error(name + '의 미션 수보다 많이 찾게 했습니다.');
      if (!done) rows.joined.push({ participation: demoId(`joined:${account}:${course.program}`), program: course.program, account, at: joinedAt });
      course.missions.slice(done, done + many).forEach((mission, offset) => {
        const step = steps.get(day) ?? 0, started = startOf(day, step);
        steps.set(day, step + 1);
        const took = Math.min(mission.seconds * 1000 * 0.6, (4 + (index + step) % 5) * minute);
        const key = `${account}:${course.run}:${done + offset}`;
        rows.missions.push({
          issue: demoId('issue:' + key), session: demoId('session:' + key), submission: demoId('submission:' + key),
          participation: demoId(`joined:${account}:${course.program}`), program: course.program, run: course.run, account,
          definition: mission.definition, identity: mission.identity, copy: mission.copy, seconds: mission.seconds,
          started: new Date(started), accepted: new Date(started + took), distance: 2 + (index * 3 + step) % 10, accuracy: 5 + (index + step) % 5,
        });
      });
      taken.set(name, done + many);
    }
  });
  return rows;
}

async function seed(client) {
  // A password set with `password` stays, so seeding again does not lock the demo out.
  const { rows: kept } = await client.query('SELECT account_id, password_hash FROM account_credentials WHERE account_id = ANY($1)', [accounts]);
  await remove(client);
  const rows = plan(await courses(client), Date.now());
  for (const row of rows.accounts) row.password = kept.find(old => old.account_id === row.account)?.password_hash ?? row.password;
  const missions = JSON.stringify(rows.missions);
  const given = `jsonb_to_recordset($1::jsonb) AS m (issue uuid, session uuid, submission uuid, participation uuid, program uuid, run uuid, account uuid,
    definition uuid, identity uuid, copy text, seconds integer, started timestamptz, accepted timestamptz, distance real, accuracy real)`;
  await client.query(`INSERT INTO accounts (account_id, created_at) SELECT account, created FROM jsonb_to_recordset($1::jsonb) AS a (account uuid, created timestamptz)`,
    [JSON.stringify(rows.accounts)]);
  await client.query(`INSERT INTO account_credentials (account_id, nickname, password_hash, recovery_digest)
    SELECT account, nickname, password, sha256(convert_to(account::text || password, 'UTF8')) FROM jsonb_to_recordset($1::jsonb) AS a (account uuid, nickname text, password text)`,
    [JSON.stringify(rows.accounts)]);
  // Logging in opens a web session on the account's anonymous identity, as signing up writes it.
  await client.query(`INSERT INTO participant_web_identities (issuer, subject, account_id) SELECT 'anonymous', account::text, account FROM unnest($1::uuid[]) AS account`,
    [accounts]);
  await client.query(`INSERT INTO program_participations (participation_id, program_id, account_id, registered_by, registered_at)
    SELECT participation, program, account, account, at FROM jsonb_to_recordset($1::jsonb) AS j (participation uuid, program uuid, account uuid, at timestamptz)`,
    [JSON.stringify(rows.joined)]);
  for (const statement of [
    `INSERT INTO quest_issues (issue_id, program_id, participation_id, run_id, quest_identity_id, definition_id, published_copy, started_at, deadline_at, state, state_version)
     SELECT issue, program, participation, run, identity, definition, copy, started, started + seconds * interval '1 second', 'approved', 3 FROM ${given}`,
    `INSERT INTO capture_sessions (capture_session_id, issue_id, created_at, expires_at, object_key, state, distance_m, accuracy_m, located_at)
     SELECT session, issue, accepted - interval '40 seconds', accepted + interval '80 seconds', gen_random_uuid(), 'consumed', distance, accuracy, accepted FROM ${given}`,
    `INSERT INTO quest_submissions (submission_id, issue_id, capture_session_id, attempt_no, request_key, request_digest, accepted_at, status)
     SELECT submission, issue, session, 1, 'demo', sha256(convert_to(submission::text, 'UTF8')), accepted, 'approved' FROM ${given}`,
    `INSERT INTO quest_events (issue_id, state_version, previous_state, new_state, actor_id, recorded_at)
     SELECT issue, 2, 'issued', 'in_review', account, accepted FROM ${given}
     UNION ALL SELECT issue, 3, 'in_review', 'approved', '${server}', accepted + interval '2 seconds' FROM ${given}`,
    `INSERT INTO quest_reviews (issue_id, submission_id, reviewer_id, request_key, state_version, decision, reason, reviewed_at)
     SELECT issue, submission, '${server}', 'location', 3, 'approved', '촬영 지점 15m 안에서 찍은 사진입니다.', accepted + interval '2 seconds' FROM ${given}`,
    `WITH award AS (INSERT INTO test_reward_awards (issue_id, participation_id) SELECT issue, participation FROM ${given} RETURNING award_id, issue_id)
     INSERT INTO test_reward_claims (award_id, claimed_at) SELECT award_id, accepted + interval '5 seconds' FROM award JOIN ${given} ON m.issue = award.issue_id`,
  ]) await client.query(statement, [missions]);
}

/** One line typed without echo. Backspace removes the last character; Ctrl-C stops. */
function hiddenLine(input, output, question) {
  output.write(question);
  input.setRawMode(true);
  input.setEncoding('utf8');
  input.resume();
  return new Promise((resolve, reject) => {
    let value = '';
    const finish = error => {
      input.removeListener('data', typed);
      input.setRawMode(false);
      input.pause();
      output.write('\n');
      if (error) reject(error); else resolve(value);
    };
    function typed(chunk) {
      for (const letter of chunk) {
        if (letter === '\r' || letter === '\n' || letter === '\u0004') return finish();
        if (letter === '\u0003') return finish(new Error('취소했습니다. 비밀번호를 바꾸지 않았습니다.'));
        if (letter === '\u007f' || letter === '\b') value = [...value].slice(0, -1).join('');
        else if (letter >= ' ') value += letter;
      }
    }
    input.on('data', typed);
  });
}

/** The password twice, from a hidden prompt or, with --stdin, the first two lines of standard input. Never an argument. */
async function readTwice() {
  if (options.stdin) {
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    const lines = Buffer.concat(chunks).toString('utf8').split(/\r?\n/u);
    return [lines[0] ?? '', lines[1] ?? ''];
  }
  // `vercel env run` may hand the command a pipe; the terminal itself is still there.
  let fd;
  const input = process.stdin.isTTY ? process.stdin : new tty.ReadStream(fd = openSync('/dev/tty', 'r+'));
  const output = process.stdin.isTTY ? process.stdout : new tty.WriteStream(fd);
  try {
    return [await hiddenLine(input, output, '시연 참가자 비밀번호(화면에 보이지 않음): '), await hiddenLine(input, output, '한 번 더: ')];
  } finally {
    if (fd !== undefined) { input.destroy(); output.destroy(); try { closeSync(fd); } catch { /* closed with the streams */ } }
  }
}

/** scrypt N=32768, r=8, p=2 over the NFKC form: `s1.<salt>.<key>` in base64url, as the web hashes (src/shared/server/password.ts). */
function hash(password) {
  const salt = randomBytes(16);
  return new Promise((resolve, reject) => scrypt(password.normalize('NFKC'), salt, 32, { N: 32_768, r: 8, p: 2, maxmem: 64 * 1024 * 1024 },
    (error, key) => error ? reject(error) : resolve(['s1', salt.toString('base64url'), key.toString('base64url')].join('.'))));
}

// The login screen takes 1 to 100 characters, so this command takes the same; the owner chooses the length.
let chosen;
if (command === 'password') {
  let first, second;
  try {
    [first, second] = await readTwice();
  } catch (error) {
    throw new Error(error instanceof Error && error.message.startsWith('취소') ? error.message : '터미널에서 실행하세요. 숨김 입력을 열지 못했습니다.');
  }
  if (!first || first.length > 100) throw new Error('비밀번호는 1~100자로 정하세요. 바꾸지 않았습니다.');
  if (first !== second) throw new Error('두 번 넣은 비밀번호가 다릅니다. 바꾸지 않았습니다.');
  chosen = await hash(first);
}

const client = new pg.Client({ connectionString, connectionTimeoutMillis: 5000 });
await client.connect();
try {
  const { rows: [who] } = await client.query(
    `SELECT current_user AS "user", current_database() AS database, pg_has_role(current_user, tableowner, 'MEMBER') AS owner
     FROM pg_tables WHERE schemaname = 'public' AND tablename = 'quest_issues'`);
  if (command !== 'count' && !who?.owner) throw new Error(`${who?.user ?? '이 연결'}은 DB 소유자가 아닙니다. DB 소유자 연결로 실행하세요.`);
  await client.query('BEGIN');
  const before = await count(client);
  if (command === 'seed') await seed(client);
  if (command === 'remove') await remove(client);
  if (command === 'password') {
    const { rowCount } = await client.query('UPDATE account_credentials SET password_hash = $2, login_attempts = 0 WHERE account_id = ANY($1)', [accounts, chosen]);
    if (!rowCount) throw new Error('시연 참가자가 없습니다. 먼저 seed --apply로 넣으세요. 바꾸지 않았습니다.');
    await client.query(`INSERT INTO participant_web_identities (issuer, subject, account_id)
      SELECT 'anonymous', account_id::text, account_id FROM account_credentials WHERE account_id = ANY($1) ON CONFLICT DO NOTHING`, [accounts]);
    await client.query('COMMIT');
    console.log(`시연 참가자 ${rowCount}명의 비밀번호를 저장했습니다(연결: ${ownerSource()}). /login에서 닉네임 \`시연 참가자 1\`~\`시연 참가자 ${rowCount}\`와 방금 정한 비밀번호로 로그인합니다.`);
  } else {
    const after = await count(client);
    await client.query(options.apply && command !== 'count' ? 'COMMIT' : 'ROLLBACK');
    console.log(JSON.stringify({ from: ownerSource(), user: who?.user, database: who?.database, command, applied: Boolean(options.apply && command !== 'count'), before, after }));
  }
} finally {
  await client.end();
}
