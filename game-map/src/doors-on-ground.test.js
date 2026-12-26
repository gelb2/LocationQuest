// 정본: [자료값과 표현값](../../design/TERRAIN-DATA-CANON.md#자료값과-표현값)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, MeshBasicMaterial } from 'three';
import { assembleFoundations } from './world-real/buildings.js';
import { doorSpot, groundFloorSteps } from './world-real/ground-floor.js';
import { drain } from './world-real/steps.js';
import { wallFrame } from './world-real/street-buildings/exterior-geometry.js';

const ring = [[0, 0], [14, 0], [14, 10], [0, 10], [0, 0]], walls = ring.slice(1).map((end, i) => wallFrame(ring[i], end)), half = wall => wall.length / 2;
const house = more => ({ id: 'a', sourceId: 'a', ring, holes: [], point: [7, 5], baseY: 0, heightM: 9, floors: 3, year: 1990, use: '단독주택', shops: [], ...more });
const scene = item => ({ structures: { buildings: [item] }, street: { roadSurfaces: [], parkingLots: [] }, mobility: { roads: [] } });
// 간판 글자는 이 시험이 보지 않는다. 빈 그림판으로 재질만 만들게 한다.
const pen = new Proxy({}, { get: (_, key) => key === 'measureText' ? () => ({ width: 10 }) : key === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}, set: () => true });
globalThis.document ??= { createElement: () => ({ getContext: () => pen }) };
/** 문과 가게 앞을 짓고, 키 1.9m가 넘는 조각의 밑이 땅에서 가장 많이 뜬 높이와 삼각형 수를 준다. */
function built(item, land) {
  const group = new Group();
  const { counts } = drain(groundFloorSteps(group, scene(item), land, new Set(), () => false));
  let gap = -Infinity, top = -Infinity;
  for (const { name, geometry: { attributes: { position: p } } } of group.children) if (name === 'Shop trims') for (let i = 0; i < p.count; i += 3) {
    const face = [0, 1, 2].map(k => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]), low = Math.min(...face.map(q => q[1])), high = Math.max(...face.map(q => q[1]));
    top = Math.max(top, high);
    // 2.66m 창살의 밑은 땅까지 내린 아래판이 가린다.
    if (high - low > 1.9 && Math.abs(high - low - 2.66) > .006) for (const [x, y, z] of face) if (y < low + .01) gap = Math.max(gap, y - land(x, z));
  }
  return { gap, top, counts };
}

test('평평한 땅에서는 설정이 가리킨 자리에 문이 선다', () => {
  const spot = doorSpot(walls, half, () => 0, 1.23, 2.75, 9);
  assert.deepEqual([spot.wall, spot.middle, spot.floor], [walls[0], 7, 0]);
});

test('비탈진 벽의 문은 땅에 닿는 벽으로 옮긴다', () => {
  // 땅이 동쪽으로 30% 오른다. 첫 벽(동서 방향)에는 평평한 자리가 없고 남북 벽은 평평하다.
  const land = x => x * .3, spot = doorSpot(walls, half, land, 1.23, 2.75, 9);
  assert.equal(spot.wall, walls[1]);
  assert.ok(Math.abs(spot.floor - land(14.3)) < 1e-9);
});

test('문이 설 자리가 없으면 문을 내지 않는다', () => {
  assert.equal(doorSpot(walls, half, (x, z) => x * .3 + z * .3, 1.23, 2.75, 20), undefined);
  assert.equal(doorSpot(walls, half, () => 8, 1.23, 2.75, 9), undefined);
});

for (const type of ['steel', 'glass', 'canopy', 'arch', 'gate', 'open', 'shutter']) test(`${type} 문은 비탈에서 땅에 닿고 지붕을 넘지 않는다`, () => {
  const item = house({ settings: { facade: {}, entrance: { type, wall: 0, at: .5 } } }), land = (x, z) => x * .25 - 1;
  const { gap, top, counts } = built(item, land);
  assert.ok(counts.withDoor === 1 || type === 'open' || type === 'shutter');
  assert.ok(gap <= .4, `${gap}`);
  assert.ok(top <= item.heightM + .3);
});

test('가게 앞은 비탈에서 칸마다 제 앞의 땅에 선다', () => {
  const item = house({ use: '제1종근린생활시설', shops: [[1, '가게']], settings: { facade: {}, entrance: { type: 'shops', wall: 0, at: .5 } } });
  const { gap, counts } = built(item, x => x * .12);
  assert.ok(gap <= .4, `${gap}`);
  assert.ok(counts.openBays + counts.shutters >= 2);
});

test('필로티로 들어 올린 건물에는 가게 앞도 문도 달지 않는다', () => {
  const { counts } = built(house({ use: '제1종근린생활시설', shops: [[1, '가게']], floors: 5, heightM: 16, settings: { facade: {}, entrance: { type: 'pilotis' } } }), () => 0);
  assert.deepEqual([counts.withDoor, counts.openBays, counts.shutters], [0, 0, 0]);
});

test('긴 변의 가운데가 꺼진 땅에서도 기초가 땅까지 내려간다', () => {
  const land = x => -6 * Math.max(0, 1 - Math.abs(x - 7) / 4), group = new Group();
  assembleFoundations(group, [house()], land, new MeshBasicMaterial());
  const { position } = group.children[0].geometry.attributes;
  let low = Infinity;
  for (let i = 0; i < position.count; i++) low = Math.min(low, position.getY(i));
  assert.ok(low < -5.5, `${low}`);
});
