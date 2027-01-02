// 정본: [민간 차량](../../../design/BATTLE-CANON.md#민간-차량)
// 차의 상태마다 하는 일: 달리기, 멈춤, 우회, 겁먹음, 돌진, 떨어짐.
import { field } from '../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { between, go, headX, headZ } from './driver-car.js';
import { ride } from './driver-motion.js';
import { idm, rules, wrap } from './driving.js';

const { atan2, hypot, max, min } = Math;

export function driverActs({ look, shut }, { choose, steerOn }, { detour, settle }, { lose, burst }) {
  let active = [], tankSpeed = [0, 0];
  function alarm(c, x, z) {
    c.fright = [x, z];
    if (c.state === 'charge') return;
    if (c.state !== 'panic') {
      const rammers = active.filter(o => o.state === 'charge').length;
      if (c.random() < rules.charge && rammers < rules.chargers && hypot(c.x - tankRoot.position.x, c.z - tankRoot.position.z) < 110) { go(c, 'charge', rules.chargeFor); return; }
      go(c, 'panic'); c.whimFor = 0;
    }
    c.timer = between(c, rules.calm);
  }
  const acts = {
    drive(c, dt, tick, close) {
      if (c.pass > 0) c.pass -= dt;
      if (close && (tick + c.index) % (c.away < rules.near ? 2 : 4) === 0) { const seen = look(c); c.seen = seen.gap; c.seenV = seen.v; c.blocked = seen.block; c.stopAt = seen.block ? seen.at : c.stopAt; c.crossed = !seen.block && seen.gap < Infinity; }
      else if (!close) { c.seen = Infinity; c.blocked = false; }
      else if (c.seen < Infinity) c.seen -= (c.v - c.seenV) * dt;
      c.v = max(0, c.v + idm(c.v, c.want, c.seen, c.v - c.seenV) * dt);
      if (c.seen < .4) c.v = 0;
      c.s += c.v * dt;
      if (c.s >= c.lane.length) { c.s = 0; c.part = 1; ride(c, dt); c.was = undefined; return; }
      ride(c, dt);
      c.jam = c.v < .3 ? c.jam + dt : 0;
      if (c.jam > .2 && c.blocked) go(c, 'halt', between(c, rules.wait));
      else if (c.jam > 6 && c.crossed) { c.pass = 3; c.jam = 0; }
    },
    halt(c, dt, tick) {
      c.v = 0;
      ride(c, dt);
      c.timer -= dt;
      if ((tick + c.index) % 8 === 0) { const seen = look(c); if (!seen.block || seen.gap > 9) { go(c, 'drive'); c.seen = seen.gap; c.seenV = seen.v; c.blocked = false; return; } c.stopAt = [...seen.at]; }
      if (c.timer <= 0) detour(c, tick);
    },
    detour(c, dt, tick) {
      const { path } = c;
      while (c.at < path.length - 1 && hypot(path[c.at][0] - c.x, path[c.at][1] - c.z) < 5.5) c.at++;
      // 앞선 마디를 건너뛰어도 길이 이어지면 가까운 마디로 옮긴다.
      for (let k = c.at + 1; k < min(path.length, c.at + 4); k++) if (hypot(path[k][0] - c.x, path[k][1] - c.z) < hypot(path[c.at][0] - c.x, path[c.at][1] - c.z)) c.at = k;
      const [gx, gz] = path[c.at];
      if ((c.think -= dt) <= 0) { c.think = .1; choose(c, -atan2(gz - c.z, gx - c.x), c.back ? -1 : undefined, c.back); }
      steerOn(c, dt, 6.2);
      c.timer += dt;
      if (c.back && c.at >= path.length - 1 && hypot(gx - c.x, gz - c.z) < 5) { detour(c, tick); return; }
      if (!c.back && tick % 5 === c.index % 5 && c.timer > 1 && settle(c, c.to)) return;
      if (hypot(c.x - c.moved[0], c.z - c.moved[1]) > 2) c.moved = [c.x, c.z, c.timer];
      // 14초 동안 길에 올라서지 못하면 온 길로 돌아간다.
      if (!c.back && c.timer > 14 && c.at < 4) { c.plain = !c.plain; c.lane = c.to; c.backed = true; detour(c, tick); return; }
      // 6초 동안 2m 를 못 가거나 길 끝을 지나치면 다시 찾는다.
      if (c.timer - c.moved[2] > 6 || c.at === path.length - 1 && hypot(gx - c.x, gz - c.z) < 4) { c.lane = c.to; c.backed = c.back; detour(c, tick); }
    },
    panic(c, dt, tick) {
      c.timer -= dt;
      const tx = c.x - tankRoot.position.x, tz = c.z - tankRoot.position.z, close = hypot(tx, tz);
      if (close < rules.scared) c.timer = max(c.timer, 2);
      if ((c.whimFor -= dt) <= 0) {
        c.whimFor = between(c, rules.whim);
        const pick = c.random(), flee = c.fright ? -atan2(c.z - c.fright[1], c.x - c.fright[0]) : c.yaw;
        c.whim = pick < .18 ? 'brake' : pick < .38 ? 'back' : pick < .68 ? 'cross' : 'side';
        // 겁에 질려 고른 방향에는 도망갈 쪽이 절반 섞인다.
        const wish = c.whim === 'cross' ? c.yaw + .7 + c.random() * 1.5 : c.whim === 'side' ? c.yaw - .5 - c.random() * .4 : c.yaw;
        c.aim = c.random() < .5 ? flee : wish; c.pace = 5.5 + c.random() * 5;
      }
      if ((c.think -= dt) <= 0) { c.think = .1; if (close < 16) choose(c, -atan2(tz, tx)); else choose(c, c.whim === 'back' ? c.yaw + (c.aim > c.yaw ? .3 : -.3) : c.aim, c.whim === 'back' ? -1 : c.whim === 'brake' ? c.gear : undefined); }
      steerOn(c, dt, close < 16 ? 9 : c.whim === 'brake' ? 0 : c.pace);
      if (c.timer <= 0) { if (!settle(c, c.lane) && !(c.lane.back && settle(c, c.lane.back))) detour(c, tick); }
    },
    charge(c, dt) {
      c.timer -= dt;
      const { x, z } = tankRoot.position, lead = min(1.4, hypot(x - c.x, z - c.z) / rules.chargeSpeed), gx = x + tankSpeed[0] * lead, gz = z + tankSpeed[1] * lead;
      if ((c.think -= dt) <= 0) { c.think = .066; choose(c, -atan2(gz - c.z, gx - c.x)); }
      const straight = hypot(x - c.x, z - c.z) < 12 && !shut(c.x, c.z, x, z);
      if (straight) { c.risk = 0; if (c.gear > 0) c.turnTo = wrap(-atan2(gz - c.z, gx - c.x) - c.yaw); }
      steerOn(c, dt, rules.chargeSpeed);
      if (field.under(c.x + headX(c) * 1.7, c.z + headZ(c) * 1.7, .5, c.y)) { burst(c, true); return; }
      if (c.timer <= 0) { go(c, 'panic'); c.whimFor = 0; c.timer = between(c, rules.calm); c.fright = [x, z]; }
    },
    fall(c, dt) {
      c.drop += 9.8 * dt; c.y -= c.drop * dt; c.pitch -= .5 * dt;
      if (c.y > field.height(c.x, c.z)) return;
      if (field.water(c.x, c.z) === 1) { lose(c); for (let i = 0; i < 6; i++) field.puff(c.x, c.y + .5, c.z, (c.random() - .5) * 5, 3 + c.random() * 3, (c.random() - .5) * 5, .8, 3.5, 1.1, .4, .7); } else burst(c, false);
    },
  };
  return {
    acts, alarm,
    /** 이번 걸음에 움직이는 차와 전차의 속도. 돌진할 수와 앞질러 겨눌 자리를 정한다. */
    begin(cars, speed) { active = cars; tankSpeed = speed; },
  };
}
