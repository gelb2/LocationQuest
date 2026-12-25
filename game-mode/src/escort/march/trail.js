// 정본: [호위전차](../../../../design/BATTLE-CANON.md#호위전차)
// 우리 전차의 발자국과 앞질러 잡는 거리. 뒤처지거나 다리 밑에 든 기체가 이 길로 돌아온다.
import { march } from './rules.js';

const trailSize = 256, trailGap = 2.5;
// 발자국 한 칸(2.5m)에 이만큼 낮아지면 비탈이 아니라 떨어진 자리다. 내려설 자리는 여덟 칸(20m) 앞부터 본다.
// 5m 안의 발자국은 지난 것으로 넘기므로 네 칸 뒤까지 되돌아본다. 그러지 않으면 상판 끝에 다가선 기체가 떨어진 자리를 잊고 멈춘다.
const fell = .9, soon = 8, passed = 4;

export function marchTrail(field, tank, { wet, clear }) {
  const trailX = new Float64Array(trailSize), trailY = new Float64Array(trailSize), trailZ = new Float64Array(trailSize), run = new Float64Array(trailSize);
  /** 우리 전차가 1.2초 동안 갈 거리(m). */
  const lead = { x: 0, z: 0 };
  let wasX = 0, wasZ = 0;
  let laid = 0; // 지금까지 적은 발자국 수. 칸은 이 수를 나눈 나머지다.

  function track(dt) {
    const { x, y, z } = tank.position, step = Math.hypot(x - wasX, z - wasZ), moving = step > .02 && step < 1;
    const ease = Math.min(1, dt * 3);
    lead.x += ((moving ? (x - wasX) / dt * march.lead : 0) - lead.x) * ease;
    lead.z += ((moving ? (z - wasZ) / dt * march.lead : 0) - lead.z) * ease;
    wasX = x; wasZ = z;
    const last = (laid - 1) % trailSize;
    const gap = laid ? Math.hypot(x - trailX[last], z - trailZ[last]) : Infinity;
    if (gap < trailGap) return;
    if (gap > 30) laid = 0;
    run[laid % trailSize] = laid ? run[last] + gap : 0;
    trailX[laid % trailSize] = x; trailY[laid % trailSize] = y; trailZ[laid % trailSize] = z;
    laid++;
  }
  /** 발자국 `i` 에서 우리 전차까지 지나온 길의 길이(m). */
  const rest = i => { const last = (laid - 1) % trailSize; return run[last] - run[i % trailSize] + Math.hypot(tank.position.x - trailX[last], tank.position.z - trailZ[last]); };
  /** 같은 층의 가까운 발자국으로 되돌아간다. 다리 밑에서는 위의 발자국을, 상판 위에서는 밑의 발자국을 고르지 않는다. */
  function chooseTrail(unit, wade) {
    const p = unit.root.position;
    let best = -1, least = march.rejoin, under = false;
    for (let i = Math.max(0, laid - trailSize); i < laid; i++) {
      const away = Math.hypot(trailX[i % trailSize] - p.x, trailZ[i % trailSize] - p.z);
      if (away > least) continue;
      const higher = trailY[i % trailSize] - field.height(trailX[i % trailSize], trailZ[i % trailSize], p.y + .5);
      if (higher > march.step) under = true;
      else if (higher >= -march.step) { least = away; best = i; }
    }
    if (best < 0) return under && chooseAshore(unit);
    const x = trailX[best % trailSize], z = trailZ[best % trailSize], broken = trailWet(best);
    if (!clear(unit, x, z) && !((wade || broken || under) && clear(unit, x, z, true))) return false;
    unit.step = best; unit.ashore = under; unit.left = rest(best);
    unit.wade = wade || broken;
    return true;
  }
  /** 발자국 `from` 앞 20m 안에 물이 있는지. 우리 전차가 물로 건넜거나 그 뒤에 다리가 끊긴 곳이다. */
  function trailWet(from) {
    for (let i = from; i < Math.min(laid, from + 9); i++) if (wet(trailX[i % trailSize], trailZ[i % trailSize], trailY[i % trailSize])) return true;
    return false;
  }
  /** 물속이나 다리 밑에 있으면 다리에 오르기 전의 발자국으로 돌아간다. 끊긴 곳보다 앞의 발자국은 고르지 않는다. */
  function chooseAshore(unit) {
    const p = unit.root.position;
    let best = -1, least = march.direct;
    for (let i = laid - 1; i >= Math.max(0, laid - trailSize); i--) {
      const x = trailX[i % trailSize], y = trailY[i % trailSize], z = trailZ[i % trailSize];
      if (wet(x, z, y)) break;
      const away = Math.hypot(x - p.x, z - p.z);
      if (away < least && Math.abs(field.height(x, z, p.y + .5) - y) <= march.step && !wet(x, z, p.y)) { least = away; best = i; }
    }
    if (best < 0 || !clear(unit, trailX[best % trailSize], trailZ[best % trailSize], true)) return false;
    unit.step = best; unit.left = rest(best);
    return unit.ashore = true;
  }
  /** 발자국을 따라 다음 자리로 넘긴다. 따라갈 발자국이 없으면 false 다. */
  function follow(unit, aim) {
    const p = unit.root.position;
    unit.step = Math.max(unit.step, laid - trailSize, 0);
    while (unit.step < laid - 1 && !(unit.ashore && trailY[unit.step % trailSize] - p.y > march.step) && Math.hypot(trailX[unit.step % trailSize] - p.x, trailZ[unit.step % trailSize] - p.z) < 5) unit.step++;
    if (unit.step >= laid) return false;
    unit.left = rest(unit.step);
    // 우리 전차가 상판에서 떨어진 자리가 가까우면 같은 자리로 내려선다.
    unit.drop = false;
    for (let i = Math.max(unit.step - passed, laid - trailSize + 1, 1); !unit.drop && i < Math.min(laid, unit.step + soon); i++) unit.drop = trailY[(i - 1) % trailSize] - trailY[i % trailSize] > fell && trailY[i % trailSize] < p.y - march.step;
    aim.x = trailX[unit.step % trailSize]; aim.z = trailZ[unit.step % trailSize];
    return true;
  }
  /** 우리 전차에서 `march.land` 보다 멀고 `march.direct` 안에 있는 발자국 가운데 새것부터 `fits(x, z)` 인 자리를 찾는다. */
  function newest(fits) {
    const t = tank.position;
    for (let i = laid - 1; i >= Math.max(0, laid - trailSize); i--) {
      const x = trailX[i % trailSize], z = trailZ[i % trailSize], away = Math.hypot(x - t.x, z - t.z);
      if (away >= march.land && away <= march.direct && fits(x, z)) return true;
    }
    return false;
  }
  return { lead, track, chooseTrail, chooseAshore, follow, newest, reset() { laid = 0; lead.x = lead.z = 0; } };
}
