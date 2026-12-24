// 정본: [웨이브](../../../../design/BATTLE-CANON.md#웨이브)
// 지상 적의 주행. 전차까지의 길을 받아 오른쪽 차로로 따라가고, 앞이 막히면 옆으로 비켜 가고, 건물에 닿으면 우회로로 길에 돌아온다.
import * as THREE from 'three';
import { FCS_SPECS, enemies } from '../../../../game-mode/src/enemies/assets.js';
import { foeOf, seesFoe } from '../../../../game-mode/src/escort/foe.js';
import { field } from '../../../../game-mode/src/field/hook.js';
import { late } from '../../../../game-mode/src/late.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { createDetour } from '../detour.js';
import { fly } from './fly.js';
import { front, wrap } from './level.js';
import { seat } from './seat.js';

const turnRate = { heavy: .9, light: 1.5 }, lane = { heavy: 2.2, light: 1.4 }, spacing = 9, body = 4.5, airSpeed = 4;
// 우회로에서는 꺾이는 자리마다 제자리에서 돌고, 이 속도(m/s)를 넘지 않는다.
const detourSpeed = 5.6;

/** 길을 오른쪽 차로로 옮기고 2m 간격으로 나눈다. */
export function lanePath(points, side) {
  const out = [];
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], dx = points[i][0] - ax, dz = points[i][1] - az, length = Math.hypot(dx, dz);
    if (length < .2) continue;
    const n = Math.max(1, Math.round(length / 2)), rx = -dz / length * side, rz = dx / length * side;
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      let px = ax + dx * k / n + rx, pz = az + dz * k / n + rz;
      if (field.near(px, pz, 2).some(b => !b.isDeck && !b.over && b.state === 'intact' && field.gap(b, px, pz) < 1.6)) { px -= rx; pz -= rz; }
      out.push([px, pz]);
    }
  }
  return out;
}

// 뒤로 처지거나 멀어진 적은 우리 전차 최고 속도의 1.5배로 쫓아와, 주포가 돌아보는 60m 안에 든다.
// 배율은 유닛의 평소 속도마다 다르고 세 배보다 작아지지 않는다.
const frontLimit = Math.cos(front);
const shaded = 4;
function pace(e, p, own) {
  const chaseSpeed = Math.max(3, 1.5 * late.steeringPolicy.maxFwd / own);
  const dx = p.x - tankRoot.position.x, dz = p.z - tankRoot.position.z, away = Math.hypot(dx, dz);
  if (away > FCS_SPECS.main.maxRange) return chaseSpeed;
  // 건물에 가려 있으면 가까이 있어도 주포가 닿지 않는다. 모퉁이에서 잠깐 가린 것은 넘긴다.
  if (e.kind !== 'air') {
    if (field.sees(e)) e.shownAt = field.clock;
    else if (field.clock - (e.shownAt ??= field.clock) > shaded) return chaseSpeed;
  }
  if (field.driven()) return 1;
  const yaw = field.travelYaw();
  return dx * Math.sin(yaw) + dz * Math.cos(yaw) < frontLimit * away ? chaseSpeed : 1;
}

function walled(x, z) {
  for (const b of field.cellOf(x, z)) if (!b.isDeck && !b.over && b.state === 'intact' && field.gap(b, x, z) === 0) return true;
  return false;
}
/** 비켜 갈 틈이 없어 지나치는 중인 앞차. 그 밖의 적과는 겹치지 않는다. */
const passing = nav => field.clock < nav.pass ? nav.through : undefined;
/** 다음 걸음에 차체가 겹칠 만큼 더 가까워지는 지상 적. */
function touching(e, nx, nz) {
  const p = e.root.position, through = passing(e.nav);
  for (const o of enemies) {
    if (o === e || o === through || !o.alive || o.kind === 'air') continue;
    const q = o.root.position, d = Math.hypot(q.x - nx, q.z - nz);
    if (d < body && d < Math.hypot(q.x - p.x, q.z - p.z) && Math.abs(q.y - p.y) < 4) return o;
  }
  return undefined;
}
const overlapped = e => {
  const p = e.root.position;
  for (const o of enemies) if (o !== e && o.alive && o.kind !== 'air' && Math.hypot(o.root.position.x - p.x, o.root.position.z - p.z) < body) return true;
  return false;
};
function sameEnd(a, b) {
  if (!a?.length || !b?.length) return false;
  const p = a[a.length - 1], q = b[b.length - 1];
  return Math.hypot(p[0] - q[0], p[1] - q[1]) < 12;
}
/** 길에서 앞차를 막 지난 점의 번호. */
function beyond(nav, { root: { position: q } }) {
  let next = nav.i + 1;
  for (let k = nav.i, end = Math.min(nav.path.length, nav.i + 16); k < end; k++) if (Math.hypot(nav.path[k][0] - q.x, nav.path[k][1] - q.z) < body + 2) next = k + 1;
  return next;
}

/** `route(종류, 자리)` 는 그 자리에서 전차까지의 길이다. */
export function enemyDriving(route) {
  const velocities = new WeakMap(), detour = createDetour(field, enemies);
  const go = (e, x, z) => { const v = velocities.get(e); if (v) { v[0] = x; v[1] = z; } else velocities.set(e, [x, z]); };
  /** 한 걸음 달리고 움직인 거리를 돌려준다. */
  function drive(e, dt, own, fast) {
    const p = e.root.position, tank = tankRoot.position;
    seat(e, dt);
    if (e.stationary || e.fall) { go(e, 0, 0); return 0; }
    const nav = e.nav ??= { path: null, i: 0, at: -99, goal: [0, 0], wait: 0, pass: 0, from: [p.x, p.z], mark: field.clock, aside: [], turn: 0, join: 0, askAt: -9, parked: false, through: undefined };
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
    // 비켜 갈 틈이 없어 앞차를 지나치는 중이면 겹친 채 서지 않는다.
    if (hold && (field.clock > nav.pass || !overlapped(e))) return stop();
    // 건물에 닿은 적은 우회로를 따라 길로 돌아간 뒤 다시 달린다.
    if (nav.turn < nav.aside.length) {
      const ax = nav.aside[nav.turn] - p.x, az = nav.aside[nav.turn + 1] - p.z, left = Math.hypot(ax, az);
      const off = left > .01 ? wrap(Math.atan2(ax, az) - e.root.rotation.y) : 0, most = turnRate[e.kind] * dt;
      e.root.rotation.y += THREE.MathUtils.clamp(off, -most, most);
      if (Math.abs(off) > most) return held();
      const speed = Math.min(detourSpeed, own * fast), step = Math.min(left, speed * dt), nx = left > .01 ? p.x + ax / left * step : p.x, nz = left > .01 ? p.z + az / left * step : p.z;
      if (touching(e, nx, nz)) {
        nav.wait += dt;
        if (nav.wait > 2) nav.aside.length = 0; // 비켜 갈 자리에 다른 적이 들어왔다
        return stop();
      }
      if (!walled(nx, nz)) {
        p.x = nx; p.z = nz;
        if (step === left && (nav.turn += 2) >= nav.aside.length) nav.i = nav.join;
        tally();
        go(e, Math.sin(e.root.rotation.y) * speed, Math.cos(e.root.rotation.y) * speed);
        return step;
      }
      nav.aside.length = 0;
    }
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
    if (nav.i >= nav.path.length) { nav.parked = true; return stop(); } // 탱크가 선 도로 끝까지 왔다
    const [gx, gz] = nav.path[nav.i], want = Math.atan2(gx - p.x, gz - p.z), err = wrap(want - e.root.rotation.y), rate = turnRate[e.kind] * dt;
    // 앞이 1.5초 동안 막히면 옆으로 비켜 간다. 6초가 지나도록 비켜 갈 틈이 없으면 앞차를 지나친다.
    let front;
    const through = passing(nav);
    for (const o of enemies) {
      if (o === e || o === through || !o.alive || o.kind === 'air') continue;
      const dx = o.root.position.x - p.x, dz = o.root.position.z - p.z, d = Math.hypot(dx, dz);
      if (d < spacing && (dx * Math.sin(want) + dz * Math.cos(want)) / (d || 1) > .6) { front = o; break; }
    }
    const queued = () => {
      nav.wait += dt;
      if (nav.wait > 1.5 && field.clock >= nav.askAt) {
        const past = beyond(nav, front);
        // 앞차가 길 끝에 섰거나 길 끝의 줄에 서 있으면 그 뒤에 선다. 지나쳐도 갈 자리가 없다.
        if (past >= nav.path.length || front.nav?.parked && sameEnd(nav.path, front.nav.path)) { nav.wait = 0; nav.parked = true; return stop(); }
        const join = detour(p, nav.path, past, nav.aside);
        if (join >= 0) { nav.wait = nav.turn = 0; nav.join = join; }
        else if (join === -1) {
          nav.askAt = field.clock + 1;
          if (nav.wait > 6) { nav.wait = 0; nav.pass = field.clock + 5; nav.through = front; }
        }
      }
      return stop();
    };
    if (front) return queued();
    e.root.rotation.y += THREE.MathUtils.clamp(err, -rate, rate);
    const speed = own * fast * Math.max(.12, Math.cos(Math.min(1.45, Math.abs(err)))), step = speed * dt, nx = p.x + Math.sin(e.root.rotation.y) * step, nz = p.z + Math.cos(e.root.rotation.y) * step;
    if (front = touching(e, nx, nz)) return queued();
    nav.wait = 0;
    if (field.water(nx, nz) === 1 && !field.deckAt(nx, nz, p.y + .5)) return held();
    if (walled(nx, nz)) {
      if (field.clock >= nav.askAt) {
        const join = detour(p, nav.path, nav.i, nav.aside);
        if (join !== undefined) nav.askAt = field.clock + 1;
        if (join >= 0) { nav.turn = 0; nav.join = join; }
        else if (join === -1) { nav.path = null; nav.at = field.clock - 2; }
      }
      return held();
    }
    p.x = nx; p.z = nz;
    nav.parked = false;
    tally();
    go(e, Math.sin(e.root.rotation.y) * speed, Math.cos(e.root.rotation.y) * speed);
    return step;
  }
  return {
    velocity(e, out) { const v = velocities.get(e); return v ? out.set(v[0], 0, v[1]) : out.set(0, 0, 0); },
    move(e, dt, ts) {
      const own = e.kind === 'air' ? airSpeed : e.speed ?? 2, fast = e.pace = pace(e, e.root.position, own);
      return e.kind === 'air' ? fly(e, dt, ts, own, fast) : drive(e, dt, own, fast);
    },
  };
}
