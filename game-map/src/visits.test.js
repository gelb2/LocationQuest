import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { countVisit, counted, deviceOf, modeOf, sourceOf, visitorId } from './visits.js';
import { heavyOpens, limits, seoulDay, Visits } from '../../src/shared/server/visits/store.mjs';
import { networkOf, readVisit } from '../../src/shared/server/visits/intake.mjs';

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const element = names => ({ names: new Set(names), dataset: {}, hasAttribute(name) { return this.names.has(name); } });

test('앞 페이지는 갈래만 남긴다', () => {
  const here = 'locationquest.example';
  for (const [referrer, source] of [['', 'direct'], ['https://locationquest.example/account', 'internal'], ['https://www.google.com/search?q=secret', 'search'],
    ['https://m.search.naver.com/x', 'search'], ['https://l.instagram.com/', 'social'], ['https://t.co/abc', 'social'], ['https://news.example/', 'other'], ['%%', 'other'],
    ['https://notgoogle.example/', 'other'], ['https://cat.com/', 'other']]) assert.equal(sourceOf(referrer, here), source, referrer);
  assert.deepEqual([[true, true, 390, 844], [true, true, 1024, 1366], [true, false, 1920, 1080], [false, true, 390, 844]].map(([touches, coarse, width, height]) =>
    deviceOf({ touches, coarse, width, height })), ['phone', 'tablet', 'desktop', 'desktop']);
});

test('촬영·측정 화면과 끼운 지도는 세지 않는다', () => {
  assert.equal(counted('?city=seoul&view=3d', false), true);
  for (const query of ['?still=1', '?measure', '?view=board', '?scene=illustration']) assert.equal(counted(query, false), false, query);
  assert.equal(counted('', true), false);
});

test('저장소가 막혀도 번호를 만들고, 있으면 다시 쓴다', () => {
  const kept = new Map(), storage = () => ({ getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) });
  assert.equal(visitorId(storage, () => id(1)), id(1));
  assert.equal(visitorId(storage, () => id(2)), id(1));
  kept.set('lq:visitor', '이름');
  assert.equal(visitorId(storage, () => id(3)), id(3));
  assert.equal(visitorId(() => { throw new Error('막힘'); }, () => id(4)), id(4));
});

test('모드마다 한 번만 알리고 둘 다 알리면 지켜보기를 끝낸다', () => {
  const body = element(['data-boot']), scene = element([]), sent = [], timers = new Map();
  let changed, stopped = false, next = 0;
  class Observer { constructor(call) { changed = call; } observe() {} disconnect() { stopped = true; } }
  countVisit({ body, scene, facts: { id: id(1) }, send: signal => sent.push(signal.step), Observer,
    wait: call => { timers.set(++next, call); return next; }, cancel: timer => timers.delete(timer) });
  const pass = () => { changed(); for (const [timer, call] of [...timers]) { timers.delete(timer); call(); } };
  pass(); assert.deepEqual(sent, ['open'], '첫 화면은 모드가 아니다');
  body.names.clear(); pass(); assert.deepEqual(sent, ['open'], '지도가 그려지기 전');
  scene.dataset.mode = '3d'; changed(); body.names.add('data-battle-setup'); changed();
  assert.equal(timers.size, 0, '전투로 넘어가는 사이는 일반모드로 세지 않는다');
  body.names.add('data-battle'); pass(); assert.deepEqual(sent, ['open', 'battle']);
  body.names.clear(); pass(); pass(); assert.deepEqual(sent, ['open', 'battle', 'explore']);
  assert.equal(stopped, true);
  body.names.add('data-battle'); pass(); assert.equal(sent.length, 3);
  assert.equal(modeOf(body, undefined), 'battle');
});

test('지도 페이지가 방문을 세는 모듈을 부른다', () => {
  assert.match(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /<script type="module" src="\/src\/visits\.js">/);
  const source = readFileSync(new URL('./visits.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /requestAnimationFrame|setInterval|XMLHttpRequest/);
});

const origin = 'https://locationquest.example', whole = { id: id(1), step: 'open', device: 'phone', source: 'direct' };
const ask = (body, headers = {}, method = 'POST') => readVisit(new Request(origin + '/api/visits', { method, headers: { origin, 'user-agent': 'Mozilla/5.0 Safari', ...headers },
  ...(method === 'POST' ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}) }), { origin, address: '203.0.113.9', country: 'KR' });

test('다른 출처, 틀린 값, 큰 본문은 받지 않는다', async () => {
  assert.equal((await ask('', {}, 'GET')).status, 405);
  assert.equal((await ask(whole, { origin: 'https://outside.example' })).status, 403);
  assert.equal((await ask(whole, { 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await ask('x'.repeat(513))).status, 413);
  for (const wrong of ['{', 'null', '[]', { ...whole, id: 'x' }, { ...whole, step: 'win' }, { ...whole, device: 'watch' }, { ...whole, source: 'https://a.example' }]) assert.equal((await ask(wrong)).status, 400);
});

test('번호는 해시로 바꾸고 모르는 칸과 브라우저 이름은 남기지 않는다', async () => {
  const { seen } = await ask({ ...whole, later: 'https://a.example/secret' });
  assert.match(seen.browser, /^[0-9a-f]{32}$/);
  assert.deepEqual({ ...seen, browser: '' }, { browser: '', step: 'open', device: 'phone', source: 'direct', country: 'KR', auto: '', network: '203.0.113.9' });
  assert.equal((await ask(whole, { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' })).seen.auto, 'name');
  assert.equal((await ask({ ...whole, auto: true })).seen.auto, 'driver');
  assert.equal(networkOf('2001:db8:1:2:3:4:5:6'), '2001:db8:1:2');
});

function open(start) {
  const file = new DatabaseSync(':memory:'), clock = { now: Date.parse(start) };
  let written = 0;
  const visits = new Visits({ exec(query, ...values) {
    const rows = file.prepare(query).all(...values);
    if (/^INSERT/.test(query)) written++;
    return { toArray: () => rows, rowsRead: rows.length };
  } }, () => clock.now);
  const visit = (browser, step = 'open', more = {}) => visits.visit({ browser: String(browser), step, device: 'phone', source: 'direct', country: 'KR', auto: '', network: String(browser), ...more });
  return { visits, visit, clock, file, get written() { return written; } };
}
const day = 86_400_000;

test('한국 날짜로 하루를 나누고 1·7·30일의 브라우저를 한 번씩만 센다', () => {
  assert.equal(seoulDay(Date.parse('2026-12-24T15:00:00Z')), '2026-12-25');
  const { visits, visit, clock } = open('2026-11-20T03:00:00Z');
  for (let n = 0; n < 40; n++, clock.now += day) {
    visit('늘 오는 사람'); visit('늘 오는 사람', 'battle');
    if (n % 10 === 9) { visit('가끔 ' + n); visit('가끔 ' + n, 'explore'); }
    visit('보고만 간 사람 ' + n);
  }
  clock.now -= day;
  const { active, days } = visits.summary(30);
  assert.deepEqual({ ...active }, { month: 4, week: 2, day: 2 });
  assert.equal(days.length, 30);
  assert.deepEqual({ ...days.at(-1) }, { day: '2026-12-29', opens: 3, browsers: 3, players: 2, explore: 1, battle: 1, heavy: 0 });
});

test('한 신호는 한 행만 쓰고 합계 답에 브라우저 번호가 없다', () => {
  const store = open('2026-12-25T03:00:00Z');
  store.visit('secret-browser'); store.visit('secret-browser', 'explore'); store.visit('b', 'open', { device: 'desktop', source: 'search', country: 'US' });
  assert.equal(store.written, 3);
  assert.equal(store.file.prepare('SELECT count(*) AS n FROM visit_days').get().n, 2);
  const answer = store.visits.summary(7);
  assert.doesNotMatch(JSON.stringify(answer), /secret-browser/);
  assert.deepEqual(answer.devices, [{ key: 'desktop', opens: 1 }, { key: 'phone', opens: 1 }]);
  assert.deepEqual(answer.countries, [{ key: 'KR', opens: 1 }, { key: 'US', opens: 1 }]);
});

test('자동 브라우저는 따로 세고, 많이 연 브라우저와 제한에 걸린 구간을 보인다', () => {
  const { visits, visit, clock } = open('2026-12-25T03:00:00Z');
  visit('robot', 'open', { auto: 'driver' }); visit('robot', 'open', { auto: 'driver' }); visit('crawler', 'open', { auto: 'name' });
  for (let n = 0; n < heavyOpens; n++) visit('busy');
  for (let n = 0; n < 30; n++) visits.limited('password');
  clock.now += 900_000; visits.limited('password'); visits.limited('photo');
  const answer = visits.summary(7);
  assert.deepEqual(answer.autos, { driver: 2, name: 1 });
  assert.deepEqual([answer.days.at(-1).browsers, answer.days.at(-1).heavy], [1, 1]);
  assert.deepEqual(answer.limited.map(row => ({ ...row })), [{ action: 'password', slots: 2 }, { action: 'photo', slots: 1 }]);
  clock.now += day;
  assert.deepEqual(visits.summary(7).limited, []);
});

test('한 통신망과 하루의 상한을 넘으면 쓰지 않는다', () => {
  const store = open('2026-12-25T03:00:00Z');
  for (let n = 0; n < limits.network; n++) assert.equal(store.visit('a'), 'kept');
  assert.equal(store.visit('a'), 'limited');
  const before = store.written;
  assert.equal(store.visit('a'), 'limited');
  assert.equal(store.written, before);
  store.clock.now += 900_000;
  assert.equal(store.visit('a'), 'kept');
  for (let n = limits.network + 1; n < limits.day; n++) store.visit('many ' + n);
  assert.equal(store.visit('late'), 'full');
  store.clock.now += day;
  assert.equal(store.visit('late'), 'kept');
});

test('90일이 지난 브라우저 행을 지우고 답은 읽은 만큼 보관한다', () => {
  const { visits, visit, clock, file } = open('2026-09-01T03:00:00Z');
  visit('old'); clock.now += 89 * day; visit('new');
  assert.equal(file.prepare('SELECT count(*) AS n FROM visit_days').get().n, 2);
  clock.now += day; visit('new');
  assert.deepEqual(file.prepare('SELECT DISTINCT browser FROM visit_days').all().map(row => row.browser), ['new']);
  const first = visits.summary(7);
  visit('later');
  assert.equal(visits.summary(7).at, first.at);
  clock.now += 62_000;
  assert.notEqual(visits.summary(7).at, first.at);
});
