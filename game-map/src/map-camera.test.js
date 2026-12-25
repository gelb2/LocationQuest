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
