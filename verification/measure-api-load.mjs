// Participants who arrive together and walk the main API path at once, all from one carrier address. Start .agents/team/tools/server.py first.
// LQ_PORT=<port> [LQ_ARRIVE_MS=<spread>] node verification/measure-api-load.mjs <people>
// With --queries and LQ_PG_LOG=<the database's log with log_statement=all>, one participant walks the path alone and the statements the
// web role sent for each request are counted.
// 정본: [참가자 동시 접속](../INFRASTRUCTURE-MIGRATION-CANON.md#참가자-동시-접속)
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import http from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import sharp from 'sharp';

const people = Number(process.argv[2]);
const port = Number(process.env.LQ_PORT);
const counting = process.argv[3] === '--queries' && process.env.LQ_PG_LOG;
if (!people || !port) throw new Error('LQ_PORT와 사람 수를 지정하세요.');
// A carrier puts many phones behind one address; the request limits count by it.
const network = process.env.LQ_NETWORK ?? '203.0.113.7';
// Arrivals spread over this many milliseconds; 0 sends everyone at once.
const arrive = Number(process.env.LQ_ARRIVE_MS ?? 0);
const socket = readFileSync(`/tmp/locationquest-sock-${port}`, 'utf8').trim();
const sql = text => execFileSync('psql', ['-XqAt', '-h', socket, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', text], { encoding: 'utf8' }).trim();
// Every phone keeps its own connection.
const agent = new http.Agent({ keepAlive: true, maxSockets: people });
const times = {}, answers = {}, statements = {};
/** The statements the web role sent since `from` in the database's log: the server's queries for one request when it walks alone. */
const sent = from => readFileSync(process.env.LQ_PG_LOG).subarray(from).toString().split('\n')
  .filter(line => line.startsWith('[locationquest-web]') && /LOG: {2}(execute|statement:)/u.test(line)).length;

function call(name, method, path, { body, cookie = '', key = 'load' } = {}) {
  const data = body === undefined || Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
  const logged = counting && statSync(process.env.LQ_PG_LOG).size;
  const began = performance.now();
  return new Promise((resolve, reject) => {
    const request = http.request({ host: '127.0.0.1', port, agent, method, path, headers: {
      host: 'preview.example', origin: 'https://preview.example', cookie, 'idempotency-key': key, 'x-forwarded-for': network,
      ...(data && { 'content-type': Buffer.isBuffer(body) ? 'image/jpeg' : 'application/json', 'content-length': data.length }),
    } }, response => {
      const parts = [];
      response.on('data', part => parts.push(part));
      response.on('end', () => {
        (times[name] ??= []).push(performance.now() - began);
        if (counting) (statements[name] ??= []).push(sent(logged));
        answers[`${name} ${response.statusCode}`] = (answers[`${name} ${response.statusCode}`] ?? 0) + 1;
        const text = Buffer.concat(parts).toString();
        const json = response.headers['content-type']?.includes('json') && text ? JSON.parse(text) : undefined;
        resolve({ ok: response.statusCode < 300, value: json, cookie: response.headers['set-cookie']?.[0].split(';')[0] });
      });
    });
    request.on('error', reject);
    request.end(data);
  });
}

const shot = await sharp({ create: { width: 1280, height: 960, channels: 3, background: '#8a8f88', noise: { type: 'gaussian', mean: 128, sigma: 12 } } })
  .jpeg({ quality: 85 }).toBuffer();
/** The same picture with a different JPEG comment, so every file has its own hash. */
const photo = text => {
  const comment = Buffer.from(text);
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xfe, 0, comment.length + 2]), comment, shot.subarray(2)]);
};

const folder = new URL('../db/places/', import.meta.url);
const areas = readdirSync(folder).filter(file => file.endsWith('.json')).map(file => JSON.parse(readFileSync(new URL(file, folder), 'utf8')))
  .filter(area => area.program?.id && area.course?.runId);
const stamp = Date.now();

/** List, join, take a mission, prepare and send a photo, take the next, skip it, then ask where to go on. */
async function participant(n) {
  const area = areas[n % areas.length], quests = `/api/runs/${area.course.runId}/quests`;
  await call('코스 목록(방문자)', 'GET', '/');
  const { cookie } = await call('참가', 'POST', `/api/programs/${area.program.id}/join`, { body: {} });
  await call('코스 목록', 'GET', '/', { cookie });
  await call('코스 화면', 'GET', `/runs/${area.course.runId}`, { cookie });
  await call('순위', 'GET', '/ranking', { cookie });
  await call('상태 점검', 'GET', '/api/health');
  const take = async () => {
    const { value: { offer } = {} } = await call('미션 제안', 'GET', quests, { cookie });
    if (!offer) return undefined;
    const { value: { quest } = {} } = await call('미션 수락', 'POST', quests, { cookie, key: `accept-${stamp}-${n}-${offer.offerToken.slice(-12)}`, body: { offerToken: offer.offerToken } });
    return quest;
  };
  const quest = await take();
  if (!quest) return;
  const path = `/api/quests/${quest.issueId}`;
  const { value: session } = await call('사진 제출 준비', 'POST', `${path}/capture-sessions`, { cookie, key: `capture-${stamp}-${n}` });
  if (session?.uploadPath) {
    await call('사진 올리기', 'PUT', session.uploadPath, { cookie, body: photo(`${stamp}-${n}`) });
    const location = { latitude: quest.spot.latitude + 0.00004, longitude: quest.spot.longitude, accuracy: 8 };
    await call('사진 제출', 'POST', `${path}/submissions`, { cookie, key: `submit-${stamp}-${n}`, body: { sessionId: session.sessionId, location } });
  }
  const next = await take();
  if (next) await call('건너뛰기', 'POST', `/api/quests/${next.issueId}/skip`, { cookie, key: `skip-${stamp}-${n}`, body: { reason: 'construction' } });
  await call('이어 하기', 'GET', '/api/me/next', { cookie });
  await call('미션 다시 열기', 'GET', path, { cookie });
}

const started = sql('SELECT clock_timestamp()');
// The most connections each runtime role held at once: the web requests and the photo inspection.
const connections = {};
let watching = true;
const watch = (async () => {
  for (; watching; await sleep(100)) {
    for (const line of sql("SELECT usename || ' ' || count(*) FROM pg_stat_activity WHERE usename LIKE 'lq_fixture%' GROUP BY usename").split('\n').filter(Boolean)) {
      const [role, count] = line.split(' ');
      connections[role] = Math.max(connections[role] ?? 0, Number(count));
    }
  }
})();
const wall = performance.now();
// Counting needs each request alone, so the participants then walk one after another.
const walked = counting ? await Array.from({ length: people }, (_, n) => n).reduce((before, n) => before.then(async done =>
  [...done, await participant(n).then(() => ({ status: 'fulfilled' }), reason => ({ status: 'rejected', reason }))]), Promise.resolve([]))
  : await Promise.allSettled(Array.from({ length: people }, (_, n) => sleep(arrive * n / people).then(() => participant(n))));
const failures = walked.filter(result => result.status === 'rejected');
const seconds = (performance.now() - wall) / 1000;
watching = false;
await watch;
agent.destroy();

const at = (values, part) => Math.round(values[Math.floor((values.length - 1) * part)]);
console.log(JSON.stringify({
  people, seconds: +seconds.toFixed(1), courses: areas.length, connections, thrown: failures.map(result => String(result.reason)).slice(0, 3),
  ms: Object.fromEntries(Object.entries(times).map(([name, values]) => {
    values.sort((a, b) => a - b);
    return [name, { n: values.length, p50: at(values, 0.5), p95: at(values, 0.95), max: Math.round(values.at(-1)) }];
  })),
  errors: Object.fromEntries(Object.entries(answers).filter(([key]) => !/ 2\d\d$/.test(key))),
  ...counting && { statements: Object.fromEntries(Object.entries(statements).map(([name, counts]) => [name, Math.max(...counts)])) },
  issues: sql(`SELECT string_agg(state || ' ' || n, ', ') FROM (SELECT state, count(*) n FROM quest_issues WHERE started_at >= '${started}' GROUP BY 1) counted`),
}, null, 1));
