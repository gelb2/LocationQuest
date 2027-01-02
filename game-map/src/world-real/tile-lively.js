// 정본: [웹 구조](../../../WEB-ARCHITECTURE-CANON.md)
// 조각에서 움직이는 것: 달리는 차, 반짝이는 빛, 가까운 풀. 걷는 사람(walkers.js)은 부르지 않는다.
import { objectReflectionSteps } from '../mapped/object-reflections.js';
import { makeObjectReflections } from './object-reflections.js';
import { grassReach, groundCoverSteps } from './ground-cover.js';
import { markMoving } from './static-cache.js';
import { trafficSteps } from './traffic.js';
import { tickSignals } from './detail-range/look.js';

/** `away()` 는 보는 곳에서 조각까지의 거리(m)이고 `put(group, away)` 는 먼 차를 숨기고 보이는지 답한다. `battle` 이 있으면 부서진 차를 빼고 전투가 차를 몬다. `buses` 는 시내버스를 함께 세운다. `boxes` 는 먼 차의 상자 묶음이다(detail-range/boxes.js). */
export function* tileTrafficSteps(group, tile, { battle, buses, profile, away, put, boxes }) {
  const traffic = yield* trafficSteps(markMoving(group), tile.data, tile.travelAt, battle && { meet: made => { tile.traffic = made; }, drive: seconds => battle.drive?.(tile, seconds), lost: index => battle.lostCars.get(tile.id)?.has(index) }, buses,
    { boxes, offset: tile.offset, mirrorY: tile.data.surface.water.some(({ role }) => role === 'river') ? tile.data.elevation.waterY : undefined });
  tile.lifetime.push(traffic.leave);
  traffic.light(profile().glow);
  tile.light.push(() => traffic.light(profile().glow));
  // 전투는 700m 안의 차를 몬다. 그리는 거리는 차마다 카메라에서 잰다(traffic-view.js).
  // 셰이더를 준비하는 동안 켜면 화면에 그리며 엮느라 한 장에 165ms까지 멈춘다.
  tile.tick.push((seconds, camera) => { tickSignals(seconds); if (put(group, away() >= 700) && tile.group.visible) traffic.update(seconds, camera); else traffic.hide(); });
  return traffic;
}

/** `lawns` 는 풀이 나지 않는 마당과 바닥, `half` 는 조각 한 변의 절반이다. */
export function* tileCrowdSteps(group, tile, { battle, profile, pixelRatio, replaced, lawns, half }) {
  const { data, terrainAt } = tile;
  markMoving(group);
  const points = yield* objectReflectionSteps(data, replaced);
  const shines = makeObjectReflections(data, pixelRatio(), replaced, points);
  group.add(shines.mesh);
  tile.light.push(() => shines.light(profile()));
  tile.tick.push((seconds, camera) => shines.tick(seconds, camera));
  yield;
  const cover = yield* groundCoverSteps(data, terrainAt, lawns(), battle ? .8 : 0);
  group.add(...cover.meshes);
  // Grass grows only around a close camera, so only the tiles it stands near look for lawns.
  tile.tick.push((seconds, camera) => {
    const near = Math.max(Math.abs(camera.position.x), Math.abs(camera.position.z)) < half + grassReach;
    if (near) cover.update(camera.view, tile.offset);
    else cover.hide();
  });
}
