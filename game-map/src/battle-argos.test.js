import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { registerHooks } from 'node:module';
import rules from './battle/argos/rules.json' with { type: 'json' };
import { createArgos, readArgos } from './battle/argos/story.js';
import { places } from './battle/argos/tables.js';
import { journal } from './battle/argos/journal.js';
import { asideWidth, holdTicker, seatAside, seatBubble, slots } from './battle/argos/talk-bubble.js';
import { aloftRows, layPages, layTalk, signal, talkScore, talkTime, talkTrack, mind } from './battle/argos/talk.js';
import { argosDistrict, startCoordinates } from './battle/argos/districts.js';
import { tileFrame } from './mapped/tile-index.js';
import { cityStorage } from './shared/storage.js';
import index from '../public/cities/seoul/tiles/index.json' with { type: 'json' };
import original from './battle/argos/original/argos-log.json' with { type: 'json' };
import { argosCopy } from './battle/copy/argos.js';
import { fill } from './shared/copy/index.js';
import { isOwn } from './shared/copy/own.js';
import { loadTickerCopy } from './battle/copy/ticker.js';
import more from './battle/copy/more/list.json' with { type: 'json' };

/** 원문만 있는 묶음의 동작을 보는 시험은 더한 문구를 끄고, 끝나면 되돌린다. */
async function originalsOnly(t) {
  const send = items => loadTickerCopy(undefined, { fetch: async () => ({ ok: true, json: async () => ({ items }) }) });
  // 길이 없는 이 시험에서는 진행률 뉴스가 적은 초에 나와 이름 부름을 늘리므로 함께 끈다.
  await send([...more, ...progressNews.map(({ id }) => ({ id, situation: id }))].map(({ id, situation }) => ({ id, situation, off: true })));
  t.after(() => send([]));
}

const progressNews = rules.news.filter(item => item.atProgress !== undefined);
const copy = argosCopy(), { radio, combat, visits, replies: nameReplies } = copy;
const [washington, toronto] = ['NEWS_INTRO_WASHINGTON', 'NEWS_CBC_NORTH_AMERICA'].map(id => radio[id]);
const lay = lines => layTalk(lines, copy.who), rows = lines => aloftRows(lines, copy.who);
const oneBubble = lines => lines.filter(line => !line.startsWith('[') && !/^>\s*\[[^\]]*\]$/.test(line)).map(line => line.replace(/^>/, '').trim()).join('\n');
// 첫 뉴스들이 끼어들지 않게 이미 들은 것으로 둔다.
function quiet() {
  const { storage } = fixture();
  storage.setItem('lq:argos', JSON.stringify({ version: 1, heard: ['NEWS_INTRO_WASHINGTON', 'NEWS_CBC_NORTH_AMERICA', 'NEWS_UN_HAWAII_SUMMIT'] }));
  return fixture({ storage });
}
const euljiro = 'euljiro_3ga', hongdae = 'hongdae_daeheung', sillim = 'sillim_dong', park = 'han_river_park';
const chapters = argos => [...argos.state.chapters].sort((a, b) => a - b);
function fixture(options = {}) {
  const lines = [], told = [], transmissions = [], effects = [], reboots = [], bubbles = [], pages = [], typed = [];
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  let time = -20;
  const view = {
    // 말풍선에 뜬 줄을 나온 차례대로 모은다. 장이 넘어가면 앞서 적은 묶음을 늘려 다시 오므로 늘어난 줄만 넣는다. 왼쪽 로그에 찍힌 줄은 lines 다.
    record(kind, text, was) { if (kind === 'talk') told.push(...text.slice(was ? was.length + 1 : 0).split('\n')); },
    logOpen() {}, logLine() { lines.push(''); }, logText(text) { lines[lines.length - 1] = text; }, logClose() {},
    talkOpen(title, line, index) { pages.push({ title, line, index }); if (index >= 0) bubbles.push(line.text); }, talkText(chars) { typed.push(chars); },
    radioOpen(channel) { transmissions.push([time, channel]); }, radioText(text, effect) { if (effect) effects.push([time, text, effect]); }, radioClose() {},
  };
  const argos = createArgos({ storage, random: () => 0, view, reboot: count => reboots.push(count), ...options });
  return {
    argos, view, storage, lines, told, transmissions, effects, reboots, bubbles, pages, typed,
    answered: () => bubbles.map(text => '> ' + text).filter(line => nameReplies.includes(line)),
    until(end) { for (time += 20; time <= end; time += 20) argos.step(time); time -= 20; },
    place(id, phase = 'scanned') { argos.place({ id, tier: places.get(id).tier, phase }); },
  };
}

test('기록에는 화면에 나온 묶음만 남고, 말풍선에 뜬 글은 모두 사용자·시스템 갈래에 있다', () => {
  const f = fixture(), book = journal(f.storage);
  f.view.record = book.append;
  const opening = ['> GIS', '> SEED', '> SUBJECT', '> AFFILIATION'];
  f.argos.start(opening);
  f.until(980);
  assert.deepEqual(book.latest('talk'), []);
  f.until(1600);
  assert.deepEqual(book.latest('talk'), [opening.join('\n')]);
  assert.deepEqual(book.latest('news'), []);
  f.until(32000);
  book.flush();
  const stored = journal(f.storage);
  assert.equal(stored.latest('talk').at(-1), opening.join('\n'));
  assert.deepEqual(stored.latest('log'), []);
  assert.match(stored.latest('news').at(-1), /워싱턴/);
  assert.deepEqual(journal(f.storage, true).latest('news'), []);
  assert.deepEqual(journal(f.storage).latest('talk'), []);
});

test('뉴스와 무전은 최근 80건, 작전 기록은 최근 120건까지 최신순으로 열람한다', () => {
  const { storage } = fixture(), book = journal(storage);
  for (let i = 1; i <= 125; i++) {
    book.append('log', String(i));
    book.append('radio', String(i));
  }
  book.flush();
  const stored = journal(storage);
  for (const [kind, limit] of [['log', 120], ['radio', 80]]) {
    assert.deepEqual(stored.latest(kind), Array.from({ length: limit }, (_, i) => String(125 - i)));
  }
});

test('저장한 값이 깨졌거나 브라우저가 저장을 거부해도 플레이 중에는 다시 읽는다', () => {
  const blocked = () => { throw new Error('storage blocked'); };
  for (const getItem of [blocked, () => '{', () => '{"version":1,"log":[true,null,42,{}]}']) {
    const book = journal({ getItem, setItem: blocked });
    book.append('log', 'first');
    book.flush();
    assert.deepEqual(book.latest('log'), ['first']);
  }
});

test('시작 기록, 정차 시간에 맞춘 장소 기록, 보류한 전투 기록, 이동 기억 순서', () => {
  const f = fixture(), { argos, lines, told } = f, opening = ['> GIS', '> SEED', '> SUBJECT', '> AFFILIATION'];
  argos.start(opening);
  f.until(980);
  assert.deepEqual(f.bubbles, []);
  f.until(1400);
  assert.deepEqual(f.bubbles, [oneBubble(opening)]);
  f.place(euljiro, 'enter');
  f.until(1420);
  argos.fieldLog('> COMBAT');
  argos.fieldLog('> COMBAT');
  argos.travel(1399);
  f.until(5920);
  const original = rows(copy.places[euljiro]);
  assert.deepEqual(lines, []);
  f.until(6600);
  assert.deepEqual(lines, ['> COMBAT']);
  argos.travel(1);
  f.until(15000);
  assert.ok(!told.some(line => /^\[무작위 기록/.test(line)));
  f.until(160000);
  // 이름에 대한 답과 방송의 끼어들기는 읽던 벌 사이에 들어온다.
  assert.deepEqual(told.filter(line => original.includes(line)), original);
  assert.equal(told.filter(line => /^\[무작위 기록/.test(line)).length, 1);
  assert.equal(lines.filter(line => line === '> COMBAT').length, 1);
  f.place(euljiro, 'leave');
  f.place(euljiro, 'enter');
  f.until(400000);
  assert.equal(told.filter(line => line === original[0]).length, 2);
});

test('격파를 4초 단위로 묶고 네 기까지 이름을 표시한다', () => {
  const f = fixture(), { argos } = f;
  const units = [['KOR', 'K21'], ['USA', 'Stryker'], ['GER', 'Boxer'], ['JPN', 'Type 10']];
  for (const unit of units) argos.hostileUnit(...unit);
  f.until(3980);
  assert.deepEqual(f.lines, []);
  f.until(4700);
  assert.deepEqual(f.lines, ['> 적 유닛 x4 [한국 / K21 장갑차, 미국 / 스트라이커, 독일 / 복서, 일본 / 10식 전차] -> 격파']);
  argos.hostileUnit('FRA', 'VBCI');
  f.until(9500);
  assert.equal(f.lines.at(-1), '> 적 유닛 [프랑스 / VBCI 장갑차] -> 격파');
});

test('장소 기록의 앞과 끝에 발생한 격파를 장소 기록 뒤 한 줄로 묶는다', () => {
  const f = quiet(), { argos } = f, kinds = [], line = f.view.logLine;
  f.view.logLine = combat => { kinds.push(Boolean(combat)); line(); };
  f.place(euljiro, 'enter');
  argos.hostileUnit('KOR', 'K21');
  argos.hostileUnit('USA', 'Stryker');
  argos.hostileUnit('GER', 'Boxer');
  f.until(4120);
  assert.ok(!f.lines.some(text => text.includes('적 유닛')));
  argos.hostileUnit('JPN', 'Type 10');
  argos.hostileUnit('FRA', 'VBCI');
  f.until(5200);
  assert.deepEqual(f.lines, ['> 적 유닛 x5 [한국 / K21 장갑차, 미국 / 스트라이커, 독일 / 복서, +2] -> 격파']);
  assert.deepEqual(kinds, [true]);
  f.until(120000);
  assert.deepEqual(f.told, rows(copy.places[euljiro]));
});

test('뉴스 발생 시각, 550ms 깨짐, CBC 뒤 끼어들기', () => {
  const f = fixture();
  f.until(100000);
  assert.deepEqual(f.transmissions.map(([at]) => at), [8000, 45000, 95000]);
  assert.deepEqual(f.effects.map(([, text, effect]) => [text, effect]), [[washington.glitch, 'glitch']]);
  const cbc = toronto;
  assert.ok(f.bubbles.includes(oneBubble(cbc.interrupt)));
  assert.deepEqual(f.lines, []);
  assert.equal(f.argos.state.heard.size, 2);
  f.until(110000);
  assert.equal(f.argos.state.heard.size, 3);
});

test('워싱턴 복구 순간과 이름을 부른 나머지 무전에 차례대로 답한다', () => {
  // 길이 없는 전투라 진행률 뉴스는 들은 것으로 둔다.
  const prior = fixture();
  prior.storage.setItem('lq:argos', JSON.stringify({ version: 1, heard: progressNews.map(item => item.id) }));
  const f = fixture({ storage: prior.storage }), { argos } = f, intro = washington;
  const recovery = 8000 + Math.floor(intro.text.length * 19 * .55) + 550;
  f.until(recovery - 20);
  assert.equal(argos.state.nameCalls, 0);
  f.until(recovery + 20);
  assert.equal(argos.state.nameCalls, 1);
  assert.ok(readArgos(prior.storage).heard.has('NEWS_INTRO_WASHINGTON'));
  f.until(22000);
  assert.equal(argos.state.nameCalls, 1);
  argos.district('도봉구');
  f.place(euljiro);
  f.place(hongdae);
  f.place(park);
  argos.loop(2);
  f.until(300000);
  // 새 회차에는 시작 뉴스도 다시 나와, 이름을 부른 두 건에 더 답한다.
  assert.equal(argos.state.nameCalls, 7);
  assert.deepEqual(f.answered(), nameReplies.slice(0, 7));
  const intercept = f.bubbles.indexOf(oneBubble([radio.STAGE_2.log]));
  assert.ok(intercept >= 0 && f.bubbles.slice(intercept + 1).some(text => nameReplies.includes('> ' + text)));
  assert.ok(f.lines.every(line => !line.includes('감청') && !line.includes(nameReplies[0])));
});

test('스무 줄은 원문 그대로이고 네 언어의 길이가 같으며, 스무 번을 넘게 불러도 마지막 줄에 머문다', async () => {
  const source = readFileSync(new URL('./battle/argos/original/argos-replies-20.txt', import.meta.url), 'utf8');
  const expected = new Function('own', `return [${source}]`)(text => text);
  for (const tongue of ['ko', 'en', 'ja', 'de']) {
    const { argos } = await import(`./shared/copy/${tongue}.js`);
    assert.equal(argos.replies.length, 20, tongue);
    if (tongue === 'ko') assert.deepEqual(argos.replies, expected);
  }
  const prior = fixture();
  prior.storage.setItem('lq:argos', JSON.stringify({ version: 1, nameCalls: 40 }));
  const f = fixture({ storage: prior.storage });
  f.until(24000);
  assert.deepEqual(f.answered(), [nameReplies[19]]);
});

test('다음 전투에서 여섯째 답과 일곱째 답을 이어 쓴다', () => {
  const prior = fixture();
  prior.storage.setItem('lq:argos', JSON.stringify({ version: 1, nameCalls: 5 }));
  const f = fixture({ storage: prior.storage });
  f.until(24000);
  assert.equal(readArgos(prior.storage).nameCalls, 6);
  assert.equal(f.answered().filter(line => line === nameReplies[5]).length, 1);
  const next = fixture({ storage: prior.storage });
  next.argos.district('도봉구');
  next.until(45000);
  assert.equal(readArgos(prior.storage).nameCalls, 7);
  assert.equal(next.answered().filter(line => line === nameReplies[6]).length, 1);
  assert.equal(readArgos(prior.storage, true).nameCalls, 0);
});

function operation(storage, fresh) {
  const f = fixture({ storage }), book = journal(storage);
  f.view.record = book.append;
  f.argos.start(['> GIS']);
  // WebGL 복구는 기존 전투를 열고, 작전 지도에서 출발할 때만 deploy를 부른다.
  if (fresh !== undefined) f.argos.deploy(['> ROUTE_SELECTED'], fresh);
  return { ...f, book };
}

test('원문만 있으면 다섯 번 모두 대답한 뒤 이어서와 복구는 조용하고 처음부터는 여섯째 답을 반복한다', async t => {
  await originalsOnly(t);
  const { storage } = fixture(), first = operation(storage, true);
  first.argos.district('도봉구');
  first.place(euljiro);
  first.place(hongdae);
  first.place(park);
  for (const lap of [1, 2]) {
    first.place(sillim);
    first.until(lap * 50000);
    assert.equal(first.reboots.at(-1), lap);
    first.argos.loop(first.reboots.at(-1));
    first.place(euljiro, 'enter');
  }
  first.argos.read(3, 127);
  first.until(300000);
  first.book.flush();
  assert.deepEqual(first.answered(), nameReplies.slice(0, 5));
  const previous = first.book.latest('news');
  for (const fresh of [false, undefined]) {
    const resumed = operation(storage, fresh);
    resumed.until(120000);
    resumed.book.flush();
    assert.deepEqual(resumed.transmissions, []);
    assert.equal(resumed.argos.state.nameCalls, 5);
  }
  const restarted = operation(storage, true);
  assert.equal(restarted.argos.state.visited.size, 0);
  assert.deepEqual(chapters(restarted.argos), chapters(first.argos));
  assert.equal(restarted.argos.state.loops, 2);
  assert.deepEqual(restarted.argos.state.reading, { chapter: 3, offset: 127 });
  assert.deepEqual(restarted.book.latest('news'), previous);
  restarted.until(120000);
  restarted.book.flush();
  const replies = restarted.answered();
  assert.ok(replies.length >= 2);
  assert.deepEqual(replies, replies.map((_, i) => nameReplies[Math.min(5 + i, nameReplies.length - 1)]));
  assert.equal(readArgos(storage).nameCalls, 5 + replies.length);
  assert.equal(restarted.book.latest('news').filter(line => line.includes('워싱턴')).length, 2);
});

test('원문만 있으면 워싱턴 방송을 중간에 닫아도 이어서와 복구에서 대답과 완성된 방송이 한 번씩만 남는다', async t => {
  await originalsOnly(t);
  for (const fresh of [false, undefined]) for (const cutoff of [9800, 10400, 12400, 21000]) {
    const { storage } = fixture(), first = operation(storage, true);
    first.until(cutoff);
    first.book.flush();
    assert.equal(first.book.latest('news').length, cutoff === 21000 ? 1 : 0);
    const replay = operation(storage, fresh);
    replay.until(24000);
    replay.book.flush();
    const after = operation(storage, fresh);
    after.until(24000);
    after.book.flush();
    const book = journal(storage);
    assert.deepEqual(book.latest('news'), [washington.channel + '\n' + washington.text], String(cutoff));
    assert.deepEqual(book.latest('talk').filter(line => nameReplies.includes(line)), [nameReplies[0]], String(cutoff));
    assert.equal(readArgos(storage).nameCalls, 1);
    assert.equal(after.transmissions.length, 0);
  }
});

test('탐색을 거쳐 같은 전투 화면에서 처음부터를 눌러도 새 투입 8초 뒤 첫 뉴스를 연다', () => {
  const { storage } = fixture(), f = operation(storage, true);
  f.until(10400);
  f.argos.deploy(['> ROUTE_SELECTED'], true);
  f.until(18380);
  assert.equal(f.transmissions.length, 1);
  f.until(18400);
  assert.deepEqual(f.transmissions.at(-1), [18400, washington.channel]);
  f.until(33000);
  f.book.flush();
  assert.equal(f.book.latest('news').length, 1);
  assert.equal(readArgos(storage).nameCalls, 2);
});

// CSS만 빼고 전투에서 쓰는 저장·열람·키 입력 처리기를 그대로 연결한다.
async function mountBroadcast(t) {
  const hooks = registerHooks({
    resolve(id, context, next) {
      if (['./hud.css', '../../pick-list.css'].includes(id) && context.parentURL?.endsWith('/battle/argos/hud.js')) return { shortCircuit: true, url: 'data:text/javascript,' };
      return next(id, context);
    },
  });
  const { openArgos } = await import('./battle/argos/index.js').finally(() => hooks.deregister());
  class Element extends EventTarget {
    dataset = {};
    options = [];
    classList = { add() {}, remove() {} };
    // 말풍선의 전파 칸처럼 붙인 자식을 다시 읽는다.
    append(...items) { this.children = [...this.children, ...items]; }
    prepend() {}
    remove() {}
    focus() {}
    toggleAttribute() {}
    setAttribute() {}
    removeAttribute() {}
    children = [];
    childElementCount = 0;
    style = { setProperty() {} };
    replaceChildren(...items) { this.children = items; this.childElementCount = items.length; }
    getContext() { return new Proxy({}, { get: () => () => {}, set: () => true }); }
    querySelector() { return null; }
    insertBefore(item) { this.options.push(item); }
  }
  const { storage } = fixture(), events = new EventTarget(), nodes = new Map();
  globalThis.window = Object.assign(events, { localStorage: storage, history: {} });
  globalThis.addEventListener = events.addEventListener.bind(events);
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  globalThis.removeEventListener = events.removeEventListener.bind(events);
  globalThis.matchMedia = () => ({ matches: false });
  globalThis.document = Object.assign(new EventTarget(), {
    createElement: () => new Element(),
    createElementNS: () => new Element(),
    createTextNode: data => ({ data }),
    querySelectorAll() { return []; }, getElementById(id) { if (!nodes.has(id)) nodes.set(id, new Element()); return nodes.get(id); },
  });
  let app;
  t.after(() => {
    app?.dispose();
    delete globalThis.document; delete globalThis.window; delete globalThis.addEventListener; delete globalThis.matchMedia; delete globalThis.ResizeObserver; delete globalThis.removeEventListener;
  });
  function mount(recovery, city = 'seoul') {
    app?.dispose();
    window.history.state = recovery ? { mapRecovery: {} } : {};
    const field = { clock: 0, tick: 1, stats: { driven: 0 }, ford: { wet: false } };
    app = openArgos({
      // 전차가 신림동에 닿지 않게 먼 곳을 준다.
      field, library: { play: () => true }, frame: { point: () => [1e5, 1e5] }, city: { id: city },
      query: new URLSearchParams(city === 'seoul' ? 'argos=reset' : ''), position: { x: 0, z: 0 }, gunPitch: { rotation: { x: 0 } },
    });
    app.start();
    if (!recovery) app.deploy({ fresh: true, automatic: true });
    return { app, field };
  }
  return { storage, events, mount };
}

test('첫 뉴스가 끝나기 1ms 전에 닫으면 복구 때 다시 나오고 종료 순간에 닫아도 즉시 저장한다', async t => {
  const { storage, events, mount } = await mountBroadcast(t);
  const first = mount(false).app, intro = washington;
  const finish = 8000 + intro.text.length * 79 + 550;
  for (let ms = 0; ms < finish; ms += 20) first.step(ms);
  first.step(finish - 1);
  events.dispatchEvent(new Event('pagehide'));
  assert.deepEqual(journal(storage).latest('news'), []);
  assert.equal(readArgos(storage).nameCalls, 1);
  const replay = mount(true).app;
  for (let ms = 0; ms < finish; ms += 20) replay.step(ms);
  replay.step(finish);
  events.dispatchEvent(new Event('pagehide'));
  assert.deepEqual(journal(storage).latest('news'), [intro.channel + '\n' + intro.text]);
  assert.equal(journal(storage).latest('talk').filter(line => nameReplies.includes(line)).length, 1);
  assert.equal(readArgos(storage).nameCalls, 1);
});

test('열람 창이 열린 동안 단축키가 뒤의 전투에 전달되지 않고 H와 Esc는 창만 닫는다', async t => {
  const { events, mount } = await mountBroadcast(t), { app, field } = mount(false);
  const received = [];
  events.addEventListener('keydown', event => received.push(event.code), true);
  const press = (code, repeat = false) => events.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code, repeat }));
  for (const close of ['KeyH', 'Escape']) {
    app.archive();
    for (const code of ['Enter', 'Space', 'Tab', 'KeyB', 'ArrowLeft']) press(code);
    press(close, true);
    assert.equal(field.readingArchive, true);
    assert.equal(press(close), false);
    assert.equal(field.readingArchive, false);
    assert.deepEqual(received, []);
  }
  press('Enter');
  assert.deepEqual(received, ['Enter']);
});

test('뉴스가 쌓이면 알림 글과 단추의 점이 함께 켜지고, 뉴스 갈래를 열면 함께 꺼진다', async t => {
  const { mount } = await mountBroadcast(t), made = [], create = document.createElement;
  document.createElement = tag => { const element = create(tag); made.push(element); return element; };
  const hud = document.getElementById('battle-hud'), notice = document.getElementById('battle-unread'), lit = [];
  notice.hidden = true;
  hud.toggleAttribute = (name, on) => { if (name === 'data-unread' && on !== (lit.at(-1)?.[0] ?? false)) lit.push([on, !notice.hidden]); };
  const { app, field } = mount(false), finish = 8000 + washington.text.length * 79 + 550;
  for (let ms = 0; ms <= finish; ms += 20) app.step(ms);
  app.step(finish);
  assert.deepEqual(lit, [[true, true]]);
  app.archive();
  assert.equal(field.readingArchive, true);
  assert.equal(notice.hidden, false, '제로데이를 펴도 뉴스는 아직 보지 않았다');
  made.find(element => element.dataset.section === 'news').dispatchEvent(new Event('click'));
  assert.deepEqual(lit, [[true, true], [false, false]]);
});

test('작전 밖의 알림은 켜진 전투의 말풍선에만 뜬다', async t => {
  const { storage, events, mount } = await mountBroadcast(t), { app } = mount(false);
  const line = '탐색 지도를 열지 못했습니다. 다시 누르세요.', late = '전투를 끈 뒤의 글';
  app.tell(line);
  for (let ms = 0; ms < 8000; ms += 20) app.step(ms);
  app.stop();
  app.tell(late);
  events.dispatchEvent(new Event('pagehide'));
  const logs = journal(storage).latest('talk').join();
  assert.ok(logs.includes(line) && !logs.includes(late), logs);
});

test('장소 무전은 말풍선 차례를 따라 나오고, 말풍선 없는 단계 방송은 22초 간격을 지킨다', () => {
  const f = quiet(), [first, second] = [radio.RADIO_EULJIRO_STOP, radio.NEWS_HONGDAE_WIRYE];
  f.place(euljiro, 'enter');
  f.place(hongdae, 'enter');
  f.until(0);
  assert.deepEqual(f.transmissions, [[0, first.channel]]);
  f.argos.district('도봉구');
  f.until(21980);
  assert.ok(!f.transmissions.some(([, channel]) => channel === radio.STAGE_1.channel));
  f.until(22000);
  assert.deepEqual(f.transmissions.at(-1), [22000, radio.STAGE_1.channel]);
  f.until(200000);
  assert.equal(f.transmissions.filter(([, channel]) => channel === second.channel).length, 1);
});

test('전투 무전 간격, 예외, 끊기는 원문과 잡음', async t => {
  await originalsOnly(t);
  const f = quiet(), { argos } = f;
  argos.combat('FIRST_ENGAGEMENT');
  f.until(0);
  argos.combat('BUILDING_COLLAPSE');
  argos.combat('MAIN_GUN_ELEVATE');
  f.until(6000);
  assert.equal(f.transmissions.length, 2);
  assert.deepEqual(f.effects.map(([, text, effect]) => [text, effect]), [[combat.MAIN_GUN_ELEVATE[0][1], 'noise']]);
  argos.combat('FIRST_ENGAGEMENT');
  f.until(19000);
  argos.combat('BUILDING_COLLAPSE');
  f.until(20000);
  assert.equal(f.transmissions.length, 2, '20초 안의 일반 무전은 지나간다');
  f.until(21000);
  argos.combat('BUILDING_COLLAPSE');
  f.until(23000);
  assert.equal(f.transmissions.filter(([, channel]) => channel === combat.FIRST_ENGAGEMENT[0][0]).length, 1);
  assert.deepEqual(f.transmissions.at(-1)?.[1], combat.BUILDING_COLLAPSE[0][0]);
});

test('신림동 두 갈래, 첫 을지로 복귀에서 모든 장 열기, 둘째 고리에서 3단계 무전', async t => {
  // 원문만 두어 단계 해설이 고리마다 다시 나오지 않게 한다.
  await originalsOnly(t);
  const f = fixture(), { argos } = f;
  assert.deepEqual(chapters(argos), [1]);
  f.place(sillim, 'enter');
  assert.equal(argos.state.early, false);
  f.place(sillim);
  f.place(sillim);
  f.until(6000);
  assert.ok(argos.state.early);
  assert.ok(!argos.state.visited.has(sillim));
  assert.deepEqual(f.reboots, []);
  f.place(euljiro, 'enter');
  assert.deepEqual(chapters(argos), [1]);
  f.place(euljiro);
  f.place(hongdae);
  f.place(park, 'enter');
  assert.deepEqual(chapters(argos), [1, 2, 3, 4, 5]);
  const passes = [...places.values()].filter(node => node.tier === 'PASS_THROUGH');
  for (const { id } of passes.slice(0, 4)) f.place(id, 'enter');
  assert.deepEqual(chapters(argos), [1, 2, 3, 4, 5, 6]);
  for (const { id } of passes.slice(4)) f.place(id, 'enter');
  assert.deepEqual(chapters(argos), [1, 2, 3, 4, 5, 6, 7]);
  argos.approachSillim(1500);
  argos.district('도봉구');
  argos.district('도봉구');
  f.place(sillim);
  f.place(sillim);
  f.place(euljiro, 'enter');
  assert.deepEqual(chapters(argos), [1, 2, 3, 4, 5, 6, 7, 8]);
  f.until(85000);
  assert.deepEqual(f.reboots, [1]);
  f.place(euljiro, 'scanned');
  assert.deepEqual(chapters(argos), [1, 2, 3, 4, 5, 6, 7, 8]);
  f.place(euljiro, 'enter');
  f.place(euljiro, 'enter');
  assert.deepEqual(chapters(argos), [1, 2, 3, 4, 5, 6, 7, 8]);
  f.until(93000);
  assert.deepEqual(chapters(argos), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  argos.loop(1);
  f.place(sillim);
  f.until(110000);
  assert.deepEqual(f.reboots, [1, 2]);
  argos.loop(2);
  argos.loop(1);
  f.until(300000);
  assert.equal(argos.state.loops, 2);
  assert.deepEqual(chapters(argos), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  const heard = [radio.STAGE_1, radio.STAGE_2, radio.STAGE_3].map(stage => f.transmissions.filter(([, channel]) => channel === stage.channel).length);
  assert.deepEqual(heard, [1, 1, 1]);
  // 밀린 말풍선을 모두 읽는다.
  f.until(1200000);
  assert.equal(f.told.filter(line => line === copy.early[0]).length, 1);
  assert.deepEqual(f.told.filter(line => line.startsWith('> 기록 해제: 제로데이 // ')),
    ['02', '03', '04', '05', '06', '07', '08', '09', '10', '에필로그'].map(number => '> 기록 해제: 제로데이 // ' + number));
  assert.equal(f.told.filter(line => line === radio.STAGE_2.log).length, 1);
  assert.equal(f.told.filter(line => line.includes('균질화 지수 99.1%')).length, 1);
  assert.equal(f.told.filter(line => line.includes('조기 접근 보류')).length, 1);
  assert.ok(!f.told.includes('[하위 에이전트 // 정찰 중계]'));
});

test('신림동 반경 경계에서 짧은 길의 결손 세 장을 회수한 뒤 8장을 연다', () => {
  const unlocked = [], f = fixture(), { argos } = f;
  f.view.unlock = number => unlocked.push(number);
  f.place(euljiro);
  argos.approachSillim(1499);
  f.until(6000);
  assert.deepEqual(chapters(argos), [1, 2]);
  assert.ok(!f.told.includes('[하위 에이전트 // 정찰 중계]'));
  f.place(hongdae);
  argos.approachSillim(1501);
  f.until(12000);
  assert.deepEqual(chapters(argos), [1, 2, 3, 4]);
  argos.approachSillim(1500);
  argos.approachSillim(1499);
  argos.approachSillim(1501);
  argos.approachSillim(1499);
  f.place(sillim);
  assert.deepEqual(chapters(argos), [1, 2, 3, 4]);
  f.until(30000);
  assert.deepEqual(unlocked, [2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual([...readArgos(f.storage).chapters], [1, 2, 3, 4, 5, 6, 7, 8]);
  f.until(600000);
  const start = f.told.indexOf('[하위 에이전트 // 정찰 중계]');
  const names = [park, 'hoegi_kyunghee_univ', 'anam_korea_univ'].map(id => places.get(id).name);
  assert.deepEqual(f.told.slice(start, start + 10), [
    '[하위 에이전트 // 정찰 중계]',
    '> 기록 결손: 제로데이 열람 결손 3건 — 본체 경로 밖 미수집 지점',
    '> 조치: 감청 드론 3기 분산 투입 (본체 기동 유지)',
    ...names.flatMap((name, i) => [
      `> 정찰-0${i + 1}: ${name} 상공 감청 완료 -> 원고 조각 회수`,
      `> 기록 회수: 제로데이 // 0${i + 5}`,
    ]),
    '> 판정: 열람 결손 0 — 최종 좌표 진입 허가',
  ]);
  assert.equal(f.told.filter(line => line === '[하위 에이전트 // 정찰 중계]').length, 1);
  assert.equal(f.told.filter(line => /^> 기록 해제: 제로데이 \/\/ 0[567]$/.test(line)).length, 0);
  assert.ok(start < f.told.indexOf(copy.places[sillim][0]));
  assert.deepEqual([...argos.state.visited].sort(), [euljiro, hongdae, sillim].sort());
});

test('부분 회수는 이미 간 통과 장소와 열린 장을 건너뛴다', () => {
  const f = fixture(), { argos } = f;
  f.place(euljiro);
  f.place(hongdae);
  f.place(park, 'enter');
  f.place('hoegi_kyunghee_univ', 'enter');
  argos.approachSillim(1300);
  f.until(30000);
  assert.deepEqual(chapters(argos), [1, 2, 3, 4, 5, 6, 7]);
  f.until(600000);
  assert.deepEqual(f.told.filter(line => line.startsWith('> 기록 회수:')), [
    '> 기록 회수: 제로데이 // 06', '> 기록 회수: 제로데이 // 07',
  ]);
  assert.ok(!f.told.some(line => line.startsWith('> 정찰-') && line.includes(places.get('hoegi_kyunghee_univ').name)));
});

test('회수 중 전투를 다시 열어도 5~7장을 8장보다 먼저 연다', () => {
  const before = fixture();
  before.place(euljiro);
  before.place(hongdae);
  before.argos.approachSillim(1100);
  before.place(sillim);
  const after = fixture({ storage: before.storage }), unlocked = [];
  after.view.unlock = number => unlocked.push(number);
  after.argos.start([]);
  assert.deepEqual(chapters(after.argos), [1, 2, 3, 4]);
  after.argos.approachSillim(1100);
  after.until(8000);
  assert.deepEqual(unlocked, [5, 6, 7, 8]);
  assert.equal(readArgos(after.storage).reconPending, false);
});

test('재기동 뒤 전투를 다시 열어도 을지로 진입에서 열람을 이어 간다', () => {
  const original = fixture();
  original.place(euljiro);
  original.place(hongdae);
  original.place(sillim);
  original.until(20000);
  assert.deepEqual(original.reboots, [1]);
  const f = fixture({ storage: original.storage });
  f.argos.start([]);
  f.argos.loop(1);
  assert.deepEqual(chapters(f.argos), [1, 2, 3, 4, 8]);
  f.place(euljiro, 'enter');
  assert.deepEqual(chapters(f.argos), [1, 2, 3, 4, 8]);
  f.until(8000);
  assert.deepEqual(chapters(f.argos), [1, 2, 3, 4, 8, 9, 10, 11]);
  assert.equal(readArgos(original.storage).awaitingEuljiro, false);
});

test('이전 기록에서 이미 열린 장과 읽던 위치를 보존한다', () => {
  const f = fixture(), key = 'lq:argos';
  f.storage.setItem(key, JSON.stringify({
    version: 1, loops: 1, scanned: [euljiro, hongdae, sillim], chapters: [1, 2, 3, 4, 8, 9], reading: { chapter: 9, offset: 16 },
  }));
  const resumed = fixture({ storage: f.storage });
  resumed.argos.start([]);
  assert.deepEqual(chapters(resumed.argos), [1, 2, 3, 4, 8, 9]);
  resumed.place(euljiro, 'enter');
  resumed.until(8000);
  assert.deepEqual(chapters(resumed.argos), [1, 2, 3, 4, 8, 9, 10, 11]);
  assert.deepEqual(resumed.argos.state.reading, { chapter: 9, offset: 16 });
});

test('을지로 첫 스캔과 두 복귀의 원문, 장 해제와 경로의 출력 순서를 재생한다', () => {
  let roll = 0;
  const f = fixture({ random: () => (++roll % 10) / 10 }), { argos } = f;
  const stops = ['을지로3가', '삼청동', '신림동'];
  const route = '> 경로 선택: 을지로3가 → 삼청동 → 신림동 (21.4km)';
  argos.routeSelected({ stops, km: 21.43 });
  f.place(euljiro, 'enter');
  f.place(euljiro, 'scanned');
  f.place(euljiro, 'leave');
  f.until(6500);
  assert.deepEqual(f.lines, [route]);
  f.place(hongdae);
  f.place(sillim);
  f.until(23000);
  assert.deepEqual(f.reboots, [1]);
  argos.routeSelected({ stops, km: 21.43 });
  f.place(euljiro, 'enter');
  assert.ok(!argos.state.chapters.has(9));
  argos.loop(1);
  f.place(euljiro, 'enter');
  f.until(34000);
  assert.deepEqual(f.lines, [route, route]);
  assert.deepEqual(chapters(argos).slice(-3), [9, 10, 11]);
  f.place(euljiro, 'leave');
  f.place(sillim);
  f.until(43000);
  assert.deepEqual(f.reboots, [1, 2]);
  f.place(euljiro, 'enter');
  argos.routeSelected({ stops, km: 21.43 });
  const typingStart = f.typed.length;
  f.until(1200000);
  assert.deepEqual(f.lines, [route, route, route]);
  const firstScan = rows(copy.places[euljiro]), thirdLines = visits[1];
  const unlocked = ['09', '10', '에필로그'].map(number => '> 기록 해제: 제로데이 // ' + number), back = [...rows(visits[0]), ...unlocked];
  // 채팅의 제목과 글은 무작위 기록에도 같은 것이 있어 `>` 로 시작하는 줄만 견준다.
  const logged = lines => lines.filter(line => line.startsWith('>'));
  for (const whole of [firstScan, back, thirdLines]) assert.deepEqual(logged(f.told).filter(line => whole.includes(line)), logged(whole));
  assert.ok(f.bubbles.includes(oneBubble(thirdLines)));
  const typed = f.typed.slice(typingStart);
  assert.ok(typed.some((chars, i) => chars > 3 && typed[i + 1] === chars - 1 && typed[i + 2] === chars));
  assert.ok(!f.told.some(line => line.startsWith('[3회차')));
});

test('을지로 스캔 시간이 지난 뒤와 자동 경로 줄의 마지막 글자를 쓴 뒤 각각 신호를 보낸다', () => {
  const seen = [];
  let time = 0;
  const f = fixture({
    euljiroReady: () => {
      assert.ok(time >= places.get(euljiro).scanDurationMs);
      seen.push('을지로');
      f.argos.routeSelected({ stops: ['을지로3가', '신림동'], km: 11, token: 7 });
    },
    routePrinted: token => {
      assert.equal(f.lines.at(-1), '> 경로 선택: 을지로3가 → 신림동 (11.0km)');
      seen.push(token);
    },
  });
  f.argos.loop(1);
  f.argos.place({ id: euljiro, phase: 'enter' });
  assert.deepEqual(seen, []);
  for (; time < 9000; time += 35) f.argos.step(time);
  assert.deepEqual(seen, ['을지로', 7]);
});

test('4회차부터 회차 번호를 적은 한 장을 띄우고 마지막 밑줄은 커서가 된다', async t => {
  await originalsOnly(t);
  const storage = { getItem: () => JSON.stringify({ version: 1, heard: ['NEWS_INTRO_WASHINGTON', 'STAGE_3'] }) };
  const f = fixture({ storage });
  f.argos.loop(3);
  f.place(euljiro, 'enter');
  f.until(5800);
  const [page] = f.pages;
  assert.equal(page.index, 0);
  assert.equal(page.line.cursor, true);
  assert.equal(page.line.text, oneBubble(visits[2].map(line => line.replace('{ROUND}', '04'))));
  assert.deepEqual(f.lines, []);
  f.argos.routeSelected({ stops: ['을지로3가', '신림동'], km: 10 });
  f.until(12000);
  assert.deepEqual(f.lines, ['> 경로 선택: 을지로3가 → 신림동 (10.0km)']);
  f.place(euljiro, 'leave');
  f.argos.loop(4);
  f.place(euljiro, 'enter');
  f.until(40000);
  assert.ok(f.pages.some(({ title }) => title === '재진입 #05'));
});

test('한강과 다리별 기록은 전투 중 한 번씩 표시한다', () => {
  const f = fixture();
  for (let i = 0; i < 2; i++) {
    f.argos.water({ kind: 'river' });
    f.argos.water({ kind: 'bridge', name: '성산대교' });
    f.argos.water({ kind: 'bridge', name: '양화대교' });
  }
  f.until(400000);
  assert.equal(f.told.filter(line => line === copy.water.river[0]).length, 1);
  for (const name of ['성산대교', '양화대교']) {
    assert.equal(f.told.filter(line => line === copy.water.bridge[0].replace('{BRIDGE}', name)).length, 1);
  }
  assert.equal(f.transmissions.filter(([, channel]) => channel === radio.bridge.channel).length, 2);
});

test('저장한 방문·스캔·고리·열람 위치와 무전을 복구하고 모르는 값을 거른다', () => {
  const f = fixture();
  f.place(euljiro);
  f.argos.loop(2);
  f.argos.district('노원구');
  f.argos.read(2, 77);
  f.until(100000);
  const encoded = JSON.parse(f.storage.getItem('lq:argos'));
  encoded.chapters.push(528);
  encoded.visited.push('unknown');
  encoded.heard.push('unknown');
  f.storage.setItem('lq:argos', JSON.stringify(encoded));
  const read = readArgos(f.storage);
  assert.deepEqual(read.reading, { chapter: 2, offset: 77 });
  assert.deepEqual([...read.visited], [euljiro]);
  assert.deepEqual([...read.scanned], [euljiro]);
  assert.deepEqual([...read.empty], ['노원구']);
  assert.equal(read.loops, 2);
  assert.ok(read.heard.has('NEWS_CBC_NORTH_AMERICA'));
  assert.ok(!read.heard.has('unknown'));
  assert.ok(!read.chapters.has(528));
  assert.deepEqual(chapters(f.argos), [1, 2]);
  assert.deepEqual([...readArgos(f.storage, true).chapters], [1]);
  f.storage.setItem('lq:argos', '{');
  assert.equal(readArgos(f.storage).loops, 0);
});

test('법정동에 속한 구와 시작 좌표를 현재 지도 틀에서 찾는다', () => {
  const frame = tileFrame(index, 'jongno'), district = argosDistrict(frame);
  assert.equal(district(...frame.point(127.04710, 37.65319)), '도봉구');
  assert.equal(district(...frame.point(126.991, 37.5663)), undefined);
  assert.deepEqual(startCoordinates(frame, ...frame.point(126.991, 37.5663)), ['37.56630', '126.99100']);
});

test('장소 기록은 채팅과 AI가 한 일까지 왼쪽 로그 대신 말풍선에 차례대로 끝까지 읽을 시간만큼 뜬다', () => {
  const f = quiet(), book = journal(f.storage), opened = [], at = [];
  let closed = 0, now = 0;
  f.view.record = book.append;
  f.view.talkClose = () => closed++;
  f.view.talkOpen = (...page) => { opened.push(page); at.push(now); };
  f.place(euljiro);
  const { log, talks: [talk] } = lay(copy.places[euljiro]), pages = layPages(copy.places[euljiro], copy.who);
  for (; now <= 80000; now += 20) f.argos.step(now);
  assert.ok(f.lines.every(line => !log.includes(line)));
  const [[, notice, first], ...rest] = opened;
  assert.equal(notice.text, '사용자 과거 대화내역 재수신');
  assert.equal(first, -1);
  assert.deepEqual(rest.slice(0, pages.length), pages.map(({ title, line }, i) => [title, line, i, pages.length]));
  // 스캔으로 열린 장은 장소 기록 뒤의 한 장이다.
  assert.deepEqual(rest.slice(pages.length).map(([, line]) => line.text), ['기록 해제: 제로데이 // 02']);
  assert.deepEqual(pages.filter(page => page.title === talk.title).map(({ line: { own: _, ...line } }) => line), talk.lines);
  // 한 장도 빠뜨리지 않고 원문 차례를 지킨다.
  const flat = copy.places[euljiro].slice(1).flatMap(line => typeof line === 'string' ? [line.replace(/^>/, '').trim()] : line.lines.map(([, text]) => text));
  assert.deepEqual(pages.flatMap(({ line }) => line.text.split('\n')), flat);
  assert.equal(closed, 2);
  for (let i = 1; i < pages.length; i++) {
    const { hold } = talkTime(pages[i - 1].line.text), { typing } = talkScore(pages[i - 1].line, 1, () => 0);
    assert.ok(hold >= 1500 && at[i + 1] - at[i] >= typing + hold, String(i));
  }
  // 말풍선에 뜬 글은 채팅과 AI가 한 일이 한 묶음으로 사용자·시스템 갈래에 그대로 있다.
  assert.deepEqual(book.latest('talk'), ['> 기록 해제: 제로데이 // 02', rows(copy.places[euljiro]).join('\n')]);
  assert.ok(book.latest('log').every(text => !text.startsWith('>') && !text.startsWith('[')));
});

test('말풍선 앞에 전파가 한 칸씩 찼다가 줄고, 재수신을 알린 뒤 첫 장을 연다', () => {
  const f = fixture(), seen = [];
  f.view.talkSignal = level => seen.push(level);
  f.view.talkOpen = (title, line, index) => seen.push(index < 0 ? line.text : title);
  f.place(hongdae);
  f.until(5000);
  assert.deepEqual(seen.slice(0, signal.levels.length + 3), [...signal.levels, -1, '사용자 과거 대화내역 재수신', layPages(copy.places[hongdae], copy.who)[0].title]);
});

test('네 언어의 장소·이동 기록은 빈 장 없이 원문을 모두 말풍선에 담는다', async () => {
  for (const tongue of ['ko', 'en', 'ja', 'de']) {
    const { argos } = await import(`./shared/copy/${tongue}.js`);
    assert.ok(argos.signal.length > 5);
    for (const lines of [...Object.values(argos.places), ...Object.values(argos.memories), argos.water.river, argos.water.bridge, argos.empty, argos.early, argos.visits[0]]) {
      const pages = layPages(lines, argos.who), bare = said => said.replace(/\s+/g, ''), text = bare(pages.map(page => page.line.text).join(''));
      assert.ok(pages.every(page => page.title && page.line.text && page.line.text.split('\n').length <= 3), tongue);
      for (const line of lines) if (typeof line === 'string' && !line.startsWith('[')) assert.ok(text.includes(bare(line.replace(/^>/, ''))));
    }
  }
});

test('기록 화면이나 큰 지도를 연 동안 말풍선은 읽던 장에서 기다린다', () => {
  const f = quiet(), opened = [], total = layPages(copy.places[hongdae], copy.who).length;
  f.view.talkOpen = (...page) => opened.push(page[2]);
  f.place(hongdae);
  let now = 0;
  while (!opened.length) f.argos.step(now += 20);
  for (const until = now + 30000; now < until;) f.argos.step(now += 20, true);
  assert.equal(opened.length, 1);
  for (const until = now + 70000; now < until;) f.argos.step(now += 20);
  assert.equal(opened.length, total + 2);
});

test('예전에 저장한 기록은 열 때 새 갈래로 나눈다: 말풍선에 뜨던 글은 사용자·시스템, 적과 피격은 전투 무전', () => {
  const { storage } = fixture();
  const memory = '[무작위 기록 // 심야]\n> 침투: 가\n> 판정: 나', pass = '[통과: 신촌]\n> 무정차 통과', opened = '> 기록 해제: 제로데이 // 02';
  const left = ['> 출발점 설정: 을지로3가\n> 경로 선택: 을지로3가 → 신림동 (21.4km)', '> ROUTE_DEVIATION: 12.0m -> RECALCULATING', '> 広告看板 8×4m -> [全焼]', '> BRÜCKENQUERUNG: Seongsan-Brücke'];
  const fought = ['> 적 유닛 [한국 / K21 장갑차] -> 격파', '> HULL_IMPACT: direct hits: 120mm ×2', '> 敵ユニット [韓国 / K21] -> 撃破'];
  storage.setItem('lq:argos-journal', JSON.stringify({ version: 1, radio: ['GNN · 테크 긴급 해설\n가', 'KOR · 수도군단\n나', 7], log: [memory, ...left, pass, ...fought, opened], talk: ['대화 조각\n사용자: 다'] }));
  const book = journal(storage);
  const check = now => {
    assert.deepEqual(now.latest('news'), ['GNN · 테크 긴급 해설\n가']);
    assert.deepEqual(now.latest('radio'), ['KOR · 수도군단\n나', ...fought].reverse());
    assert.deepEqual(now.latest('log'), left.toReversed());
    assert.deepEqual(now.latest('talk'), [memory, pass, opened, '대화 조각\n사용자: 다'].reverse());
  };
  check(book);
  // 새로 저장한 것은 다시 나누지 않는다.
  book.append('log', '> 조작 입력 대기… 3');
  book.flush();
  const again = journal(storage);
  assert.equal(again.latest('log')[0], '> 조작 입력 대기… 3');
  assert.equal(again.latest('talk').length, 4);
});

test('차례를 기다리다 걷힌 말풍선은 기록에 없고, 읽던 말풍선은 뜬 장까지만 있다', () => {
  const f = quiet(), book = journal(f.storage), shown = [], open = f.view.talkOpen;
  f.view.record = book.append;
  f.view.talkOpen = (title, line, index, total) => { open(title, line, index); if (index >= 0) shown.push(line.text); };
  f.place(euljiro);
  f.place(hongdae);
  f.until(12000);
  f.argos.hush();
  f.until(60000);
  const all = rows(copy.places[euljiro]), [kept, ...rest] = book.latest('talk');
  assert.deepEqual(rest, []);
  assert.ok(shown.length > 1 && kept.split('\n').length < all.length);
  assert.equal(kept, all.slice(0, kept.split('\n').length).join('\n'));
  const last = shown.at(-1).split('\n').at(-1);
  assert.ok(kept.split('\n').at(-1).includes(last));
});

test('적 유닛과 차체 피격은 전투 무전에, 경로와 장애물은 작전 로그에 남는다', () => {
  const f = quiet(), book = journal(f.storage);
  f.view.record = book.append;
  f.argos.hostileUnit('KOR', 'K21');
  f.argos.fieldLog('> 차체 피격: 가', true, 'radio');
  f.argos.fieldLog('> 경로 장애물: 나', true);
  f.until(20000);
  assert.deepEqual(book.latest('radio').sort(), ['> 적 유닛 [한국 / K21 장갑차] -> 격파', '> 차체 피격: 가']);
  assert.deepEqual(book.latest('log'), ['> 경로 장애물: 나']);
  assert.deepEqual(book.latest('talk'), []);
});

test('말풍선은 전차 위에 앉고 화면 끝, 왼쪽 로그, 무전, 작은 지도를 피하며 꼬리는 전차를 가리킨다', () => {
  const none = { left: 0, right: 0, top: 0, bottom: 0 };
  const blocks = { ticker: { left: 476, right: 830, top: 24, bottom: 90 }, log: { left: 24, right: 464, top: 24, bottom: 402 }, feeds: { left: 998, right: 1166, top: 72, bottom: 420 } };
  assert.deepEqual(seatBubble({}, 595, 330, 340, 90, 1190, 710, blocks), { left: 474, top: 240, tail: 121 });
  assert.equal(seatBubble({}, 595, 120, 340, 90, 1190, 710, blocks).top, 100);
  assert.deepEqual(seatBubble({}, 180, 400, 290, 90, 360, 780, { ticker: none, log: none, feeds: none }), { left: 35, top: 310, tail: 145 });
  const tight = { ticker: none, log: { left: 12, right: 123, top: 10, bottom: 95 }, feeds: { left: 264, right: 348, top: 58, bottom: 240 } };
  assert.equal(seatBubble({}, 180, 200, 290, 90, 360, 780, tight).top, 250);
  assert.equal(seatBubble({}, -400, 900, 290, 90, 360, 780, tight).left, 12);
  // 아이폰 가로에서 말풍선이 표적 단추를 덮었다(2026-12-24).
  const fire = { left: 575, right: 820, top: 222, bottom: 385 }, corner = { left: 64, right: 328, top: 10, bottom: 66 };
  assert.deepEqual(seatBubble({}, 430, 320, 375, 90, 852, 393, { ticker: none, log: corner, feeds: none, fire }), { left: 190, top: 230, tail: 240 });
  assert.equal(seatBubble({}, 430, 320, 375, 90, 852, 393, { ticker: none, log: corner, feeds: none, fire: { ...fire, left: 380 } }).top, 122);
});

test('말풍선이 떠 있는 동안 티커가 길어지거나 닫혀도 자리가 되돌아가지 않는다', () => {
  // 갤럭시 가로 755x297 에서 잰 값이다. 티커 한 줄은 15px, 채널 이름은 15px 이다.
  const none = { left: 0, right: 0, top: 0, bottom: 0 }, live = { left: 258, right: 551, top: 10, bottom: 0 }, held = { ...none };
  const around = { ticker: held, log: { left: 12, top: 10, right: 246, bottom: 66 }, feeds: { left: 679, top: 58, right: 743, bottom: 194 }, breach: { left: 76, top: 118, right: 258, bottom: 178 } };
  const seat = (bottom, fresh = false) => { live.bottom = bottom; holdTicker(held, bottom ? live : none, 45, fresh); return seatBubble({}, 400, 117, 280, 101, 755, 297, around).top; };
  const start = seat(40, true);
  for (const bottom of [55, 0, 40, 55, 0]) assert.equal(seat(bottom), start, `티커 아래 끝 ${bottom}`);
  assert.equal(seat(85), start + 30, '세 줄이 넘는 티커에는 한 번 비킨다');
  assert.equal(seat(0), start + 30);
  assert.equal(seat(0, true), start, '다음 말풍선은 두 줄 자리에서 시작한다');
  assert.equal(holdTicker({ ...none }, none, 45, true).bottom, 0, '티커가 한 번도 뜨지 않았다');
});

test('휴대폰의 말풍선은 전차 왼쪽에 서서 전차를 덮지 않고, 티커가 길어지거나 닫혀도 움직이지 않으며, 꼬리는 포탑을 가리킨다', () => {
  // 갤럭시 가로 755x297 에서 잰 값이다. 전차가 도는 동안 꼭대기의 점은 352~404px, 왼쪽 끝은 255~312px 이다.
  const none = { left: 0, right: 0, top: 0, bottom: 0 }, ticker = { left: 258, right: 617, top: 10, bottom: 55 };
  const blocks = { ticker, feeds: { left: 679, top: 12, right: 743, bottom: 148 }, log: { left: 12, top: 10, right: 246, bottom: 66 }, fire: { left: 559, top: 149, right: 743, bottom: 279 }, panel: none,
    breach: { left: 12, top: 122, right: 72, bottom: 182 }, gauge: { left: 12, top: 168, right: 92, bottom: 182 }, stick: { left: 12, top: 189, right: 102, bottom: 279 } };
  const width = asideWidth(755, 297, blocks);
  assert.ok(width >= 150 && width <= 160, String(width));
  for (const [x, edge] of [[352, 255], [404, 312]]) {
    const seat = {};
    assert.ok(seatAside(seat, x, 57, 10.8, width, 150, 755, 297, blocks));
    assert.ok(seat.left + width <= edge + 1, `전차 왼쪽 끝 ${edge} 말풍선 오른쪽 끝 ${seat.left + width}`);
    assert.ok(seat.left > blocks.gauge.right && seat.top > blocks.log.bottom && seat.top + 150 <= 297 - 4, JSON.stringify(seat));
    assert.equal(seat.side, 'left');
    assert.equal(seat.top + seat.tail, Math.round(57 + 7.5 * 10.8), '꼬리의 높이');
    for (const bottom of [0, 40, 114, 174]) {
      const now = {};
      seatAside(now, x, 57, 10.8, width, 150, 755, 297, { ...blocks, ticker: { ...ticker, bottom } });
      assert.deepEqual(now, seat, `티커 아래 끝 ${bottom}`);
    }
  }
  // 손을 대면 로그 밑에 음악과 시계 단추가 뜬다. 말풍선은 그 아래로 내려가고 화면을 벗어나지 않는다.
  const tools = { left: 80, right: 182, top: 70, bottom: 118 }, low = {};
  assert.ok(seatAside(low, 380, 57, 10.8, width, 150, 755, 297, { ...blocks, tools }));
  assert.ok(low.top >= tools.bottom + 4 && low.top + 150 <= 297 - 4, JSON.stringify(low));
  // 넓은 휴대폰에서는 두 단추가 오른쪽에 있어 자리가 그대로다.
  const wideKeys = {}, plain = {};
  seatAside(plain, 380, 57, 10.8, width, 150, 755, 297, blocks);
  seatAside(wideKeys, 380, 57, 10.8, width, 150, 755, 297, { ...blocks, tools: { ...tools, left: 560, right: 662 } });
  assert.deepEqual(wideKeys, plain);
  // 타격 단추를 펴거나 낮은 화면에서 플레이어를 펴면 옆자리가 없어 전차 위로 돌아간다.
  assert.equal(asideWidth(755, 297, { ...blocks, breach: { ...blocks.breach, right: 258 } }), 0);
  assert.equal(seatAside({}, 380, 57, 10.8, width, 150, 755, 297, { ...blocks, breach: { ...blocks.breach, right: 258 } }), false);
  assert.equal(asideWidth(755, 297, { ...blocks, panel: { left: 183, right: 487, top: 183, bottom: 289 } }), 0);
});

test('2단계 해설은 지나가며 기록한 곳을 더해 셋째 장소에서 나온다', () => {
  const f = fixture(), { argos } = f;
  const heard = () => f.transmissions.filter(([, channel]) => channel === radio.STAGE_2.channel).length;
  f.place(euljiro);
  f.place('sinchon_yonsei_univ');
  f.until(120000);
  assert.equal(heard(), 0);
  f.place(hongdae);
  f.until(240000);
  assert.equal(heard(), 1);
  assert.equal(argos.state.scanned.size, 3);
});

test('무전에 답하는 장은 읽던 장을 멈추고 끼어들고, 멈춘 장부터 다시 띄워 모두 나온다', () => {
  const f = fixture();
  f.place(euljiro);
  f.until(200000);
  const place = layPages(copy.places[euljiro], copy.who).map(page => page.line.text);
  const [first] = f.answered(), at = f.bubbles.indexOf(first.slice(2));
  assert.ok(at > 0 && at < f.bubbles.length - 1);
  assert.equal(f.bubbles[at + 1], f.bubbles[at - 1]);
  assert.deepEqual(f.bubbles.filter(text => place.includes(text)).filter((text, i, all) => text !== all[i - 1]), place);
  // 끼어든 뒤에 전파 아이콘과 재수신 말을 다시 띄우지 않는다.
  assert.equal(f.pages.filter(page => page.index < 0).length, 1);
  assert.equal(f.argos.state.repliesDue, 0);
});

test('시작에 몰리는 기록은 주행 줄만 왼쪽에 남고 나머지는 빠짐없이 말풍선에 나온다', () => {
  const f = fixture(), { argos } = f, start = argosCopy().lines.start;
  const route = ['> 출발점 설정: 을지로3가', '> 경로 선택: 을지로3가 → 신림동 (11.0km)'];
  argos.deploy(route, true);
  argos.start(start);
  f.place(euljiro, 'enter');
  argos.hostileUnit('KOR', 'K21');
  argos.fieldLog('> 교량 통과: 성산대교', true);
  f.until(400000);
  assert.deepEqual(f.lines.slice(0, 2), route);
  assert.deepEqual(f.lines.slice(2).sort(), ['> 교량 통과: 성산대교', '> 적 유닛 [한국 / K21 장갑차] -> 격파']);
  const shown = f.bubbles.join('\n');
  for (const lines of [start, toronto.interrupt, copy.places[euljiro]]) {
    for (const line of lines) if (typeof line === 'string' && !line.startsWith('[') && line !== '>') assert.ok(shown.includes(line.replace(/^>/, '').trim()), line);
  }
  assert.ok(f.bubbles.includes(oneBubble(start)) && f.bubbles.includes(oneBubble(toronto.interrupt)));
  assert.ok(f.answered().length >= 2);
});

test('읽는 줄은 통째로 빠르게 뜨고 혼잣말은 멈춘 뒤 한 글자씩 고르지 않게 찍는다', () => {
  const line = { text: '스캔 결과: 기록 0건.\n환경 감사: 전부 같은 냄새.\n조치: 수색 가치 없음. 정차 생략 — 기동 계속.', own: [false, false, true] };
  let seed = 7;
  const { track, typing } = talkScore(line, 1, () => (seed = seed * 16807 % 2147483647) / 2147483647);
  const [first, second] = line.text.split('\n'), start = first.length + second.length + 2;
  assert.deepEqual(track.slice(0, 3), [[0, first.length, 0, false], [mind.scan, start - 1, 1, false], [mind.scan * 2, start, 2, true]]);
  const typed = track.slice(3, -1), gaps = typed.slice(1).map((step, i) => step[0] - typed[i][0]);
  assert.ok(typed[0][0] >= mind.scan * 2 + mind.pause && new Set(gaps).size > 3);
  assert.deepEqual(typed.map(step => step[1]), Array.from({ length: line.text.length - start }, (_, i) => start + i + 1));
  assert.deepEqual(track.at(-1), [typing, line.text.length, 2, false]);
  // 읽는 줄에서 아낀 시간이 있어 한 장을 고르게 찍던 시간보다 길지 않다.
  assert.ok(typing <= talkTime(line.text).typing);
});

test('움직임 줄이기에서는 찍지 않고 한 장을 바로 보인다', () => {
  const calls = [], talk = talkTrack({ still: () => true, talkText: (...at) => calls.push(at) }, () => '');
  talk.push(layPages(copy.empty, copy.who));
  talk.step(0);
  talk.step(1000);
  const [page] = layPages(copy.empty, copy.who);
  assert.deepEqual(calls, [[page.line.text.length, page.line.text.split('\n').length - 1, false]]);
});

test('네 언어의 혼잣말 갈래는 같은 자리에 있고, 한 장의 줄과 진행 표시는 잡아 둔 자리를 넘지 않는다', async () => {
  const packs = {};
  for (const tongue of ['ko', 'en', 'ja', 'de']) packs[tongue] = (await import(`./shared/copy/${tongue}.js`)).argos;
  const marks = value => typeof value === 'string' ? isOwn(value) : Object.values(value).map(marks);
  const bundles = pack => [pack.places, pack.memories, pack.water, pack.empty, pack.early, pack.visits, pack.replies, pack.recon, pack.radio.NEWS_CBC_NORTH_AMERICA.interrupt, pack.radio.STAGE_2.log, pack.lines.start];
  const picked = JSON.stringify(marks(bundles(packs.ko)));
  assert.ok(picked.includes('true'));
  for (const [tongue, pack] of Object.entries(packs)) {
    assert.equal(JSON.stringify(marks(bundles(pack))), picked, tongue);
    assert.ok(pack.replies.every(isOwn) && isOwn(fill(pack.recon.action, { N: 2 })) && !isOwn(fill(pack.recon.gap, { N: 2 })), tongue);
    for (const lines of [...Object.values(pack.places), ...Object.values(pack.memories), ...Object.values(pack.water), ...pack.visits, pack.empty, pack.early, pack.lines.start, pack.radio.NEWS_CBC_NORTH_AMERICA.interrupt]) {
      for (const whole of [false, true]) {
        const pages = layPages(lines, pack.who, { whole: whole && !lines.some(line => typeof line !== 'string') });
        assert.ok(pages.length <= slots.pips, tongue);
        assert.ok(pages.every(({ title, line }) => title && line.own.length === line.text.split('\n').length && line.own.length <= slots.rows), tongue);
      }
    }
  }
});

test('머리말이 없는 장의 제목은 작전 로그이고, 깨진 재진입 기록은 첫 줄이 제목이다', () => {
  assert.equal(layPages(copy.lines.start, copy.who)[0].title, '작전 로그');
  const [page] = layPages(visits[1], copy.who, { whole: true });
  assert.equal(page.title, '구역: 을지■ // 재진입 #03');
  assert.equal(page.line.text.split('\n').length, visits[1].length - 1);
});

test('말풍선은 편 음악 플레이어·시계 위로, 위가 좁으면 왼쪽으로 비키고 화면 아래로 나가지 않는다', () => {
  const none = { left: 0, right: 0, top: 0, bottom: 0 };
  const panel = { left: 400, right: 700, top: 290, bottom: 400 };
  assert.equal(seatBubble({}, 550, 360, 300, 90, 912, 420, { ticker: none, log: none, feeds: none, panel }).top, 190);
  const ticker = { left: 300, right: 700, top: 10, bottom: 240 };
  const aside = seatBubble({}, 550, 360, 200, 90, 912, 420, { ticker, log: none, feeds: none, panel });
  assert.ok(aside.left + 200 <= panel.left);
  assert.equal(seatBubble({}, 450, 400, 600, 200, 912, 420, { ticker, log: none, feeds: none, panel: none }).top, 208);
});

test('한국어는 낱말 안을 이음 글자로 묶고, 찍는 중에 나뉜 낱말도 이으며, 글자는 바꾸지 않는다', async () => {
  const { bindRest, bindWords, joiner } = await import('./shared/copy/bind.js');
  const text = '단가 4,500원 (경과)', plain = each => each.replaceAll(joiner, '');
  assert.equal(bindWords(text), ['단가', '4,500원', '(경과)'].map(word => [...word].join(joiner)).join(' '));
  for (let at = 0; at <= text.length; at++) {
    const said = text.slice(0, at), whole = bindWords(said) + bindRest(said, text.slice(at));
    assert.equal(whole, bindWords(text));
    assert.equal(plain(whole), text);
  }
});

test('스캔 값이 붙은 거점만 잔해 400과 타격 게이지를 준다', async t => {
  const { events, mount } = await mountBroadcast(t), { field } = mount(false);
  let scans = 0;
  field.breach = { scan() { scans++; } };
  const send = detail => events.dispatchEvent(Object.assign(new Event('lq:argos-place'), { detail }));
  send({ id: euljiro, phase: 'enter' });
  send({ id: euljiro, phase: 'scanned' });
  assert.deepEqual([scans, field.stats.scrapEarned], [0, undefined]);
  send({ id: euljiro, phase: 'scanned', reward: true });
  assert.deepEqual([scans, field.stats.scrapEarned], [1, 400]);
  const passing = [...places.values()].find(place => place.tier === 'PASS_THROUGH');
  send({ id: passing.id, phase: 'scanned', reward: true });
  assert.deepEqual([scans, field.stats.scrapEarned], [2, 400]);
});

test('경기 광주 전투는 서울의 뉴스·단계 해설·기억을 내지 않고 서울 기록을 읽지도 쓰지도 않는다', async t => {
  const { storage, events, mount } = await mountBroadcast(t);
  /** 10분 동안 30km를 달리며 80기를 격파한다. */
  function play(city) {
    const { app, field } = mount(false, city);
    app.test.district('도봉구');
    for (let ms = 0, n = 0; ms <= 600000; ms += 100, n++) {
      field.stats.driven = Math.min(30000, n * 5);
      if (n % 75 === 0 && n < 6000) field.argos.kill({ kind: 'light', country: 'US', name: 'Stryker' });
      app.step(ms);
    }
    events.dispatchEvent(new Event('pagehide'));
    const own = cityStorage(storage, city), book = journal(own);
    const stages = ['STAGE_1', 'STAGE_2', 'STAGE_3'].map(id => radio[id]?.channel).filter(Boolean);
    return {
      kills: readArgos(own).kills, driven: readArgos(own).driven, recalled: readArgos(own).recalled.length, news: book.latest('news').length,
      stages: ['news', 'log', 'radio'].flatMap(kind => book.latest(kind)).filter(text => stages.some(channel => text.startsWith(channel + '\n'))).length,
      memories: book.latest('talk').filter(text => /\[무작위 기록/.test(text)).length, radio: book.latest('radio').length,
    };
  }
  const seoul = play('seoul');
  assert.ok(seoul.news && seoul.recalled && seoul.stages && seoul.memories, JSON.stringify(seoul));
  const before = [storage.getItem('lq:argos'), storage.getItem('lq:argos-journal')];
  const { radio: aired, ...gwangju } = play('gwangju');
  assert.deepEqual(gwangju, { kills: 80, driven: 30000, recalled: 0, news: 0, stages: 0, memories: 0 });
  assert.ok(aired, '전투 무전은 나온다');
  assert.deepEqual([storage.getItem('lq:argos'), storage.getItem('lq:argos-journal')], before);
  assert.ok(storage.getItem('lq:argos:gwangju') && storage.getItem('lq:argos-journal:gwangju'));
});
