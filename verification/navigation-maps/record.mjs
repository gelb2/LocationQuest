// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
// 작은 지도와 큰 지도(game-map/src/battle/navigation-maps.js)를 가짜 문서 위에 열고, 손짓과 시간마다 그린 것·적은 글·전투에 시킨 것을 적는다.
// 다시 적기: node verification/navigation-maps/record.mjs
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { El, canvasLayer, take, told, wrote } from '../fake-page.mjs';

// 전차의 자리와 방향만 무대에서 준다.
const instead = { '/tank/hull.js': 'export const tankRoot = globalThis.mapTank;' };
registerHooks({ load(url, context, next) { const end = Object.keys(instead).find(each => url.endsWith(each)); return end ? { format: 'module', source: instead[end], shortCircuit: true } : next(url, context); } });
const tank = globalThis.mapTank = { position: { x: 0, y: 0, z: 0 }, rotation: { y: 0 } };

export async function sessions() {
  const lines = [], kept = {};
  let now = 1000, timers, idles, watchers, nextId, box;
  const clock = performance.now, layers = new WeakMap(), backdrops = [], surface = el => { if (!layers.has(el)) layers.set(el, canvasLayer(false)); return layers.get(el); };
  // 문서가 만드는 그림판은 모두 적는 그림판이다.
  El.prototype.getContext = function () { return surface(this); };
  El.prototype.getBoundingClientRect = () => box;
  const hud = new El('div'), corner = new El('div'), world = new EventTarget();
  const fake = {
    document: { createElement: tag => new El(tag), getElementById: id => id === 'battle-map' ? corner : hud, documentElement: { dataset: {}, lang: 'ko' }, querySelectorAll: () => [], body: new El('body') },
    window: Object.assign(world, { requestIdleCallback(run) { idles.set(++nextId, run); wrote('쉴 때'); return nextId; }, cancelIdleCallback(id) { wrote('쉴 때 지움', idles.delete(id)); } }),
    Path2D: class { constructor(shape) { this.shape = shape; } }, devicePixelRatio: 3, innerWidth: 1280, innerHeight: 720,
    OffscreenCanvas: class { constructor(width, height) { Object.assign(this, { width, height }); backdrops.push(this); } getContext() { return surface(this); } },
    ResizeObserver: class { constructor(run) { this.run = run; } observe() { watchers.push(this.run); } disconnect() { wrote('크기 그만 보기'); } },
    setTimeout: (run, ms) => { timers.set(++nextId, run); wrote('나중에', ms); return nextId; }, clearTimeout: id => { if (timers.delete(id)) wrote('나중에 할 일 지움'); },
    localStorage: { getItem: () => null, setItem() {} },
  };
  for (const key in fake) { kept[key] = Object.getOwnPropertyDescriptor(globalThis, key); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: fake[key] }); }
  performance.now = () => now;
  const { smallMap, largeMap } = await import('../../game-map/src/battle/navigation-maps.js');
  const contacts = { map: (_, ...a) => wrote('적', ...a) };
  const row = (name, label, extra = '') => lines.push(`${name} · ${label} | ${extra}${take(/글 "|시킴|나중|쉴 때|disabled|aria-pressed|펼침|닫음|뗌/, 6).line}`);
  const fresh = () => { timers = new Map(); idles = new Map(); watchers = []; nextId = 0; now = 1000; box = { left: 100, top: 50, right: 900, bottom: 650, width: 800, height: 600 }; tank.position.x = tank.position.z = tank.rotation.y = 0; take(/$^/); };

  async function mini(name, { final, windowIdle = true }, act) {
    fresh();
    const idle = window.requestIdleCallback;
    if (!windowIdle) window.requestIdleCallback = undefined, window.cancelIdleCallback = undefined;
    const square = (x, z, side) => [[x, z], [x + side, z], [x + side, z + side], [x, z + side]];
    const tile = (id, offset, many = 3) => ({ id, offset, data: {
      surface: { water: [{ ring: square(-40, -40, 30), holes: [square(-30, -30, 5)] }] }, structures: { buildings: Array.from({ length: many }, (_, i) => ({ ring: square(i * 3, i, 2) })) },
      mobility: { roads: [{ widthM: 12, centerlines: [[[0, 0], [50, 20], [80, 0]]] }, { widthM: 4 }, ...Array.from({ length: many }, (_, i) => ({ widthM: 9 - i % 2, centerlines: [[[i, 0], [i, 9]]] }))], bridges: [{ ring: square(10, 10, 8) }] } } });
    const first = tile('가', [0, 0], 150), second = tile('나', [500, 0]), far = tile('다', [4000, 0]);
    const field = { tiles: new Map([[first.id, first], [second.id, second], [far.id, far]]), navigation: { map: null, grid: [10, 20], paths: [], cursor: 0 } };
    const map = smallMap(field, { size: 500, half: 250 }, contacts, final);
    row(name, '붙임');
    await act({ field, map, tile, row: (label, run) => { run?.(); row(name, label); }, after: async (label, run) => { await run(); row(name, label); },
      rest(remaining) { const run = [...idles.values(), ...timers.values()]; idles.clear(); timers.clear(); for (const each of run) each(remaining === undefined ? undefined : { timeRemaining: () => remaining }); },
      slow(step) { performance.now = () => now += step; }, steady() { performance.now = () => now; }, at(ms) { now += ms; map.draw(now); } });
    map.dispose(); row(name, '치움', `${field.mapOpened} ${field.prepareMiniMap} `);
    if (field.later) { await field.later(); row(name, '치운 뒤'); }
    if (!windowIdle) { window.requestIdleCallback = idle; window.cancelIdleCallback = fake.window.cancelIdleCallback; }
  }
  const raster = { bounds: [-2000, -1500, 2000, 1500], image: '작은 도시', large: '큰 도시' };
  await mini('작은 지도', {}, async t => {
    t.row('빈 지도', () => t.at(0)); t.row('쉴 때 1', () => { t.slow(.4); t.rest(1); }); t.row('쉴 때 2', () => t.rest(20)); for (let i = 0; i < 6; i++) t.row(`쉴 때 더 ${i}`, () => t.rest(1.5)); t.row('쉴 때 3', () => { t.steady(); t.rest(); }); t.row('다 그림', () => t.at(200));
    t.row('곧 다시', () => t.at(40)); t.row('길이 바뀜', () => { t.field.navigation.paths = [[[0, 0], [30, 5], [60, 9]], [[60, 9], [90, 80]], []]; t.field.navigation.cursor = 1; t.at(10); }); t.row('도시 그림', () => { t.field.navigation.map = raster; t.at(100); }); t.row('움직임', () => { tank.position.x = 300; tank.position.z = -80; tank.rotation.y = 1; t.at(150); }); t.row('가장자리 조각', () => { tank.position.x = -200; t.at(150); }); t.row('남은 길 없음', () => { t.field.navigation.cursor = 3; t.at(150); });
    const late = t.tile('라', [0, 500], 40), gone = t.tile('마', [0, -500]); t.row('새 조각', () => { t.field.tiles.set('라', late); t.field.mapOpened(late); t.field.mapOpened(late); });
    await t.after('미리 그림', () => t.field.prepareMiniMap(late, async run => run())); await t.after('다시 미리', () => t.field.prepareMiniMap(late, async run => run())); t.row('이미 그린 조각', () => t.field.mapOpened(late));
    const half = t.tile('반', [0, 0], 200); t.row('그리다 다시 엶', () => { t.field.tiles.set('반', half); t.field.mapOpened(half); t.slow(.4); t.rest(1); t.field.mapOpened(half); t.rest(1); t.steady(); t.rest(9); }); const both = t.tile('둘', [0, 0], 200); await t.after('쉴 때와 미리가 겹침', () => { t.field.tiles.set('둘', both); t.field.mapOpened(both); return t.field.prepareMiniMap(both, async run => { const done = run(); t.rest(9); return done; }); });
    t.row('떠난 조각', () => { t.field.mapOpened(gone); t.rest(5); t.at(200); }); t.row('기다리며 치움', () => { t.field.tiles.set('마', gone); t.field.mapOpened(gone); const run = []; t.field.later = async () => { for (const each of run) each(); await null; }; t.field.prepareMiniMap(gone, one => new Promise(done => run.push(() => done(one())))); });
  });
  await mini('마지막 목적지', { final: { at: [100, 60], name: '남산타워' }, windowIdle: false }, async t => { t.row('안', () => { t.rest(); t.at(200); }); t.row('멀리', () => { tank.position.x = -5000; tank.position.z = 9000; t.at(200); }); t.row('아래', () => { tank.position.z = -9000; t.at(200); }); t.row('기다리며 치움', () => t.field.tiles.clear()); const lost = t.tile('바', [0, 0]); t.row('새 조각', () => t.field.mapOpened(lost)); await t.after('사라진 조각 미리', () => t.field.prepareMiniMap(lost, async run => run())); t.field.mapOpened(lost); });

  async function large(name, { argos = false, map = raster }, act) {
    fresh();
    const place = (id, label, x, z, more) => ({ id, name: label, at: [x, z], ...more }), final = place('n', '남산타워', 900, 700, { final: true, tier: 'CORE' });
    const presets = argos ? [place('a', '광화문', -600, -300, { tier: 'CORE' }), place('b', '서울역', 200, -500, { tier: 'TRANSIT' }), place('c', '한강 다리', 500, 100, { tier: 'PASS_THROUGH' }), final] : [place(undefined, '송정동', -700, -400), place(undefined, '태전동', 600, 300)];
    if (!argos) for (const each of presets) delete each.id;
    const plans = [{ id: 'short', label: '짧은 길', stops: [presets[0], final] }, { id: 'long', label: '긴 길', stops: [presets[0], presets[1], presets[2] ?? presets[0], final] }];
    const been = new Set(), button = new El('button'), asked = [];
    const request = (stops, answer) => { wrote('시킴 길찾기', stops.map(stop => stop.name || stop.at)); asked.push(answer); };
    const nav = { map, grid: [10, 20], stops: argos ? plans[0].stops.slice() : [], paths: [], cursor: 0, remaining: 1200, followingMetres: 800,
      preview: request,
      // 작업 스레드에 보낸 거리 요청은 취소 뒤에도 응답할 수 있다.
      previewDistance(stops, answer) { request(stops, (_, length) => answer(length)); },
      showLargeMap(draw) { wrote('시킴 지도'); this.onMap = draw; if (map) draw(map); },
      releaseLargePicture() { wrote('큰 지도 그림 놓음'); } };
    let active = 'short';
    const routes = { set(stops, plan) { wrote('시킴 목적지', stops.map(stop => stop.name || stop.at), plan); }, departing: stops => { wrote('시킴 고른 길', stops.length); return stops; }, chosen: () => active };
    let far = '서쪽동';
    const spot = (x, z) => Math.abs(x) > 1500 ? '' : x < 0 ? far : z < 0 ? '북동' : '남동';
    const shown = largeMap(nav, button, spot, (x, z) => Math.abs(x) < 1800 && Math.abs(z) < 700, routes, contacts, [{ name: '한강', kind: 'river', x: 0, z: 400 }, { name: '국회의사당', kind: 'gate', x: -300, z: 200 }], presets, argos ? { plans, final, candidates: presets } : undefined, argos ? id => been.has(id) : undefined);
    const dialog = hud.childNodes.at(-1), sheet = dialog.querySelector('canvas'), [clear, go] = dialog.querySelectorAll('button').filter(each => ['경유지 지우기', '출발'].includes(each.dataset.say)), output = dialog.querySelector('output'), choices = dialog.querySelectorAll('.battle-route-plans button');
    // 창을 펼치면 open 이 서고, 닫으면 내려간다.
    dialog.self.showModal = () => { wrote(dialog.path(), '펼침'); dialog.self.open = true; }; dialog.self.close = () => { wrote(dialog.path(), '닫음'); dialog.self.open = false; dialog.dispatchEvent(new Event('close')); };
    sheet.self.clientWidth = 800; sheet.self.clientHeight = 600;
    const backdrop = backdrops.at(-1);
    const pixels = () => [sheet.self.width, sheet.self.height, backdrop.width, backdrop.height];
    assert.deepEqual(pixels(), [0, 0, 0, 0]);
    row(name, '붙임');
    const touch = (type, x, y, more = {}) => { const event = Object.assign(new Event(type, { cancelable: true }), { button: 0, pointerId: 1, clientX: 100 + x, clientY: 50 + y, offsetX: x, offsetY: y, ...more }); sheet.dispatchEvent(event); if (event.defaultPrevented) wrote('기본 동작 막음'); };
    await act({ nav, shown, dialog, sheet, clear, go, choices, touch, been, presets, plans, final, asked, pixels,
      rename(value) { far = value; },
      row: (label, run) => { run?.(); row(name, label, `${told(output.textContent ?? '')} | `); }, open() { button.send('click'); }, resize(w, h) { if (w) { sheet.self.clientWidth = w; sheet.self.clientHeight = h; box = { ...box, width: w, height: h, right: 100 + w, bottom: 50 + h }; } for (const each of watchers) each(); },
      tap(x, y, more) { touch('pointerdown', x, y, more); touch('pointerup', x, y, more); }, drag(points, end = 'pointerup', more) { touch('pointerdown', ...points[0], more); for (const point of points.slice(1)) touch('pointermove', ...point, more); touch(end, ...points.at(-1), more); },
      answer(length = 4200) { for (const each of asked.splice(0)) each([[[0, 0], [80, 40], [300, 90]], [[300, 90], [400, 300]]], length); }, wait() { const run = [...timers.values()]; timers.clear(); for (const each of run) each(); }, plan(id) { active = id; }, at(ms) { now += ms; shown.draw(now); } });
    shown.dispose(); row(name, '치움');
  }
  /** 지도 위 한 곳의 화면 자리. 광주 지도는 온 도시를 맞춰 펼친다. */
  await large('광주', {}, t => {
    t.row('닫힌 채', () => { t.resize(); t.at(200); t.shown.dongs([{ id: 3, name: '송정동', x: 0, z: 0, span: 400 }]); t.shown.current(3, '송정동'); t.shown.roads({ paths: new Path2D('길'), bridges: [{ name: '다리', x: 100, z: 100, span: 300 }] }); t.shown.close(); });
    t.row('엶', () => t.open()); t.row('또 엶', () => t.open()); t.row('크기', () => t.resize()); t.row('곧 그림', () => t.at(50)); t.row('0.1초', () => t.at(60));
    t.row('찍음', () => t.tap(300, 200)); t.row('길', () => t.answer()); t.row('둘째', () => t.tap(520, 260)); t.row('늦은 답', () => { const [old] = t.asked; t.tap(600, 420); old([], 1); }); t.row('답', () => t.answer(7300)); t.row('길 없음', () => { t.tap(430, 330); t.answer(NaN); });
    t.row('고른 곳', () => t.tap(270, 225)); t.row('지도 밖', () => t.tap(10, 10)); t.row('다른 단추', () => t.tap(300, 200, { button: 2 }));
    t.row('위에 둠', () => { t.touch('pointermove', 310, 205); t.at(120); }); t.row('모서리', () => { t.touch('pointermove', 795, 5); t.at(120); }); t.row('밖으로', () => { t.touch('pointermove', 900, 5); t.at(120); }); t.row('떠남', () => { t.touch('pointermove', 310, 205); t.touch('pointerleave'); t.at(120); });
    t.row('이름이 바뀜', () => { t.rename('먼 서쪽동'); t.shown.dongs([]); t.rename('서쪽동'); }); t.row('같은 자리의 새 그림', () => { t.resize(); t.nav.onMap({ ...raster, large: '새 큰 도시' }); }); t.row('옆으로만', () => t.drag([[300, 200], [340, 200]])); t.row('위쪽 핀', () => { t.resize(); for (let i = 0; i < 14; i++) t.drag([[300, 200], [300, 165]]); });
    t.row('밂', () => t.drag([[300, 200], [302, 201], [340, 260], [380, 300]])); t.row('굴림', () => t.touch('wheel', 200, 150, { deltaY: -600 })); t.row('많이 굴림', () => t.touch('wheel', 200, 150, { deltaY: -9000 })); t.row('줄임', () => t.touch('wheel', 200, 150, { deltaY: 90000 }));
    t.row('두 손가락', () => { t.touch('pointerdown', 200, 200); t.touch('pointerdown', 400, 200, { pointerId: 2 }); t.touch('pointerdown', 500, 200, { pointerId: 3 }); t.touch('pointermove', 460, 230, { pointerId: 2 }); t.touch('pointermove', 180, 190); }); t.row('하나 끊김', () => { t.touch('pointerdown', 460, 230, { pointerId: 2 }); t.touch('pointercancel', 460, 230, { pointerId: 2 }); t.touch('pointerdown', 460, 230, { pointerId: 2 }); }); t.row('하나 뗌', () => t.touch('pointerup', 460, 230, { pointerId: 2 })); t.row('다 뗌', () => t.touch('pointerup', 180, 190)); t.row('모르는 손가락', () => t.touch('pointerup', 1, 1, { pointerId: 8 })); t.row('끊김', () => t.drag([[300, 200], [301, 200]], 'pointercancel')); t.row('밖에서 뗌', () => { t.touch('pointerdown', 300, 200); t.touch('pointerup', 950, 200); });
    t.row('두 손가락으로 톡', () => { t.touch('pointerdown', 300, 200); t.touch('pointerdown', 400, 200, { pointerId: 2 }); t.touch('pointerup', 400, 200, { pointerId: 2 }); t.touch('pointerup', 300, 200); }); t.row('겹친 두 손가락', () => { t.touch('pointerdown', 300, 200); t.touch('pointerdown', 300, 200, { pointerId: 2 }); t.touch('pointermove', 340, 220, { pointerId: 2 }); t.touch('pointerup', 340, 220, { pointerId: 2 }); t.touch('pointerup', 300, 200); });
    t.row('오른쪽 누름', () => t.touch('contextmenu', 300, 200)); t.row('새 도시 그림', () => t.nav.onMap({ ...raster, bounds: [-1000, -1500, 2000, 1500] })); t.row('현재 동', () => t.shown.current(4, '태전동')); t.row('동 이름', () => t.shown.dongs([])); t.row('도로', () => { t.shown.roads({ paths: new Path2D('새 길'), bridges: [] }); t.at(120); });
    t.row('출발', () => t.go.press()); t.row('닫힌 답', () => t.answer()); t.row('다시 엶', () => { t.nav.stops = t.presets.map(place => ({ ...place })); t.open(); t.resize(); }); t.row('고치기 전 찍음', () => { t.tap(400, 300); t.answer(); }); t.row('지움', () => t.clear.press()); t.row('바깥 누름', () => t.dialog.dispatchEvent(new Event('click'))); t.row('작은 화면', () => { t.open(); t.resize(200, 90); t.at(120); }); t.row('밀다 닫음', () => { t.touch('pointerdown', 50, 40); t.touch('pointermove', 80, 60); t.shown.close(); t.open(); t.touch('pointermove', 120, 70); t.at(120); t.touch('pointerup', 80, 60); }); t.row('올려 두고 닫음', () => { t.touch('pointermove', 90, 30); t.shown.close(); t.open(); t.at(120); });
  });
  await large('그림 없는 광주', { map: null }, t => {
    t.row('엶', () => { t.open(); t.resize(); assert.deepEqual(t.pixels(), [0, 0, 0, 0]); });
    t.row('찍음', () => t.tap(300, 200));
    t.row('도시 그림', () => { t.nav.onMap(raster); assert.deepEqual(t.pixels(), [1600, 1200, 1600, 1200]); });
    t.row('찍힘', () => t.tap(300, 200));
    const old = t.nav.onMap;
    t.row('닫고 도시 그림', () => { t.shown.close(); old(raster); assert.deepEqual(t.pixels(), [0, 0, 0, 0]); });
    t.row('다시 열고 늦은 그림', () => { t.open(); old(raster); assert.deepEqual(t.pixels(), [0, 0, 0, 0]); });
    t.row('다시 그린 도시', () => { t.nav.onMap(raster); assert.deepEqual(t.pixels(), [1600, 1200, 1600, 1200]); });
    t.row('창에서 닫음', () => { t.dialog.self.close(); assert.deepEqual(t.pixels(), [0, 0, 0, 0]); });
  });
  await large('아르고스', { argos: true }, t => {
    const at = stop => { const [x, z] = stop.at, k = t.view; return [(x - k.x) * k.scale, (z - k.z) * k.scale]; };
    // 큰 지도가 맞춘 배율: 전차와 갈 곳이 모두 들어온다.
    const far = Math.min(700 / 1500, 500 / 1200); t.view = { scale: far, x: 150 - 400 / far, z: 100 - 300 / far };
    t.row('엶', () => { t.shown.current(1, '중구'); t.open(); }); t.row('크기', () => t.resize()); t.row('길이', () => t.answer(5400)); t.row('가는 중', () => { t.nav.paths = [[[0, 0], [100, 50], [900, 700]]]; t.nav.cursor = 1; t.at(120); });
    t.row('들른 곳', () => { t.been.add('a'); t.at(120); }); t.row('갈 곳이 바뀜', () => { t.nav.stops = t.plans[1].stops.slice(1); t.plan('long'); t.at(5); }); t.row('곧', () => t.at(5));
    t.row('긴 길 고름', () => t.choices[1].press()); t.row('답', () => t.answer()); t.row('짧은 길 고름', () => t.choices[0].press()); t.row('긴 길로', () => { t.been.clear(); t.choices[1].press(); t.answer(); });
    t.row('서울역을 누름', () => t.touch('pointerdown', ...at(t.presets[1]))); t.row('길게', () => t.wait()); t.row('뗌', () => { t.touch('pointermove', 5, 5); t.touch('pointerup', ...at(t.presets[1])); }); t.row('짧게 누름', () => t.tap(...at(t.presets[0])));
    t.row('빈 곳을 찍음', () => t.tap(320, 420)); t.row('답 둘', () => t.answer()); t.row('찍은 핀을 끎', () => t.drag([[320, 420], [330, 400], [360, 350]])); t.row('핀을 밖으로', () => t.drag([[360, 350], [380, 330], [900, 330]])); t.row('핀 위에 얹음', () => { const [x, y] = at(t.presets[0]); t.drag([[360, 350], [340, 300], [x, y]]); });
    t.row('장소를 끎', () => { const [x, y] = at(t.presets[0]); t.drag([[x, y], [x + 30, y + 30], [x + 90, y + 100]]); }); t.row('장소 위에 얹음', () => { const [x, y] = at(t.presets[0]); t.drag([[x, y], [x + 30, y + 30], at(t.presets[2])]); }); t.row('마지막을 끎', () => { const [x, y] = at(t.final); t.drag([[x, y], [x - 30, y - 30], [x - 90, y - 60]]); }); t.row('마지막을 길게', () => { t.touch('pointerdown', ...at(t.final)); t.wait(); t.touch('pointerup', ...at(t.final)); });
    t.row('끌다 끊김', () => { const [x, y] = at(t.presets[0]); t.drag([[x, y], [x + 30, y + 30]], 'pointercancel'); }); t.row('조금 떨림', () => { const [x, y] = at(t.presets[0]); t.touch('pointerdown', x, y); t.touch('pointermove', x + 3, y + 2); }); t.row('떨리다 길게', () => { t.wait(); t.touch('pointerup', ...at(t.presets[0])); }); t.row('두 손가락', () => { t.touch('pointerdown', ...at(t.presets[2])); t.touch('pointerdown', 100, 100, { pointerId: 2 }); t.wait(); t.touch('pointermove', 60, 60, { pointerId: 2 }); t.touch('pointerup', 60, 60, { pointerId: 2 }); t.touch('pointerup', 300, 300); });
    t.row('오른쪽 누름', () => t.touch('contextmenu', 300, 200)); t.row('고른 길에서 조금 끎', () => { t.choices[1].press(); const [x, y] = at(t.presets[0]); t.drag([[x, y], [x + 7, y + 6], [x + 9, y + 4]]); }); t.row('고른 길에 더함', () => t.tap(320, 420)); t.row('핀 머리', () => t.drag([[320, 390], [340, 380], [360, 380]])); t.row('핀에서 40', () => t.tap(320 + 80, 400)); t.row('핀을 땅 밖으로', () => t.drag([[400, 400], [420, 440], [420, 590]])); t.row('들른 뒤 고른 길로 출발', () => { t.been.add('a'); t.choices[1].press(); t.go.press(); t.been.clear(); });
    t.row('늦은 길이', () => {
      t.asked.length = 0;
      t.open();
      const old = t.asked.splice(0), labels = () => t.choices.map(choice => choice.querySelector('small').textContent);
      assert.equal(old.length, t.choices.length);
      t.shown.close(); t.open();
      const before = labels();
      for (const answer of old) answer([], 99000);
      assert.deepEqual(labels(), before);
      t.answer(); t.resize();
    });
    t.row('누른 채 닫음', () => { t.touch('pointerdown', ...at(t.presets[1])); t.shown.close(); t.wait(); t.open(); });
    t.row('추천 장소를 찍음', () => t.nav.onMap(raster)); t.row('찍음', () => t.tap(...at(t.presets[1]))); t.row('지움', () => { t.clear.press(); t.answer(); }); t.row('출발', () => t.go.press()); t.row('다시 엶', () => { t.open(); t.resize(); }); t.row('그대로 출발', () => t.go.press()); t.row('골라 출발', () => { t.open(); t.choices[0].press(); t.go.press(); }); t.row('누른 채 치움', () => { t.open(); t.resize(); t.touch('pointerdown', ...at(t.presets[1])); });
  });
  await large('갈 곳 없는 아르고스', { argos: true }, t => { t.nav.stops = []; t.row('엶', () => { t.open(); t.resize(); }); });
  performance.now = clock; delete El.prototype.getContext; delete El.prototype.getBoundingClientRect;
  for (const key in fake) if (kept[key]) Object.defineProperty(globalThis, key, kept[key]); else delete globalThis[key];
  return lines.join('\n') + '\n';
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('golden.txt', import.meta.url), await sessions());
