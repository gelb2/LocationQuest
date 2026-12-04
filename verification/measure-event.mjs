// Many people finish a mission at almost the same moment. Start .agents/team/tools/server.py first.
// LQ_PORT=<port> node verification/measure-event.mjs <people> <seconds>
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import http from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import sharp from 'sharp';

const [people, seconds] = process.argv.slice(2).map(Number);
const port = Number(process.env.LQ_PORT);
if (!people || !seconds || !port) throw new Error('LQ_PORT, 사람 수, 초를 지정하세요.');
const socket = readFileSync('/tmp/locationquest-sock-' + port, 'utf8').trim();
const sql = text => execFileSync('psql', ['-XqAt', '-h', socket, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', text], { encoding: 'utf8' }).trim();
const agent = new http.Agent({ keepAlive: true, maxSockets: 64 });
const times = {}, answers = {};

function call(method, path, { body, cookie = '', key = 'event', name } = {}) {
  const data = body === undefined || Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
  const began = performance.now();
  return new Promise((resolve, reject) => {
    const request = http.request({ host: '127.0.0.1', port, agent, method, path, headers: {
      host: 'preview.example', origin: 'https://preview.example', cookie, 'idempotency-key': key,
      ...(data && { 'content-type': Buffer.isBuffer(body) ? 'image/jpeg' : 'application/json', 'content-length': data.length }),
    } }, response => {
      const parts = [];
      response.on('data', part => parts.push(part));
      response.on('end', () => {
        if (name) {
          (times[name] ??= []).push(performance.now() - began);
          answers[name + ' ' + response.statusCode] = (answers[name + ' ' + response.statusCode] ?? 0) + 1;
        }
        const text = Buffer.concat(parts).toString();
        resolve({ ok: response.statusCode < 300, value: text && JSON.parse(text), cookie: response.headers['set-cookie']?.[0].split(';')[0] });
      });
    });
    request.on('error', reject);
    request.end(data);
  });
}

const size = { width: 1440, height: 1920, channels: 3 };
const shot = await sharp({ create: { ...size, background: '#8a8f88', noise: { type: 'gaussian', mean: 128, sigma: 12 } } }).jpeg({ quality: 88 }).toBuffer();
/** The same picture with a different JPEG comment, so every file has its own hash. */
function photo(text) {
  const comment = Buffer.from(text);
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xfe, 0, comment.length + 2]), comment, shot.subarray(2)]);
}

const folder = new URL('../db/places/', import.meta.url);
const areas = readdirSync(folder).filter(file => file.endsWith('.json')).map(file => JSON.parse(readFileSync(new URL(file, folder), 'utf8')));
const ready = [];
for (let n = 0; n < people; n += 1) {
  const area = areas[n % areas.length], quests = '/api/runs/' + area.course.runId + '/quests';
  const { cookie } = await call('POST', '/api/programs/' + area.program.id + '/join', { body: {} });
  const { value: { offer } } = await call('GET', quests, { cookie });
  const { value: { quest } } = await call('POST', quests, { cookie, body: { offerToken: offer.offerToken } });
  ready.push({ cookie, path: '/api/quests/' + quest.issueId, spot: quest.spot });
}

const began = sql('SELECT clock_timestamp()');
let connections = 0, watching = true;
const watch = (async () => {
  for (; watching; await sleep(200)) connections = Math.max(connections, Number(sql("SELECT count(*) FROM pg_stat_activity WHERE usename LIKE 'lq_fixture%'")));
})();
await Promise.all(ready.map(async ({ cookie, path, spot }, n) => {
  await sleep(Math.random() * seconds * 1000);
  const { value: session } = await call('POST', path + '/capture-sessions', { cookie, name: 'camera' });
  if (!session.uploadPath) return;
  await call('PUT', session.uploadPath, { cookie, body: photo(n + began), name: 'upload' });
  const location = { latitude: spot.latitude + 0.00004, longitude: spot.longitude, accuracy: 8 };
  await call('POST', path + '/submissions', { cookie, body: { sessionId: session.sessionId, location }, name: 'submit' });
}));
for (let n = 0; n < 240 && sql("SELECT count(*) FROM evidence_jobs WHERE state IN ('queued', 'leased')") !== '0'; n += 1) await sleep(500);
watching = false;
await watch;
agent.destroy();

const middle = (values, part) => Math.round(values.sort((a, b) => a - b)[Math.floor((values.length - 1) * part)]);
console.log(JSON.stringify({
  people, seconds, photoBytes: shot.length, answers, connections,
  ms: Object.fromEntries(Object.entries(times).map(([name, values]) => [name, { p50: middle(values, 0.5), p95: middle(values, 0.95) }])),
  approvalSeconds: sql(`SELECT percentile_cont(ARRAY[0.5, 0.95, 1]) WITHIN GROUP (ORDER BY extract(epoch FROM reviewed_at - accepted_at))
    FROM quest_reviews JOIN quest_submissions USING (submission_id) WHERE accepted_at >= '${began}'`),
  states: sql(`SELECT string_agg(state || ' ' || n, ', ') FROM (SELECT state, count(*) n FROM quest_issues WHERE started_at >= '${began}'::timestamptz - interval '10 minutes' GROUP BY 1) counted`),
}, null, 1));
