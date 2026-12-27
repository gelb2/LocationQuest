// 정본: [들이받기와 무너짐](../../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 전차와 호위전차가 건물을 미는 걸음. 버틴 시간은 건물 기록에 쌓이고, 다 차면 무너뜨린다.
import { audio } from '../../../game-mode/src/audio/index.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { collapseBuilding } from '../../../game-mode/src/world/buildings.js';
import { shed, split } from './crumble-dust.js';
import { r, spread, wallOf } from './crumble-outline.js';
import { holdOfBuilding } from './hold.js';

const cracksAt = .35, leansAt = .75; // 버티는 시간의 이만큼이 지나면 금이 가고, 기운다

export function buildingPush() {
  function lean(b, share) {
    if (!b.push || b.isPier) return;
    field.setLean(b, -b.push[1], 0, b.push[0]);
    b.targetLean = Math.max(b.targetLean, .035 + .05 * share);
  }

  // 지금 밀고 있는 건물에 낼 먼지와 조각의 우수리.
  const pushed = { b: null, dust: 0, chips: 0, sound: 0 };
  /** 밀고 있는 한 걸음: 떨림, 먼지와 조각, 금, 기움을 지나 버티는 시간이 차면 무너진다. `ours` 는 우리 전차가 미는 것이다. */
  function wear(b, dt, dir, at, ours) {
    if (!b.isPier) field.part(b);
    const was = b.pushed / b.hold;
    b.pushed += dt;
    const share = Math.min(1, b.pushed / b.hold);
    b.shake = Math.max(b.shake, .11 + .2 * share);
    if (ours) late.camShake = Math.max(late.camShake, .02 + .05 * share);
    if (pushed.b !== b) Object.assign(pushed, { b, dust: 0, chips: 0 });
    const size = Math.min(2.2, Math.sqrt((b.round ?? 40) * b.h / 900));
    const wide = 4 + Math.min(10, Math.sqrt(wallOf(b)) * .1);
    pushed.dust += dt * Math.max((16 + 34 * share) * size, wallOf(b) / (wide * wide) * (.35 + .65 * share)); pushed.chips += dt * (24 + 90 * share) * size;
    shed(b, Math.floor(pushed.dust), Math.floor(pushed.chips), share);
    pushed.dust %= 1; pushed.chips %= 1;
    if (share > cracksAt && Math.floor(share * 14) > Math.floor(was * 14)) { const wide = 4 + b.h * share * .5; for (let i = 0; i < 2; i++) split(b, at.x, at.z, b.baseY + 2 + r() * b.h * share * .8, wide); }
    if (share > leansAt) lean(b, (share - leansAt) / (1 - leansAt));
    if (field.clock > pushed.sound) { pushed.sound = field.clock + .42; audio.playBuildingChip(); }
    if (b.pushed >= b.hold) { if (b.isPier) b.fall(); else collapseBuilding(b, dir, at); }
  }
  /** 호위전차가 미는 걸음. 버티는 시간은 우리 전차가 민 것과 함께 쌓인다. 작은 건물이 바로 깨지면 참이다. */
  function breakInto(b, dt, dir, at) {
    b.hold ??= holdOfBuilding(b.item);
    b.push = [dir.x, dir.z];
    if (b.hold) { wear(b, dt, dir, at, false); return false; }
    collapseBuilding(b, dir, at);
    return b.state !== 'intact';
  }

  // 전차가 실제로 나아간 빠르기. 걸음마다 처음 닿은 때의 자리를 견준다(밀어내기 전이다).
  const held = { tick: NaN, x: 0, z: 0, speed: Infinity };
  /** 탱크가 건물이나 부서지는 다리의 기둥(`isPier`, pier-stand.js)에 닿은 걸음(원본 resolveTankBuildingCollisions 자리). 작은 건물은 닿자마자 무너지고, 나머지는 밀고 있는 시간만 쌓인다. */
  function ram(b, dt, dx, dz, dist, reach, drive, dir, at) {
    if (held.tick !== field.tick) {
      const { x, z } = tankRoot.position;
      held.speed = field.tick - held.tick === 1 ? Math.hypot(x - held.x, z - held.z) / dt : Infinity;
      held.tick = field.tick; held.x = x; held.z = z;
    }
    const policy = late.steeringPolicy, way = Math.sign(drive.linearVel || 1);
    if (!b.pushed) field.argos?.obstruction();
    b.hold ??= holdOfBuilding(b.item);
    b.push = [dir.x, dir.z];
    if (!b.hold) {
      policy.vL *= .42; policy.vR *= .42;
      policy.pitchVel -= .44 * way; policy.rollVel += spread(.34);
      if (b.isPier) b.fall(); else collapseBuilding(b, dir, at);
      return;
    }
    let nx = dx / dist, nz = dz / dist;
    if (dist < 1e-4) { const away = Math.hypot(tankRoot.position.x - b.x, tankRoot.position.z - b.z) || 1; nx = (tankRoot.position.x - b.x) / away; nz = (tankRoot.position.z - b.z) / away; }
    tankRoot.position.x += nx * (reach - dist); tankRoot.position.z += nz * (reach - dist);
    const speed = Math.abs(drive.linearVel), into = -(dir.x * nx + dir.z * nz);
    // 비스듬히 스치면 닳지 않는다. 좁아지는 벽 사이에 끼어 나아가지 못하면 스치는 벽도 미는 것으로 센다.
    if (speed < .35 || into <= 0 || into < .3 && !(held.speed < .35)) return;
    if (speed > 2.2) {
      // 달려와 부딪힌 순간.
      late.camShake = Math.min(.45, late.camShake + .05 * speed); policy.pitchVel -= .05 * speed * way;
      shed(b, 8, 26, .3);
      for (let i = 0; i < 7; i++) field.puff(at.x + spread(4), at.y - 1.5 + r() * 3, at.z + spread(4), nx * (2 + r() * 3), r() * 1.4, nz * (2 + r() * 3), 1.6, 5 + r() * 2, 1.8, .42, .52);
    }
    // 궤도가 헛돌며 민다.
    for (const side of ['vL', 'vR']) if (Math.abs(policy[side]) > 1.4) policy[side] = Math.sign(policy[side]) * 1.4;
    wear(b, dt, dir, at, true);
  }

  return { ram, breakInto, clear() { pushed.b = null; } };
}
