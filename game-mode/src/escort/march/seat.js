// 정본: [호위전차](../../../../design/BATTLE-CANON.md#호위전차)
// 설 자리. 따라오지 못한 기체를 발자국 위로 옮기고, 화면을 다시 연 뒤의 자리를 도로에서 고른다.
import * as THREE from '../../compat/three.js';
import { restFord } from '../../../../game-map/src/battle/ford.js';
import { nearbyRoadSpawns } from '../../../../game-map/src/battle/road-spawn.js';
import { march, sides, wrap } from './rules.js';

const spot = new THREE.Vector3();

export function marchSeat({ field, tank, units, ground: { free, afloat }, newest }) {
  const roadside = { heavy: [], light: [] };
  /** 길이 막혀 따라오지 못하는 기체를 화면에 보이지 않는 동안 우리 전차가 지나온 길로 옮긴다. 시간제한이 없어 그대로 두면 부서지지도 싸우지도 않고 자리만 차지한다. 물을 건너고 있으면 옮기지 않는다. */
  function regroup(unit, dt) {
    const p = unit.root.position, t = tank.position;
    unit.lostFor = (Math.hypot(p.x - t.x, p.z - t.z) > march.direct || unit.cut) && !(afloat(unit) && unit.speed > .35) && field.unseen(p, 6) ? unit.lostFor + dt : 0;
    if (unit.lostFor < march.lost) return;
    unit.lostFor = march.lost - march.think;
    newest((x, z) => {
      for (let u = 0; u < units.length; u++) if (units[u] !== unit && units[u].live && Math.hypot(units[u].root.position.x - x, units[u].root.position.z - z) < 9) return false;
      const y = field.height(x, z, t.y + .5);
      spot.set(x, y, z);
      if (!field.unseen(spot, 8) || !free(x, z, y, 2.6)) return false;
      p.copy(spot); unit.root.rotation.y = Math.atan2(t.x - x, t.z - z);
      unit.speed = unit.lostFor = unit.thinkAt = unit.forceUntil = 0; unit.way = 'wait'; unit.road = null; restFord(unit.ford);
      unit.fall = 0; unit.deckY = NaN; // 떠나온 상판의 높이로 새 자리의 상판을 고르지 않는다
      return true;
    });
  }
  /** 다른 호위전차와 9m 넘게 떨어져 우리 전차와 같은 높이에 설 수 있으면 `out` 에 적는다. */
  function seated(x, z, out, roadY = NaN) {
    const t = tank.position, y = field.height(x, z, t.y + .5);
    if (Math.abs(y - t.y) > 4 || Math.abs(roadY - y) > 2 || !free(x, z, y, 2.6, field.ford.phase > 0)) return false;
    for (let u = 0; u < units.length; u++) if (units[u].live && Math.hypot(units[u].root.position.x - x, units[u].root.position.z - z) < 9) return false;
    out.at.set(x, y, z);
    return true;
  }
  /**
   * 화면을 다시 연 뒤 설 자리. 우리 전차에서 가까운 도로 위이고, 길을 따라 우리 전차가 보는 쪽을 본다. 둘레에 도로가 없거나 모두 막혔으면 우리 전차 둘레의 빈 땅이다.
   * 도로망을 받기 전이거나 설 곳이 없으면 false 다.
   */
  function stand(unit, out) {
    if (!field.roadsReady()) return false;
    const t = tank.position, yaw = tank.rotation.y;
    let least = march.chaseFrom, found = false;
    for (const kind in roadside) {
      const spawns = field.networks?.[kind]?.spawns, spots = spawns?.spots;
      nearbyRoadSpawns(spawns, t.x, t.z, march.chaseFrom, roadside[kind]);
      for (let i = 0; i < roadside[kind].length; i++) {
        const s = roadside[kind][i] * 5, x = spots[s], z = spots[s + 1], away = Math.hypot(x - t.x, z - t.z), along = spots[s + 4];
        if (away < march.hold[0] || away >= least || !seated(x, z, out, spots[s + 2])) continue;
        least = away; found = true; spot.copy(out.at);
        out.heading = Math.abs(wrap(along - yaw)) < Math.PI / 2 ? along : wrap(along + Math.PI);
      }
    }
    if (found) { out.at.copy(spot); return true; }
    const home = Math.atan2(unit.post.x, unit.post.z);
    for (let r = 0; r < march.ring.length; r++) for (let i = 0; i < sides.length; i++) {
      if (!seated(t.x + Math.sin(home + sides[i]) * march.ring[r], t.z + Math.cos(home + sides[i]) * march.ring[r], out)) continue;
      out.heading = yaw;
      return true;
    }
    return false;
  }
  return { regroup, stand };
}
