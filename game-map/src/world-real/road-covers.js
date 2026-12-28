// 정본: [서울](../../../design/BATTLE-CANON.md#서울의-전투-지형)
// 길 위에 뜬 역, 요금소 지붕, 도로 덮개(mapped/over-road.js). 벽과 지붕은 보통 건물과 같은 함수로 짓고, 밑면과 기둥을 더한다.
import { PaintedBatch, addBatch, ownership, triangulate } from './geometry.js';
import { buildingSteps, foundationSteps } from './buildings.js';
import { liftCover, splitOverRoad } from '../mapped/over-road.js';
import { recordedWorkSteps } from '../mapped/record-cover.js';
import { tileGrounds } from './tile-grounds.js';

const thick = .9, post = .6, concrete = '#a9a69d', shade = '#6f6d68';

/**
 * 조각의 땅과 길의 높이(tileGrounds)를 정한다. 서울에서는 먼저 길 위의 역과 덮개를 건물 목록에서 떼고, 정한 높이 위로 띄워 `structures.covers`에 둔다.
 * 길 위의 시설은 땅을 차지하지 않으므로 길, 주차, 공원, 접지 음영이 읽는 목록에 없어야 한다.
 */
export function* groundsUnderCoverSteps(tile, data, seoulCity) {
  // `splitOverRoad` 가 읽을 목록을 먼저 만든다. 한 번 만든 목록은 자료에 붙어 남는다.
  if (seoulCity) { yield* recordedWorkSteps(data); yield; }
  const { structures } = data, { away, covers } = seoulCity ? splitOverRoad(data) : { away: new Set(), covers: [] };
  if (away.size) { tile.unbuilt = [...away]; structures.buildings = structures.buildings.filter(({ id }) => !away.has(id)); }
  yield;
  const grounds = tileGrounds(data);
  yield;
  structures.covers = covers.map(item => liftCover(item, data.mobility.roads, grounds.roadAt, grounds.terrainAt)).filter(Boolean);
  // 자벌레처럼 길 위에 뜬 명소도 자기 건물 기록을 찾아야 모형이 선다.
  return { ...grounds, recorded: () => covers.length ? { ...data, structures: { ...structures, buildings: [...structures.buildings, ...covers] } } : data };
}

/** `lifted`는 `liftCover`를 거친 건물이다. 기둥이 없는 것은 땅에 선 보통 건물이다. `taken`은 모형이 대신하거나 이미 무너진 것이다. */
export function* roadCoverSteps(group, lifted, mats, terrainAt, taken) {
  const covers = taken?.size ? lifted.filter(({ id }) => !taken.has(id)) : lifted;
  if (!covers.length) return;
  yield* buildingSteps(group, covers, mats);
  yield* foundationSteps(group, covers.filter(item => !item.posts), terrainAt, mats.foundation);
  const batch = new PaintedBatch({ textured: false }), pillar = batch.in(concrete), under = batch.in(shade);
  for (const item of covers) {
    if (!item.posts) continue;
    yield;
    ownership.id = item.id;
    const { points, faces } = triangulate({ ring: item.ring, holes: item.holes ?? [] });
    for (const face of faces) under.triangle(...face.toReversed().map(i => [points[i].x, item.baseY, points[i].y]));
    for (const [x, y, z] of item.posts) {
      const ring = [[x - post, z - post], [x + post, z - post], [x + post, z + post], [x - post, z + post], [x - post, z - post]];
      pillar.walls({ ring, holes: [] }, y - .5, item.baseY - thick);
      const head = ring.map(([a, b]) => [x + (a - x) * 1.8, z + (b - z) * 1.8]);
      pillar.walls({ ring: head, holes: [] }, item.baseY - thick, item.baseY);
    }
  }
  ownership.id = undefined;
  const mesh = addBatch(group, batch, mats.roofTile, { cast: true });
  if (mesh) mesh.name = 'Road covers';
}
