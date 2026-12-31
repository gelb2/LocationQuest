import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { backup, verify } from './backup.mjs';
import { carry } from './carry.mjs';
import { healthNow, open } from './daily.mjs';
import { reader } from './fetch.mjs';
import { at, detail, fakeSite, plainSource, post } from './fixture.test.mjs';
import { rowsOf } from './posts.mjs';
import { anomaly, decideMissing, healthOf, lastDue, printOf, retryAt } from './rules.mjs';
import { openStore } from './store.mjs';

const shows = Array.from({ length: 25 }, (_, no) => ({ no: no + 1, title: '겨울 정원 전시 ' + '가나다라마바사아자차카타파하거너더러머버서어저처커'[no] })), view = no => 'https://example.org/v?no=' + no;
const paged = { ...plainSource, pages: 'page' }, listAt = number => number === 1 ? plainSource.list : `${plainSource.list}?page=${number}`;
/** 한 쪽에 열 건씩 싣는 목록. */
function fill(web, list, { broken = [] } = {}) {
  for (let number = 1; number <= 25; number++) web.pages[listAt(number)] = `<ul>${list.slice((number - 1) * 10, number * 10).map(({ no, title }) => post(no, title)).join('')}</ul>`;
  for (const { no, title } of list) web.pages[view(no)] = broken.includes(no) ? { failed: 'HTTP 500', outcome: 'http_error', status: 500, transient: true } : detail(title, '2026.12.20 ~ 2027.03.10');
}
const count = (store, sql, ...values) => store.get(`SELECT COUNT(*) AS n FROM ${sql}`, ...values).n;

test('목록은 새 글이 없는 쪽까지, 많아도 20쪽까지 읽고 본 글의 상세를 날마다 모두 받는다', async () => {
  const web = fakeSite([paged]); fill(web, shows);
  const first = await web.day('2026-12-26');
  assert.deepEqual([first.run.status, first.run.discovered, web.asked.length], ['succeeded', 25, 4 + 25]);
  const next = await web.day('2026-12-27');
  assert.deepEqual([next.run.discovered, next.run.changed, next.run.unchanged, web.asked.length], [0, 0, 25, 29]);
  const long = fakeSite([{ ...paged, detail: false }]); fill(long, Array.from({ length: 250 }, (_, no) => ({ no: no + 1, title: '전시 ' + no })));
  assert.equal((await long.day('2026-12-26')).run.discovered, 200); assert.equal(long.asked.length, 20);
});

test('조회수만 바뀐 글은 그대로고, 내용이 바뀌면 판본을 더하며 앞의 판본은 지우거나 고치지 못한다', async () => {
  const web = fakeSite(), item = () => web.store.get('SELECT updated_at FROM items').updated_at, row = hits => `<li><a href="v?no=1">겨울 정원 전시</a> <span>조회수 ${hits}</span> <span>${hits}</span></li>`;
  web.list(row(10)); web.pages[view(1)] = detail('겨울 정원 전시', '2026.12.20 ~ 2027.01.10', '<p>조회 10</p>'); await web.day('2026-12-26');
  const before = item();
  web.list(row(999)); web.pages[view(1)] = detail('겨울 정원 전시', '2026.12.20 ~ 2027.01.10', '<p>조회 999</p>');
  assert.equal((await web.day('2026-12-27')).run.changed, 0);
  assert.deepEqual([item(), count(web.store, 'versions'), count(web.store, 'detail_versions'), count(web.store, 'bodies'), count(web.store, 'pages')], [before, 1, 1, 2, 4], '수정일과 원문은 그대로고 받은 기록만 는다');
  web.pages[view(1)] = detail('겨울 정원 전시', '2027.01.12 ~ 2027.01.17'); await web.day('2026-12-28');
  assert.deepEqual([count(web.store, 'detail_versions'), item() > before], [2, true]);
  for (const sql of ["UPDATE detail_versions SET data = '{}'", 'DELETE FROM versions', 'DELETE FROM pages', 'DELETE FROM bodies']) assert.throws(() => web.store.db.exec(sql), /덧붙이기만/u, sql);
  assert.match(web.store.bodyOf(1), /<ul>/u);
});

test('온전한 실행에서 두 번 이어 안 보인 글만 없어진 것으로 보고, 다시 나타나면 바뀐 글로 센다', async () => {
  assert.deepEqual([decideMissing({ complete: true, seen: false, missed: 0 }), decideMissing({ complete: true, seen: false, missed: 1 }), decideMissing({ complete: false, seen: false, missed: 1 }), decideMissing({ complete: true, seen: true, missed: 1 })],
    [{ missed: 1, gone: false }, { missed: 2, gone: true }, { missed: 1, gone: false }, { missed: 0, gone: false }]);
  const source = { ...plainSource, detail: false, address: '/list', bare: true }, web = fakeSite([source]), row = (no, title) => `<li><a href="v?no=${no}">${title}</a> 기간: 2026.12.20 ~ 2027.03.10</li>`;
  const [one, two] = [row(1, '겨울 전시 하나'), row(2, '겨울 전시 둘')], state = () => web.store.get('SELECT missed, status FROM items WHERE external_id = ?', '2');
  web.list(one, two); await web.day('2026-12-26');
  web.list(one); await web.day('2026-12-27'); assert.deepEqual([state().missed, Boolean(web.rows('2026-12-27')[2])], [1, true]);
  web.pages[source.list] = { failed: 'HTTP 403', outcome: 'http_error', status: 403, transient: false }; await web.day('2026-12-28'); assert.equal(state().missed, 1, '읽지 못한 날은 세지 않는다');
  web.list(one); await web.day('2026-12-29'); assert.deepEqual([state().missed, state().status, web.rows('2026-12-29')[2]], [2, 'source_missing', undefined]);
  web.list(one, two); assert.equal((await web.day('2026-12-30')).run.status, 'succeeded'); assert.deepEqual([state().missed, state().status, Boolean(web.rows('2026-12-30')[2])], [0, 'changed', true]);
});

test('목록이 비거나 절반 아래로 줄면 그 원천만 실패로 적고 앞서 받은 행사를 남긴다', async () => {
  assert.deepEqual([anomaly({ before: 10, count: 5 }), anomaly({ before: 9, count: 1 }), anomaly({ before: null, count: 3 }), anomaly({ before: 0, count: 0, empty: true })], [null, null, null, null]);
  assert.match(anomaly({ before: 10, count: 4 }), /급감/u); assert.match(anomaly({ before: 3, count: 0 }), /0건/u);
  const other = { ...plainSource, id: 'y', list: 'https://other.example/list' }, web = fakeSite([paged, other]);
  fill(web, shows); web.pages[other.list] = `<ul>${post(1, '다른 전시')}</ul>`; web.pages['https://other.example/v?no=1'] = detail('다른 전시', '2026.12.20 ~ 2027.03.10');
  await web.day('2026-12-26'); fill(web, shows.slice(0, 4));
  const { run } = await web.day('2026-12-27'), said = id => web.store.get('SELECT status, message FROM run_sources WHERE run_id = ? AND source_id = ?', run.id, id);
  assert.deepEqual([run.status, run.completed_sources, said('y').status, said('x').status, Object.keys(web.rows('2026-12-27')).length], ['partial', 1, 'succeeded', 'failed', 25]);
  assert.match(said('x').message, /25건에서 4건/u);
});

test('운영자 확인이 필요한 목록의 오류 코드와 이유를 failed 글 0과 같은 줄에 기록한다', async t => {
  const web = fakeSite();
  t.after(() => web.store.close());
  const code = 'HTTP_403', reason = 'HTTP 403';
  web.pages[plainSource.list] = { outcome: 'http_error', status: 403, code, failed: reason, transient: false };
  const logs = [];

  await web.day('2026-12-30', { tell: line => logs.push(line) });

  const task = web.store.get('SELECT status, last_error_code, last_error FROM tasks WHERE kind = ?', 'list');
  assert.deepEqual({ ...task }, { status: 'needs_operator', last_error_code: code, last_error: reason });
  assert.ok(logs.includes(`${plainSource.id.padEnd(20)} failed 글 0 · ${code}: ${reason}`), logs.join('\n'));
});

test('30초와 2분 뒤 다시 하고 세 번째 실패는 사람이 본다', async () => {
  assert.deepEqual([retryAt(1, true, 0, () => 0), retryAt(2, true, 0, () => 1), retryAt(3, true, 0), retryAt(1, false, 0)], [30_000, 144_000, null, null]);
  const web = fakeSite(); web.list(post(1, '겨울 정원 전시'));
  const waits = [], fail = { failed: 'HTTP 503', outcome: 'http_error', status: 503, transient: true };
  web.pages[view(1)] = tries => { waits.push(web.clock.now); return tries < 3 ? fail : detail('겨울 정원 전시', '2026.12.20 ~ 2027.03.10'); };
  assert.equal((await web.day('2026-12-26')).run.status, 'succeeded');
  assert.ok(waits[1] - waits[0] >= 30_000 && waits[2] - waits[1] >= 120_000, String(waits));
  web.pages[view(1)] = fail; await web.day('2026-12-27');
  assert.deepEqual({ ...web.store.get('SELECT status, attempts, last_error_code FROM tasks ORDER BY id DESC') }, { status: 'needs_operator', attempts: 3, last_error_code: null });
  web.pages[view(1)] = { failed: '3MB보다 큼', outcome: 'policy_error', transient: false }; await web.day('2026-12-28');
  assert.equal(web.store.get('SELECT attempts FROM tasks ORDER BY id DESC').attempts, 1);
});

test('연결 시간 초과가 세 번 이어지면 그 누리집만 멈춘다', async () => {
  const web = fakeSite([paged]); fill(web, shows); await web.day('2026-12-26');
  for (const { no } of shows) web.pages[view(no)] = { failed: '연결 시간 초과', outcome: 'connect_timeout', transient: true };
  const { run } = await web.day('2026-12-27');
  assert.deepEqual([run.status, web.asked.length, Object.keys(web.rows('2026-12-27')).length], ['partial', 4 + 3, 25]);
});

test('도중에 죽은 실행을 이어받아 받지 못한 것만 받고, 끝난 날은 다시 하지 않는다', async () => {
  const web = fakeSite([paged]); fill(web, shows);
  let left = 12;
  await web.day('2026-12-26', { stop: () => left-- <= 0 }).catch(() => {});
  const [cut] = [web.store.lastRun()]; assert.deepEqual([cut.status, cut.open_slot], ['running', 'open']);
  const had = web.asked.length, done = web.asked.slice(), next = await web.day('2026-12-26');
  assert.deepEqual([next.resumed, next.run.id, next.run.status, had + web.asked.length], [true, cut.id, 'succeeded', 29]);
  assert.equal(web.asked.some(address => done.includes(address)), false);
  assert.ok((await web.day('2026-12-26')).done); assert.equal(count(web.store, 'runs'), 1);
});

test('살아 있는 실행이 있으면 시작하지 않고, 죽은 실행의 임대는 이어받으며, 앞 주인은 더 적지 못한다', () => {
  let now = at('2026-12-26'); const store = openStore(':memory:', { now: () => now }), sources = [{ id: 'x', name: 'x', list: 'l', site: 's', url: 'l', kind: 'list' }], ask = key => store.openRun({ key, day: '2026-12-26', trigger: 'scheduled', sources });
  const first = ask('scheduled:2026-12-26'), { task } = store.lease(first.run.id, 's', () => 90);
  assert.ok(ask('manual:1').busy); now += 61_000;
  const second = ask('scheduled:2026-12-26'); assert.equal(second.resumed, true); assert.equal(store.beat(first.run.id, first.owner), false);
  const taken = store.lease(second.run.id, 's', () => 90).task; assert.equal(taken.id, task.id);
  assert.throws(() => store.atomic(() => store.finish(task, {})), /주인이 바뀜/u);
  assert.equal(store.get('SELECT outcome FROM attempts WHERE number = 1').outcome, 'lease_expired');
});

test('박동을 적을 때 자료 파일이 잠겨 있으면 한 번 거르고 끝까지 받는다. 주인이 바뀌면 멈춘다', async t => {
  const locked = Object.assign(new Error('database is locked'), { errcode: 5 });
  for (const [beats, status] of [[[locked, true], 'succeeded'], [[false], undefined]]) {
    t.mock.timers.enable({ apis: ['setInterval'] });
    const web = fakeSite(), { store } = web, said = []; web.list(post(1, '겨울 정원 전시'));
    web.pages[view(1)] = () => { for (const _ of beats) t.mock.timers.tick(15_000); return detail('겨울 정원 전시', '2026.12.20 ~ 2027.03.10'); };
    const left = beats.slice(), { beat } = store; store.beat = (...own) => { const next = left.shift(); if (next instanceof Error) throw next; return next ?? beat(...own); };
    if (status) assert.equal((await web.day('2026-12-26', { tell: line => said.push(line) })).run.status, status); else await assert.rejects(web.day('2026-12-26'), /이어받음/u);
    assert.deepEqual([left.length, said.filter(line => line.includes('잠겨')).length], [0, status ? 1 : 0]);
    t.mock.timers.reset();
  }
});

test('안 돎과 안 끝남과 실패를 나눈다', () => {
  const now = at('2026-12-27', 7), due = lastDue(now, { hour: 3 }), good = { day: '2026-12-27', status: 'succeeded', completed_at: 'x', error_count: 0, completed_sources: 3, expected_sources: 3 };
  assert.equal(new Date(due).toISOString(), '2026-12-26T18:00:00.000Z');
  assert.equal(new Date(lastDue(at('2026-12-27', 2), { hour: 3 })).toISOString(), '2026-12-25T18:00:00.000Z');
  assert.equal(new Date(lastDue(at('2026-12-27', 8), { hour: 9, weekday: 0 })).toISOString(), '2026-12-20T00:00:00.000Z');
  assert.deepEqual([undefined, { ...good, day: '2026-12-26' }, { ...good, status: 'running' }, { ...good, status: 'partial' }, { ...good, completed_sources: 2 }, { ...good, error_count: 1 }, { ...good, completed_at: null }, good].map(last => healthOf(last, due).code), ['missing', 'missing', 'incomplete', 'failed', 'failed', 'failed', 'failed', 'healthy']);
});

test('화면을 만들다 실패해도 수집의 성공은 그대로고, 되살리기는 온전하지 않은 것만 한다', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'districts-')), web = fakeSite(); web.list(post(1, '겨울 정원 전시')); web.pages[view(1)] = detail('겨울 정원 전시', '2026.12.20 ~ 2027.03.10');
  try {
    await web.day('2026-12-27'); web.clock.now = at('2026-12-27', 6);
    const said = [], desk = await open(folder, { store: web.store, dry: true, feeds: [], sleep: async ms => { web.clock.now += ms; }, tell: line => said.push(line) });
    assert.equal(await desk.jobs.publish(), false, '서울시 자료가 없어 만들지 못한다');
    const health = healthNow(web.store); assert.deepEqual([health.collect.ok, health.publish.code], [true, 'failed']);
    web.asked.length = 0; await desk.jobs.recover();
    assert.deepEqual([web.asked.length, web.store.lastRun().status, count(web.store, "jobs WHERE name = 'publish'")], [0, 'succeeded', 2]);
  } finally { await rm(folder, { recursive: true }); }
});

test('파일로 두던 자료를 첫 판본으로 옮긴다', async () => {
  const web = fakeSite(), rows = { 1: { seen: 'a', title: '겨울 정원 전시', kind: 'exhibition', start: '2026-12-20', end: '2027-01-10', address: view(1), from: 'detail', read: '2026-12-26' }, 2: { title: '봄 전시', kind: 'exhibition', start: '2027-01-20', end: '2027-01-21', address: view(2), off: 'cancelled', offBy: 'title' } };
  assert.equal(carry(web.store, { sources: { x: { rows } } }, web.sources('2026-12-26'), '2026-12-26'), 2);
  assert.deepEqual([web.rows('2026-12-26')[1].start, web.rows('2026-12-26')[2].off, count(web.store, 'versions WHERE number = 1')], ['2026-12-20', 'cancelled', 2]);
  assert.equal(carry(web.store, { sources: { x: { rows } } }, web.sources('2026-12-26'), '2026-12-26'), 0);
  web.list(post(1, '겨울 정원 전시')); web.pages[view(1)] = detail('겨울 정원 전시', '2026.12.21 ~ 2027.01.10'); await web.day('2026-12-27');
  assert.equal(web.rows('2026-12-27')[1].start, '2026-12-21');
});

test('백업을 다시 열어 행 수와 해시를 대조하고 네 벌만 둔다', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'districts-')), web = fakeSite([plainSource], join(folder, 'districts.sqlite'));
  try {
    web.list(post(1, '겨울 정원 전시')); web.pages[view(1)] = detail('겨울 정원 전시', '2026.12.20 ~ 2027.03.10'); await web.day('2026-12-27');
    const into = join(folder, 'backups');
    for (const day of ['2026-11-29', '2026-12-06', '2026-12-13', '2026-12-20', '2026-12-27']) assert.ok((await backup(web.store, into, day)).rows > 5);
    assert.deepEqual((await readdir(into)).sort(), ['2026-12-06', '2026-12-13', '2026-12-20', '2026-12-27'].map(day => `districts-${day}.sqlite`));
    const copy = openStore(join(into, 'districts-2026-12-27.sqlite')); assert.deepEqual(rowsOf(copy, web.sources('2026-12-27')[0], '2026-12-27'), web.rows('2026-12-27')); copy.run('DELETE FROM occurrences'); copy.close();
    const { fingerprint } = await import('./backup.mjs'); assert.throws(() => verify(join(into, 'districts-2026-12-27.sqlite'), fingerprint(web.store.db)), /occurrences/u);
  } finally { web.store.close(); await rm(folder, { recursive: true }); }
});

test('이동은 두 번까지, 3MB까지, 글만 받고 다른 누리집으로 가지 않는다', async () => {
  const server = createServer((ask, answer) => {
    const go = to => answer.writeHead(302, { location: to }).end(), hop = /^\/hop(\d)$/u.exec(ask.url)?.[1];
    if (ask.url === '/robots.txt') answer.writeHead(404).end(); else if (hop) go(+hop > 1 ? '/hop' + (hop - 1) : '/ok'); else if (ask.url === '/out') go('https://other.example/');
    else if (ask.url === '/big') answer.writeHead(200, { 'content-type': 'text/html' }).end('가'.repeat(1_100_000)); else if (ask.url === '/picture') answer.writeHead(200, { 'content-type': 'image/png' }).end('x'); else if (ask.url === '/busy') answer.writeHead(429).end(); else answer.writeHead(200, { 'content-type': 'text/html' }).end('좋다');
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const site = `http://127.0.0.1:${server.address().port}`, visit = reader(site, { wait: async () => {} }), ask = async path => { const { text, outcome, transient, moved } = await visit.page(site + path); return text ?? [outcome, transient, moved]; };
  try {
    assert.equal(await ask('/hop2'), '좋다'); assert.deepEqual(await ask('/hop3'), ['policy_error', false, undefined]); assert.deepEqual(await ask('/out'), ['policy_error', false, true]);
    assert.deepEqual(await ask('/big'), ['policy_error', false, undefined]); assert.deepEqual(await ask('/picture'), ['policy_error', false, undefined]); assert.deepEqual(await ask('/busy'), ['http_error', true, undefined]);
  } finally { server.close(); }
  const shut = createServer(); await new Promise(done => shut.listen(0, '127.0.0.1', done)); const away = `http://127.0.0.1:${shut.address().port}`; await new Promise(done => shut.close(done));
  const down = await reader(away, { wait: async () => {} }).page(away + '/ok'); assert.deepEqual([down.outcome, down.transient], ['connect_timeout', true]);
});

test('해시는 조회수와 주소를 빼고 센다', () => {
  assert.equal(printOf({ title: '전시', text: '전시 조회수 10 120', address: 'a;jsessionid=1' }, true), printOf({ title: '전시', text: '전시 조회수 99 7', address: 'a;jsessionid=2' }, true));
  assert.notEqual(printOf({ title: '전시', text: '2026.12.20' }, true), printOf({ title: '전시', text: '2026.12.21' }, true));
});

test('해를 적지 않은 옛 글을 앞으로 열릴 행사로 읽지 않는다', async () => {
  const web = fakeSite([paged]), fresh = shows.slice(0, 10); fill(web, shows);
  for (const { no, title } of shows) web.pages[view(no)] = detail(title, '06.10(목) ~ 06.24(목)');
  await web.day('2026-12-26');
  assert.deepEqual(Object.keys(web.rows('2026-12-26')).length, fresh.length, '첫 쪽의 글만 요일로 해를 안다');
  assert.equal(web.rows('2026-12-26')[1].start, '2027-06-10'); assert.equal('guessed' in web.rows('2026-12-26')[1], false);
});
