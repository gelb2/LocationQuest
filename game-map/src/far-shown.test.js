// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as stream from './world-real/tile-stream.js';
import { boxPick, cityReach } from './world-real/far-ground.js';

test('탐색에서 둘레의 조각이 다 서면 먼 땅과 상자를 끈다', () => {
  // three.js 는 visible 이 false 일 때만 건너뛴다. undefined 면 묵은 가림 값으로 계속 그린다.
  assert.equal(stream.farShown({ far: {}, above: false, missing: false, battle: undefined, since: 0 }), false);
  assert.equal(stream.farShown({ far: undefined, above: true, missing: true, battle: undefined, since: 0 }), false);
});

test('위에서 보거나 조각이 모자라면 먼 땅을 그리고, 전투는 잠깐 더 그린다', () => {
  const at = more => stream.farShown({ far: {}, above: false, missing: false, battle: undefined, since: 9, ...more });
  assert.equal(at({ above: true }), true);
  assert.equal(at({ missing: true }), true);
  assert.equal(at({ battle: {}, since: 1 }), true);
  assert.equal(at({ battle: {}, since: 2 }), false);
});

test('지도는 이 값으로 먼 땅, 한강, 먼 명소를 켜고 끈다', () => {
  const world = readFileSync(new URL('./world-real/tile-world.js', import.meta.url), 'utf8');
  assert.match(world, /const shown = farShown\(\{ far, above, missing, battle: battleView, since: seconds - farSeen \}\)/);
});

// 보는 지점의 조각을 가운데로 한 5 × 5 칸. `stands` 는 칸의 가운데에 선 조각이 있는지 답한다.
const size = 960, corner = [-2 * size, -2 * size];
const look = (target, end, stands) => stream.farCells({ corner, cells: 0, missing: false }, target, size, end, stands);
const away = (x, z, target) => Math.hypot(Math.max(0, Math.abs(x - target.x) - size / 2), Math.max(0, Math.abs(z - target.z) - size / 2));

test('휴대폰은 받는 440m 안의 조각이 다 서도 그리는 끝 800m 안이 비면 먼 땅을 그린다', () => {
  const { open } = stream.tileReach(true, { battle: true }), end = 800;
  let empty = 0;
  for (let x = 40; x < size; x += 80) for (let z = 40; z < size; z += 80) {
    const target = { x, z }, stands = (cx, cz) => away(cx, cz, target) < open;
    const { missing } = look(target, end, stands);
    // 가장 가까운 비어 있는 칸은 네 변 가운데 하나의 너머에 있다.
    const bare = [x, z, size - x, size - z].some(d => d >= open && d < end) ||
      [[x, z], [size - x, z], [x, size - z], [size - x, size - z]].some(([a, b]) => Math.hypot(a, b) >= open && Math.hypot(a, b) < end);
    assert.equal(missing, bare, `${x}, ${z}`);
    empty += bare;
  }
  assert.ok(empty > 100, '받는 거리와 그리는 끝 사이가 비는 자리가 없으면 이 시험은 아무것도 보지 못한다');
});

test('그리는 끝 안의 조각이 다 서면 먼 땅을 끈다', () => {
  const target = { x: 480, z: 480 };
  assert.equal(look(target, 1600, () => true).missing, false);
  assert.equal(look(target, 800, (x, z) => away(x, z, target) < 820).missing, false);
  assert.equal(look(target, 800, (x, z) => x === 480 && z === 480).missing, true);
});

test('서울 가장자리에서는 조각이 없는 도시 밖도 먼 땅이 메운다', () => {
  // 위례 가장자리: 보는 지점의 서쪽 칸들이 도시 밖이고, 도시 안의 조각은 다 섰다.
  const view = look({ x: 480, z: 480 }, 800, x => x >= 0);
  const west = [0, 1, 2, 3, 4].reduce((bits, row) => bits | 3 << row * 5, 0);
  assert.equal(view.missing, true);
  assert.equal(view.cells & west, 0, '비운 칸만 먼 땅과 상자가 그려진다');
  assert.equal(view.cells | west, 2 ** 25 - 1);
  const world = readFileSync(new URL('./world-real/tile-world.js', import.meta.url), 'utf8');
  assert.doesNotMatch(world, /filled/, '도시 밖을 메운 칸으로 넘기면 그 자리가 빈다');
});

test('땅에서 볼 때 고른 상자는 다시 고르기 전까지 240m를 가도 그리는 끝까지 닿는다', () => {
  assert.ok(boxPick({ outer: 800, battle: false, touch: true }) >= 800 + 240);
  assert.ok(boxPick({ outer: 800, battle: true, touch: true }) >= 800 + 240);
  assert.equal(boxPick({ outer: 1e9, battle: false, touch: true }), 1e9);
  assert.equal(boxPick({ outer: 800, battle: true, touch: false }), 1850);
});

test('전투에서 돌아온 탐색도 하늘에서 내려온 탐색과 같이 위에서 보는 시점이다', () => {
  const map = readFileSync(new URL('./world-real/map.js', import.meta.url), 'utf8');
  const back = map.slice(map.indexOf('function returnView()'), map.indexOf('return { eye, target };'));
  assert.match(back, /eye\.userData\.mapAerial = true;/, '달리는 동안 준비하는 첫 그림도 같은 시점이다');
  assert.match(map, /cameras\.adopt\(eye, target, true\);/);
});

test('위에서 볼 때 먼 명소는 먼 건물 상자와 같은 거리까지 선다', () => {
  assert.equal(cityReach, 15500);
  const world = readFileSync(new URL('./world-real/tile-world.js', import.meta.url), 'utf8');
  assert.match(world, /landmarksFar\.update\(target, drawn, above \? cityReach : end,/);
});
