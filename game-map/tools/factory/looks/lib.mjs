// 명소 사진 단계의 공용 함수: 경로, 인자, 파일 읽기·쓰기, 한 곳당 1초에 한 번 부르는 HTTP(429면 Retry-After만큼 쉼, 응답 캐시, robots.txt), 거리 계산.
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const HERE = new URL('.', import.meta.url).pathname;
export const REPO = join(HERE, '../../../..');
export const CACHE = process.env.LQ_FACTORY_CACHE ?? process.env.FACTORY_CACHE ?? join(REPO, 'game-map/.terrain-cache');
export const F = join(CACHE, 'seoul/factory');
export const LOOKS = process.env.LQ_LOOKS_DIR ?? join(F, 'looks');
export const AGENT = 'building-reference-lookup/1.0 (research tool; contact: none)';

export const args = (argv = process.argv.slice(2)) => { const out = {}; for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const key = argv[i].slice(2), next = argv[i + 1]; if (next === undefined || next.startsWith('--')) out[key] = true; else { out[key] = next; i++; } } return out; };
export const sleep = ms => new Promise(done => setTimeout(done, ms));
export const sha = text => createHash('sha1').update(text).digest('hex').slice(0, 16);
export const readJson = (file, fallback) => existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fallback;
export function writeJson(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = file + '.' + randomUUID() + '.tmp';
  try {
    writeFileSync(tmp, JSON.stringify(value, null, 1), { flag: 'wx' });
    renameSync(tmp, file);
  } finally { rmSync(tmp, { force: true }); }
}
export const safe = id => id.replace(/[^\w.-]+/gu, '_');

/** 두 좌표 사이 미터(가까운 거리용 평면 근사). */
export const meters = (a, b) => Math.hypot((a.lon - b.lon) * 88400, (a.lat - b.lat) * 111000);
/** a에서 b를 보는 방위(북 0, 동 90). */
export const bearing = (a, b) => (Math.atan2((b.lon - a.lon) * 88400, (b.lat - a.lat) * 111000) * 180 / Math.PI + 360) % 360;
export const angleGap = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
/** 이름 비교용: 괄호, 공백, 문장부호를 걷는다. */
export const core = name => (name ?? '').replace(/\(.*?\)/gu, '').replace(/[\s·,.\-_]/gu, '').toLowerCase();

/**
 * HTTP 한 번. 같은 호스트는 gap(ms)마다 한 번만 부른다. 429·503이면 Retry-After(없으면 기다림이 두 배씩 늘어남)만큼 쉬었다가 같은 요청을 다시 한다.
 * kind: json | text | file(바이트를 돌려줌). cache: json·text 응답을 LOOKS/.http에 두고 다시 받지 않는다.
 * 시험은 deps.fetch, deps.sleep, deps.now를 바꿔 넣는다.
 */
const lastAt = new Map(), robots = new Map(), turn = new Map(), blocked = new Map();
/** 호스트마다 줄을 세워 동시에 여러 곳에서 불러도 간격을 지킨다. */
/** 실행이 둘 이상이어도 호스트마다 간격을 함께 지키도록 마지막 호출 시각을 파일(LOOKS/.gate/<호스트>)에 적는다. 잠금은 폴더 만들기. */
async function gate(host, gap, wait, now, blockedUntil = 0) {
  const dir = join(LOOKS, '.gate'); mkdirSync(dir, { recursive: true }); const lock = join(dir, host + '.lock'), stamp = join(dir, host + '.at');
  for (let i = 0; ; i++) { try { mkdirSync(lock); break; } catch { if (i > 400) rmSync(lock, { recursive: true, force: true }); await new Promise(done => setTimeout(done, 25)); } }
  try { const last = existsSync(stamp) ? Number(readFileSync(stamp, 'utf8')) : 0, until = Math.max(last + gap, blockedUntil), more = until - Date.now(); if (more > 0) await new Promise(done => setTimeout(done, more)); writeFileSync(stamp, String(Date.now())); } finally { rmSync(lock, { recursive: true, force: true }); }
}
const inLine = (host, work) => { const before = turn.get(host) ?? Promise.resolve(), next = before.then(work, work); turn.set(host, next.catch(() => {})); return next; };
export async function http(url, { kind = 'json', headers = {}, cache = true, gap = 1000, retries = 5, deps = {}, maxWait = 180000 } = {}) {
  if (/(^|\.)wikimedia\.org$|wikipedia\.org$/u.test(new URL(url).host) && !deps.fetch) gap = Math.max(gap, 2500); // 위키미디어는 1초 간격이면 429를 자주 돌려줘 오히려 느리다
  const doFetch = deps.fetch ?? fetch, wait = deps.sleep ?? sleep, now = deps.now ?? Date.now, host = new URL(url).host, file = join(LOOKS, '.http', sha(url) + '.json');
  if (cache && kind !== 'file' && !deps.noCache && existsSync(file)) { const hit = readJson(file); return kind === 'json' ? hit.body : hit.text; }
  for (let attempt = 0; ; attempt++) {
    let res; try { res = await inLine(host, async () => { if (deps.now || deps.sleep) { const until = Math.max((lastAt.get(host) ?? 0) + gap, blocked.get(host) ?? 0), more = until - now(); if (more > 0) await wait(more); } else await gate(host, gap, wait, now, blocked.get(host) ?? 0); lastAt.set(host, now()); return doFetch(url, { headers: { 'User-Agent': AGENT, Accept: kind === 'json' ? 'application/json' : '*/*', ...headers }, redirect: 'follow', signal: AbortSignal.timeout(deps.timeout ?? 40000) }); }); } catch (error) { if (attempt >= retries) throw new Error(`요청 실패: ${host} ${error.message}`); await wait(Math.min(maxWait, 2000 * 2 ** attempt)); continue; }
    if ([429, 500, 502, 503, 504].includes(res.status)) {
      if (attempt >= retries) throw new Error(`${host}가 ${res.status}로 계속 막는다`);
      const told = Number(res.headers.get('retry-after')), ms = Number.isFinite(told) && told > 0 ? told * 1000 : 5000 * 2 ** attempt; const rest = Math.min(maxWait, ms); blocked.set(host, now() + rest); await wait(rest); continue;
    }
    if (!res.ok) throw Object.assign(new Error(`${host} ${res.status}`), { status: res.status });
    if (kind === 'file') return { bytes: Buffer.from(await res.arrayBuffer()), type: res.headers.get('content-type') ?? '' };
    const text = await res.text(); let body; if (kind === 'json') body = JSON.parse(text);
    if (cache && !deps.noCache) { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify({ url, text: kind === 'text' ? text : undefined, body })); }
    return kind === 'json' ? body : text;
  }
}

/** robots.txt가 이 주소를 막는지. 읽지 못하면 허용으로 본다(없는 파일). */
export async function allowed(url, deps = {}) {
  const u = new URL(url); if (!robots.has(u.host)) { let rules = []; try { const text = await http(`${u.protocol}//${u.host}/robots.txt`, { kind: 'text', deps, retries: 1 }); rules = parseRobots(text); } catch { /* 없음 */ } robots.set(u.host, rules); }
  return !robots.get(u.host).some(rule => rule && u.pathname.startsWith(rule));
}
export function parseRobots(text) {
  const out = []; let mine = false, seen = false;
  for (const raw of text.split(/\r?\n/u)) { const line = raw.replace(/#.*/u, '').trim(), [key, ...rest] = line.split(':'), value = rest.join(':').trim(); if (/^user-agent$/iu.test(key)) { if (seen && !mine) { /* 다음 묶음 */ } mine = value === '*'; seen = true; } else if (mine && /^disallow$/iu.test(key) && value) out.push(value); }
  return out;
}

/** 이미지를 받아 긴 변 maxPx로 줄여 jpg로 둔다(macOS sips). 받은 것이 그림이 아니면 null. */
export function saveImage(bytes, file, maxPx = 1280) {
  const sig = bytes.subarray(0, 4).toString('hex'); if (!/^(ffd8ff|89504e47|47494638|52494646)/u.test(sig)) return null;
  mkdirSync(dirname(file), { recursive: true }); const raw = file + '.raw'; writeFileSync(raw, bytes);
  try { execFileSync('sips', ['-s', 'format', 'jpeg', '-Z', String(maxPx), raw, '--out', file], { stdio: 'ignore' }); const size = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file], { encoding: 'utf8' }); const [w, h] = [...size.matchAll(/pixel(?:Width|Height): (\d+)/gu)].map(m => +m[1]); return { w, h }; } catch { return null; } finally { rmSync(raw, { force: true }) }
}
