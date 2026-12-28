// 정본: [지도의 서울 행사](../../design/UI-CANON.md#지도의-서울-행사)
import assert from 'node:assert/strict';
import test from 'node:test';
import { mountEvents } from './explore/events/index.js';
import { acrossAddress } from './mapped/opening/across.js';
import { flatAddress, selectArrival } from './mapped/opening/pin-view.js';

const event = { id: '전시 1', title: { ko: '전시' }, start: '2020-01-01', end: '2099-12-31', at: [37.5, 127] };
const place = { id: '시장', name: { ko: '시장' }, at: [37.501, 127] };
const list = { received: '2026-12-28', events: [event], places: [place] };

// 실제 목록과 표식을 연결한다. 화면이 바뀌면 지도에 그리는 표식 묶음도 바뀐다.
function setup(t, home = true, arrived = Promise.resolve(list)) {
  let box, access, tick, requests = 0, city = home ? 'seoul' : 'gwangju';
  const addresses = [], location = { search: '', hash: '#here' };
  const history = { state: { homeBehind: true }, replaceState(state, title, next) {
    assert.equal(state, this.state);
    const address = new URL(next, 'https://example.test/game-map/index.html');
    assert.equal(address.hash, location.hash);
    location.search = address.search;
    addresses.push(address.searchParams);
  } };
  const body = { hasAttribute: name => name === 'data-places-open' };
  const element = () => ({
    dataset: {}, children: [], append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.children = items; }, setAttribute(key, value) { this[key] = value; },
    querySelectorAll(key) { return key === '[data-written]' ? this.children : []; }, querySelector: () => null, closest: () => null, addEventListener() {},
  });
  for (const [key, value] of Object.entries({
    document: { body, createElement: element }, location, history, MutationObserver: class { observe() {} },
    requestAnimationFrame() {}, setInterval(run) { tick = run; }, clearInterval() {},
  })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => before ? Object.defineProperty(globalThis, key, before) : delete globalThis[key]);
  }
  const host = { dataset: { mode: '2d' } }, shown = [], stops = [], looking = () => [0, 0];
  const view = wide => ({ wide, looking, cityAt: () => city, signs: { set(rows) { this.rows = rows; } } });
  let renderer = view(true);
  const map = {
    coords: ([x, z]) => [37.5 - z / 111000, 127 + x / 90000],
    ready: () => true, renderer: () => renderer, signs: () => renderer.signs, looking, stops: () => stops,
    point: (lat, lon) => [(lon - 127) * 90000, (37.5 - lat) * 111000], touring: () => false,
    show: (item, keep) => shown.push([item.title, keep]), view: () => ({ target: [0, 0, 0] }), reveal() {},
  };
  const allCities = element();
  const events = mountEvents({ picker: { firstElementChild: allCities, insertBefore(made, first) { assert.equal(first, allCities); access = made; } }, after: { after(made) { box = made; } }, host, map, home, book() { requests++; return { arrived }; } });
  const life = new AbortController();
  events.follow(life.signal, renderer);
  t.after(() => life.abort());
  return {
    events, box, access, location, addresses, shown, requests: () => requests, pins: () => renderer.signs.rows,
    move(to) { city = to; tick(); },
    switchTo(wide) { events.pause(); renderer = view(wide); host.dataset.mode = wide ? '2d' : '3d'; events.look(); },
    selected: () => box.children.flatMap(item => item.children).filter(node => node['aria-pressed'] === 'true').length,
  };
}

test('광주에서 연 2D가 서울로 들어서면 목록과 두 표식이 함께 생기고 광주로 돌아가면 내려간다', async t => {
  const scene = setup(t, false);
  scene.events.look();
  assert.equal(scene.requests(), 0);
  assert.equal(scene.access.hidden, true);
  scene.move('seoul');
  await Promise.resolve();
  assert.equal(scene.box.hidden, false);
  assert.equal(scene.access.hidden, false);
  const [all, dated] = scene.access.children;
  assert.equal(all.href, '/ko/seoul');
  assert.match(dated.textContent, /2026.*12.*28.*자료/);
  assert.equal(dated.hidden, false);
  assert.deepEqual(scene.pins().map(pin => pin.tone), ['event', 'place']);
  scene.pins()[1].press();
  assert.deepEqual(scene.events.pin(), { kind: 'place', id: place.id });
  assert.equal(scene.selected(), 1);
  scene.move('gwangju');
  assert.equal(scene.box.hidden, true);
  assert.deepEqual(scene.pins(), []);
  assert.equal(scene.events.pin(), undefined);
  scene.move('seoul');
  assert.equal(scene.requests(), 1);
  assert.equal(scene.selected(), 0);
});

test('2D와 3D를 왕복할 때 선택한 마크를 다시 세우고 보던 중심을 유지한다', async t => {
  const scene = setup(t);
  await Promise.resolve();
  for (const name of ['전시', '시장']) {
    scene.pins().find(pin => pin.name === name).press();
    for (const wide of [false, true]) {
      scene.switchTo(wide);
      assert.deepEqual(scene.pins().filter(pin => pin.on).map(pin => pin.name), [name]);
      assert.deepEqual(scene.shown.at(-1), [name, true]);
      assert.equal(scene.selected(), 1);
    }
    scene.events.drop();
    assert.equal(scene.pins().some(pin => pin.on), false);
  }
});

test('광주→서울 3D와 휴대폰의 2D 재진입은 늦게 받은 자료에서 선택을 한 번 복원한다', async t => {
  let finish;
  const scene = setup(t, true, new Promise(done => { finish = done; }));
  const explore = { resumePin: scene.events.resume }, pin = { kind: 'place', id: place.id };
  const at = [37.501, 127], query = new URLSearchParams(acrossAddress('?event=old', 'seoul', 'songpa', at, undefined, pin));
  assert.equal(selectArrival(query, 'seoul', explore, {}, [], '3d'), true);
  assert.equal(selectArrival(query, 'seoul', explore, {}, [], '3d'), false);
  const map = { coords: () => at, view: () => ({ renderer: { tiled: true, looking: () => [0, 0] }, data: { places: { landmarks: [] } } }) };
  const flat = new URLSearchParams(flatAddress(query, map, 'seoul', 'songpa', -1, scene.events.pin()));
  scene.events.leave();
  assert.equal(selectArrival(flat, 'seoul', explore, {}, [], '2d'), true);
  assert.equal(flat.get('at'), '37.501000,127.000000');
  finish(list);
  await Promise.resolve();
  scene.events.look();
  assert.deepEqual(scene.shown, [['시장', true]]);
  scene.events.leave();
  scene.switchTo(false);
  assert.equal(scene.pins().some(pin => pin.on), false);
});

test('받은 행사가 비어 있어도 서울 전체를 여는 길은 남고 날짜가 없으면 숨긴다', async t => {
  const scene = setup(t, true, Promise.resolve({ events: [], places: [] }));
  await Promise.resolve();
  assert.equal(scene.box.hidden, true);
  assert.equal(scene.access.hidden, false);
  assert.equal(scene.access.children[1].hidden, true);
});

test('행사 링크에서 새 명소나 일반 장소를 고르면 공유 주소가 예전 행사를 다시 열지 않는다', async t => {
  const scene = setup(t);
  await Promise.resolve();
  const before = '?city=seoul&view=3d&at=37.51,127&event=old&clock=13:51';
  scene.location.search = before;
  scene.pins().find(item => item.tone === 'event').press();
  assert.equal(scene.addresses.at(-1).get('event'), event.id);
  scene.pins().find(item => item.tone === 'place').press();
  let address = scene.addresses.at(-1);
  assert.equal(address.has('event'), false);
  assert.equal(address.get('clock'), '13:51');
  assert.equal(address.get('at'), '37.501000,127.000000');
  scene.location.search = before;
  scene.events.drop({ id: 'museum', point: [90, 0] });
  address = scene.addresses.at(-1);
  assert.equal(address.has('event'), false);
  assert.equal(address.get('at'), '37.500000,127.001000');
  scene.location.search = before;
  scene.events.drop({ id: 'self', live: true, point: [90, 0] });
  assert.equal(scene.addresses.at(-1).has('at'), false);
  scene.events.drop({ id: 'museum', point: [90, 0] });
  assert.equal(scene.addresses.length, 4, '행사 주소가 아니면 바꾸지 않는다');
});
