// 정본: [지도 조작](../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
import * as rule from './world-real/camera/explore-zoom.js';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { mappedCamera } from './world-real/camera.js';
import { farthest, nearest, wholeDistance } from './world-real/camera/explore-zoom.js';

Object.assign(globalThis, { innerWidth: 1280, innerHeight: 800 });

function overMap(reach = 5000, options) {
  const canvas = Object.assign(new EventTarget(), { ownerDocument: new EventTarget(), style: {}, clientWidth: 1280, clientHeight: 800,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) });
  const view = mappedCamera(canvas, [-reach, -reach, reach, reach], { rule, narrow: false, reduced: true, ground: () => 11, changed() {}, ...options });
  view.resize(1280, 800);
  return { canvas, view };
}

test('시점 복귀는 마지막에 고른 구역으로 가고, 지점만 옮겨 본 것은 구역을 바꾸지 않는다', () => {
  const { view } = overMap(), seen = () => [view.target.x, view.target.z];
  view.reset();
  view.moveTo([900, 700]);
  view.reset();
  assert.deepEqual(seen(), [0, 0], '주소의 지점으로 연 지도는 그 구역으로 돌아간다');
  view.moveTo([3000, -4000], true);
  view.focus({ point: [3200, -3900], baseY: 11 });
  view.reset();
  assert.deepEqual(seen(), [3000, -4000]);
  view.dispose();
  const source = name => readFileSync(new URL(name, import.meta.url), 'utf8');
  assert.match(source('./explore/index.js'), /map\.moveTo\(.+, \[\(west \+ east\) \/ 2 \+ dx, \(north \+ south\) \/ 2 \+ dz\]\);/);
  assert.match(source('./mapped/opening/index.js'), /moveTo\(data, at\) \{ now\.data = data; now\.renderer\.moveTo\(data\.places\.landmarks, at, true\);/);
});

/** 자유모드로 들어오는 길. 서울 종로구와 같은 넓이의 지도다. */
const span = 1236, ends = { near: nearest, far: farthest(span, 1.6) };
const ways = {
  '처음부터 둘러보기로 연 지도': view => view.reset(),
  '첫 화면의 비행에서 내려앉음': view => taken(view, [0, 300, 270], 47),
  '전투에서 나옴': view => taken(view, [90, 360, -132], 53),
  '낮게 나는 전투에서 나옴': view => taken(view, [8, 16, 34], 60),
  '다른 동네로 옮김': view => { taken(view, [90, 360, -132], 53); view.moveTo([300, -200]); },
  '장소를 고름': view => view.focus({ point: [40, 60], baseY: 11 }),
  '가까이 보기': view => view.detailView(),
};
function taken(view, eye, fov) {
  const seen = new PerspectiveCamera(fov, 1.6, .8, 9500), target = new Vector3(0, 11, 0);
  seen.position.set(...eye).add(target);
  view.adopt(seen, target, true);
  return seen;
}
const spin = (canvas, deltaY, clientX = 640, clientY = 400) => canvas.dispatchEvent(Object.assign(new Event('wheel', { cancelable: true }), { deltaY, deltaMode: 0, clientX, clientY, ctrlKey: false }));

test('어디로 들어왔든 골목에서 동네 전체까지 같은 한계로 확대하고 축소한다', () => {
  for (const reduced of [true, false]) for (const [name, enter] of Object.entries(ways)) {
    const { canvas, view } = overMap(span / 2, { free: true, reduced }), away = () => view.camera.position.distanceTo(view.target);
    let now = 0;
    const turn = deltaY => { for (let i = 0; i < 120; i++) { spin(canvas, deltaY); view.update(now += 16); } for (let i = 0; i < 60; i++) view.update(now += 16); };
    view.reset();
    enter(view);
    turn(240);
    assert.ok(Math.abs(away() - ends.far) < 1, `${name}: ${away()}m까지 물러났다`);
    assert.ok(view.camera.isPerspectiveCamera && view.camera.fov === 47 && view.camera.zoom === 1, `${name}: 화각 ${view.camera.fov}`);
    turn(-240);
    assert.ok(Math.abs(away() - ends.near) < .1, `${name}: ${away()}m까지 다가갔다`);
    turn(240);
    assert.ok(Math.abs(away() - ends.far) < 1, `${name}: 다시 ${away()}m까지 물러났다`);
    assert.ok(away() >= wholeDistance(span, 1.6), '시점 복귀보다 좁게 멈추지 않는다');
    view.dispose();
  }
});

test('전투와 비행에서 이어받는 것은 자리와 보는 방향이고, 화각은 짧게 자유모드의 값으로 옮긴다', () => {
  for (const [eye, fov] of [[[0, 300, 270], 47], [[90, 360, -132], 53], [[8, 16, 34], 60]]) {
    const { view } = overMap(span / 2, { free: true, reduced: false });
    view.reset();
    const { position } = taken(view, eye, fov), toward = () => view.camera.position.clone().sub(view.target).normalize(), way = toward();
    assert.ok(view.camera.position.distanceTo(position) < 1e-6, '이어받은 자리에서 시작한다');
    assert.equal(view.camera.fov, fov);
    let last = fov;
    for (let now = 0; now <= 480; now += 16) {
      view.update(now);
      assert.ok(Math.abs(view.camera.fov - last) < 1.5, `한 장에 화각이 ${last}에서 ${view.camera.fov}로 튀었다`);
      last = view.camera.fov;
    }
    assert.equal(last, 47);
    assert.ok(view.camera.position.distanceTo(position) < 1e-6 && toward().distanceTo(way) < 1e-6, '화각을 옮기는 동안 자리와 방향은 그대로다');
    view.dispose();
  }
});

test('확대하면 커서가 가리킨 땅으로 다가가고, 축소해도 그 땅이 화면의 그 자리에 남는다', () => {
  const { canvas, view } = overMap(span / 2, { free: true, reduced: true }), at = [900, 520];
  view.reset();
  /** 화면의 `at` 이 가리키는 땅. */
  const under = () => {
    const { camera } = view;
    camera.lookAt(view.target); camera.updateMatrixWorld();
    const ray = new Vector3(at[0] / 640 - 1, 1 - at[1] / 400, .5).unproject(camera).sub(camera.position);
    return camera.position.clone().addScaledVector(ray, (11 - camera.position.y) / ray.y);
  };
  const place = under(), from = view.target.distanceTo(place);
  for (let i = 0; i < 14; i++) spin(canvas, -120, ...at);
  assert.ok(under().distanceTo(place) < 3, `가리킨 땅이 ${under().distanceTo(place)}m 밀렸다`);
  assert.ok(view.target.distanceTo(place) < from * .25, '보는 곳이 가리킨 땅으로 다가간다');
  for (let i = 0; i < 14; i++) spin(canvas, 120, ...at);
  assert.ok(under().distanceTo(place) < 6, `축소하며 ${under().distanceTo(place)}m 밀렸다`);
  view.dispose();
});

test('물러날수록 내려다보는 쪽으로 서서 가장 먼 곳에서도 화면 위 끝에 땅이 있다', () => {
  for (const [width, height] of [[1280, 800], [600, 900]]) {
    const { canvas, view } = overMap(span / 2, { free: true, reduced: true });
    view.resize(width, height);
    view.reset();
    taken(view, [0, 20, 200], 53);
    for (let i = 0; i < 120; i++) { spin(canvas, 240); view.update(i * 16); }
    const { camera, target } = view, away = camera.position.clone().sub(target), lean = Math.asin(away.y / away.length()) * 180 / Math.PI;
    assert.ok(lean - camera.fov / 2 > 9.9, `화면 위 끝이 지평선 아래 ${lean - camera.fov / 2}도다`);
    view.dispose();
  }
});

test('자유모드의 확대 규칙과 전투의 시점은 서로 가져다 쓰지 않는다', () => {
  const root = new URL('../../', import.meta.url), files = folder => readdirSync(new URL(folder, root), { recursive: true }).filter(name => name.endsWith('.js') && !name.endsWith('.test.js')).map(name => folder + name);
  const imported = file => [...readFileSync(new URL(file, root), 'utf8').matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g)].map(([, to]) => new URL(to, new URL(file, root)).pathname);
  const rules = new URL('game-map/src/world-real/camera/', root).pathname;
  const battle = [...files('game-mode/src/'), ...files('game-map/src/battle/')];
  assert.ok(battle.length > 100);
  for (const file of battle) assert.ok(!imported(file).some(to => to.startsWith(rules) && !to.endsWith('/base-rule.js')), `${file}이 자유모드의 카메라를 가져온다`);
  const explore = ['game-map/src/world-real/camera.js', ...files('game-map/src/world-real/camera/')];
  assert.ok(explore.some(file => file.endsWith('explore-zoom.js')));
  for (const file of explore) for (const to of imported(file)) assert.ok(!/\/game-map\/src\/battle\/|\/game-mode\/src\/(?!landscape\.js$)/.test(to), `${file}이 전투의 ${to}를 가져온다`);
  assert.deepEqual(imported('game-map/src/world-real/camera/explore-zoom.js'), [rules + 'base-rule.js']);
  assert.deepEqual(imported('game-map/src/world-real/camera/base-rule.js'), []);
});

const box = (x0, z0, x1, z1, top) => ({ x0, z0, x1, z1, top });
/** 지붕만 있는 거리에서 가까이 보기를 연다. */
function amongRoofs(roofs, eye) {
  const canvas = Object.assign(new EventTarget(), { ownerDocument: new EventTarget(), style: {}, clientWidth: 1280, clientHeight: 800,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) });
  const roofAt = (x, z) => Math.max(-Infinity, ...roofs.filter(b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1).map(b => b.top));
  const view = mappedCamera(canvas, [-400, -400, 400, 400], { rule, narrow: false, reduced: true, free: true, ground: () => 15, roofAt, shot: () => ({ target: [0, 12.4, 0], eye }), changed() {} });
  view.resize(1280, 800);
  view.reset();
  view.detailView();
  let now = 0;
  const wheel = (deltaY, times) => { for (let i = 0; i < times; i++) { canvas.dispatchEvent(Object.assign(new Event('wheel', { cancelable: true }), { deltaY, deltaMode: 0, clientX: 640, clientY: 400, ctrlKey: false })); view.update(now += 16); } };
  return { view, wheel, roofAt, away: () => view.camera.position.distanceTo(view.target), step: () => view.update(now += 16) };
}

/** 800m 네모를 연 지도에서 물러나는 끝. */
const roofsEnd = farthest(800, 1.6);

test('가까이 보기에서 끝까지 확대한 뒤에도 동네 전체까지 물러나고, 눈이 건물 속에 남지 않는다', () => {
  const near = [-11.6, 26.6, -50.7];
  for (const [name, roofs, eye] of [
    ['43m 건물 안을 볼 때', [box(-60, -40, 60, 40, 58.5)], near], ['낮은 건물 안을 볼 때', [box(-60, -40, 60, 40, 25.1)], near],
    ['555m 타워 안을 볼 때', [box(-35, -35, 35, 35, 570)], near], ['눈도 타워 안에서 시작할 때', [box(-35, -35, 35, 35, 570)], [-5, 20, -12]],
    ['눈 뒤에 60m 건물이 있을 때', [box(-60, 20, 60, 60, 75)], [0, 16, 14]], ['눈 뒤에 555m 타워가 있을 때', [box(-35, 20, 35, 90, 570)], [0, 16, 14]],
    ['양쪽이 80m 건물인 골목', [box(-80, 8, 80, 60, 95), box(-80, -60, 80, -8, 95)], [0, 16, 6.5]], ['건물이 없을 때', [], [0, 26, 50]],
  ]) {
    const { view, wheel, roofAt, away } = amongRoofs(roofs, eye), { position } = view.camera;
    wheel(-300, 40);
    assert.ok(position.y > roofAt(position.x, position.z), `${name}: 확대한 눈이 지붕 아래에 있다`);
    wheel(300, 60);
    assert.ok(away() > roofsEnd - 1, `${name}: ${away().toFixed(1)}m에서 멈췄다`);
    view.dispose();
  }
});

test('위에서 보다가 사방이 막힌 골목의 자리를 주면 내려가서 멈춘다', () => {
  // 홍제천과 청계천에서 하늘 위 구도로 되돌아가 1km 높이에 머물던 자리다.
  const { view } = overMap(1440, { free: true, ground: () => 24, roofAt: (x, z) => Math.hypot(x, z) > 12 ? 84 : -Infinity });
  view.reset();
  const far = () => view.camera.position.distanceTo(view.target);
  assert.ok(far() > 1000, `처음 ${far()}`);
  view.restore({ close: true, target: [0, 24, 0], offset: [90, 40, 0] });
  for (let i = 0; i < 60; i++) view.update(i * 16.7);
  assert.ok(far() < 100, `준 뒤 ${far()}`);
  const { x, y, z } = view.camera.position;
  for (let i = 60; i < 90; i++) view.update(i * 16.7);
  assert.deepEqual(view.camera.position.toArray(), [x, y, z], '카메라가 멈춰 있다');
});

test('+ 와 − 단추는 어디서나 휠처럼 거리를 바꾼다', () => {
  const { view, away, step } = amongRoofs([], [0, 40, 90]), from = away(), { zoom } = view.camera;
  view.zoom(1.2);
  step();
  assert.ok(Math.abs(away() - from / 1.2) < .01 && view.camera.zoom === zoom);
  view.zoom(1 / 1.2);
  step();
  assert.ok(Math.abs(away() - from) < .01);
  for (let i = 0; i < 40; i++) view.zoom(1 / 1.2);
  step();
  assert.ok(Math.abs(away() - roofsEnd) < .01);
  view.reset();
  const wide = away();
  view.zoom(1.2);
  assert.ok(Math.abs(away() - wide / 1.2) < .01 && view.camera.zoom === 1);
  view.dispose();
});

test('전투에 화면을 넘긴 동안에는 휠이 지도 시점을 움직이지 않고, 돌아온 첫 장은 이어받은 자리 그대로다', () => {
  const { view, wheel, step } = amongRoofs([box(-60, -60, 60, -20, 75)], [0, 40, 14]);
  step();
  const before = view.camera.position.clone();
  view.release();
  wheel(300, 10);
  assert.ok(view.camera.position.distanceTo(before) < 1e-6, `휠에 ${view.camera.position.distanceTo(before)}m 움직였다`);
  const seen = new PerspectiveCamera(50, 1.6, .8, 9500), target = new Vector3(0, 12, 0);
  seen.position.set(120, 270, 160);
  view.adopt(seen, target, true);
  step();
  assert.ok(view.camera.position.distanceTo(seen.position) < 1e-6, `이어받은 자리에서 ${view.camera.position.distanceTo(seen.position)}m 벗어났다`);
  assert.equal(view.camera.fov, 47);
  view.dispose();
});

test('높고 낮은 건물이 빽빽한 거리 어디서든 확대는 물러나지 않고, 축소는 동네 전체까지 물러난다', () => {
  let seed = 5;
  const random = () => { seed = seed + 0x6D2B79F5 | 0; let v = Math.imul(seed ^ seed >>> 15, 1 | seed); v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v; return ((v ^ v >>> 14) >>> 0) / 4294967296; };
  for (let street = 0; street < 150; street++) {
    const roofs = Array.from({ length: 14 }, () => {
      const x = random() * 160 - 80, z = random() * 160 - 80;
      return box(x, z, x + 6 + random() * 34, z + 6 + random() * 34, 15 + (random() < .3 ? 60 + random() * 400 : 4 + random() * 40));
    });
    const turn = random() * Math.PI * 2, tilt = .3 + random() * 1.1, far = 40 + random() * 300;
    const { view, wheel, away, roofAt } = amongRoofs(roofs, [Math.sin(tilt) * Math.cos(turn) * far, 12.4 + Math.cos(tilt) * far, Math.sin(tilt) * Math.sin(turn) * far]);
    wheel(-240, 1);
    for (let i = 0, was = away(); i < 50; i++, was = away()) {
      wheel(-240, 1);
      assert.ok(away() < was + 3, `${street}번 거리에서 확대했는데 ${was}m에서 ${away()}m로 물러났다`);
    }
    wheel(240, 90);
    const { x, y, z } = view.camera.position;
    assert.ok(away() > roofsEnd - 1, `${street}번 거리에서 ${away()}m까지만 축소된다`);
    assert.ok(y > roofAt(x, z), `${street}번 거리에서 눈이 건물 속에 있다`);
    view.dispose();
  }
});
