// 정본: [민간 차량](../../../design/BATTLE-CANON.md#민간-차량)
// 차를 움직인다. 길 선에 탄 차는 선을 따라가고, 풀린 차는 덜 위험한 방향을 골라 바퀴를 꺾는다.
import { field } from '../../../game-mode/src/field/hook.js';
import { headX, headZ } from './driver-car.js';
import { along } from './driver-lanes.js';
import { rules, wrap } from './driving.js';

const { PI, abs, atan2, cos, exp, hypot, max, min, sin, tan } = Math;

/** 선에 탄 차를 길 위에 놓는다. 선으로 돌아온 직후의 어긋남은 서서히 없앤다. */
export function ride(c, dt) {
  const [x, z, y, hint] = along(c.lane, c.s, c.part);
  c.part = hint;
  const [ax, az, ay] = along(c.lane, min(c.lane.length, c.s + 1.6), hint), fade = exp(-dt * 1.6);
  c.off[0] *= fade; c.off[1] *= fade; c.off[2] *= fade;
  if (hypot(ax - x, az - z) > .1) { c.yaw = -atan2(az - z, ax - x) + c.off[2]; c.pitch = atan2(ay - y, hypot(ax - x, az - z)); }
  c.x = x + c.off[0]; c.z = z + c.off[1]; c.y = y;
}
/** 풀린 차: 앞뒤 바퀴가 있는 차로 움직이고 땅 높이를 따른다. */
function roll(c, dt, turn, speed) {
  const pull = speed > abs(c.v) ? 5.5 : 9;
  c.steer += max(-2.6 * dt, min(2.6 * dt, turn - c.steer));
  c.v += max(-pull * dt, min(pull * dt, speed - c.v));
  const move = c.v * c.gear * dt;
  c.yaw = wrap(c.yaw + move * tan(c.steer) / rules.axle);
  c.x += headX(c) * move; c.z += headZ(c) * move;
  const h = d => field.height(c.x + headX(c) * d, c.z + headZ(c) * d, c.y + .5), front = h(1.4), rear = h(-1.4), ease = 1 - exp(-dt * 12);
  c.y += ((front + rear) / 2 + .03 - c.y) * ease;
  c.pitch += (atan2(front - rear, 2.8) - c.pitch) * ease;
}
const slots = [];
for (const gear of [1, -1]) for (const turn of [0, PI / 6, -PI / 6, PI / 3, -PI / 3]) slots.push({ gear, turn });

export function driverMotion({ shut, danger }) {
  /** 앞뒤로 갈 수 있는 방향 열 가지의 위험과 관심을 적고, 가장 덜 위험한 것 가운데 관심이 큰 쪽을 고른다. `to` 는 가고 싶은 방향(yaw)이고, `rear` 가 참이면 그쪽으로 뒷걸음한다. */
  function choose(c, to, only, rear) {
    const err = wrap(to - c.yaw - (rear ? PI : 0));
    let best, score = -Infinity;
    for (const slot of slots) {
      const { gear, turn } = slot;
      if (only && gear !== only) continue;
      let wish;
      if (rear) wish = cos(err + turn);
      else if (abs(err) < 1.75) wish = gear > 0 ? cos(err - turn) : only ? cos(turn) : -.4;
      else wish = only && gear < 0 ? cos(wrap(err - PI) - turn) : (turn * err * gear > 0 ? .4 + abs(turn) * .3 : -.2); // 돌아서는 동안: 앞으로는 그쪽으로, 뒤로는 반대로 꺾는다
      if (gear === c.gear) wish += .22;
      const mid = c.yaw + turn * .5 * gear, end = c.yaw + turn * gear, first = 3.4 * gear, then = 3 * gear;
      const x = c.x + cos(mid) * first, z = c.z - sin(mid) * first;
      const x2 = x + cos(end) * then, z2 = z - sin(end) * then, risk = shut(c.x, c.z, x, z) ? 1 : max(danger(c, x, z), .85 * (shut(x, z, x2, z2) ? 1 : danger(c, x2, z2)));
      const value = wish - Math.round(risk * 4) * 2.5;
      if (value > score) { score = value; best = slot; c.risk = risk; }
    }
    c.slot = best;
    // 고른 칸이 목표와 가장 가까운 칸이면 목표 각을 그대로 쓴다.
    c.turnTo = rear ? (abs(err + best.turn) < PI / 11 ? -err : best.turn) : best.gear > 0 && abs(err) < 1.75 && abs(err - best.turn) < PI / 11 ? err : best.turn;
  }
  function steerOn(c, dt, speed) {
    const { gear } = c.slot, sharp = min(1, abs(c.turnTo) / 1.05);
    if (gear !== c.gear) { if (c.v > .25) { roll(c, dt, c.steer, 0); return; } c.gear = gear; c.shifts = (c.shifts ?? 0) + 1; }
    roll(c, dt, max(-rules.turn, min(rules.turn, c.turnTo * 1.1)) * 1, c.risk > .85 ? 0 : speed * (1 - .55 * sharp) * (1 - .5 * c.risk) * (gear < 0 ? .6 : 1));
  }
  return { choose, steerOn };
}
