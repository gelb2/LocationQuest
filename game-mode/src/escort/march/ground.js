// 정본: [호위전차](../../../../design/BATTLE-CANON.md#호위전차)
// 호위전차가 설 수 있는 땅과 곧장 갈 수 있는 길.
import { march } from './rules.js';

export function marchGround(field, tank) {
  const around = [];
  /** 높이 `y` 에서 밟을 상판이 없는 물인지. */
  const wet = (x, z, y) => field.water(x, z) === 1 && !field.deckAt(x, z, y + .5);
  const afloat = unit => unit.ford.phase > 0;
  /** 차체가 설 수 있는 땅인지. `wade` 면 물도 된다. */
  function free(x, z, y, room, wade = false) {
    if (!field.ready2(x, z) || !wade && wet(x, z, y)) return false;
    field.near(x, z, 4, around);
    for (let i = 0; i < around.length; i++) {
      const b = around[i];
      if (!b.isDeck && !b.over && b.state === 'intact' && y < b.baseY + b.h && field.gap(b, x, z) < room) return false;
    }
    return true;
  }
  /**
   * 곧장 갈 수 있는지. 건물, 물, 단차와 우리 전차를 피한다. `wade` 면 물로도 건너고, 물을 지나는 길에서는 우리 전차처럼 강둑의 단차를 가리지 않는다.
   * `goalY` 를 주면 그 층에 이르는 길만 고른다. 다리 밑에서 상판 위의 자리를, 상판 위에서 밑의 자리를 잡지 않는다.
   * `drop` 이면 우리 전차처럼 상판 끝에서 아래층으로 떨어져 간다. 떨어지는 곳에 건물이 있으면 고르지 않는다.
   */
  function clear(unit, gx, gz, wade = false, goalY, drop = false) {
    const p = unit.root.position, t = tank.position, dx = gx - p.x, dz = gz - p.z, n = Math.ceil(Math.hypot(dx, dz) / 3);
    let y = p.y, near = Math.hypot(p.x - t.x, p.z - t.z), crossed = afloat(unit), steep = false;
    for (let i = 1; i <= n; i++) {
      const x = p.x + dx * i / n, z = p.z + dz * i / n, away = Math.hypot(x - t.x, z - t.z);
      if (away < 9.6 && away < near || !free(x, z, y, 2.6, wade)) return false;
      near = away;
      const h = field.height(x, z, y + .5), water = wade && wet(x, z, y);
      if (water) crossed = true;
      else if (Math.abs(h - y) > march.step && !(drop && h < y && free(x, z, h, 2.6, wade))) {
        if (!wade || h < y && field.deckAt(x - dx / n, z - dz / n, y + .5)) return false;
        if (h < y || !field.deckAt(x, z, y + .5)) steep = true; // 비탈 아래에서 상판에 오르는 것은 단차가 아니다
      }
      y = h;
    }
    return (!steep || crossed) && (goalY === undefined || Math.abs(goalY - y) <= march.step);
  }
  /** 우리 전차와 다른 층에 있는지. 서로의 자리를 상대의 높이에서 보아, 한쪽이라도 밟는 면이 다르면 다른 층이다. */
  function apart(unit) {
    const p = unit.root.position, t = tank.position;
    return Math.abs(field.height(p.x, p.z, t.y + .5) - p.y) > march.floor || Math.abs(field.height(t.x, t.z, p.y + .5) - t.y) > march.floor;
  }
  /** 물이거나 끊긴 상판 밖이라 들어서지 않을 자리인지. 물로 건너는 중이면 물과 강둑은 지나고, 상판에서 마른땅으로 떨어지는 자리만 막는다. 아래층으로 내려서는 중(`unit.drop`)이면 떨어지는 자리도 지난다. */
  function barred(unit, x, z) {
    if (!field.ready2(x, z)) return true;
    const p = unit.root.position, water = wet(x, z, p.y), low = !unit.drop && field.height(x, z, p.y + .5) < p.y - march.floor;
    return unit.wade || afloat(unit) ? low && !water && Boolean(field.deckAt(p.x, p.z, p.y + .5)) : water || low;
  }
  return { wet, afloat, free, clear, apart, barred };
}
