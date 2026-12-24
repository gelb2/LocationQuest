// 정본: [웨이브](../../../../design/BATTLE-CANON.md#웨이브)
// 지상 적의 주행. 전차까지의 길을 받아 오른쪽 차로로 따라가고, 앞이 막히면 기다렸다 비켜 간다.
import * as THREE from 'three';
import { FCS_SPECS, enemies } from '../../../../game-mode/src/enemies/assets.js';
import { foeOf, seesFoe } from '../../../../game-mode/src/escort/foe.js';
import { field } from '../../../../game-mode/src/field/hook.js';
import { late } from '../../../../game-mode/src/late.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { fly } from './fly.js';
import { front, wrap } from './level.js';
import { seat } from './seat.js';

const turnRate = { heavy: .9, light: 1.5 }, lane = { heavy: 2.2, light: 1.4 }, spacing = 9, airSpeed = 4;

/** 길을 오른쪽 차로로 옮기고 2m 간격으로 나눈다. */
export function lanePath(points, side) {
  const out = [];
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], dx = points[i][0] - ax, dz = points[i][1] - az, length = Math.hypot(dx, dz);
    if (length < .2) continue;
    const n = Math.max(1, Math.round(length / 2)), rx = -dz / length * side, rz = dx / length * side;
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      let px = ax + dx * k / n + rx, pz = az + dz * k / n + rz;
      if (field.near(px, pz, 2).some(b => !b.isDeck && b.state === 'intact' && field.gap(b, px, pz) < 1.6)) { px -= rx; pz -= rz; }
      out.push([px, pz]);
    }
  }
  return out;
}

// 뒤로 처지거나 멀어진 적은 우리 전차 최고 속도의 1.5배로 쫓아와, 주포가 돌아보는 60m 안에 든다.
// 배율은 유닛의 평소 속도마다 다르고 세 배보다 작아지지 않는다.
const frontLimit = Math.cos(front);
function pace(p, own) {
  const chaseSpeed = Math.max(3, 1.5 * late.steeringPolicy.maxFwd / own);
  const dx = p.x - tankRoot.position.x, dz = p.z - tankRoot.position.z, away = Math.hypot(dx, dz);
  if (away > FCS_SPECS.main.maxRange) return chaseSpeed;
  if (field.driven()) return 1;
  const yaw = field.travelYaw();
  return dx * Math.sin(yaw) + dz * Math.cos(yaw) < frontLimit * away ? chaseSpeed : 1;
}

/** `route(종류, 자리)` 는 그 자리에서 전차까지의 길이다. */
export function enemyDriving(route) {
  const velocities = new WeakMap();
  const go = (e, x, z) => { const v = velocities.get(e); if (v) { v[0] = x; v[1] = z; } else velocities.set(e, [x, z]); };
  /** 한 걸음 달리고 움직인 거리를 돌려준다. */
  function drive(e, dt, own, fast) {
    const p = e.root.position, tank = tankRoot.position;
    seat(e, dt);
    if (e.stationary || e.fall) { go(e, 0, 0); return 0; }
    const nav = e.nav ??= { path: null, i: 0, at: -99, goal: [0, 0], wait: 0, pass: 0, from: [p.x, p.z], mark: field.clock };
    // 멈춰 쏠 거리는 노리는 차까지로, 길과 추격은 우리 전차까지로 잰다.
    const prey = foeOf(e)?.root.position ?? tank, away = Math.hypot(prey.x - p.x, prey.z - p.z), hold = away <= (fast > 1 ? Math.min(45, e.standoff ?? 60) : e.standoff ?? 60) && seesFoe(e);
    const stop = () => { go(e, 0, 0); nav.mark = field.clock; nav.from[0] = p.x; nav.from[1] = p.z; return 0; };
    // 가려는데 못 가는 동안에는 막힘 시계를 되돌리지 않는다. 8초 동안 0.8m 를 못 가면 막힌 적으로 센다.
    const tally = () => {
      if (field.clock - nav.mark <= 8) return;
      if (Math.hypot(p.x - nav.from[0], p.z - nav.from[1]) < .8 && !e.stuck) { e.stuck = true; field.stats.stuck++; field.note(`${e.kind} #${e.id} 8초 동안 0.8m 못 감`, p); }
      nav.mark = field.clock; nav.from[0] = p.x; nav.from[1] = p.z;
    };
    const held = () => { go(e, 0, 0); tally(); return 0; };
    if (hold) return stop();
    // 탱크가 20m 넘게 움직였거나 길이 바뀌면 4초 간격으로 다시 찾는다.
    if (field.clock - nav.at > 4 && (!nav.path || nav.at < 0 || Math.hypot(nav.goal[0] - tank.x, nav.goal[1] - tank.z) > 20)) {
      nav.at = field.clock + (e.id % 5) * .12; nav.goal = [tank.x, tank.z];
      const way = route(e.kind, p);
      nav.path = way ? lanePath(way.points.slice(1), lane[e.kind]) : null; nav.i = 0; nav.none = !way;
      if (!way && !e.lost) { e.lost = true; field.stats.lost++; field.note(`${e.kind} #${e.id} 길 없음`, p); }
    }
    if (!nav.path) return nav.none ? stop() : held();
    // 추격 속도에서는 도는 반지름이 7m를 넘어 3m 안으로 들지 못한 점의 둘레를 맴돈다. 앞 16m 안에서 가장 가까운 점까지는 지나친 것으로 본다.
    let close = Infinity;
    for (let k = nav.i, end = Math.min(nav.path.length, nav.i + 9); k < end; k++) { const d = Math.hypot(nav.path[k][0] - p.x, nav.path[k][1] - p.z); if (d < close) { close = d; nav.i = k; } }
    while (nav.i < nav.path.length && Math.hypot(nav.path[nav.i][0] - p.x, nav.path[nav.i][1] - p.z) < 3) nav.i++;
    if (nav.i >= nav.path.length) return stop(); // 탱크가 선 도로 끝까지 왔다
    const [gx, gz] = nav.path[nav.i], want = Math.atan2(gx - p.x, gz - p.z), err = wrap(want - e.root.rotation.y), rate = turnRate[e.kind] * dt;
    // 앞이 막히면 기다리고, 6초가 지나면 비켜 지나간다.
    let front = false;
    if (field.clock > nav.pass) for (const o of enemies) {
      if (o === e || !o.alive || o.kind === 'air') continue;
      const dx = o.root.position.x - p.x, dz = o.root.position.z - p.z, d = Math.hypot(dx, dz);
      if (d < spacing && (dx * Math.sin(want) + dz * Math.cos(want)) / (d || 1) > .6) { front = true; break; }
    }
    if (front) { nav.wait += dt; if (nav.wait > 6) { nav.wait = 0; nav.pass = field.clock + 5; } return stop(); }
    nav.wait = 0;
    e.root.rotation.y += THREE.MathUtils.clamp(err, -rate, rate);
    const speed = own * fast * Math.max(.12, Math.cos(Math.min(1.45, Math.abs(err)))), step = speed * dt, nx = p.x + Math.sin(e.root.rotation.y) * step, nz = p.z + Math.cos(e.root.rotation.y) * step;
    if (field.water(nx, nz) === 1 && !field.deckAt(nx, nz, p.y + .5)) return held();
    for (const b of field.cellOf(nx, nz)) if (!b.isDeck && b.state === 'intact' && field.gap(b, nx, nz) === 0) { nav.path = null; nav.at = field.clock - 2; return held(); }
    p.x = nx; p.z = nz;
    tally();
    go(e, Math.sin(e.root.rotation.y) * speed, Math.cos(e.root.rotation.y) * speed);
    return step;
  }
  return {
    velocity(e, out) { const v = velocities.get(e); return v ? out.set(v[0], 0, v[1]) : out.set(0, 0, 0); },
    move(e, dt, ts) {
      const own = e.kind === 'air' ? airSpeed : e.speed ?? 2, fast = e.pace = pace(e.root.position, own);
      return e.kind === 'air' ? fly(e, dt, ts, own, fast) : drive(e, dt, own, fast);
    },
  };
}
