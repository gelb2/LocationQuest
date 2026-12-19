// 시험장의 길과 적 유닛 이동. 지도의 walkingNetwork·walkingRoute 로 차도만 골라 이어 붙이고, 건물과 물에 걸리는 구간과 끊긴 다리는 길에서 뺀다.
import * as THREE from '../compat/three.js';
import { walkingNetwork, walkingRoute } from '../../../game-map/src/mapped/walking-route.js';
import { roadIsFootpath } from '../../../game-map/src/mapped/road-roles.js';
import { late } from '../late.js';
import { enemies, enemyGroup, crushedWrecks } from '../enemies/assets.js';
import { addEnemyInstance } from '../enemies/meshes.js';
import { spawnFighterJetSortie } from '../enemies/jets.js';
import { spawnSprite } from '../effects/spawn.js';
import { tankRoot } from '../tank/hull.js';
import { field } from './hook.js';

const wrap = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

function settle(network) {
  // 가장 큰 덩어리만 쓴다(walkingNetwork 의 inside 와 같은 뜻). 길이 끊길 때마다 다시 센다.
  const { nodes, edges } = network, group = nodes.map(() => -1), sizes = [];
  for (let start = 0; start < nodes.length; start++) {
    if (group[start] >= 0 || !edges[start].size) continue;
    const id = sizes.length, stack = [start]; group[start] = id; sizes.push(0);
    while (stack.length) { const at = stack.pop(); sizes[id]++; for (const next of edges[at].keys()) if (group[next] < 0) { group[next] = id; stack.push(next); } }
  }
  const main = sizes.indexOf(Math.max(...sizes));
  network.group = group;
  network.inside = group.map(id => id === main);
  return network;
}

function cut(network, bad) {
  const { nodes, edges } = network; let removed = 0;
  for (let a = 0; a < nodes.length; a++) for (const b of [...edges[a].keys()]) {
    if (b < a) continue;
    const [ax, az] = nodes[a], dx = nodes[b][0] - ax, dz = nodes[b][1] - az, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 1.5));
    for (let i = 0; i <= n; i++) if (bad(ax + dx * i / n, az + dz * i / n)) { edges[a].delete(b); edges[b].delete(a); removed++; break; }
  }
  settle(network);
  return removed;
}

export function* makeNetworks(data, bounds) {
  const [w, n, e, s] = bounds, within = road => road.centerlines?.some(line => line.some(([x, z]) => x > w && x < e && z > n && z < s));
  const build = width => {
    const roads = data.mobility.roads.filter(road => !roadIsFootpath(road) && road.widthM >= width && within(road));
    const clipped = roads.map(road => ({ ...road, centerlines: road.centerlines.flatMap(line => { const out = [[]]; for (const p of line) { if (p[0] > w && p[0] < e && p[1] > n && p[1] < s) out.at(-1).push(p); else if (out.at(-1).length) out.push([]); } return out.filter(part => part.length > 1); }) }));
    return walkingNetwork({ roads: clipped, bridges: data.mobility.bridges.filter(deck => deck.widthM >= 8) });
  };
  const blocked = (x, z) => field.water(x, z) === 1 && !field.deckAt(x, z) || field.near(x, z, 2).some(b => !b.isDeck && field.gap(b, x, z) < .4);
  const out = {};
  // 폭은 계획 문서의 값: 중전차는 9m 이상, 장갑차는 6m 이상 도로.
  for (const [name, width] of [['heavy', 9], ['light', 6]]) {
    yield;
    const network = build(width);
    yield;
    const cuts = cut(network, blocked);
    out[name] = Object.assign(network, { cuts });
  }
  return out;
}

export function wireNetworks(networks) {
  field.networks = networks;
  field.roadsTurn = 0;
  field.closeRoads = deck => {
    field.roadsTurn++; for (const network of Object.values(networks)) cut(network, (x, z) => field.gap(deck, x, z) === 0); for (const e of enemies) if (e.nav) e.nav.at = -99; };
  field.snapshotRoads = () => Object.fromEntries(Object.entries(networks).map(([k, v]) => [k, v.edges.map(m => new Map(m))]));
  field.restoreRoads = kept => { for (const [k, v] of Object.entries(networks)) { v.edges = kept[k].map(m => new Map(m)); settle(v); } };
  field.route = (kind, from, to) => {
    const found = walkingRoute(networks[kind], from, to);
    return found && Number.isFinite(found.metres) ? found : undefined;
  };
}

// 원본 시안의 웨이브 구성·속도·교전 거리. 원본은 이 거리에서 탱크 둘레를 돌고, 시험장은 이 거리까지 도로를 따라 다가온다.
const wave = [
  { kind: 'heavy', ang: -0.55, dist: 76, spd: 1.6 }, { kind: 'heavy', ang: 0.82, dist: 88, spd: 1.3 }, { kind: 'heavy', ang: 2.45, dist: 82, spd: 1.5 },
  { kind: 'light', ang: 0.18, dist: 44, spd: 5.2 }, { kind: 'light', ang: -1.65, dist: 48, spd: 5.6 }, { kind: 'light', ang: 1.78, dist: 52, spd: 4.9 },
  { kind: 'air', ang: -0.95, dist: 54, alt: 17, spd: 9.5, dir: 1 }, { kind: 'air', ang: 1.25, dist: 62, alt: 22, spd: 10.5, dir: -1 },
];
const entry = { near: 122, far: 190, route: 520 }; // 원본 적 사거리(122m) 밖의 도로에서 나온다
const turnRate = { heavy: .9, light: 1.5 }, lane = { heavy: 2.2, light: 1.4 }, spacing = 9;

export function spawnWave() {
  for (let i = enemies.length - 1; i >= 0; i--) if (!enemies[i].alive) { if (!crushedWrecks.some(w => w.root === enemies[i].root)) enemyGroup.remove(enemies[i].root); enemies.splice(i, 1); }
  const { x, z } = tankRoot.position, taken = [];
  field.stats.waves++;
  for (const spec of wave) {
    if (spec.kind === 'air') {
      const px = x + Math.sin(spec.ang) * entry.near, pz = z + Math.cos(spec.ang) * entry.near;
      const y = Math.max(field.height(px, pz) + spec.alt, ...field.near(px, pz, 14).filter(b => b.state === 'intact').map(b => b.baseY + b.h + 8));
      addEnemyInstance({ kind: 'air', x: px, y, z: pz, orbitAng: spec.ang, orbitDist: entry.near, orbitSpd: spec.spd / spec.dist * spec.dir, anchorX: x, anchorZ: z });
      Object.assign(enemies.at(-1), { alt: spec.alt, orbitGoal: spec.dist });
      field.stats.spawned.air++;
      continue;
    }
    const { nodes, edges, inside } = field.networks[spec.kind], spots = [];
    for (let a = 0; a < nodes.length; a++) {
      if (!inside[a]) continue;
      for (const b of edges[a].keys()) {
        if (b < a) continue;
        const [ax, az] = nodes[a], dx = nodes[b][0] - ax, dz = nodes[b][1] - az, length = Math.hypot(dx, dz), n = Math.max(1, Math.round(length / 14));
        for (let i = 0; i < n; i++) {
          const px = ax + dx * (i + .5) / n, pz = az + dz * (i + .5) / n, away = Math.hypot(px - x, pz - z);
          if (away < entry.near || away > entry.far || field.water(px, pz) || taken.some(([tx, tz]) => Math.hypot(tx - px, tz - pz) < 16) || enemies.some(e => e.alive && Math.hypot(e.root.position.x - px, e.root.position.z - pz) < 14)) continue;
          spots.push({ p: [px, pz], yaw: Math.atan2(dx, dz), off: Math.abs(wrap(Math.atan2(px - x, pz - z) - spec.ang)) + (away - entry.near) * .004 });
        }
      }
    }
    spots.sort((p, q) => p.off - q.off);
    const spot = spots.slice(0, 14).find(({ p }) => { const way = field.route(spec.kind, p, [x, z]); return way && way.metres < entry.route; });
    if (!spot) { field.stats.noSpawn++; continue; }
    taken.push(spot.p);
    addEnemyInstance({ kind: spec.kind, x: spot.p[0], y: 0, z: spot.p[1], rotY: spot.yaw });
    Object.assign(enemies.at(-1), { speed: spec.spd, standoff: spec.dist });
    field.stats.spawned[spec.kind]++;
  }
  spawnFighterJetSortie(2.4);
  field.stats.spawned.jet++;
}

/** 길을 오른쪽 차로로 옮기고 2m 간격으로 나눈다. */
function lanePath(points, side) {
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

const velocities = new WeakMap();
export const velocity = (e, out) => { const v = velocities.get(e); return v ? out.set(v[0], 0, v[1]) : out.set(0, 0, 0); };

function seat(e, dt) {
  const p = e.root.position, yaw = e.root.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw), half = e.kind === 'heavy' ? 2.6 : 2.2;
  const h = (f, r) => field.height(p.x + sin * f + cos * r, p.z + cos * f - sin * r, p.y + .5);
  const front = h(half, 0), back = h(-half, 0), left = h(0, 1.4), right = h(0, -1.4), floor = Math.max(h(0, 0), (front + back) / 2);
  if (floor < p.y - .8) {
    if (!e.fall && field.clock - (e.fellAt ?? -9) > 2) field.onFall(e.kind === 'heavy' ? '적 중전차' : '적 장갑차');
    e.fellAt = field.clock; e.fall ||= 0;
    e.fall += 9.8 * dt; p.y = Math.max(floor, p.y - e.fall * dt);
    if (p.y <= floor) land(e);
    return;
  }
  if (e.fall) land(e);
  p.y += (floor - p.y) * (1 - Math.exp(-dt * 9.5));
  e.root.rotation.order = 'YXZ';
  const ease = 1 - Math.exp(-dt * 6);
  e.root.rotation.x += (THREE.MathUtils.clamp(Math.atan2(back - front, half * 2), -.5, .5) - e.root.rotation.x) * ease;
  e.root.rotation.z += (THREE.MathUtils.clamp(Math.atan2(left - right, 2.8), -.4, .4) - e.root.rotation.z) * ease;
}
function land(e) {
  e.fall = 0; e.hullRock = Math.min(.14, e.hullRock + .12); late.camShake = Math.min(.4, late.camShake + .08);
  for (let i = 0; i < 8; i++) spawnSprite({ pos: e.root.position.clone(), vel: new THREE.Vector3((Math.random() - .5) * 9, 1.5 + Math.random() * 2, (Math.random() - .5) * 9), color: 0x8a857e, size0: 1.6, size1: 6, life: 1.5, drag: .92, grav: .5, opacity: .5, useCloud: true });
}

export function moveEnemy(e, dt, ts) {
  const p = e.root.position, tank = tankRoot.position;
  if (e.kind === 'air') {
    if (e.stationary) return 0;
    // 원본처럼 원을 돌되, 원을 원본 거리까지 좁히고 중심이 탱크를 따라간다. 지붕보다 8m 위를 지킨다.
    const dx = tank.x - e.anchorX, dz = tank.z - e.anchorZ, away = Math.hypot(dx, dz), shift = Math.min(away, 4 * dt);
    if (away > 12) { e.anchorX += dx / away * shift; e.anchorZ += dz / away * shift; }
    if (e.orbitGoal) e.orbitDist += Math.max(-6 * dt, Math.min(0, e.orbitGoal - e.orbitDist));
    e.orbitAng += e.orbitSpd * dt;
    const nx = e.anchorX + Math.sin(e.orbitAng) * e.orbitDist, nz = e.anchorZ + Math.cos(e.orbitAng) * e.orbitDist, mx = nx - p.x, mz = nz - p.z, moved = Math.hypot(mx, mz);
    const ahead = Math.hypot(mx, mz) > 1e-5 ? 32 / Math.hypot(mx, mz) : 0;
    let roof = 0; for (const t of [0, .25, .5, .75, 1]) for (const b of field.near(nx + mx * ahead * t, nz + mz * ahead * t, 7)) if (b.state === 'intact' && !b.isDeck) roof = Math.max(roof, b.baseY + b.h + 8);
    const want = Math.max(field.height(nx, nz) + (e.alt ?? 17), roof);
    e.orbitAlt += THREE.MathUtils.clamp(want - e.orbitAlt, -5 * dt, 14 * dt);
    p.set(nx, e.orbitAlt + Math.sin(ts * .002 + e.id) * 1.4, nz);
    e.root.rotation.x = .14; e.root.rotation.z = e.orbitSpd >= 0 ? -.26 : .26;
    if (moved > 1e-4) e.root.rotation.y = Math.atan2(mx, mz);
    return moved;
  }
  seat(e, dt);
  if (e.stationary || e.fall) { velocities.set(e, [0, 0]); return 0; }
  const nav = e.nav ??= { path: null, i: 0, at: -99, goal: [0, 0], wait: 0, pass: 0, still: 0, from: [p.x, p.z], mark: field.clock };
  const away = Math.hypot(tank.x - p.x, tank.z - p.z), hold = away <= (e.standoff ?? 60) && field.sees(e);
  const stop = () => { velocities.set(e, [0, 0]); nav.mark = field.clock; nav.from = [p.x, p.z]; return 0; };
  if (hold) return stop();
  // 탱크가 20m 넘게 움직였거나 길이 바뀌면 4초 간격으로 다시 찾는다.
  if (field.clock - nav.at > 4 && (!nav.path || nav.at < 0 || Math.hypot(nav.goal[0] - tank.x, nav.goal[1] - tank.z) > 20)) {
    nav.at = field.clock; nav.goal = [tank.x, tank.z];
    const way = field.route(e.kind, [p.x, p.z], nav.goal);
    nav.path = way ? lanePath(way.points.slice(0, -1), lane[e.kind]) : null; nav.i = 0;
    if (!way && !e.lost) { e.lost = true; field.stats.lost++; field.note(`${e.kind} #${e.id} 길 없음`, p); }
  }
  if (!nav.path) return stop();
  while (nav.i < nav.path.length && Math.hypot(nav.path[nav.i][0] - p.x, nav.path[nav.i][1] - p.z) < 3) nav.i++;
  if (nav.i >= nav.path.length) return stop(); // 탱크가 선 도로 끝까지 왔다
  const [gx, gz] = nav.path[nav.i], want = Math.atan2(gx - p.x, gz - p.z), err = wrap(want - e.root.rotation.y), rate = turnRate[e.kind] * dt;
  // 앞이 막히면 기다리고, 6초가 지나면 비켜 지나간다.
  const front = field.clock > nav.pass && enemies.some(o => { if (o === e || !o.alive || o.kind === 'air') return false; const dx = o.root.position.x - p.x, dz = o.root.position.z - p.z, d = Math.hypot(dx, dz); return d < spacing && (dx * Math.sin(want) + dz * Math.cos(want)) / (d || 1) > .6; });
  if (front) { nav.wait += dt; if (nav.wait > 6) { nav.wait = 0; nav.pass = field.clock + 5; } return stop(); }
  nav.wait = 0;
  e.root.rotation.y += THREE.MathUtils.clamp(err, -rate, rate);
  const speed = (e.speed ?? 2) * Math.max(.12, Math.cos(Math.min(1.45, Math.abs(err)))), step = speed * dt, nx = p.x + Math.sin(e.root.rotation.y) * step, nz = p.z + Math.cos(e.root.rotation.y) * step;
  if (field.near(nx, nz, 2).some(b => !b.isDeck && b.state === 'intact' && field.gap(b, nx, nz) === 0)) { nav.path = null; nav.at = field.clock - 2; return 0; }
  p.x = nx; p.z = nz;
  velocities.set(e, [Math.sin(e.root.rotation.y) * speed, Math.cos(e.root.rotation.y) * speed]);
  if (field.clock - nav.mark > 8) {
    if (Math.hypot(p.x - nav.from[0], p.z - nav.from[1]) < .8 && !e.stuck) { e.stuck = true; field.stats.stuck++; field.note(`${e.kind} #${e.id} 8초 동안 0.8m 못 감`, p); }
    nav.mark = field.clock; nav.from = [p.x, p.z];
  }
  return step;
}
