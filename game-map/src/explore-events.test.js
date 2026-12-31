// 정본: [지도의 서울 행사](../../design/UI-CANON.md#지도의-서울-행사)
import assert from 'node:assert/strict';
import test from 'node:test';
import { clearSpot, placeBeside } from './explore/events/beside.js';
import { mountEvents } from './explore/events/index.js';
import { ahead, feeText, nearby, sourceLink, spanText } from './explore/events/list.js';
import { drawings, markOf, marksAround } from './explore/events/marks.js';
import { speak } from './shared/copy/index.js';
import './shared/copy/explore/register.js';
import { eventBook, koreanDay } from './shared/seoul-events.js';
import { settleSigns } from './world-real/signs.js';
import { districtIds, districtName } from '../../src/features/manage-sources/districts/words.mjs';
import { Element, openDocument } from '../../verification/explore-page/dom.mjs';

const point = (latitude, longitude) => [(longitude - 127) * 88000, (37.5 - latitude) * 111000];
const event = (id, at, start = '2026-12-01', end = '2026-12-31') => ({ id, at, start, end, title: { ko: id }, link: 'https://example.test/' });

test('Atlas lists every district item and restores long-range event pins in district view', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-26T03:00:00Z') });
  const document = openDocument('<html><body data-places-open><div id="picker"></div><div id="map" data-mode="3d"></div><div id="places"></div></body></html>');
  document.createElement = tag => Object.assign(new Element(tag), { scrollIntoView() {} });
  const location = new URL('tauri://localhost/game-map/explore.html?city=seoul&view=3d');
  const window = Object.assign(new EventTarget(), { location });
  window.top = window;
  Object.defineProperty(window, '__LQ_ENTRY_MODE__', { value: 'explore' });
  class MutationObserver { observe() {} }
  const nearDate = '2027-01-25', laterDate = '2027-02-02';
  const mapped = {
    received: '2026-12-26',
    events: [
      event('near', [37.501, 127], nearDate, nearDate),
      event('february', [37.502, 127], laterDate, laterDate),
      event('other-district', [37.503, 127], laterDate, laterDate),
      event('ended', [37.504, 127], '2026-12-25', '2026-12-25'),
    ],
    places: [{ id: 'museum', name: { ko: '박물관' }, at: [37.501, 127] }],
  };
  const directory = {
    origin: 'https://example.test',
    districts: { near: 'jongno', february: 'jongno', online: 'jongno', museum: 'jongno', 'other-district': 'gangnam', ended: 'gangnam' },
    events: [{ id: 'online', title: { ko: '온라인 행사' }, start: laterDate, end: laterDate, links: { ko: 'https://example.test/online' } }],
    places: [],
  };
  const fetched = [];
  const fetch = async url => {
    fetched.push(url);
    if (url === '/seoul-events/reader-directory.json') return Response.json(directory);
    if (url === '/seoul-events/map.json') return Response.json(mapped);
    return new Response(null, { status: 404 });
  };
  for (const [name, value] of Object.entries({ document, window, location, MutationObserver, fetch, requestAnimationFrame: queueMicrotask,
    addEventListener: window.addEventListener.bind(window), dispatchEvent: window.dispatchEvent.bind(window),
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => original ? Object.defineProperty(globalThis, name, original) : delete globalThis[name]);
  }
  const byId = id => document.getElementById(id);
  const signs = () => ({ set(pins) { this.pins = pins; } });
  let board = signs();
  const panned = [], stops = [];
  const events = mountEvents({
    after: byId('places'), picker: byId('picker'), host: byId('map'),
    book: () => eventBook({ fetcher: fetch, store: undefined }),
    map: {
      ready: () => true, renderer: () => ({}), looking: () => [0, 0], stops: () => stops, signs: () => board, touring: () => false,
      point(lat, lon) { assert.ok(Number.isFinite(lat) && Number.isFinite(lon)); return point(lat, lon); },
      show(pin, keepView) { panned.push([pin.title, keepView, pin.point]); },
      reveal() {}, view: () => ({ target: [0, 0, 0] }),
    },
  });
  await new Promise(setImmediate);
  assert.ok(fetched.includes('/seoul-events/reader-directory.json'));
  const districtPicker = document.querySelector('.pick-list.near-all');
  const combobox = districtPicker.querySelector('[role=combobox]');
  const listbox = districtPicker.querySelector('[role=listbox]');
  const options = () => listbox.querySelectorAll('[role=option]');
  const selectedOption = () => listbox.querySelector('[aria-selected=true]').textContent;
  const nearbyLabel = '서울 25개 구 행사와 가 볼 곳';
  assert.equal(districtPicker.value, '');
  assert.equal(combobox.getAttribute('aria-controls'), listbox.id);
  assert.equal(combobox.getAttribute('aria-label'), nearbyLabel);
  assert.equal(listbox.getAttribute('aria-label'), nearbyLabel);
  assert.equal(listbox.hidden, true);
  combobox.click();
  assert.equal(listbox.hidden, false);
  assert.equal(combobox.getAttribute('aria-expanded'), 'true');
  assert.equal(options().length, 26);
  assert.equal(new Set(districtPicker.items.map(([id]) => id).filter(Boolean)).size, 25);
  assert.deepEqual(options().map(option => option.textContent), [nearbyLabel, ...districtIds.map(id => districtName(id, 'ko'))]);
  assert.equal(selectedOption(), nearbyLabel);
  options()[0].click();
  assert.equal(listbox.hidden, true);
  assert.equal(document.querySelector('a.near-all'), null);
  const rows = () => document.querySelectorAll('.stop');
  const label = row => row.querySelector('span:not(.node)').childNodes[0].textContent;
  const labels = () => rows().map(label);
  const pins = () => board.pins.map(pin => pin.name);
  function pickDistrict(district) {
    combobox.click();
    options().find(option => option.textContent === (district ? districtName(district, 'ko') : nearbyLabel)).click();
    assert.equal(districtPicker.value, district);
    assert.equal(combobox.getAttribute('aria-expanded'), 'false');
  }
  assert.deepEqual(labels(), ['near', '박물관']);
  assert.deepEqual(pins(), ['near', '박물관']);
  pickDistrict('jongno');
  assert.deepEqual(labels(), ['near', 'february', '온라인 행사', '박물관']);
  assert.equal(rows().length, Object.values(directory.districts).filter(id => id === 'jongno').length);
  assert.deepEqual(pins(), ['near', 'february', '박물관']);
  try {
    await speak('en');
    const englishLabel = 'Events and places in all 25 districts';
    assert.equal(districtPicker.value, 'jongno');
    assert.equal(combobox.getAttribute('aria-label'), englishLabel);
    assert.equal(listbox.getAttribute('aria-label'), englishLabel);
    assert.equal(combobox.querySelector('span').textContent, 'Jongno-gu');
    assert.equal(selectedOption(), 'Jongno-gu');
    assert.deepEqual(options().map(option => option.textContent), [englishLabel, ...districtIds.map(id => districtName(id, 'en'))]);
  } finally {
    await speak('ko');
  }

  rows().find(row => label(row) === '온라인 행사').click();
  assert.deepEqual(panned, []);
  assert.ok(document.querySelector('.near-link'));
  assert.deepEqual(events.pin(), { kind: 'event', id: 'online', district: 'jongno' });
  assert.ok(board.pins.every(pin => !pin.on));

  board.pins.find(pin => pin.name === 'february').press();
  const selected = { kind: 'event', id: 'february', district: 'jongno' };
  assert.deepEqual(events.pin(), selected);
  assert.deepEqual(panned.at(-1), ['february', false, point(37.502, 127)]);
  events.pause();
  board = signs();
  events.resume(selected);
  events.look();
  assert.deepEqual(events.pin(), selected);
  assert.deepEqual(panned.at(-1), ['february', true, point(37.502, 127)]);
  assert.equal(board.pins.find(pin => pin.on)?.name, 'february');
  assert.equal(label(rows().find(row => row.getAttribute('aria-pressed') === 'true')), 'february');

  // Fresh page transition (selector reset to nearby) restores explicit district and >30-day event pin.
  pickDistrict('');
  events.pause();
  board = signs();
  events.resume(selected);
  events.look();
  assert.equal(districtPicker.value, 'jongno');
  assert.equal(selectedOption(), '종로구');
  assert.deepEqual(events.pin(), selected);
  assert.equal(board.pins.find(pin => pin.on)?.name, 'february');

  pickDistrict('gangnam');
  assert.deepEqual(labels(), ['other-district']);
  assert.deepEqual(pins(), ['other-district']);
  assert.equal(events.pin(), undefined);
  pickDistrict('');
  events.resume({ kind: 'event', id: 'february' });
  events.look();
  assert.equal(events.pin(), undefined);
  assert.deepEqual(labels(), ['near', '박물관']);
  assert.deepEqual(pins(), ['near', '박물관']);
});

test('보고 있는 자리에서 3km 안의 행사를 가까운 차례로 준다', () => {
  const list = nearby([event('먼 곳', [37.6, 127]), event('조금 먼 곳', [37.51, 127]), event('바로 옆', [37.501, 127])], [0, 0], point);
  assert.deepEqual(list.map(({ entry: { id } }) => id), ['바로 옆', '조금 먼 곳']);
});

test('끝난 행사와 한 달 뒤에 시작하는 행사는 빼고, 끝나는 날은 싣는다', () => {
  const at = [37.5, 127], ids = ahead([event('끝남', at, '2026-12-01', '2026-12-25'), event('오늘 끝', at, '2026-12-01', '2026-12-26'), event('다음 달', at, '2027-01-20', '2027-01-21'), event('봄', at, '2027-03-01', '2027-03-02')], '2026-12-26').map(({ id }) => id);
  assert.deepEqual(ids, ['오늘 끝', '다음 달']);
});

test('한 번에 열두 개까지 싣는다', () => {
  assert.equal(nearby(Array.from({ length: 30 }, (_, i) => event('행사' + i, [37.5, 127])), [0, 0], point).length, 12);
});

test('행사의 새 언어별 주소와 예전 기본 주소를 읽는다', () => {
  const legacy = event('전시', [37.5, 127]);
  const next = { ...legacy, links: { en: 'https://example.test/english', ja: 'https://example.test/japanese' } };
  assert.equal(sourceLink(next, 'en'), next.links.en);
  assert.equal(sourceLink(next, 'ja'), next.links.ja);
  assert.equal(sourceLink(next, 'ko'), legacy.link);
  assert.equal(sourceLink(legacy, 'ja'), legacy.link);
  assert.equal(sourceLink({ link: { ko: legacy.link, en: '' } }, 'en'), '');
});

test('한국 날짜로 오늘을 센다', () => {
  assert.equal(koreanDay(new Date('2026-12-25T15:00:00Z')), '2026-12-26');
  assert.equal(koreanDay(new Date('2026-12-25T14:59:00Z')), '2026-12-25');
});

test('기간과 요금을 고른 언어로 적는다', () => {
  assert.match(spanText({ start: '2026-12-20', end: '2027-01-02' }, 'en'), /20 Dec 2026.*2 Jan 2027/u);
  assert.match(spanText({ start: '2026-12-20', end: '2026-12-20' }, 'ja'), /2026年12月20日/u);
  const say = text => text;
  assert.deepEqual([feeText([], say), feeText(null, say), feeText(undefined, say), feeText([5000, 5000], say), feeText([5000, 12000], say)], ['무료', '유료', '', '₩5,000', '₩5,000 – ₩12,000']);
});

/** 브라우저 저장소처럼 주소 하나에 답 하나를 둔다. */
function shelf(text) {
  const kept = new Map(text ? [['/seoul-events/map.json', text]] : []);
  return { kept, open: async () => ({ put: async (at, answer) => { kept.set(at, await answer.text()); }, match: async at => kept.has(at) ? new Response(kept.get(at)) : undefined }) };
}
const file = (day, ...events) => JSON.stringify({ received: day, events });
const never = (_, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));

test('받은 파일을 쓰고 다음에 쓰게 남긴다. 모양이 틀린 행사만 버린다', async () => {
  const store = shelf(), text = file('2026-12-26', event('있음', [37.5, 127]), { title: {} }, { ...event('자리 없음', [37.5, 127]), at: [null, 127] });
  const found = await eventBook({ store, fetcher: async () => new Response(text) }).arrived;
  assert.deepEqual([found.events.map(({ id }) => id), found.received, found.old], [['있음'], '2026-12-26', undefined]);
  await new Promise(setImmediate);
  assert.equal(store.kept.get('/seoul-events/map.json'), text);
});

test('못 받거나 풀지 못하면 지난번 파일로 연다. 지난번 파일은 그대로 둔다', async () => {
  const text = file('2026-12-25', event('어제', [37.5, 127]));
  for (const fetcher of [async () => { throw new Error('끊김'); }, async () => new Response('', { status: 404 }), async () => new Response('{"events":'), async () => Response.json({}), never]) {
    const store = shelf(text), found = await eventBook({ store, fetcher, wait: 5 }).settle();
    assert.deepEqual([found.events.length, found.received, found.old], [1, '2026-12-25', true]);
    assert.equal(store.kept.get('/seoul-events/map.json'), text);
  }
});

test('지난번 파일도 없거나 저장소가 막혀 있으면 행사 없이 연다', async () => {
  for (const store of [undefined, shelf(), shelf('깨짐'), { open: async () => { throw new Error('막힘'); } }, { open() { throw new Error('막힘'); } }]) {
    assert.deepEqual(await eventBook({ store, fetcher: async () => { throw new Error('끊김'); } }).arrived, { events: [], places: [] });
  }
  const blocked = { open: async () => { throw new Error('막힘'); } };
  assert.equal((await eventBook({ store: blocked, fetcher: async () => new Response(file('2026-12-26', event('있음', [37.5, 127]))) }).arrived).events.length, 1);
});

test('막을 걷을 때까지는 3초를 넘겨도 기다리고, 걷을 때 3초가 지났으면 바로 끊는다', async () => {
  let answer;
  const slow = eventBook({ wait: 20, fetcher: async at => at === '/seoul-events/map.json' ? new Promise(resolve => { answer = resolve; }) : Response.json({}) });
  await new Promise(resolve => setTimeout(resolve, 40));
  answer(new Response(file('2026-12-26', event('늦음', [37.5, 127]))));
  assert.equal((await slow.settle()).events.length, 1);
  const stuck = eventBook({ wait: 20, fetcher: never });
  await new Promise(resolve => setTimeout(resolve, 40));
  const begun = performance.now();
  assert.deepEqual((await stuck.settle()).events, []);
  assert.ok(performance.now() - begun < 15);
});

test('운영자가 고친 목록을 함께 받아 합치고, 못 받거나 늦으면 모은 자료 그대로 연다', async () => {
  const text = file('2026-12-27', event('가', [37.5, 127]), event('나', [37.5, 127])), content = { events: [{ id: '가', set: { title: { ko: '새 이름' } } }, { id: '나', hidden: true, set: {} }], places: [] };
  const names = async (changes, wait) => {
    const asked = [], store = shelf(), book = eventBook({ store, wait, fetcher: async (at, options) => { asked.push(at); return at === '/seoul-events/map.json' ? new Response(text) : changes(at, options); } });
    const found = await (wait ? book.settle() : book.arrived);
    assert.deepEqual(asked.sort(), ['/api/map/sights', '/seoul-events/map.json']);
    await new Promise(setImmediate);
    assert.deepEqual([...store.kept], [['/seoul-events/map.json', text]], '고친 목록은 브라우저에 남기지 않는다');
    return found.events.map(({ title }) => title.ko);
  };
  assert.deepEqual(await names(async () => Response.json({ v: 1, revision: 3, content })), ['새 이름']);
  for (const changes of [async () => Response.json({ v: 1, revision: 0, content: {} }), async () => new Response('', { status: 503 }), async () => new Response('{'), async () => { throw new Error('끊김'); }]) assert.deepEqual(await names(changes), ['가', '나']);
  assert.deepEqual(await names(never, 20), ['가', '나'], '3초가 지나면 받은 행사만으로 연다');
});

test('고른 표식이 746×420 화면에서 목록 오른쪽 빈 곳에 선다', async () => {
  const screen = { left: 0, right: 746, top: 0, bottom: 420 }, panel = { left: 8, right: 368, top: 8, bottom: 412, width: 360 }, metre = .85;
  const offset = [540, 650, 600], flat = Math.hypot(540, 600), tilt = 650 / Math.hypot(...offset), pin = [100, 200];
  let state = { close: false, target: [100, 11, 200], offset, zoom: 2.35 }, lift = 0;
  // 직교 카메라가 땅의 한 점을 그리는 자리.
  const seen = () => { const dx = pin[0] - state.target[0], dz = pin[1] - state.target[2]; return [373 + (dx * 600 - dz * 540) / flat * metre, 210 + (dx * 540 + dz * 600) / flat * tilt * metre - 8 - lift]; };
  const settled = (more = {}) => placeBeside({ view: () => state, restore: next => { state = next; }, seen, wanted: () => clearSpot(screen, panel), drawn: async () => {}, pause: async () => { lift = 40; }, signal: new AbortController().signal, ...more });
  await settled();
  const [x, y] = seen();
  assert.ok(Math.abs(x - 557) < 6 && Math.abs(y - 210) < 6, `${x}, ${y}`);
  state = { ...state, target: [100, 11, 200] };
  await settled({ drawn: async () => { state = { ...state, target: [130, 11, 200] }; } });
  assert.deepEqual(state.target, [130, 11, 200], '사람이 옮긴 지도는 되돌리지 않는다');
  assert.deepEqual(clearSpot(screen, { ...panel, right: 746, width: 738 }), [373, 210]);
  assert.deepEqual(clearSpot(screen, undefined), [373, 210]);
});

const place = (id, at, name = id, kind = 'sight') => ({ id, at, kind, name: { ko: name }, link: 'https://example.test/' });

test('가 볼 곳도 같은 파일에서 읽고, 자리나 이름이 없는 것은 버린다', async () => {
  const answer = more => eventBook({ store: shelf(), fetcher: async () => Response.json({ received: '2026-12-26', events: [event('있음', [37.5, 127])], ...more }) }).arrived;
  assert.deepEqual((await answer({ places: [place('궁', [37.5, 127]), { ...place('자리 없음'), at: undefined }, { id: '이름 없음', at: [37.5, 127] }] })).places.map(({ id }) => id), ['궁']);
  assert.deepEqual((await answer()).places, []);
});

test('마크는 고른 것, 가까운 행사, 가까운 가 볼 곳의 차례로 서고 같은 자리는 하나로 묶인다', () => {
  const around = more => marksAround({ events: [event('먼 전시', [37.51, 127]), event('전시', [37.501, 127]), event('같은 자리', [37.50102, 127.00001]), event('끝남', [37.5, 127], '2026-12-01', '2026-12-25')],
    places: [place('박물관', [37.505, 127]), place('궁 물품보관소', [37.5001, 127], undefined, 'luggage'), place('궁 돌담길', [37.5001, 127]), place('궁', [37.5001, 127]), place('산', [37.6, 127])], taken: [], middle: [0, 0], point, day: '2026-12-26', ...more });
  const seen = marks => marks.map(({ entries, on }) => entries.map(({ id }) => id).join('+') + (on ? '*' : '')), palace = '궁+궁 돌담길+궁 물품보관소';
  assert.deepEqual(seen(around()), ['전시+같은 자리', '먼 전시', palace, '박물관']);
  assert.deepEqual(seen(around({ chosen: '박물관' })), ['박물관*', '전시+같은 자리', '먼 전시', palace]);
  assert.equal(seen(around({ chosen: '산' }))[0], '산*', '멀어진 뒤에도 고른 것은 남는다');
  assert.equal(seen(around({ chosen: '같은 자리' }))[0], '같은 자리+전시*');
  assert.equal(seen(around({ chosen: '궁 물품보관소' }))[0], '궁 물품보관소+궁+궁 돌담길*');
  const taken = [{ title: '궁 ', point: [300, 0] }, { title: '박물관', point: [1900, 900] }, { title: '내 위치' }];
  assert.deepEqual(seen(around({ taken })), ['전시+같은 자리', '먼 전시', '궁 돌담길+궁 물품보관소', '박물관'], '구역의 장소로 이미 선 곳은 다시 세우지 않는다');
  assert.equal(seen(around({ taken, chosen: '궁' }))[0], '궁+궁 돌담길+궁 물품보관소*', '목록에서 고르면 선다');
  assert.equal(around().every(({ entries, id }) => entries.every(entry => id === markOf(entry))), true);
  assert.equal(marksAround({ events: [], places: Array.from({ length: 200 }, (_, i) => place('곳' + i, [37.5 + i / 1e4, 127])), taken: [], middle: [0, 0], point, day: '2026-12-26' }).length, 40);
  const crowded = around({ events: Array.from({ length: 90 }, (_, i) => event('행사' + i, [37.5 + i / 1e4, 127])), chosen: '행사80' });
  assert.deepEqual([crowded.length, crowded.filter(({ tone }) => tone === 'place').length, crowded[0].entries[0].id], [43, 2, '행사80'], '행사가 몰려도 가 볼 곳이 서고, 고른 것은 상한 밖이어도 남는다');
});

test('갈래마다 그림이 있다', () => {
  assert.deepEqual(Object.keys(drawings), ['festival', 'exhibition', 'performance', 'event', 'sight', 'nature', 'culture', 'market', 'luggage']);
});

test('앞에 있는 마크부터 자리를 받고, 겹친 것은 숨고, 경계에서 깜박이지 않는다', () => {
  const sign = (x, y, more) => ({ x, y, wide: 60, inside: true, open: false, named: false, ...more }), state = signs => signs.map(({ open, named }) => (open ? '핀' : '') + (named ? '+이름' : ''));
  const apart = [sign(100, 100), sign(300, 100)]; settleSigns(apart, 746);
  assert.deepEqual(state(apart), ['핀+이름', '핀+이름']);
  const tight = [sign(100, 100), sign(120, 100), sign(160, 100)]; settleSigns(tight, 746);
  assert.deepEqual(state(tight), ['핀', '', '핀+이름'], '이름은 다른 핀을 덮지 않는다');
  const edge = [sign(700, 100)]; settleSigns(edge, 746);
  assert.deepEqual(state(edge), ['핀'], '이름이 화면 밖으로 나가지 않는다');
  settleSigns([Object.assign(edge[0], { on: true })], 746);
  assert.deepEqual(state(edge), ['핀+이름'], '고른 것의 이름은 늘 보인다');
  // 두 핀이 폭만큼 떨어진 자리를 1픽셀씩 오가도 켜졌다 꺼지지 않는다.
  const pair = [sign(100, 100), sign(131, 100)], seen = [];
  for (const x of [140, 131, 130, 129, 131, 130, 126, 124, 130, 133, 136]) { pair[1].x = x; settleSigns(pair, 746); seen.push(pair[1].open); }
  assert.deepEqual(seen, [true, true, true, true, true, true, true, false, false, false, true]);
  const outside = [sign(100, 100, { inside: false, open: true, named: true })]; settleSigns(outside, 746);
  assert.deepEqual(state(outside), ['']);
});

test('마크의 묶음 수가 마크의 딱지를 지우지 않아, 고른 뒤에도 이름과 수가 그려진다', async t => {
  const names = ['document', 'ResizeObserver'], old = names.map(name => Object.getOwnPropertyDescriptor(globalThis, name));
  t.after(() => names.forEach((name, i) => { delete globalThis[name]; if (old[i]) Object.defineProperty(globalThis, name, old[i]); }));
  const element = () => ({ children: [], style: {}, offsetWidth: 40, textContent: '', path: undefined, append(...more) { this.children.push(...more); }, remove() {}, setAttribute() {}, toggleAttribute() {},
    querySelector() { return this.path ??= element(); } });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: element } });
  Object.defineProperty(globalThis, 'ResizeObserver', { configurable: true, value: class { observe() {} disconnect() {} } });
  const { makeSigns } = await import('./world-real/signs.js'), stage = element(), signs = makeSigns(stage, { ground: () => 0, stands: () => true }, () => {});
  const items = [{ id: 'a', tone: 'event', icon: 'M0 0', count: 3, name: '셋', point: [0, 0], press() {} }, { id: 'b', tone: 'place', icon: 'M0 0', count: 1, name: '하나', point: [5, 5], press() {} }];
  signs.set(items); signs.set(items);
  const marks = stage.children[0].children;
  assert.equal(marks.length, 2);
  assert.deepEqual(marks.map(({ children: [badge, label] }) => [badge.textContent, label.textContent]), [[3, '셋'], ['', '하나']]);
  signs.dispose();
});
