// 정본: [호위전차](../../../../design/BATTLE-CANON.md#호위전차)
// 우리 전차 둘레의 자리와 대형. 교전 중에는 산개와 집결을 번갈아 한다.
import { between, march, sides } from './rules.js';

export function marchPosts({ field, tank, units, lead, ground: { free, clear } }) {
  let shape = march.gather, shapeUntil = 0;
  function taken(unit, x, z) {
    for (let i = 0; i < units.length; i++) {
      const other = units[i];
      if (other !== unit && other.live && other.way === 'post' && Math.hypot(other.goalX - x, other.goalZ - z) < 9) return true;
    }
    return false;
  }
  /** 네 대 가운데 하나라도 적을 겨누는지. */
  function engaged() {
    for (let i = 0; i < units.length; i++) if (units[i].live) for (let g = 0; g < units[i].guns.length; g++) if (units[i].guns[g].target) return true;
    return false;
  }
  /** 대형을 정하고, 때가 된 기체는 자리와 속도를 새로 뽑는다. 적이 없고 우리 전차가 서 있으면 뽑지 않고 자리를 지킨다. */
  function reform(unit) {
    const { clock } = field, fighting = engaged();
    if (!fighting) { if (shape !== march.gather) { shape = march.gather; shapeUntil = 0; } }
    else if (clock >= shapeUntil) { shape = shape === march.spread ? march.gather : march.spread; shapeUntil = clock + between(shape.lasts); }
    if (unit.shapeOf === shape && (clock < unit.reformAt || !fighting && Math.hypot(lead.x, lead.z) < 1)) return false;
    // 대형이 바뀌어도 네 대가 한꺼번에 움직이지 않게 저마다 늦게 따른다.
    if (unit.shapeOf !== shape && unit.shapeOf) { unit.shapeOf = shape; unit.reformAt = clock + Math.random() * 1.5; return false; }
    unit.shapeOf = shape; unit.reformAt = clock + between(shape.again);
    unit.reach = between(shape.reach); unit.gait = between(shape.gait);
    unit.aside = (Math.random() * 2 - 1) * shape.aside * Math.PI / 180;
    return true;
  }
  /** 그 자리에서 우리 전차가 밟는 층까지 갈 수 있는지. `drop` 이면 상판 끝에서 떨어져 가는 길도 본다. */
  function reaches(unit, x, z, wade, drop) {
    const y = field.height(x, z, tank.position.y + .5);
    return clear(unit, x, z, false, y, drop) || wade && clear(unit, x, z, true, y, drop);
  }
  function choosePost(unit, wade, drop = false) {
    const swim = field.ford.phase > 0, moved = reform(unit);
    const t = tank.position, home = Math.atan2(unit.post.x, unit.post.z) + unit.aside, cx = t.x + lead.x, cz = t.z + lead.z;
    if (!moved && unit.way === 'post' && Math.hypot(lead.x, lead.z) < 1) {
      const away = Math.hypot(unit.goalX - t.x, unit.goalZ - t.z);
      if (away > march.hold[0] && away < march.hold[1] && !taken(unit, unit.goalX, unit.goalZ) && free(unit.goalX, unit.goalZ, t.y, 2.6, swim) && reaches(unit, unit.goalX, unit.goalZ, wade, drop)) return true;
    }
    for (let r = -1; r < march.ring.length; r++) for (let i = 0; i < sides.length; i++) {
      const a = home + sides[i], reach = r < 0 ? unit.reach : march.ring[r], x = cx + Math.sin(a) * reach, z = cz + Math.cos(a) * reach;
      if (taken(unit, x, z) || !free(x, z, t.y, 2.6, swim) || Math.abs(field.height(x, z, t.y + .5) - t.y) > 4 || !reaches(unit, x, z, wade, drop)) continue;
      unit.goalX = x; unit.goalZ = z;
      return true;
    }
    return false;
  }
  /** 우리 전차 앞까지 곧장 갈 수 있어, 다른 호위전차가 자리를 차지했을 뿐인지. */
  function crowded(unit, wade) {
    const p = unit.root.position, t = tank.position, away = Math.hypot(p.x - t.x, p.z - t.z), share = Math.min(1, march.close / away);
    return away < march.chaseFrom && reaches(unit, t.x + (p.x - t.x) * share, t.z + (p.z - t.z) * share, wade);
  }
  /** 가로막는 것이 없으면 길을 돌지 않고 우리 전차 쪽으로 곧장 간다. */
  function chooseDirect(unit, wade, drop = false) {
    const p = unit.root.position, t = tank.position, away = Math.hypot(p.x - t.x, p.z - t.z);
    if (away > march.direct || away < march.ring[1]) return false;
    const share = march.ring[0] / away, x = t.x + (p.x - t.x) * share, z = t.z + (p.z - t.z) * share;
    if (taken(unit, x, z) || !reaches(unit, x, z, wade, drop)) return false;
    unit.goalX = x; unit.goalZ = z;
    return true;
  }
  return { choosePost, chooseDirect, crowded, reset() { shapeUntil = 0; shape = march.gather; } };
}
