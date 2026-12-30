// 정본: [웨이브](../../../../design/BATTLE-CANON.md#웨이브)
// 지상 적의 주행. 전차까지의 길을 받아 오른쪽 차로로 따라가고, 앞이 막히면 옆으로 비켜 가고, 건물에 닿으면 우회로로 길에 돌아온다.
import { createApproach } from '../approach.js';
import { createDetour } from '../detour.js';
import { createBlocked } from './blocked.js';
import { fly } from './fly.js';
import { front, ground, levelAt, wrap } from './level.js';

const turnRate = { heavy: .9, light: 1.5 }, lane = { heavy: 2.2, light: 1.4 }, spacing = 9, airSpeed = 4;
// 우회로에서는 꺾이는 자리마다 제자리에서 돌고, 이 속도(m/s)를 넘지 않는다.
const detourSpeed = 5.6;

/** 길을 오른쪽 차로로 옮기고 2m 간격으로 나눈다. */
export function lanePath(points, side, ports) {
  const out = [];
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], dx = points[i][0] - ax, dz = points[i][1] - az, length = Math.hypot(dx, dz);
    if (length < .2) continue;
    const n = Math.max(1, Math.round(length / 2)), rx = -dz / length * side, rz = dx / length * side;
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      let px = ax + dx * k / n + rx, pz = az + dz * k / n + rz;
      // 차로가 건물에 닿거나 상판 밖의 물 위로 나가면 길 가운데로 간다.
      if (ports.water(px, pz) === 1 && !ports.deckAt(px, pz) || ports.near(px, pz, 2).some(b => !b.isDeck && !b.over && b.state === 'intact' && ports.gap(b, px, pz) < 1.6)) { px -= rx; pz -= rz; }
      out.push([px, pz]);
    }
  }
  return out;
}

// 뒤로 처지거나 멀어진 적은 우리 전차 최고 속도의 1.5배로 쫓아와, 주포가 돌아보는 60m 안에 든다.
// 배율은 유닛의 평소 속도마다 다르고 세 배보다 작아지지 않는다.
const frontLimit = Math.cos(front);
const shaded = 4, offRoad = 14;
function pace(e, p, own, ports) {
  const chaseSpeed = Math.max(3, 1.5 * ports.maxForward() / own);
  const dx = p.x - ports.playerPosition().x, dz = p.z - ports.playerPosition().z, away = Math.hypot(dx, dz);
  if (away > ports.maxRange()) return chaseSpeed;
  // 건물에 가려 있으면 가까이 있어도 주포가 닿지 않는다. 모퉁이에서 잠깐 가린 것은 넘긴다.
  if (e.kind !== 'air') {
    if (ports.sees(e)) e.shownAt = ports.clock();
    else if (ports.clock() - (e.shownAt ??= ports.clock()) > shaded) return chaseSpeed;
  }
  if (ports.driven()) return 1;
  const yaw = ports.travelYaw();
  return dx * Math.sin(yaw) + dz * Math.cos(yaw) < frontLimit * away ? chaseSpeed : 1;
}

/** `route(종류, 자리, 자취를 따르던 중인지)` 는 그 자리에서 전차까지의 길이다. */
export function enemyDriving(route, ports) {
  const { ahead, alley, beyond, overlapped, passing, sameEnd, touching, walled, yields } = createBlocked(ports);
  const rest = { x: Infinity, z: Infinity, at: 0 };
  /** 우리 전차가 2초 넘게 한자리에 있는지. 달리는 동안에는 도로 밖의 길을 미리 찾지 않는다. */
  function resting() {
    const { x, z } = ports.playerPosition();
    if (Math.hypot(rest.x - x, rest.z - z) > 3) { rest.x = x; rest.z = z; rest.at = ports.clock(); }
    return ports.clock() - rest.at > 2;
  }

  const { playerPosition, clock, tick, enemies, position, water, deckAt, height, cellOf, gap } = ports;
  const terrain = { water, deckAt, height, cellOf, gap };
  const velocities = new WeakMap();
  const detour = createDetour(terrain, enemies, position, tick);
  const approach = createApproach(terrain, playerPosition, clock, tick);
  const go = (e, x, z) => { const v = velocities.get(e); if (v) { v[0] = x; v[1] = z; } else velocities.set(e, [x, z]); };
  /** 한 걸음 달리고 움직인 거리를 돌려준다. */
  function drive(e, dt, own, fast) {
    const p = ports.position(e), tank = ports.playerPosition();
    ports.seat(e, dt);
    if (e.stationary || e.fall) { go(e, 0, 0); return 0; }
    const nav = e.nav ??= { path: null, i: 0, at: -99, goal: [0, 0], wait: 0, pass: 0, from: [p.x, p.z], mark: ports.clock(), aside: [], turn: 0, join: 0, askAt: -9, parked: false, through: undefined, near: false, closeAt: -9, spare: [], firing: false, trailing: undefined, gave: 0 };
    // 멈춰 쏠 거리는 노리는 차까지로, 길과 추격은 우리 전차까지로 잰다.
    const foe = ports.foeOf(e), prey = foe ? ports.position(foe) : tank, away = Math.hypot(prey.x - p.x, prey.z - p.z), hold = away <= (fast > 1 ? Math.min(45, e.standoff ?? 60) : e.standoff ?? 60) && ports.seesFoe(e);
    const stop = () => { go(e, 0, 0); nav.mark = ports.clock(); nav.from[0] = p.x; nav.from[1] = p.z; return 0; };
    // 가려는데 못 가는 동안에는 막힘 시계를 되돌리지 않는다. 8초 동안 0.8m 를 못 가면 막힌 적으로 센다.
    const tally = () => {
      if (ports.clock() - nav.mark <= 8) return;
      if (Math.hypot(p.x - nav.from[0], p.z - nav.from[1]) < .8 && !e.stuck) { e.stuck = true; ports.stats.stuck++; ports.note(`${e.kind} #${e.id} 8초 동안 0.8m 못 감`, p); }
      nav.mark = ports.clock(); nav.from[0] = p.x; nav.from[1] = p.z;
    };
    const held = () => { go(e, 0, 0); tally(); return 0; };
    nav.firing = hold;
    // 비켜 갈 틈이 없어 앞차를 지나치는 중이면 겹친 채 서지 않는다.
    if (hold && (ports.clock() > nav.pass || !overlapped(e))) return stop();
    // 건물이나 물에 막힌 적은 우회로를 따라 길로 돌아간 뒤 다시 달린다.
    if (nav.turn < nav.aside.length) {
      const ax = nav.aside[nav.turn] - p.x, az = nav.aside[nav.turn + 1] - p.z, left = Math.hypot(ax, az);
      const off = left > .01 ? wrap(Math.atan2(ax, az) - ports.rotation(e).y) : 0, most = turnRate[e.kind] * dt;
      ports.rotation(e).y += Math.max(-most, Math.min(most, off));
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
        go(e, Math.sin(ports.rotation(e).y) * speed, Math.cos(ports.rotation(e).y) * speed);
        return step;
      }
      nav.aside.length = 0;
    }
    // 탱크가 20m 넘게 움직였거나 길이 바뀌면 4초 간격으로 다시 찾는다.
    const moved = Math.hypot(nav.goal[0] - tank.x, nav.goal[1] - tank.z);
    /** 도로 끝에서 전차까지 남은 길을 잇는다. 이었으면 참이다. */
    const closeIn = () => {
      if (nav.near && moved < 10 || ports.clock() < nav.closeAt || levelAt(tank, ports.deckAt) !== ground) return false;
      const path = nav.path ?? nav.spare, found = approach(p, path);
      if (found === false) nav.closeAt = ports.clock() + 1;
      if (!found) return false;
      nav.path = path; nav.i = nav.wait = 0; nav.near = true; nav.none = nav.parked = false; nav.at = ports.clock(); nav.goal[0] = tank.x; nav.goal[1] = tank.z;
      return true;
    };
    // 도로망이 바뀌어도 전차가 그 자리면 가까이 온 길을 지킨다. 도로로 돌아가면 다시 도로 끝에서 시작한다.
    if (nav.near && nav.at < 0 && moved < 20) nav.at = ports.clock();
    if (ports.clock() - nav.at > 4 && (!nav.path || nav.at < 0 || moved > 20)) {
      nav.near = false;
      nav.at = ports.clock() + (e.id % 5) * .12; nav.goal = [tank.x, tank.z];
      const way = route(e.kind, p, nav.trailing);
      nav.trailing = way?.trailing;
      nav.path = way ? lanePath(way.points.slice(1), lane[e.kind], ports) : null; nav.i = 0; nav.none = !way;
      if (!way && !e.lost) { e.lost = true; ports.stats.lost++; ports.note(`${e.kind} #${e.id} 길 없음`, p); }
    }
    if (nav.none && !closeIn()) return stop();
    if (!nav.path) return held();
    // 전차가 도로에서 떨어져 있으면 도로 끝까지 갔다가 되돌아오지 않고, 길이 닿은 자리에서 바로 전차 쪽으로 간다.
    if (!nav.near && moved < 10 && nav.path.length && resting()) {
      const end = nav.path[nav.path.length - 1];
      if (Math.hypot(end[0] - tank.x, end[1] - tank.z) > offRoad && Math.hypot(p.x - tank.x, p.z - tank.z) < 150) closeIn();
    }
    // 추격 속도에서는 도는 반지름이 7m를 넘어 3m 안으로 들지 못한 점의 둘레를 맴돈다. 앞 16m 안에서 가장 가까운 점까지는 지나친 것으로 본다.
    let close = Infinity;
    for (let k = nav.i, end = Math.min(nav.path.length, nav.i + 9); k < end; k++) { const d = Math.hypot(nav.path[k][0] - p.x, nav.path[k][1] - p.z); if (d < close) { close = d; nav.i = k; } }
    while (nav.i < nav.path.length && Math.hypot(nav.path[nav.i][0] - p.x, nav.path[nav.i][1] - p.z) < 3) nav.i++;
    if (nav.i >= nav.path.length) { if (!closeIn()) nav.parked = true; return stop(); } // 탱크가 선 도로 끝까지 왔다
    const [gx, gz] = nav.path[nav.i], want = Math.atan2(gx - p.x, gz - p.z), err = wrap(want - ports.rotation(e).y), rate = turnRate[e.kind] * dt;
    // 앞이 1.5초 동안 막히면 옆으로 비켜 간다. 골목에서 6초가 지나도록 비켜 갈 틈이 없으면 앞차를 지나친다.
    let front;
    const through = passing(nav);
    for (const o of ports.enemies) {
      if (o === e || o === through || !o.alive || o.kind === 'air' || Math.abs(ports.position(o).y - p.y) > 4) continue; // 다리 위와 아래
      const dx = ports.position(o).x - p.x, dz = ports.position(o).z - p.z, d = Math.hypot(dx, dz);
      if (d < spacing && (dx * Math.sin(want) + dz * Math.cos(want)) / (d || 1) > .6 && ahead(nav, o)) { front = o; break; }
    }
    const queued = () => {
      nav.wait += dt;
      if (nav.wait > 1.5 && ports.clock() >= nav.askAt) {
        const past = beyond(nav, front);
        // 앞차가 길 끝에 섰거나 길 끝의 줄에 서 있으면 그 뒤에 선다. 지나쳐도 갈 자리가 없다.
        if (past >= nav.path.length || front.nav?.parked && sameEnd(nav.path, front.nav.path)) { nav.wait = 0; if (!closeIn()) nav.parked = true; return stop(); }
        // 마주 온 적이 이미 비켜 가고 있으면 6초까지 서서 보낸다. 함께 비키면 서로의 길을 막는다.
        if (nav.wait < 6 && front.nav?.turn < front.nav?.aside.length && Math.cos(ports.rotation(front).y - want) < -.5) return stop();
        const join = detour(p, nav.path, past, nav.aside, true);
        if (join >= 0) { nav.wait = nav.turn = 0; nav.join = join; }
        else if (join === -1) {
          nav.askAt = ports.clock() + 1;
          // 전차 앞 골목에서는 앞에서 쏘는 적의 뒤에 줄을 선다.
          if (nav.near && front.nav?.firing) { nav.wait = 0; nav.parked = true; }
          else if (nav.wait > 6 && alley(p)) { nav.wait = 0; nav.pass = ports.clock() + 5; nav.through = front; }
        }
      }
      return stop();
    };
    if (front) return queued();
    // 옆길에서 온 적과 한 길로 합쳐지면 먼저 닿는 적을 6초까지 보낸다. 함께 들어가 붙어 서면 여럿이 우회로를 잡아 서로의 길을 막는다.
    if (!yields(e)) nav.gave = 0; else if (nav.gave < 6) { nav.gave += dt; return stop(); }
    ports.rotation(e).y += Math.max(-rate, Math.min(rate, err));
    const speed = own * fast * Math.max(.12, Math.cos(Math.min(1.45, Math.abs(err)))), step = speed * dt, nx = p.x + Math.sin(ports.rotation(e).y) * step, nz = p.z + Math.cos(ports.rotation(e).y) * step;
    if (front = touching(e, nx, nz)) return queued();
    nav.wait = 0;
    if (walled(nx, nz) || ports.water(nx, nz) === 1 && !ports.deckAt(nx, nz, p.y + .5)) {
      if (ports.clock() >= nav.askAt) {
        const join = detour(p, nav.path, nav.i, nav.aside);
        if (join !== undefined) nav.askAt = ports.clock() + 1;
        if (join >= 0) { nav.turn = 0; nav.join = join; }
        else if (join === -1) { nav.path = null; nav.at = ports.clock() - 2; }
      }
      return held();
    }
    p.x = nx; p.z = nz;
    nav.parked = false;
    tally();
    go(e, Math.sin(ports.rotation(e).y) * speed, Math.cos(ports.rotation(e).y) * speed);
    return step;
  }
  return {
    velocity(e, out) { const v = velocities.get(e); out.x = v ? v[0] : 0; out.y = 0; out.z = v ? v[1] : 0; return out; },
    move(e, dt, ts) {
      const own = e.kind === 'air' ? airSpeed : e.speed ?? 2, fast = e.pace = pace(e, ports.position(e), own, ports);
      return e.kind === 'air' ? fly(e, dt, ts, own, fast, ports) : drive(e, dt, own, fast);
    },
  };
}
