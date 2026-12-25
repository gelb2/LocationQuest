// 정본: [지도 조작](../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { mappedCamera } from './world-real/camera.js';

function overMap(reach = 5000) {
  const canvas = Object.assign(new EventTarget(), { ownerDocument: new EventTarget(), style: {}, clientWidth: 1280, clientHeight: 800,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) });
  const view = mappedCamera(canvas, [-reach, -reach, reach, reach], { narrow: false, reduced: true, ground: () => 11, changed() {} });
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

test('첫 화면과 전투에서 이어받은 시점도 탐색의 거리와 기울기 안에서 움직인다', () => {
  for (const [eye, limit] of [[[150, 250, 200], 440], [[60, 560, 60], Math.hypot(60, 560, 60)]]) {
    const { canvas, view } = overMap(), away = () => view.camera.position.distanceTo(view.target);
    const seen = new PerspectiveCamera(47, 1.6, .8, 9500), target = new Vector3(0, 11, 0);
    seen.position.set(...eye).add(target);
    view.reset();
    view.adopt(seen, target);
    assert.ok(view.camera.position.distanceTo(seen.position) < 1e-6, '이어받은 자리에서 시작한다');
    for (let i = 0; i < 80; i++) {
      canvas.dispatchEvent(Object.assign(new Event('wheel', { cancelable: true }), { deltaY: 240, deltaMode: 0, clientX: 640, clientY: 400, ctrlKey: false }));
      view.update(i * 16);
    }
    assert.ok(Math.abs(away() - limit) < .01, `${away()}m까지 물러났다`);
    view.dispose();
  }
});

const box = (x0, z0, x1, z1, top) => ({ x0, z0, x1, z1, top });
/** 지붕만 있는 거리에서 가까이 보기를 연다. */
function amongRoofs(roofs, eye) {
  const canvas = Object.assign(new EventTarget(), { ownerDocument: new EventTarget(), style: {}, clientWidth: 1280, clientHeight: 800,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) });
  const roofAt = (x, z) => Math.max(-Infinity, ...roofs.filter(b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1).map(b => b.top));
  const view = mappedCamera(canvas, [-400, -400, 400, 400], { narrow: false, reduced: true, free: true, ground: () => 15, roofAt, shot: () => ({ target: [0, 12.4, 0], eye }), changed() {} });
  view.resize(1280, 800);
  view.reset();
  view.detailView();
  let now = 0;
  const wheel = (deltaY, times) => { for (let i = 0; i < times; i++) { canvas.dispatchEvent(Object.assign(new Event('wheel', { cancelable: true }), { deltaY, deltaMode: 0, clientX: 640, clientY: 400, ctrlKey: false })); view.update(now += 16); } };
  return { view, wheel, roofAt, away: () => view.camera.position.distanceTo(view.target), step: () => view.update(now += 16) };
}

test('가까이 보기에서 끝까지 확대한 뒤에도 440m까지 물러나고, 눈이 건물 속에 남지 않는다', () => {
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
    assert.ok(away() > 439, `${name}: ${away().toFixed(1)}m에서 멈췄다`);
    view.dispose();
  }
});

test('가까이 보기의 + 와 − 단추는 휠처럼 거리를 바꾸고, 위에서 볼 때는 배율을 바꾼다', () => {
  const { view, away, step } = amongRoofs([], [0, 40, 90]), from = away(), { zoom } = view.camera;
  view.zoom(1.2);
  step();
  assert.ok(Math.abs(away() - from / 1.2) < .01 && view.camera.zoom === zoom);
  view.zoom(1 / 1.2);
  step();
  assert.ok(Math.abs(away() - from) < .01);
  for (let i = 0; i < 40; i++) view.zoom(1 / 1.2);
  assert.ok(Math.abs(away() - 440) < .01);
  view.reset();
  const wide = view.camera.zoom;
  view.zoom(1.2);
  assert.ok(Math.abs(view.camera.zoom - wide * 1.2) < 1e-9);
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
  view.adopt(seen, target);
  step();
  assert.ok(view.camera.position.distanceTo(seen.position) < 1e-6, `이어받은 자리에서 ${view.camera.position.distanceTo(seen.position)}m 벗어났다`);
  assert.equal(view.camera.fov, 50);
  view.dispose();
});

test('높고 낮은 건물이 빽빽한 거리 어디서든 확대는 물러나지 않고, 축소는 440m까지 물러난다', () => {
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
    assert.ok(away() > 439, `${street}번 거리에서 ${away()}m까지만 축소된다`);
    assert.ok(y > roofAt(x, z), `${street}번 거리에서 눈이 건물 속에 있다`);
    view.dispose();
  }
});
