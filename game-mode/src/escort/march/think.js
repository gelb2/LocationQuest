// 정본: [호위전차](../../../../design/BATTLE-CANON.md#호위전차)
// 어느 길로 갈지 정한다. 자리, 발자국, 도로, 곧장 밀기 가운데 하나다.
import { crossing } from '../../../../game-map/src/battle/navigation-graph.js';
import { march } from './rules.js';

export function marchThink({ field, tank, lead, ground: { afloat, apart, clear }, posts: { choosePost, chooseDirect, crowded }, trail: { chooseTrail, chooseAshore } }) {
  function chooseRoad(unit) {
    const t = tank.position;
    if (unit.road && unit.step < unit.road.length && Math.abs(unit.roadY - t.y) < 4 && (field.clock < unit.roadAt || Math.hypot(unit.roadX - t.x, unit.roadZ - t.z) < 20)) return true;
    if (field.clock < unit.roadAt) return false;
    unit.roadAt = field.clock + 4; unit.roadX = t.x; unit.roadY = t.y; unit.roadZ = t.z; unit.step = 0;
    const found = field.roadTo('heavy', unit.root.position) ?? field.roadTo('light', unit.root.position) ?? field.roadTo('civil', unit.root.position);
    unit.road = found ? field.lanePath(found.points, 0) : null; unit.roadLong = found?.metres ?? Infinity;
    return Boolean(unit.road?.length);
  }
  /**
   * 성한 다리가 있으면 다리로 건넌다. 물로 드는 때는 우리 전차나 자신이 이미 물에 있을 때, 우리 전차가 지나온 길이 물이거나 끊겼을 때,
   * 도로로 도는 길이 없거나 우리 전차가 작은 강을 건너는 기준(`crossing`)보다 길 때다.
   * 우리 전차가 아래층에 있으면 지나온 길을 따라 내려가고, 그 길이 없거나 멀리 돌면 우리 전차처럼 상판 끝에서 떨어져 내려간다. 위층에 있으면 오르기 전의 발자국이나 도로로 돌아가 비탈을 탄다.
   */
  function think(unit) {
    const p = unit.root.position, t = tank.position, away = Math.hypot(p.x - t.x, p.z - t.z);
    const wade = unit.wade = afloat(unit) || field.ford.phase > 0;
    unit.thinkAt = field.clock + march.think; unit.ashore = unit.drop = unit.cut = false; unit.apart = apart(unit);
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
    const above = unit.apart && p.y > t.y, trailed = chooseTrail(unit, wade);
    if (trailed && !(above && unit.left > away + march.detour)) { unit.way = 'trail'; return; }
    if (above && (away < march.chaseFrom && choosePost(unit, wade, true) || chooseDirect(unit, wade, true))) { unit.way = 'post'; unit.drop = true; return; }
    if (trailed) { unit.way = 'trail'; return; }
    if (unit.way !== 'road') unit.step = 0;
    // 좁은 상판에서는 네 대가 설 자리가 모자란다. 도로를 찾으면 일방통행으로 수백 m를 돌아 우리 전차에서 멀어지므로 자리가 날 때까지 선다.
    if (!unit.apart && crowded(unit, wade)) { unit.way = 'wait'; unit.road = null; return; }
    const road = (unit.way === 'road' || away > 20 || unit.apart) && chooseRoad(unit);
    if (away > 20 && (!road || unit.roadLong > crossing) && (away < march.chaseFrom && choosePost(unit, true) || chooseDirect(unit, true))) { unit.way = 'post'; unit.wade = true; return; }
    if (road) { unit.way = 'road'; return; }
    // 길이 없으면 곧장 간다. 위층에 있으면 우리 전차처럼 상판 끝을 지나 떨어지고, 아래층에 있으면 밑을 따라가며 화면 밖에서 옮길 때를 기다린다.
    unit.cut = unit.apart; unit.drop = above;
    unit.way = away > 24 || above ? 'force' : 'wait';
    unit.wade = unit.way === 'force' && !field.deckAt(t.x, t.z, t.y + .5);
    unit.goalX = t.x; unit.goalZ = t.z;
  }
  return think;
}
