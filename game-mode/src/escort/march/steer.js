// 정본: [호위전차](../../../../design/BATTLE-CANON.md#호위전차)
// 이번 걸음에 향할 곳.
import { clamp, march } from './rules.js';

export function marchSteer(tank, units, follow) {
  const aim = { on: false, x: 0, z: 0, left: 0 };
  /** 남은 도로의 길이(m). 점의 간격이 2m 라 점의 수로 센다. */
  const ahead = unit => (unit.road.length - unit.step) * 2;
  /** 이번 걸음에 향할 곳과 멈출 때까지 남은 거리. */
  function steer(unit) {
    const p = unit.root.position, t = tank.position;
    aim.on = false;
    if (unit.way === 'post') {
      aim.x = unit.goalX; aim.z = unit.goalZ; aim.left = Math.hypot(aim.x - p.x, aim.z - p.z) - 1.5;
    } else if (unit.way === 'force') {
      aim.x = unit.goalX; aim.z = unit.goalZ; aim.left = Math.hypot(aim.x - p.x, aim.z - p.z) - 14;
    } else if (unit.way === 'trail') {
      let rank = 0;
      const own = Math.hypot(p.x - t.x, p.z - t.z);
      for (let i = 0; i < units.length; i++) {
        const other = units[i];
        if (other !== unit && other.live && other.way === 'trail' && Math.hypot(other.root.position.x - t.x, other.root.position.z - t.z) < own) rank++;
      }
      if (!follow(unit, aim)) { unit.thinkAt = 0; return; }
      aim.left = unit.ashore ? Infinity : (unit.apart ? unit.left : own) - 13 - rank * 10;
    } else if (unit.way === 'road') {
      const { road } = unit;
      while (unit.step < road.length && Math.hypot(road[unit.step][0] - p.x, road[unit.step][1] - p.z) < 5) unit.step++;
      if (unit.step >= road.length) { unit.road = null; unit.roadAt = 0; unit.thinkAt = 0; return; }
      aim.x = road[unit.step][0]; aim.z = road[unit.step][1]; aim.left = (unit.apart ? ahead(unit) : Math.hypot(p.x - t.x, p.z - t.z)) - 14;
    } else return;
    aim.on = aim.left > 0;
  }
  /** 자기 속도로 가다가 자리에서 뒤처진 만큼 빨라진다. */
  const keepUp = (left, gait) => { const [from, to, most] = march.keepUp; return gait + (most - gait) * clamp((left - from) / (to - from), 0, 1); };
  return { aim, steer, keepUp };
}
