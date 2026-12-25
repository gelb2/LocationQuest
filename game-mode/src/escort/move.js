// 정본: [호위전차](../../../design/BATTLE-CANON.md#호위전차)
// 호위전차의 이동. 우리 전차 둘레의 자리를 지키고, 자리가 없으면 지나온 길을, 멀어지면 도로를 따라온다.
import { fordPace, waterUnder } from '../../../game-map/src/battle/ford.js';
import { marchBump } from './march/bump.js';
import { marchGround } from './march/ground.js';
import { marchPosts } from './march/posts.js';
import { body, clamp, feet, march, wrap } from './march/rules.js';
import { marchSeat } from './march/seat.js';
import { marchSteer } from './march/steer.js';
import { marchThink } from './march/think.js';
import { marchTrail } from './march/trail.js';

/** 뒤처진 적과 같은 추격 배율(battle/roads.js 의 pace). */
export const chasePace = (top, own) => Math.max(3, 1.5 * top / own);

/** `tank` 는 우리 전차의 root, `policy` 는 그 주행 값이다. */
export function createMarch({ field, tank, enemies, units, policy }) {
  const ground = marchGround(field, tank), trail = marchTrail(field, tank, ground), { lead } = trail;
  const posts = marchPosts({ field, tank, units, lead, ground }), think = marchThink({ field, tank, lead, ground, posts, trail });
  const { regroup, stand } = marchSeat({ field, tank, units, ground, newest: trail.newest }), { aim, steer, keepUp } = marchSteer(tank, units, trail.follow);
  const { shift, separate, buildings } = marchBump({ field, tank, enemies, units, ground }), { barred } = ground;
  function step(unit, dt) {
    const { root } = unit, p = root.position, was = root.rotation.y, fromX = p.x, fromZ = p.z;
    field.seat(unit, dt);
    unit.swung = 0;
    if (unit.fall) {
      // 떨어지는 동안에도 가던 쪽으로 나아가 상판 끝을 벗어난다. 내려앉으면 길을 바로 다시 정한다.
      const x = p.x + Math.sin(was) * unit.speed * dt, z = p.z + Math.cos(was) * unit.speed * dt;
      if (ground.free(x, z, p.y, body.r, true)) { p.x = x; p.z = z; } else unit.speed = 0;
      unit.vx = (p.x - fromX) / dt; unit.vz = (p.z - fromZ) / dt; unit.thinkAt = 0;
      return;
    }
    unit.ford.ahead = waterUnder(field, feet, p.x, p.z, p.y, root.rotation.y);
    regroup(unit, dt);
    if (field.clock >= unit.thinkAt) think(unit);
    const away = Math.hypot(p.x - tank.position.x, p.z - tank.position.z), top = policy.maxFwd * fordPace(unit.ford);
    if (away > march.chaseFrom || unit.apart) unit.chasing = true; else if (away < march.chaseTo) unit.chasing = false;
    steer(unit);
    let want = 0;
    // 달리는 중에 뒤에 잡힌 자리로 돌아가면 제자리에서 맴돌다 뒤처진다. 자리가 따라올 때까지 늦춰 간다.
    const convoy = Math.hypot(lead.x, lead.z);
    if (aim.on && unit.way === 'post' && convoy > march.convoy && (aim.x - p.x) * lead.x + (aim.z - p.z) * lead.z < 0) {
      aim.on = false;
      const err = wrap(Math.atan2(lead.x, lead.z) - root.rotation.y);
      root.rotation.y += clamp(err, -march.turn * dt, march.turn * dt);
      if (unit.coast) want = convoy / march.lead * march.coast * Math.max(0, Math.cos(err));
    }
    if (aim.on) {
      const err = wrap(Math.atan2(aim.x - p.x, aim.z - p.z) - root.rotation.y), pace = unit.drop ? 1 : unit.chasing ? chasePace(top, top) : keepUp(aim.left, unit.way === 'post' ? unit.gait : 1);
      const rate = march.turn * Math.min(1.6, pace), off = Math.abs(err), far = Math.hypot(aim.x - p.x, aim.z - p.z);
      root.rotation.y += clamp(err, -rate * dt, rate * dt);
      want = Math.min(top * pace * Math.max(.12, Math.cos(Math.min(1.45, off))), Math.sqrt(2 * march.brake * .5 * aim.left) + .4);
      if (off > .2) want = Math.min(want, Math.max(1, rate * far / (2 * Math.sin(Math.min(1.5, off))))); // 도는 원 안에 목표가 들어오면 늦춘다
    }
    unit.speed += clamp(want - unit.speed, -march.brake * dt, march.gain * dt * (unit.chasing ? 1.6 : 1));
    const sin = Math.sin(root.rotation.y), cos = Math.cos(root.rotation.y);
    if (unit.speed > .05 && barred(unit, p.x + sin * 4.2, p.z + cos * 4.2)) { // 앞바퀴가 닿을 자리
      unit.speed = 0;
      if (field.clock < unit.forceUntil) unit.forceUntil = 0;
      if (unit.thinkAt > field.clock + .2) unit.thinkAt = field.clock + .2;
    }
    if (unit.speed > .01) shift(unit, p.x + sin * unit.speed * dt, p.z + cos * unit.speed * dt);
    separate(unit);
    if (unit.speed > .05 || p.x !== fromX || p.z !== fromZ) buildings(unit, dt);
    const mx = p.x - fromX, mz = p.z - fromZ, ahead = mx * sin + mz * cos, turned = wrap(root.rotation.y - was) * march.half;
    unit.vx = mx / dt; unit.vz = mz / dt; unit.swung = wrap(root.rotation.y - was);
    if (Math.abs(ahead) + Math.abs(turned) > 1e-4) unit.shape.roll?.(ahead - turned, ahead + turned);
    // 가려는데 나아가지 못하면 건물을 밀고 곧장 간다.
    if (field.clock - unit.markAt > march.stuckFor) {
      if (aim.on && field.clock >= unit.forceUntil && Math.hypot(p.x - unit.markX, p.z - unit.markZ) < 1) { unit.forceUntil = field.clock + march.forceFor; unit.thinkAt = 0; }
      unit.markAt = field.clock; unit.markX = p.x; unit.markZ = p.z;
    }
  }
  return { track: trail.track, step, stand, reset() { trail.reset(); posts.reset(); } };
}
