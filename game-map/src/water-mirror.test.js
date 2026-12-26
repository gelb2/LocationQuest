import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { waterMirror } from './world-real/water-mirror.js';

const gl = { createQuery: () => ({}), beginQuery() {}, endQuery() {}, deleteQuery() {}, getQueryParameter: () => false };
/** 카메라는 원점의 물을 북쪽에서 내려다본다. 조각은 가운데 자리(m)와 물의 갈래로 적는다. */
function site(spots, water, broken) {
  const box = new THREE.Box3(new THREE.Vector3(-30, -1, -30), new THREE.Vector3(30, 0, 30)), wet = { box, area: 3600, level: 12 };
  const tiles = spots.map((offset, at) => ({ offset, group: { visible: true }, river: water === 'river' && !at, waterBoxes: [wet], streams: water === 'stream' && !at ? [wet] : undefined }));
  const camera = new THREE.PerspectiveCamera(50, 1.5, 1, 4000); camera.position.set(0, 20, 60); camera.lookAt(0, 0, 0);
  const cast = () => {}, renderer = { shadowMap: { render: cast } }, drawn = [];
  const mirror = { draw(...args) { if (broken) throw new Error('그림 실패'); drawn.push({ shown: tiles.map(tile => tile.group.visible), y: Math.round(args[4] * 100) / 100, stream: args[6] ?? false, shadows: renderer.shadowMap.render === cast }); } };
  const waters = waterMirror(gl, { mirror, tiles: () => tiles, reach: 2000, riverLevel: () => 2 });
  return { tiles, drawn, renderer, cast, frame: () => waters.draw(renderer, {}, camera, { x: 0, z: 0 }, true) };
}
const around = [[0, 0], [960, 0], [1920, 0], [1920, 1920], [0, -960]];

test('하천의 거울은 480m 밖 조각을 빼고 그린 뒤 그대로 돌려놓는다', () => {
  const { tiles, drawn, frame } = site(around, 'stream');
  tiles[4].group.visible = false;
  frame();
  assert.deepEqual(drawn, [{ shown: [true, true, false, false, false], y: 12.07, stream: true, shadows: false }]);
  assert.deepEqual(tiles.map(tile => tile.group.visible), [true, true, true, true, false]);
});

test('강의 거울은 모든 조각을 그리고 그림자도 그 자리에서 그린다', () => {
  const { drawn, frame } = site(around, 'river');
  frame();
  assert.deepEqual(drawn, [{ shown: [true, true, true, true, true], y: 2.07, stream: false, shadows: true }]);
});

test('거울이 실패해도 조각과 그림자를 돌려놓는다', () => {
  const { tiles, renderer, cast, frame } = site(around, 'stream', true);
  assert.throws(frame, /그림 실패/);
  assert.ok(tiles.every(tile => tile.group.visible));
  assert.equal(renderer.shadowMap.render, cast);
});

test('하천의 거울은 가까워도 두 장에 한 번, 강은 매 장 그린다', () => {
  for (const [water, count] of [['stream', 5], ['river', 10]]) {
    const { drawn, frame } = site(around, water);
    for (let i = 0; i < 10; i++) frame();
    assert.equal(drawn.length, count, water);
  }
});
