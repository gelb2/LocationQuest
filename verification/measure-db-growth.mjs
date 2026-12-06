// Rows and bytes one participant and one mission add to the database, walking the real API. Start .agents/team/tools/server.py first.
// LQ_PORT=<port> [LQ_SOCK=<database socket directory>] node verification/measure-db-growth.mjs <people> [places per person]
// Each person joins one course, takes every mission with one photo inside 15 m, gets it approved and claims the score.
// Photo bytes go to the object store, not the database, and are left out.
// 정본: [DB 크기 전망](../INFRASTRUCTURE-MIGRATION-CANON.md#db-크기-전망)
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import sharp from 'sharp';

const people = Number(process.argv[2]);
const port = Number(process.env.LQ_PORT);
if (!people || !port) throw new Error('LQ_PORT와 사람 수를 지정하세요.');
const socket = (process.env.LQ_SOCK ?? readFileSync(`/tmp/locationquest-sock-${port}`, 'utf8')).trim();
const sql = text => execFileSync('psql', ['-XqAt', '-h', socket, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', text], { encoding: 'utf8', maxBuffer: 1 << 26 }).trim();
const areas = path.join(path.dirname(new URL(import.meta.url).pathname), '../db/places');
const courses = readdirSync(areas).filter(name => name.endsWith('.json')).map(name => JSON.parse(readFileSync(path.join(areas, name), 'utf8')))
  .filter(course => course.places.length >= 8);
const limit = Number(process.argv[3] ?? 8);
const agent = new http.Agent({ keepAlive: true, maxSockets: 16 });

function call(method, route, { body, cookie = '', key, type = 'application/json' } = {}) {
  const data = body === undefined || Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
  const headers = { Host: 'preview.example', Origin: 'https://preview.example', Cookie: cookie };
  if (data) Object.assign(headers, { 'Content-Type': type, 'Content-Length': data.length });
  if (key) headers['Idempotency-Key'] = key;
  return new Promise((resolve, reject) => {
    const request = http.request({ host: '127.0.0.1', port, path: route, method, headers, agent }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch { /* not JSON */ }
        resolve({ status: response.statusCode, json, text, cookie: response.headers['set-cookie']?.[0]?.split(';', 1)[0] });
      });
    });
    request.on('error', reject);
    if (data) request.write(data);
    request.end();
  });
}

const tables = sql(`SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY 1`).split('\n');
function snapshot() {
  const rows = Object.fromEntries(sql(tables.map(name => `SELECT '${name}', count(*) FROM public.${name}`).join(' UNION ALL ')).split('\n')
    .map(line => line.split('|')).map(([name, count]) => [name, Number(count)]));
  const bytes = Object.fromEntries(sql(`SELECT c.relname, pg_total_relation_size(c.oid) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'`).split('\n').map(line => line.split('|')).map(([name, size]) => [name, Number(size)]));
  return { rows, bytes, database: Number(sql('SELECT pg_database_size(current_database())')) };
}

const salt = Date.now() % 1_000_000_007;
async function photo(seed) {
  const raw = Buffer.alloc(64 * 48 * 3);
  let state = (seed * 2654435761 + salt) >>> 0 || 1;
  for (let i = 0; i < raw.length; i++) { state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0; raw[i] = state & 255; }
  return sharp(raw, { raw: { width: 64, height: 48, channels: 3 } }).jpeg({ quality: 80 }).toBuffer();
}

let serial = 0;
async function walk(person) {
  const course = courses[person % courses.length];
  const joined = await call('POST', `/api/programs/${course.program.id}/join`, { body: {} });
  const cookie = joined.cookie;
  const issues = [];
  for (let n = 0; n < Math.min(limit, course.places.length); n++) {
    // Travel time is not what is measured here, so earlier cameras are moved two hours back.
    sql(`UPDATE capture_sessions SET created_at = created_at - interval '2 hours' WHERE issue_id IN (${issues.map(id => `'${id}'`).join(',') || 'NULL'})`);
    const offer = await call('GET', `/api/runs/${course.course.runId}/quests`, { cookie });
    const accepted = await call('POST', `/api/runs/${course.course.runId}/quests`, { cookie, body: { offerToken: offer.json.offer.offerToken }, key: 'grow-a' + serial++ });
    if (accepted.status !== 201) throw new Error('accept ' + accepted.status + ' ' + accepted.text);
    const quest = accepted.json.quest;
    issues.push(quest.issueId);
    const capture = await call('POST', `/api/quests/${quest.issueId}/capture-sessions`, { cookie, key: 'grow-c' + serial++ });
    await call('PUT', capture.json.uploadPath, { cookie, body: await photo(person * 100 + n), type: 'image/jpeg' });
    const location = { latitude: quest.spot.latitude + 3 / 111_195, longitude: quest.spot.longitude, accuracy: 6 };
    const sent = await call('POST', `/api/quests/${quest.issueId}/submissions`, { cookie, key: 'grow-s' + serial++, body: { sessionId: capture.json.sessionId, location } });
    if (sent.status !== 201) throw new Error('submit ' + sent.status + ' ' + sent.text);
  }
  return { cookie, issues };
}

const before = snapshot();
const walkers = [];
for (let start = 0; start < people; start += 8) {
  walkers.push(...await Promise.all(Array.from({ length: Math.min(8, people - start) }, (_, i) => walk(start + i))));
}
const all = walkers.flatMap(walker => walker.issues);
const list = all.map(id => `'${id}'`).join(',');
for (let tries = 0; ; tries++) {
  const waiting = Number(sql(`SELECT count(*) FROM quest_issues WHERE issue_id IN (${list}) AND state <> 'approved'`));
  if (!waiting) break;
  if (tries > 240) throw new Error(`승인되지 않은 미션 ${waiting}건`);
  await sleep(500);
}
for (const walker of walkers) {
  const awards = sql(`SELECT award_id FROM test_reward_awards WHERE issue_id IN (${walker.issues.map(id => `'${id}'`).join(',')})`).split('\n');
  for (const award of awards) {
    const claimed = await call('POST', `/api/rewards/${award}/claim`, { cookie: walker.cookie });
    if (claimed.status >= 300) throw new Error('claim ' + claimed.status + ' ' + claimed.text.slice(0, 200));
  }
}
const after = snapshot();
sql('VACUUM ANALYZE');
const vacuumed = snapshot();

const missions = all.length;
const changed = tables.filter(name => after.rows[name] !== before.rows[name] || after.bytes[name] !== before.bytes[name]);
const lines = changed.map(name => ({ table: name, rows: after.rows[name] - before.rows[name],
  bytes: after.bytes[name] - before.bytes[name], vacuumed: vacuumed.bytes[name] - before.bytes[name] }));
console.log('표 | 늘어난 행 | 늘어난 바이트 | VACUUM 뒤 바이트');
for (const line of lines) console.log(`${line.table} | ${line.rows} | ${line.bytes} | ${line.vacuumed}`);
const sum = key => lines.reduce((total, line) => total + line[key], 0);
console.log(JSON.stringify({ people, missions, rows: sum('rows'), bytes: sum('bytes'), vacuumed: sum('vacuumed'),
  database: after.database - before.database, databaseVacuumed: vacuumed.database - before.database, startDatabase: before.database }));
agent.destroy();
