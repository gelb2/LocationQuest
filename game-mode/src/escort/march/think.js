// 정본: [호위전차](../../../../design/BATTLE-CANON.md#호위전차)
// 어느 길로 갈지 정한다. 자리, 발자국, 도로, 곧장 밀기 가운데 하나다.
import { crossing } from '../../../../game-map/src/battle/navigation-graph.js';
import { march } from './rules.js';

export function marchThink({ field, tank, lead, ground: { afloat, clear }, posts: { choosePost, chooseDirect }, trail: { chooseTrail, chooseAshore } }) {
  function chooseRoad(unit) {
    const t = tank.position;
    if (unit.road && unit.step < unit.road.length && (field.clock < unit.roadAt || Math.hypot(unit.roadX - t.x, unit.roadZ - t.z) < 20)) return true;
    if (field.clock < unit.roadAt) return false;
    unit.roadAt = field.clock + 4; unit.roadX = t.x; unit.roadZ = t.z; unit.step = 0;
    const found = field.roadTo('heavy', unit.root.position) ?? field.roadTo('light', unit.root.position) ?? field.roadTo('civil', unit.root.position);
    unit.road = found ? field.lanePath(found.points, 0) : null; unit.roadLong = found?.metres ?? Infinity;
    return Boolean(unit.road?.length);
  }
  /**
   * 성한 다리가 있으면 다리로 건넌다. 물로 드는 때는 우리 전차나 자신이 이미 물에 있을 때, 우리 전차가 지나온 길이 물이거나 끊겼을 때,
   * 도로로 도는 길이 없거나 우리 전차가 작은 강을 건너는 기준(`crossing`)보다 길 때다.
   */
  function think(unit) {
    const p = unit.root.position, t = tank.position, away = Math.hypot(p.x - t.x, p.z - t.z);
    const wade = unit.wade = afloat(unit) || field.ford.phase > 0;
    unit.thinkAt = field.clock + march.think; unit.ashore = false;
    unit.coast = Math.hypot(lead.x, lead.z) > march.convoy && clear(unit, p.x + lead.x, p.z + lead.z, wade);
    if (field.clock < unit.forceUntil) {
      // 우리 전차가 있던 자리에 가서 서지 않게 목표를 지금 자리로 고쳐 잡는다.
      unit.way = 'force'; unit.goalX = t.x; unit.goalZ = t.z;
      return;
    }
    if (away < march.chaseFrom && choosePost(unit, wade)) { unit.way = 'post'; return; }
    if (chooseDirect(unit, wade)) { unit.way = 'post'; return; }
    if (afloat(unit)) {
      // 물에서 다시 도로를 찾으면 떠난 강둑으로 되돌아간다. 다리로 오를 수 없으면 우리 전차 쪽으로 건넌다.
      if (chooseAshore(unit)) { unit.way = 'trail'; return; }
      unit.way = away > march.ring[0] ? 'force' : 'wait';
      unit.goalX = t.x; unit.goalZ = t.z;
      return;
    }
    if (chooseTrail(unit, wade)) { unit.way = 'trail'; return; }
    if (unit.way !== 'road') unit.step = 0;
    const road = (unit.way === 'road' || away > 20) && chooseRoad(unit);
    if (away > 20 && (!road || unit.roadLong > crossing) && (away < march.chaseFrom && choosePost(unit, true) || chooseDirect(unit, true))) { unit.way = 'post'; unit.wade = true; return; }
    if (road) { unit.way = 'road'; return; }
    unit.way = away > 24 ? 'force' : 'wait';
    unit.wade = unit.way === 'force' && !field.deckAt(t.x, t.z, t.y + .5);
    unit.goalX = t.x; unit.goalZ = t.z;
  }
  return think;
}
