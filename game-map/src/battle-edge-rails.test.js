// 정본: [고가 선로](../../design/TERRAIN-DATA-CANON.md#고가-선로)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as THREE from 'three';

// 소리와 먼지만 격리한다. 끊긴 칸 위의 선로를 찾아 지우는 식은 실제 코드다.
const url = source => 'data:text/javascript,' + encodeURIComponent(source);
const stubs = new Map(Object.entries({
  'audio/index.js': 'export const audio = { playBuildingCollapse() {} };',
  'field/hook.js': 'export const field = {};',
  'src/late.js': 'export const late = {};',
  'tank/hull.js': 'export const tankRoot = { position: { x: 0, y: 0, z: 0 } };',
  'enemies/assets.js': 'export const crushedWrecks = [], enemies = [];',
  'world/buildings.js': 'export const rubbleMat = {}; export function spawnBuildingDebris() {} export function spawnFloorDust() {}',
}).map(([end, source]) => [end, url(source)]));
const fixture = registerHooks({
  resolve(id, context, next) {
    if (context.parentURL?.includes('/src/battle/')) for (const [end, stub] of stubs) if (id.endsWith('/' + end)) return { shortCircuit: true, url: stub };
    return next(id, context);
  },
});
const { wireHalts } = await import('./battle/halts.js');
fixture.deregister();
const { field } = await import(stubs.get('field/hook.js'));

/** 조각 하나와, 그 안에서 x 가 -500 에서 -400 까지 뻗은 선로 띠. */
function piece(id, offset, xs) {
  const at = new THREE.Float32BufferAttribute(xs.flatMap(x => [x, 10, 0, x + 1, 10, 0, x, 10, 1]), 3), group = new THREE.Group(), mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', at));
  mesh.geometry.userData.track = { start: 0, count: at.count, size: 3 };
  group.add(mesh);
  return { id, offset, group, at, left: () => xs.filter((_, i) => at.getY(i * 3) !== 0) };
}

test('조각 가장자리의 상판이 끊기면 옆 조각이 그린 선로도 지우고, 다시 지은 옆 조각에서도 지운다', () => {
  const xs = [-490, -480, -470, -450, -420], own = piece('0_0', [0, 0], [300, 465, 480]), next = piece('1_0', [960, 0], xs), far = piece('3_0', [2880, 0], xs);
  field.tiles = new Map([own, next, far].map(tile => [tile.id, tile]));
  const halts = wireHalts(() => {}), ring = [[460, -6], [492, -6], [492, 6], [460, 6], [460, -6]], b = { ring, holes: [], box: [460, -6, 492, 6], x: 476, z: 0, w: 32, d: 12, h: 1.8, baseY: 8, deckY: 10, state: 'ruined', bridge: { tile: own, strip: { rail: 1 }, split: true } };
  b.bridge.spans = [b];
  own.decks = [b.bridge];
  halts.under(b);
  assert.deepEqual(own.left(), [300]);
  assert.deepEqual(next.left(), [-450, -420]); // 960 - 490 = 470, 480, 490 이 끊긴 칸 위다.
  assert.deepEqual(far.left(), xs);
  const again = piece('1_0', [960, 0], xs);
  field.tiles.set('1_0', again);
  halts.join(again, again.group);
  assert.deepEqual(again.left(), [-450, -420]);
  // 전투를 다시 시작하면 옆 조각도 새로 짓는다.
  const rebuilt = new Set();
  halts.restore(rebuilt);
  assert.ok(rebuilt.has('1_0'));
});
