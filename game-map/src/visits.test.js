import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { visitTransport } from './shared/visit-transport.js';
import { session } from './shared/visit-session.js';
import { wrongSignal } from '../../verification/live-visits-report.mjs';
import { visitsEnabled, countVisit, counted, deviceOf, modeOf, sourceOf, visitorId } from './visits.js';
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
  for (const query of ['?still=1', '?measure', '?view=board', '?scene=illustration', '?editor', '?debug', '?cheat', '?tiles=1']) assert.equal(counted(query, false), false, query);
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

test('첫 화면과 전투 준비는 빼고 2초 뒤 입장한다. 숨긴 동안은 시간과 주기 전송을 멈춘다', () => {
  const body = element(['data-boot']), scene = element([]), sent = [], timers = new Map();
  let changed, next = 0, now = Date.parse('2026-12-25T00:00:00Z');
  const doc = Object.assign(new EventTarget(), { hidden: false });
  class Observer { constructor(call) { changed = call; } observe() {} }
  const visit = session({ facts: whole, make: () => id(2), now: () => now, send: signal => sent.push(signal) });
  countVisit({ body, scene, doc, page: doc, visit, Observer,
    wait: (call, delay) => { timers.set(++next, { call, delay }); return next; }, cancel: timer => timers.delete(timer) });
  const pass = ms => {
    assert.equal(timers.size, 1);
    const [key, { call, delay }] = timers.entries().next().value;
    assert.equal(delay, ms);
    now += ms; timers.delete(key); call();
  };
  body.names.clear(); changed(); scene.dataset.mode = '3d'; changed();
  body.names.add('data-battle-setup'); changed();
  assert.equal(timers.size, 0);
  body.names.add('data-battle'); changed(); pass(2000); pass(60000);
  doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(timers.size, 0);
  now += 120000;
  body.names.clear(); doc.hidden = false; doc.dispatchEvent(new Event('visibilitychange')); pass(2000);
  doc.dispatchEvent(new Event('pagehide'));
  assert.deepEqual(sent.map(s => s.step), ['open', 'battle', 'battle', 'battle', 'explore', 'explore']);
  assert.deepEqual([sent.at(-1).seconds, sent.at(-1).explore, sent.at(-1).battle], [60, 1, 1]);
  body.names.add('data-battle'); assert.equal(modeOf(body, undefined), 'battle');
});

test('지도 페이지가 방문을 세는 모듈을 부른다', () => {
  for (const [html, entry] of [['index', 'main'], ['explore', 'explore-entry'], ['battle', 'battle-entry']]) {
    assert.ok(readFileSync(new URL(`../${html}.html`, import.meta.url), 'utf8').includes(`src="/src/${entry}.js"`));
    const code = readFileSync(new URL(`./${entry}.js`, import.meta.url), 'utf8');
    assert.ok(code.indexOf('pageEntry()') < code.indexOf("import('./visits.js')"));
    assert.match(code, /import\('\.\/visits\.js'\)/);
  }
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

const sample = { ...whole, auto: false, page: id(2), day: '2026-12-25', explore: 0, battle: 0, seconds: 0, view2d: 0, view3d: 0, armory: 0, frames: 0, ms: 0, slow: 0 };

test('방문 번호를 따로 해시하고 누적값의 키와 범위를 제한한다', async () => {
  assert.deepEqual(wrongSignal(JSON.stringify(sample)), []);
  const { seen } = await ask(sample);
  assert.equal(seen.snapshot.family, 'Safari');
  assert.match(seen.snapshot.page, /^[0-9a-f]{32}$/);
  assert.doesNotMatch(JSON.stringify(seen), /00000000-0000|Mozilla/);
  for (const bad of [{ page: '주소' }, { seconds: 1 }, { armory: 1 }, { slow: 1 }, { step: 'battle' }, { lat: 37 }, { ms: -1 }, { frames: 1.1 }]) {
    assert.equal((await ask({ ...sample, ...bad })).status, 400);
  }
  assert.ok(wrongSignal(JSON.stringify({ ...sample, address: '주소' })).length);
});

test('신호가 거꾸로 오거나 두 번 와도 한 방문이다. 두 모드와 재실행, 기존 자료를 합쳐 순 이용을 센다', async () => {
  const store = open('2026-12-25T03:00:00Z');
  const push = async data => store.visits.visit((await ask(data)).seen);
  const both = { ...sample, step: 'battle', explore: 1, battle: 1, seconds: 50, view2d: 3, view3d: 1, armory: 2, frames: 10, ms: 200, slow: 2 };
  await push(both); await push(both); await push(sample);
  await push({ ...both, frames: 3, ms: 240, slow: 3, seconds: 30, view2d: 1 });
  await push({ ...sample, page: id(3) });
  await push({ ...sample, id: id(4), step: 'battle', battle: 1 });
  await push(whole); await push({ ...whole, step: 'battle' });
  await push({ ...sample, day: '2026-12-24' });
  const answer = store.visits.summary(7);
  assert.deepEqual({ ...answer.days.at(-1) }, { day: sample.day, opens: 4, browsers: 2, players: 2, explore: 1, battle: 3, heavy: 0 });
  assert.deepEqual([answer.active.day, answer.modes.explore.day, answer.modes.battle.day], [2, 1, 2]);
  assert.deepEqual({ ...answer.usage.days[0] }, { day: sample.day, opens: 3, entries: 2, seconds: 50, view2d: 3, view3d: 1, armory: 2 });
  assert.deepEqual(answer.usage.actions[0], { key: 'view2d', times: 3, entries: 1, browsers: 1 });
  assert.deepEqual({ ...answer.usage.performance[0] }, { device: 'phone', frames: 10, ms: 200, slow: 2 });
  assert.doesNotMatch(JSON.stringify(answer), /[a-f0-9]{32}/);
  store.clock.now += 90 * day;
  assert.equal(store.visits.summary(7).usage.days.length, 0);
  assert.equal(store.file.prepare('SELECT count(*) AS n FROM visit_pages').get().n, 0);
});

test('재방문은 어제까지 30일 중 정확한 날짜만 센다. 오늘이 관찰일이면 아직 분모에 넣지 않는다', () => {
  const { visit, visits, clock } = open('2026-12-25T03:00:00Z'), today = clock.now;
  const on = (name, ...ages) => { for (const age of ages) { clock.now = today - age * day; visit(name, 'explore'); } };
  on('first', 60, 30); on('late', 31, 29, 1); on('week', 8, 1, 1); on('day', 2, 1); on('pending', 1, 0);
  clock.now = today;
  assert.deepEqual(visits.summary(7).returns, [
    { day: 1, eligible: 3, returned: 1 }, { day: 7, eligible: 2, returned: 1 }, { day: 30, eligible: 2, returned: 2 },
  ]);
});

test('통행증은 같은 방문의 누적값만 잇고 자정 뒤에는 새로 센다. 전송 오류는 게임에 전파하지 않는다', () => {
  let now = Date.parse('2026-12-25T14:59:40Z'), next = 10;
  const options = { facts: { ...whole, auto: false }, make: () => id(next++), now: () => now, send() { throw Error('차단'); } };
  const first = session(options);
  first.enter('explore');
  first.click({ closest: selector => selector === 'button' && { dataset: { mode: '2d' } } });
  first.click({ closest: () => ({ dataset: { mode: '3d' } }) });
  first.click({ closest: () => ({ dataset: { mode: 'unknown' } }) });
  now += 10000;
  const previous = first.read();
  first.enter(undefined);
  const second = session({ ...options, previous: { ...previous, url: '제외' }, facts: { ...options.facts, source: 'internal' } });
  second.enter('battle');
  const same = second.read();
  assert.deepEqual([same.page, same.seconds, same.source, same.view2d, same.view3d, same.url], [previous.page, 10, 'direct', 1, 1, undefined]);
  now += 15000;
  const after = second.read();
  assert.notEqual(after.page, previous.page);
  assert.deepEqual([after.day, after.seconds, after.explore, after.battle, after.view2d], ['2026-12-26', 5, 0, 1, 0]);
  second.enter(undefined);
});

test('계산한 직후라도 한국 날짜가 바뀌면 어제의 답을 쓰지 않는다', () => {
  const { clock, visit, visits } = open('2026-12-25T14:59:59Z');
  visit('a', 'battle');
  assert.equal(visits.summary(7).active.day, 1);
  clock.now += 2000;
  assert.equal(visits.summary(7).active.day, 0);
});

test('웹은 같은 출처로만 쿠키 없이 보내고 요청 제한에 걸리면 전송을 쉰다', async () => {
  const calls = [];
  const post = (address, options) => { calls.push({ address, options }); return { status: 429 }; };
  for (const source of ['http://map.example', 'https://localhost', 'https://127.0.0.1', 'https://tauri.localhost']) {
    assert.equal(visitTransport(new URL(source), post), undefined);
  }
  const send = visitTransport(new URL(origin), post);
  await send(sample); await send(sample);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], { address: '/api/visits', options: {
    method: 'POST', mode: 'same-origin', credentials: 'omit', referrerPolicy: 'origin', redirect: 'error', keepalive: true, body: JSON.stringify(sample),
  } });
});

test('입장 직전 단추는 모드 확인 뒤 합치고 숨김 중은 빼며 복원 직후에는 바로 센다', () => {
  let now = Date.parse('2026-12-25T03:00:00Z'), timer;
  const clicks = [], listeners = {}, doc = { hidden: false, addEventListener(name, call) { listeners[name] = call; } };
  const options = { facts: { ...whole, auto: false }, now: () => now, send: signal => clicks.push(signal), make: () => id(3) };
  const first = session(options);
  const button = { closest: () => ({ dataset: { mode: '2d' } }) };
  first.click(button, 'explore');
  assert.equal(first.read().view2d, 0);
  const visit = session({ ...options, previous: first.handoff() });
  const body = element([]), scene = { dataset: { mode: '3d' } };
  countVisit({ body, scene, doc, page: doc, visit, Observer: class { observe() {} },
    wait(call) { timer = call; return 1; }, cancel() { timer = undefined; } });
  const click = () => listeners.click({ target: button });
  click();
  assert.equal(visit.read().view2d, 0);
  now += 2000; timer();
  assert.equal(clicks.at(-1).view2d, 2);
  assert.equal('early' in clicks.at(-1), false);
  doc.hidden = true; listeners.visibilitychange(); click();
  now += 15000;
  doc.hidden = false; listeners.visibilitychange(); click();
  now += 1000; listeners.pagehide();
  assert.deepEqual([clicks.at(-1).view2d, clicks.at(-1).seconds], [3, 1]);
  assert.equal(timer, undefined);
});

test('전투 준비와 입장이 끝나지 않은 모드의 클릭은 보고하지 않는다', () => {
  const visit = session({ facts: { ...whole, auto: false }, make: () => id(10), send() {} });
  const armory = { closest: () => ({ classList: { contains: name => name === 'command-armory' } }) };
  visit.click(armory);
  visit.click(armory, 'battle');
  visit.enter('explore');
  assert.equal(visit.read().armory, 0);
  visit.enter('battle');
  visit.click(armory);
  assert.equal(visit.read().armory, 2);
  visit.enter(undefined);
});

test('아이폰에서 Safari 표시를 함께 보내는 브라우저도 제품군만 저장한다', async () => {
  const engine = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
  const store = open('2026-12-25T03:00:00Z');
  let n = 0;
  for (const [product, expected] of [
    ['Version/18.0 Mobile/15E148 Safari/604.1', 'Safari'],
    ['CriOS/130.0.6723.90 Mobile/15E148 Safari/604.1', 'Chrome'],
    ['FxiOS/132.0 Mobile/15E148 Safari/605.1.15', 'Firefox'],
    ['EdgiOS/130.0 Mobile/15E148 Safari/605.1.15', 'Edge'],
    ['Mobile/15E148', 'other'], ['NotSafari/604.1', 'other'],
  ]) {
    const { seen } = await ask({ ...sample, page: id(++n) }, { 'user-agent': engine + ' ' + product });
    assert.equal(seen.snapshot.family, expected);
    assert.doesNotMatch(JSON.stringify(seen), /Mozilla|AppleWebKit|Mobile|CriOS|FxiOS|EdgiOS|15E148/);
    store.visits.visit(seen);
  }
  const rows = store.file.prepare('SELECT * FROM visit_pages').all();
  assert.equal(rows.length, n);
  assert.doesNotMatch(JSON.stringify(rows), /Mozilla|AppleWebKit|Mobile|CriOS|FxiOS|EdgiOS|15E148/);
  assert.deepEqual(Object.fromEntries(store.visits.summary(7).families.map(row => [row.key, row.opens])),
    { Safari: 1, Chrome: 1, Firefox: 1, Edge: 1, other: 2 });
});

test('지도 빌드에 쓰는 치트 설정과 방문 수집이 엇갈리지 않는다', async t => {
  const before = process.env.LQ_CHEAT;
  t.after(() => {
    if (before === undefined) delete process.env.LQ_CHEAT;
    else process.env.LQ_CHEAT = before;
  });
  for (const cheat of ['0', '1']) {
    process.env.LQ_CHEAT = cheat;
    const { default: config } = await import(`../vite.config.js?visit-edition=${cheat}`);
    const release = JSON.parse(config.define['import.meta.env.LQ_VISITS']);
    assert.equal(JSON.parse(config.define.__LQ_CHEAT__), cheat === '1');
    assert.equal(visitsEnabled(false, release), false);
    assert.equal(visitsEnabled(true, release), cheat === '0');
    assert.equal(visitsEnabled(true, release) && counted('?measure=1', false), false);
  }
  assert.equal(visitsEnabled(true, undefined), false);
  assert.equal(visitsEnabled(true, 'false'), false);
});
