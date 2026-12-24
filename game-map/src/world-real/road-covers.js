// 정본: [서울](../../../game-mode/README.md#서울)
// 길 위에 뜬 역, 요금소 지붕, 도로 덮개(mapped/over-road.js). 벽과 지붕은 보통 건물과 같은 함수로 짓고, 밑면과 기둥을 더한다.
import { PaintedBatch, addBatch, ownership, triangulate } from './geometry.js';
import { buildingSteps, foundationSteps } from './buildings.js';

const thick = .9, post = .6, concrete = '#a9a69d', shade = '#6f6d68';

/** `covers`는 `liftCover`를 거친 건물이다. 기둥이 없는 것은 땅에 선 보통 건물이다. */
export function* roadCoverSteps(group, covers, mats, terrainAt) {
  if (!covers.length) return;
  yield* buildingSteps(group, covers, mats);
  yield* foundationSteps(group, covers.filter(item => !item.posts), terrainAt, mats.bridge);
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
