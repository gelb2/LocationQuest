// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
// 전투 중 큰 지도에 적은 글자와 번호, 전차 표식의 네모가 서로 겹치지 않는지 화면 크기 일곱과 언어 넷에서 잰다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import cityList from '../geodata/cities.json' with { type: 'json' };
import regions from '../geodata/cities/seoul/regions.json' with { type: 'json' };
import { El } from '../../verification/fake-page.mjs';
import { argosPlans } from './battle/argos-plans.js';
import { dongGrid } from './battle/navigation-dongs.js';
import { mapPlaces } from './battle/navigation-map-places.js';
import { headSize, spread } from './battle/navigation-maps/seats.js';
import { epsg5186 } from './mapped/tile-index.js';
import { placeName, speak } from './shared/copy/index.js';

const tank = globalThis.mapTank = { position: { x: 0, y: 0, z: 0 }, rotation: { y: .7 } };
registerHooks({ load: (url, context, next) => url.endsWith('/tank/hull.js') ? { format: 'module', source: 'export const tankRoot = globalThis.mapTank;', shortCircuit: true } : next(url, context) });
await import('./shared/copy/language.fixture.js');

/** 넉넉히 잡은 글자 너비(em). 한글·한자·가나는 한 칸, 로마자와 숫자는 굵은 글꼴에서 잰 값보다 조금 넓다. */
const wide = text => [...String(text)].reduce((sum, c) => sum + (c > '⺀' ? .95 : c === ' ' ? .3 : /[A-ZÄÖÜmw]/.test(c) ? .78 : /[iljtfr.,·()\-']/.test(c) ? .38 : .62), 0);
const sizeOf = font => Number(/(\d+)px/.exec(font)[1]);
let drawn = [];
function layer() {
  const kept = {}, moves = [[0, 0]];
  return new Proxy(kept, {
    get: (_, key) => key === 'measureText' ? text => ({ width: wide(text) * sizeOf(kept.font) })
      : key === 'save' ? () => moves.push([...moves.at(-1)]) : key === 'restore' ? () => moves.pop()
      : key === 'translate' ? (a, b) => { moves.at(-1)[0] += a; moves.at(-1)[1] += b; }
      : key === 'fillText' ? (text, a, b) => drawn.push({ text, a, b, half: wide(text) * sizeOf(kept.font) / 2, tall: sizeOf(kept.font) / 2, bold: kept.font.startsWith('750 13'), color: kept.fillStyle })
      : key === 'drawImage' ? (picture, a, b, w) => { if (picture.tag === 'canvas') drawn.push({ tank: true, a: moves.at(-1)[0], b: moves.at(-1)[1], half: w / 2 }); }
      : key in kept ? kept[key] : () => {},
    set: (_, key, value) => { kept[key] = value; return true; },
  });
}
const surfaces = new WeakMap();
El.prototype.getContext = function () { const self = this.self ?? this; if (!surfaces.has(self)) surfaces.set(self, layer()); return surfaces.get(self); };
El.prototype.getBoundingClientRect = function () { return { left: 0, top: 0, right: this.clientWidth, bottom: this.clientHeight, width: this.clientWidth, height: this.clientHeight }; };
const hud = new El('div');
let watch;
for (const [key, value] of Object.entries({
  document: { createElement: tag => new El(tag), getElementById: () => hud, documentElement: { dataset: {}, lang: 'ko' }, querySelectorAll: () => [], querySelector: () => null, body: new El('body') },
  window: new EventTarget(), dispatchEvent() {}, Path2D: class {}, devicePixelRatio: 2, innerWidth: 1000, innerHeight: 1000,
  OffscreenCanvas: class { getContext() { return layer(); } }, ResizeObserver: class { constructor(run) { watch = run; } observe() {} disconnect() {} },
})) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });

const { largeMap } = await import('./battle/navigation-maps.js');

const read = path => JSON.parse(gunzipSync(readFileSync(new URL('../public/cities/seoul/navigation/' + path, import.meta.url))));
const { west, north } = cityList.cities.seoul.grid, frame = { point(lon, lat) { const [east, y] = epsg5186(lon, lat); return [east - west, north - y]; } };
const argos = argosPlans(frame), places = mapPlaces({ id: 'seoul', regions }, frame, [0, 0]), dongs = dongGrid(read('dongs.json.gz'), [0, 0]);
const bridges = read('map-roads.json.gz').bridges.filter(row => row[3] >= 250).map(([name, x, z, span]) => ({ name, x, z, span, kind: 'bridge' }));
const raster = { bounds: [-31680, -16316, 6798, 14821], large: {}, image: {} };

/** 화면의 너비와 높이, 그때 지도 칸의 너비와 높이. 낮은 가로 화면은 지도 옆에 단추를 둔다(battle.css). */
const screens = { '844×390': [531, 376, true], '740×360': [465, 346, true], '932×430': [618, 416, true], '912×420 안전 영역': [495, 406, true], '667×375': [403, 361, true], '1180×820': [1146, 668], '1920×1080': [1886, 931] };

/** 그 화면과 길, 전차의 자리에서 큰 지도를 열고 그린 것을 돌려준다. */
function open([width, height, beside], plan, at, been = new Set(), showLargeMap = draw => draw(raster)) {
  hud.childNodes.length = 0; drawn = [];
  Object.assign(tank.position, { x: at[0], z: at[1] });
  const button = new El('button'), stops = plan.stops.filter(stop => !been.has(stop.id));
  const nav = { map: raster, grid: [0, 0], stops, paths: [], cursor: 0, remaining: 1200, followingMetres: 800,
    preview() {}, previewDistance(_stops, done) { done(2000); }, showLargeMap };
  const map = largeMap(nav, button, (x, z) => dongs.name(dongs.at(x, z)), () => true, { set() {}, departing: list => list, chosen: () => plan.id }, { map() {} }, places, argos.candidates, argos, id => been.has(id));
  const dialog = hud.childNodes.at(-1), canvas = dialog.querySelector('canvas'), here = dongs.at(...at);
  dialog.self.showModal = () => { dialog.self.open = true; };
  dialog.self.close = () => { dialog.self.open = false; dialog.dispatchEvent(new Event('close')); };
  Object.assign(canvas.self, { clientWidth: width, clientHeight: height });
  Object.assign(dialog.querySelector('footer').self, { offsetTop: beside ? 0 : height });
  map.dongs(dongs.labels); map.roads({ paths: {}, bridges }); map.current(here, dongs.name(here));
  button.send('click'); watch();
  drawn = []; map.draw(1e9);
  return { shown: drawn, own: placeName(dongs.name(here)), stops, width, height, map, canvas, nav, dialog, button };
}
const apart = (p, q, dx, dy) => Math.abs(p.a - q.a) >= dx - .01 || Math.abs(p.b - q.b) >= dy - .01;
/** 겹친 것과 화면을 벗어난 것. 번호는 반지름 8px 원, 전차 표식은 네모다. */
function faults({ shown, width, height }) {
  const found = [], numbers = shown.filter(each => /^\d+$/.test(each.text)), names = shown.filter(each => each.text && !/^\d+$/.test(each.text)), mark = shown.find(each => each.tank);
  for (const [i, p] of numbers.entries()) {
    if (p.a < 8 || p.a > width - 8 || p.b < 8 || p.b > height - 8) found.push(`번호 ${p.text} 이(가) 지도 밖`);
    for (const q of numbers.slice(i + 1)) if (Math.hypot(p.a - q.a, p.b - q.b) < 16) found.push(`번호 ${p.text}↔${q.text}`);
    if (Math.hypot(p.a - mark.a, p.b - mark.b) < mark.half + 7) found.push(`번호 ${p.text}↔전차`);
  }
  for (const [i, p] of names.entries()) {
    if (p.a - p.half < 0 || p.a + p.half > width || p.b - p.tall < 0 || p.b + p.tall > height) found.push(`${p.text} 이(가) 지도 밖`);
    for (const q of names.slice(i + 1)) if (!apart(p, q, p.half + q.half, p.tall + q.tall)) found.push(`${p.text}↔${q.text}`);
    for (const q of numbers) if (!apart(p, q, p.half + 8, p.tall + 8)) found.push(`${p.text}↔번호 ${q.text}`);
    if (!apart(p, mark, p.half + mark.half - 3, p.tall + mark.half - 3)) found.push(`${p.text}↔전차`);
  }
  return found;
}
const numbered = seen => seen.shown.filter(each => /^\d+$/.test(each.text));
const has = (seen, name) => seen.shown.some(each => each.text === placeName(name));
const spot = id => argos.candidates.find(place => place.id === id).at;
/** 전차가 서 보는 자리: 출발점, 홍대입구와 대흥동 사이, 한강 위, 신림동 앞. */
const parked = [spot('euljiro_3ga'), frame.point(126.93345, 37.55245), spot('han_river_park'), [spot('sillim_dong')[0] + 300, spot('sillim_dong')[1] - 900]];

test('큰 지도 그림을 다시 요청하고 닫은 창의 실패는 새 창에 표시하지 않는다', () => {
  const requests = [];
  const { map, canvas, dialog, button } = open(screens['844×390'], argos.plans[0], parked[0], new Set(),
    (draw, fail) => requests.push({ draw, fail }));
  const retryButton = () => dialog.querySelectorAll('button').find(each => each.dataset.say === '다시 시도');
  assert.equal(retryButton(), undefined);
  requests[0].fail(new Error('지도 응답 실패'));
  const retry = retryButton();
  assert.equal(retry.hidden, false);
  assert.equal(canvas.width, 0);
  retry.press();
  assert.equal(retry.hidden, true);
  requests[1].draw(raster);
  assert.ok(canvas.width > 0);

  map.close();
  button.press();
  map.close();
  button.press();
  requests[2].fail(new Error('닫은 창의 응답 실패'));
  assert.equal(retry.hidden, true);
  requests[3].draw(raster);
  assert.ok(canvas.width > 0);
  map.dispose();
});

async function everywhere(look) {
  const wrong = [];
  for (const tongue of ['ko', 'en', 'ja', 'de']) {
    await speak(tongue);
    for (const [name, size] of Object.entries(screens)) for (const plan of argos.plans) for (const [i, at] of parked.entries()) {
      const found = look(size, plan, at);
      if (found.length) wrong.push(`${tongue} ${name} ${plan.label} 자리 ${i}: ${found.slice(0, 6).join(', ')}${found.length > 6 ? ` 외 ${found.length - 6}` : ''}`);
    }
  }
  await speak('ko');
  assert.deepEqual(wrong, []);
}

test('큰 지도의 이름과 번호, 전차 표식은 어느 화면과 언어에서도 겹치지 않고 번호가 모두 보인다', () => everywhere((size, plan, at) => {
  const seen = open(size, plan, at), found = faults(seen), numbers = numbered(seen).length;
  return numbers === plan.stops.length ? found : [...found, `번호 ${numbers}/${plan.stops.length}`];
}));

test('확대하고 줄이고 밀어도 이름과 번호가 겹치지 않는다', () => everywhere((size, plan, at) => {
  const seen = open(size, plan, at), { canvas, map, width, height } = seen, found = [];
  for (const [turn, a, b] of [[-300, .5, .5], [-500, .3, .4], [-700, .6, .5], [1200, .5, .5], [900, .2, .8]]) {
    canvas.dispatchEvent(Object.assign(new Event('wheel'), { deltaY: turn, offsetX: width * a, offsetY: height * b }));
    drawn = []; map.draw(1e9);
    // 옆으로 밀려 지도 밖에 있는 전차와 겹칠 일은 없다.
    found.push(...faults({ shown: drawn, width, height }));
  }
  return found;
}));

test('전차가 있는 곳과 다음 목적지, 최종 목적지의 이름은 언제나 적고 나머지 경유지는 자리가 있을 때 적는다', () => everywhere((size, plan, at) => {
  const seen = open(size, plan, at), found = [], next = seen.stops.find(stop => placeName(stop.name) !== seen.own);
  if (!has(seen, dongs.name(dongs.at(...at)))) found.push('전차가 있는 곳 없음');
  for (const stop of [next, argos.final]) if (!has(seen, stop.name) && placeName(stop.name) !== seen.own) found.push(stop.name + ' 없음');
  // 667×375 보다 큰 화면에는 경유지의 이름이 모두 들어간다.
  if (size[0] > 420) for (const stop of seen.stops) if (!has(seen, stop.name)) found.push(stop.name + ' 자리 없음');
  return found;
}));

test('이름이 같은 장소와 명소, 동은 한 번만 적는다', () => {
  const names = argos.plans[2].stops.map(stop => stop.name).filter(name => ['홍대입구', '대흥동', '삼청동', '신림동'].includes(name));
  assert.ok(names.length > 1);
  for (const size of Object.values(screens)) {
    const { shown } = open(size, argos.plans[2], parked[2]);
    for (const name of names) assert.equal(shown.filter(each => each.text === name).length, 1, name);
  }
});

test('겹친 번호는 서로 떨어지고 원래 자리까지 선이 이어지며, 옮긴 번호를 눌러도 그 경유지가 잡힌다', () => {
  const heads = [[100, 80], [104, 80], [104, 80], [300, 200]].map(([a, b]) => ({ a, b, shown: true }));
  spread(heads, 4, 103, 97, 22, 400, 300);
  for (const [i, p] of heads.entries()) {
    for (const q of heads.slice(i + 1)) assert.ok(Math.hypot(p.a - q.a, p.b - q.b) >= headSize * 2);
    assert.ok(Math.hypot(p.a - 103, p.b - 97) >= 22);
    assert.ok(Math.hypot(p.a - 103, p.b - 80) < 45 || i === 3, '가까운 자리에 둔다');
  }
  assert.deepEqual([heads[3].a, heads[3].b], [300, 200], '겹치지 않은 번호는 그대로다');
  // 전차가 을지로3가에 서 있으면 1번은 전차 표식 밖에 있다. 그 자리를 길게 누르면 을지로3가가 빠진다.
  const wait = globalThis.setTimeout; let held;
  globalThis.setTimeout = run => { held = run; return 0; };
  const seen = open(screens['844×390'], argos.plans[2], parked[0]), first = numbered(seen)[0];
  seen.canvas.dispatchEvent(Object.assign(new Event('pointerdown'), { button: 0, pointerId: 1, clientX: first.a, clientY: first.b }));
  globalThis.setTimeout = wait;
  held();
  assert.equal(numbered({ shown: drawn.slice(drawn.findLastIndex(each => each.tank && each !== drawn.at(-1)) + 1) }).length, seen.stops.length - 1);
});

test('휴대폰의 전차 표식은 28px, 데스크톱과 아이패드는 44px이고, 휴대폰에서는 장소에서 22px 떨어져 눌러도 그 장소다', () => {
  for (const [name, [, , beside]] of Object.entries(screens)) assert.equal(open(screens[name], argos.plans[0], parked[0]).shown.find(each => each.tank).half * 2, beside ? 28 : 44, name);
  for (const [name, reach] of [['844×390', 22], ['1920×1080', 13]]) for (const [off, hit] of [[reach - 1, true], [reach + 1, false]]) {
    const seen = open(screens[name], argos.plans[0], parked[2]), dot = seen.shown.find(each => each.text === '강남 테헤란로');
    const at = [dot.a, dot.b + 16 + off];
    for (const type of ['pointerdown', 'pointerup']) seen.canvas.dispatchEvent(Object.assign(new Event(type), { button: 0, pointerId: 1, clientX: at[0], clientY: at[1] }));
    const text = seen.dialog.querySelector('output').textContent;
    assert.equal(text.includes('강남 테헤란로'), hit, `${name} ${off}px: ${text}`);
  }
});
