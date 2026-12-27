// 정본: [웨이브](../../../../design/BATTLE-CANON.md#웨이브)
// 적이 나올 자리. 화면 밖이거나 건물에 가린 도로와 하늘에서 고르고, 내보내기 직전에 한 번 더 본다.
import * as THREE from 'three';
import { enemies } from '../../../../game-mode/src/enemies/assets.js';
import { field } from '../../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { nearbyRoadSpawns, roadDeck } from '../road-spawn.js';
import { camera } from '../scene.js';
import { airCeiling, front, wrap } from './level.js';

const entry = { near: 120, far: 190, route: 520 };
const groundKind = kind => kind === 'heavy' || kind === 'light';

export function spawnSpots(nets, ways) {
  const view = new THREE.Frustum(), matrix = new THREE.Matrix4(), ball = new THREE.Sphere(), sight = new THREE.Vector3();
  const nearbySpots = { heavy: [], light: [] };
  const ranks = [], ranked = []; // 이번에 본 후보의 순위와 자리. 배열은 다시 쓴다.
  const probe = { x: 0, y: 0, z: 0, roadY: undefined, rotY: 0 };
  function updateView() { view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
  let aheadX = 0, aheadZ = 1, spread = 1;
  /** 12m 조각이 화면의 좌우 폭 안에 드는지. 조각의 반지름과 적의 크기만큼 여유를 둔다. */
  function seen(x, z) {
    const dx = x - camera.position.x, dz = z - camera.position.z;
    return Math.abs(dx * aheadZ - dz * aheadX) - (dx * aheadX + dz * aheadZ) * spread < 14 * Math.hypot(1, spread);
  }
  /** 자리를 찾지 않는 프레임에, 다음 시야선이 지날 땅을 미리 재 둔다. 시야선은 화면 안의 자리에만 잰다. */
  function readyLand() {
    const { elements } = camera.matrixWorldInverse, long = Math.hypot(elements[2], elements[10]) || 1;
    aheadX = -elements[2] / long; aheadZ = -elements[10] / long; spread = 1 / camera.projectionMatrix.elements[0];
    field.readyLand?.(tankRoot.position, Math.atan2(aheadX, aheadZ), seen);
  }
  function outside(x, y, z, radius, hidden = false) {
    ball.center.set(x, y, z); ball.radius = radius;
    if (!view.intersectsSphere(ball)) return true;
    if (!hidden) return false;
    sight.copy(ball.center).sub(camera.position);
    const reach = sight.length();
    return field.march(camera.position, sight.multiplyScalar(1 / reach), reach - radius, 3, 1) < Infinity;
  }
  function occupied(x, z, gap, kind) {
    for (const e of enemies) if (e.alive && (!kind || e.kind === kind) && Math.hypot(e.root.position.x - x, e.root.position.z - z) < gap) return true;
    return false;
  }
  function soil(spot) {
    const { x, z, roadY } = spot;
    if (!field.ready2(x, z)) return 'tile';
    if (roadY === undefined) {
      if (field.water(x, z) && !field.deckAt(x, z)) return 'candidate';
      spot.y = field.height(x, z, field.land(x, z) + 2);
      // 높은 다리 밑의 물 위에 세우면 한 걸음도 못 간다. 주행과 같은 기준으로 발밑을 받치는 상판만 인정한다.
      if (field.water(x, z) === 1 && !field.deckAt(x, z, spot.y + .5)) return 'candidate';
    } else {
      const deckY = roadDeck(field, x, z, roadY);
      if (deckY === undefined) return 'candidate';
      spot.y = deckY;
    }
    if (field.cellOf(x, z).some(b => !b.isDeck && !b.over && b.state === 'intact' && spot.y < b.baseY + b.h && field.gap(b, x, z) < 4) || occupied(x, z, 16)) return 'candidate';
    if (!outside(x, spot.y + 2, z, 5, true)) return 'outside';
  }
  function reserved(pack, slot, x, z, gap, sameKind) {
    for (const other of pack.slots) {
      if (other === slot || other.done || !other.spot || (sameKind ? other.kind !== slot.kind : !groundKind(other.kind))) continue;
      if (Math.hypot(other.spot.x - x, other.spot.z - z) < gap) return true;
    }
    return false;
  }
  function groundSpot(pack, slot, angle) {
    const { x, z, heading, auto } = pack, { kind } = slot;
    const tree = pack.trees[kind] ??= ways.treeOf(kind, true)?.found;
    if (!tree) return 'candidate';
    const spawns = nets.of(kind)?.spawns, spots = spawns?.spots, nearby = pack.nearby[kind] ??= nearbyRoadSpawns(spawns, x, z, entry.far, nearbySpots[kind]);
    let many = 0;
    for (const spot of nearby) {
      const s = spot * 5, px = spots[s], pz = spots[s + 1];
      if (tree.cost[spots[s + 3]] > entry.route) continue;
      const away = Math.hypot(px - x, pz - z);
      if (away < entry.near || away > entry.far) continue;
      const bearing = Math.atan2(px - x, pz - z), behind = auto && Math.abs(wrap(bearing - heading)) > front;
      ranks[many] = (behind ? 10 : 0) + Math.abs(wrap(bearing - angle)) + (away - entry.near) * .004;
      ranked[many++] = s;
    }
    // 시야선을 재는 데 시간이 든다. 순위가 앞선 자리부터 보고 처음 통과한 자리에서 멈춘다.
    let found, failure = 'candidate';
    for (let left = many; left && !found; left--) {
      let first = 0;
      for (let k = 1; k < many; k++) if (ranks[k] < ranks[first]) first = k;
      const s = ranked[first], px = spots[s], pz = spots[s + 1], along = spots[s + 4];
      ranks[first] = Infinity;
      if (reserved(pack, slot, px, pz, 16, false)) continue;
      probe.x = px; probe.z = pz; probe.roadY = Number.isNaN(spots[s + 2]) ? undefined : spots[s + 2];
      const reason = soil(probe);
      if (reason) {
        if (reason === 'outside' || reason === 'tile' && failure === 'candidate') failure = reason;
        continue;
      }
      const aim = Math.atan2(x - px, z - pz);
      probe.rotY = Math.abs(wrap(aim - along)) < Math.PI / 2 ? along : wrap(along + Math.PI);
      found = { ...probe };
    }
    slot.spot = found;
    return found ? undefined : failure;
  }
  function airHeight(x, z, alt) {
    let y = field.height(x, z) + alt;
    for (const b of field.near(x, z, 14)) if (b.state === 'intact') y = Math.max(y, b.baseY + b.h + 8);
    return y;
  }
  function airSpot(pack, slot, angle) {
    const { x, z } = pack, { alt } = slot, ceiling = airCeiling(slot.dist);
    let failure = 'candidate', lowest = Infinity;
    for (let j = 0; j < 24; j++) {
      const ang = angle + (j % 2 ? -1 : 1) * Math.ceil(j / 2) * Math.PI / 12;
      const px = x + Math.sin(ang) * 155, pz = z + Math.cos(ang) * 155;
      if (reserved(pack, slot, px, pz, 20, true) || occupied(px, pz, 20, 'air')) continue;
      const y = airHeight(px, pz, alt);
      if (y >= lowest) continue;
      if (!outside(px, y, pz, 8, true)) { failure = 'outside'; continue; }
      lowest = y;
      slot.spot = { x: px, y, z: pz, orbitAng: ang, orbitDist: 155, orbitSpd: slot.speed / slot.dist * slot.dir, anchorX: x, anchorZ: z };
      if (y <= ceiling) return;
    }
    return slot.spot ? undefined : failure;
  }
  function recheck(slot) {
    const spot = slot.spot, { x, z } = tankRoot.position;
    if (slot.kind === 'jet') return outside(spot.x, spot.y, spot.z, 9) ? undefined : 'outside';
    if (slot.kind === 'air') {
      spot.y = airHeight(spot.x, spot.z, slot.alt);
      if (occupied(spot.x, spot.z, 20, 'air')) return 'candidate';
      return outside(spot.x, spot.y, spot.z, 8, true) ? undefined : 'outside';
    }
    const away = Math.hypot(spot.x - x, spot.z - z);
    return away < entry.near || away > entry.far ? 'candidate' : soil(spot);
  }
  return { updateView, readyLand, outside, ground: groundSpot, air: airSpot, recheck };
}
