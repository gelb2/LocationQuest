// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 브라우저 없이 서울 지도 조각으로 짧은 길을 여러 회차 돌며 지상과 공중의 등장·격파·거둠을 따로 센다.
// 실제 모듈: roads.js, waves.js, road-spawn.js, road-net.js, roads-worker.js, 목적지 도로망. 모형·화면·적의 사격은 흉내만 낸다.
// 사용: node --max-old-space-size=1536 verification/cheat/route-waves-sim.mjs --plan=short --laps=4 --seed=2 [--from=0 --kill=1.2 --limit=110]
//       한곳에 서서 버티기: --stand=x,z 나 --stand=2400m(출발점에서 달린 거리) --until=300 (게임 시각 초)
//       --drive=1 을 더하면 가장 가까운 길에서 출발해 그 자리까지 건물을 뚫고 몰고 들어간다.
// 적 객체는 게임처럼 기종마다 거둔 것을 다시 쓴다. 다시 쓸 때 비우는 값은 게임의 코드(enemies/station.js)가 정한다.
//       --keep=1 은 그 값을 비우지 않아, 다시 나온 적이 옛 길로 가던 결함을 되살린다.
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { createHash } from 'node:crypto';

const root = new URL('../../game-map/', import.meta.url);
const option = Object.fromEntries(process.argv.slice(2).map(arg => arg.replace(/^--/, '').split('=')));
const planId = option.plan ?? 'short', laps = Number(option.laps ?? 4), seed = Number(option.seed ?? 2);
const killEvery = Number(option.kill ?? 1.2), limit = Number(option.limit ?? 110), startLeg = Number(option.from ?? 0);
// 이 게임 시각(초) 뒤 첫 도로 요청에 답하지 않는다. 작업 스레드가 오류를 내거나 답을 잃은 경우다.
const silent = Number(option.silent ?? Infinity);
let swallowed = false;
const until = Number(option.until ?? Infinity);
const dt = .05, speed = 8.4;

const stub = 'data:text/javascript,' + encodeURIComponent(`
  import * as THREE from '${import.meta.resolve('three')}';
  export const field = {}, late = { steeringPolicy: { maxFwd: ${speed} }, camShake: 0 }, camera = new THREE.PerspectiveCamera(55, 1.6, .5, 1400);
  export const fleet = {};
  export const tankRoot = { position: new THREE.Vector3(), rotation: { y: 0 } };
  export const foeOf = () => undefined, seesFoe = e => field.sees(e);
  export const FCS_SPECS = { main: { minRange: 14, maxRange: 148 } }, enemies = [], crushedWrecks = [], enemyGroup = {};
  // 거둔 적 객체. 기종마다 마지막에 돌아온 것을 먼저 쓴다(battle/unit-copy.js).
  export const returned = new Map(), renew = { count: 0 };
  export const release = e => { if (!returned.has(e.spec.id)) returned.set(e.spec.id, []); returned.get(e.spec.id).push(e); };
  let seq = 1;
  function make({ kind, spec, x, y, z, rotY = 0, ...rest }) {
    const old = returned.get(spec.id)?.pop(), e = old ?? { root: { position: new THREE.Vector3(), rotation: new THREE.Euler() } };
    if (old) renew.count++;
    renew.state(e, x, z);
    Object.assign(e, { id: seq++, kind, spec, alive: true, hp: 1, maxHp: 1, aimY: 1.5, radius: kind === 'heavy' ? 4 : 3, hullRock: 0, stationary: false }, rest);
    e.root.position.set(x, y ?? 0, z); e.root.rotation.set(0, rotY, 0); e.root.visible = true;
    enemies.push(e);
    return e;
  }
  export function addEnemyInstance(at) {
    if (field.unitAvailability(at.spec)) return;
    const e = make(at);
    if (at.kind === 'air') Object.assign(e, { orbitAlt: at.y, anchorX: at.anchorX, anchorZ: at.anchorZ });
    return e;
  }
  export function planFighterJetSortie({ angle }) { return { x: tankRoot.position.x + Math.sin(angle) * 260, y: 60, z: tankRoot.position.z + Math.cos(angle) * 260, angle }; }
  export function spawnFighterJetSortie(_delay, { spec, site }) {
    if (field.unitAvailability(spec)) return;
    return make({ kind: 'air', spec, x: site.x, y: site.y, z: site.z, isJet: true, born: field.clock });
  }
  export const spawnSprite = () => {};
`);
const stage = await import(stub);
const { field, camera, tankRoot, enemies, release } = stage;
registerHooks({
  resolve(id, context, next) {
    if (context.parentURL?.endsWith('/battle/roads.js') && /game-mode\/src\/(field|late|enemies\/(assets|meshes|jets|units)|effects|tank|escort)|^\.\/scene\.js$/.test(id))
      return { shortCircuit: true, url: stub };
    // 다시 쓰는 적을 비우는 코드가 읽는 시각도 이 모의의 것이다.
    if (context.parentURL?.endsWith('/enemies/station.js') && id.endsWith('/field/hook.js')) return { shortCircuit: true, url: stub };
    return next(id, context);
  },
});
const load = path => import(new URL(path, root));
const { wireRoads } = await load('src/battle/roads.js');
stage.renew.state = option.keep ? () => {} : (await load('../game-mode/src/enemies/station.js')).renewState;
const { readRoads } = await load('src/battle/navigation-data.js');
const { cityGraph, routeLegs, roadOrigin } = await load('src/battle/navigation-graph.js');
const { tileFrame } = await load('src/mapped/tile-index.js');
const { loadTile, tileScene } = await load('src/mapped/load-tiles.js');
const { readJson } = await load('src/mapped/load-scene.js');
const { mapBuffers } = await load('src/mapped/buffer-pool.js');
const { argosPlans } = await load('src/battle/argos-plans.js');

// 도로 작업 스레드. 같은 자료를 다시 받는 일이 거의 없어 답을 쌓아 두지 않는다.
let held = [], answer;
globalThis.onmessage = null;
globalThis.postMessage = data => { answer = data; };
await load('src/battle/roads-worker.js');
const workerStats = { asked: 0, built: 0, errors: [] };
const openWorker = () => (held = [], {
  postMessage(data) {
    if (data.part) { held.push(structuredClone(data)); return; }
    if (!data.id) return;
    workerStats.asked++;
    if (!swallowed && field.clock >= silent) { swallowed = true; held = []; return; }
    let out;
    try {
      for (const part of held) globalThis.onmessage({ data: part });
      globalThis.onmessage({ data });
      out = answer.out; answer = undefined; workerStats.built++;
    } catch (error) { workerStats.errors.push({ clock: Math.round(field.clock), error: String(error.stack).slice(0, 600) }); }
    held = [];
    if (out) this.onmessage({ data: { id: data.id, out } });
  },
});

// 지도 조각.
const read = path => fs.readFileSync(new URL('public/cities/seoul/' + path, root));
const index = JSON.parse(read('tiles/index.json')), region = 'jongno', frame = tileFrame(index, region);
// 압축본이 없는 층은 서버처럼 404로 답한다. 지도는 그때만 원본을 받는다.
const fetcher = async url => fs.existsSync(new URL('public/cities/seoul/' + url, root)) ? new Response(read(url)) : new Response(null, { status: 404 });
const cache = new Map();
async function tileAt(id) {
  if (cache.has(id)) return cache.get(id);
  const { bytes } = await loadTile('', index, id, { fetcher, hash: async data => index && createHash('sha256').update(data).digest('hex') });
  const layers = Object.fromEntries(Object.entries(bytes).map(([name, value]) => [name, readJson(value)]));
  for (const value of Object.values(bytes)) mapBuffers.recycle(value);
  const data = tileScene(index, id, layers);
  // 모의의 땅은 모두 0m다. 상판도 맞추지 않으면 다리 위의 등장 자리가 상판 높이와 어긋나 모두 버려진다.
  for (const deck of data.mobility.bridges) deck.deckY = 0;
  const offset = frame.middle(id), [ox, oz] = offset;
  const move = ring => ring.map(([x, z]) => [x + ox, z + oz]);
  const shape = ring => {
    const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
    return { ring, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] };
  };
  const tile = {
    // 도로와 웨이브가 읽는 길·다리·물만 남긴다. 나무와 지형까지 남기면 조각 90장이 수백 MB를 쓴다.
    id, offset, data: { mobility: { roads: data.mobility.roads, bridges: data.mobility.bridges }, surface: { water: data.surface.water } },
    houses: data.structures.buildings.map(item => {
      const b = shape(move(item.ring));
      return { ...b, x: (b.box[0] + b.box[2]) / 2, z: (b.box[1] + b.box[3]) / 2, baseY: 0, h: item.heightM, state: 'intact' };
    }),
    bridges: data.mobility.bridges.filter(deck => !deck.stones && deck.ring?.length > 3).map(deck => shape(move(deck.ring))),
    water: data.surface.water.filter(item => item.role === 'surface' || item.wide).map(item => shape(move(item.ring))),
  };
  cache.set(id, tile);
  if (cache.size > 90) cache.delete(cache.keys().next().value);
  return tile;
}
const within = (s, x, z, pad = 0) => x >= s.box[0] - pad && x <= s.box[2] + pad && z >= s.box[1] - pad && z <= s.box[3] + pad;
function inside({ ring }, x, z) {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[j];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) odd = !odd;
  }
  return odd;
}
function gap(b, x, z) {
  if (inside(b, x, z)) return 0;
  let best = Infinity;
  for (let i = 0; i < b.ring.length - 1; i++) {
    const [ax, az] = b.ring[i], dx = b.ring[i + 1][0] - ax, dz = b.ring[i + 1][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
const tileOfPoint = (x, z) => field.tiles.get(frame.at(x, z));
let grid40 = new Map();
function cell(x, z) {
  const key = Math.floor(x / 40) + ',' + Math.floor(z / 40);
  let list = grid40.get(key);
  if (!list) {
    const cx = (Math.floor(x / 40) + .5) * 40, cz = (Math.floor(z / 40) + .5) * 40;
    list = [];
    for (const tile of field.tiles.values()) for (const b of tile.houses) if (within(b, cx, cz, 36)) list.push(b);
    grid40.set(key, list);
  }
  return list;
}
const some = (name, x, z) => { for (const tile of field.tiles.values()) for (const s of tile[name]) if (within(s, x, z) && inside(s, x, z)) return true; return false; };

// 우리 전차에서 적이 보이는지. 간격과 높이는 게임(battle/field.js 의 sees)과 같다.
const eye = new camera.position.constructor(), way = new camera.position.constructor();
function sees(e) {
  if (e.isJet) return true;
  if (e.seenAt === undefined || field.tick - e.seenAt >= 8) {
    e.seenAt = field.tick + e.id % 3;
    eye.copy(tankRoot.position); eye.y += 5.2;
    way.copy(e.root.position); way.y += e.aimY + 1.1; way.sub(eye);
    const reach = way.length();
    e.seen = field.march(eye, way.divideScalar(reach || 1), reach - 1.5) === Infinity;
  }
  return e.seen;
}
const stats = { noSpawn: 0, retired: 0, lost: 0, stuck: 0 };
Object.assign(field, {
  seed, clock: 0, tick: 0, stats, tiles: new Map(), tour: { fight: true },
  ready2: (x, z) => Boolean(tileOfPoint(x, z)), height: () => 0, land: () => 0, water: (x, z) => some('water', x, z) ? 1 : 0,
  deckAt: (x, z) => some('bridges', x, z) ? (field.deckTop = 0, {}) : undefined,
  cellOf: cell, near: (x, z) => cell(x, z), gap, sees, note: () => {}, onFall: () => {},
  travelYaw: () => tankRoot.rotation.y, driven: () => false, onSpawn: e => count(enemies.at(-1), 'spawned'),
  march(from, dir, reach) {
    for (let t = 1; t < reach; t += 3) {
      const x = from.x + dir.x * t, y = from.y + dir.y * t, z = from.z + dir.z * t;
      if (cell(x, z).some(b => b.state === 'intact' && y < b.h && within(b, x, z) && inside(b, x, z))) return t;
    }
    return Infinity;
  },
});
const capacity = { heavy: 7, light: 7, air: 8, jet: 7 };
const kindOf = new Map();
// 기종 목록은 Vite 전용 문법이라 기체 파일을 직접 읽어 대신한다.
const fleet = { heavy: [], light: [], air: [], jet: [] };
const heavy = /t-90|leopard|m1a2|k2|type-10|type-99|leclerc|challenger/, jet = /kf-21|f-22|f-2$|j-20|su-57|typhoon|rafale|tornado/, air = /ah-64|ka-52|lah|ah-1s|z-10|tiger-had|tiger-uht/;
for (const file of fs.readdirSync(new URL('../../game-mode/src/enemies/units/', import.meta.url))) if (file.endsWith('.json')) {
  const id = file.slice(0, -5), kind = air.test(id) ? 'air' : jet.test(id) ? 'jet' : heavy.test(id) ? 'heavy' : 'light';
  const spec = { id, country: id.slice(0, 3) };
  fleet[kind].push(spec); kindOf.set(id, kind);
}
const wrecked = [];
field.unitAvailability = spec => {
  let used = 0;
  for (const e of enemies) if (e.spec === spec) used++;
  for (const w of wrecked) if (w.spec === spec) used++;
  return used >= capacity[kindOf.get(spec.id)] ? 'pool' : undefined;
};
// 가야 하는데 1.5m 를 못 벗어난 지상 적의 시간. 8초가 넘으면 걸린 것으로 센다. 쏘려고 멈춘 적과 길 끝에 와서 줄을 선 적은 빼고, 앞차를 기다리는 시간은 넣는다.
const jam = { seconds: 0, longest: 0, times: 0, ground: 0, overlap: 0, overlapLongest: 0, worst: [] }, marks = new Map(), pairs = new Map();
function watchJams() {
  const live = enemies.filter(e => e.alive && side(e) === 'ground');
  jam.ground += live.length * dt;
  for (const e of live) {
    const p = e.root.position, d = Math.hypot(p.x - tankRoot.position.x, p.z - tankRoot.position.z), { nav } = e;
    let m = marks.get(e.id);
    if (!m) marks.set(e.id, m = { x: p.x, z: p.z, at: field.clock });
    const free = d <= (e.pace > 1 ? Math.min(45, e.standoff) : e.standoff) && sees(e) || nav?.none || nav?.parked || nav?.path && nav.i >= nav.path.length;
    if (free || Math.hypot(p.x - m.x, p.z - m.z) > 1.5) { m.x = p.x; m.z = p.z; m.at = field.clock; m.row = undefined; }
    const held = field.clock - m.at;
    if (held > 8) {
      if (!m.row) { jam.times++; jam.seconds += held; row.jammed += held - dt; jam.worst.push(m.row = { kind: e.kind, clock: Math.round(field.clock), at: [Math.round(p.x), Math.round(p.z)], away: Math.round(d) }); } else jam.seconds += dt;
      m.row.seconds = Math.round(held); m.row.wall = +Math.min(99, ...field.near(p.x, p.z).filter(b => b.state === 'intact').map(b => gap(b, p.x, p.z))).toFixed(1);
      row.jammed += dt; row.jamLongest = Math.max(row.jamLongest, held);
      jam.longest = Math.max(jam.longest, held);
    }
    for (const o of live) if (o.id < e.id && Math.hypot(o.root.position.x - p.x, o.root.position.z - p.z) < 4.5) {
      const key = o.id + '-' + e.id, long = (pairs.get(key) ?? 0) + dt;
      pairs.set(key, long); jam.overlap += dt; row.overlap += dt; jam.overlapLongest = Math.max(jam.overlapLongest, long);
    }
  }
}
const side = e => e.kind === 'heavy' || e.kind === 'light' ? 'ground' : 'air';
const fresh = () => ({ spawned: 0, killed: 0, retired: 0 });
const rows = [];
let row;
function open(lap) { row = { lap, ground: fresh(), air: fresh(), seconds: 0, lastGround: field.clock, groundQuiet: 0, airQuiet: 0, lastAir: field.clock, jammed: 0, jamLongest: 0, overlap: 0 }; rows.push(row); }
function count(e, name) {
  row[side(e)][name]++;
  if (name === 'spawned') row[side(e) === 'ground' ? 'lastGround' : 'lastAir'] = field.clock;
}

Object.assign(stage.fleet, fleet);
globalThis.document = { body: { hasAttribute: () => false } };
wireRoads({ frame: { half: frame.half } }, openWorker(), undefined, openWorker);

// 주행 길. 목적지 안내와 같은 도로망과 길찾기를 쓴다.
const [east, north] = index.regions[region], shift = [index.grid.west - east, north - index.grid.north];
const net = cityGraph(await readRoads(new Response(read('navigation/roads.bin.gz'))));
const { plans } = argosPlans(frame), stops = plans.find(plan => plan.id === planId).stops;
const local = ({ at }) => [at[0] - shift[0], at[1] - shift[1]];
const start = roadOrigin(net, local(stops[0]));
const legs = routeLegs(net, start, [...stops.slice(1), stops[0]].map(stop => [...local(stop), 0])).paths
  .map(path => path.map(([x, z]) => [x + shift[0], z + shift[1]]));

async function stream() {
  const want = frame.around(tankRoot.position.x, tankRoot.position.z, 800).map(each => each.id);
  let changed = false;
  for (const id of [...field.tiles.keys()]) if (!want.includes(id)) { field.tiles.delete(id); changed = true; }
  for (const id of want) if (!field.tiles.has(id)) { field.tiles.set(id, await tileAt(id)); changed = true; }
  if (changed) { grid40 = new Map(); field.closeRoads(); }
}

const began = Date.now();
let viewYaw, killAt = 0, stoppedEarly = false;
const holes = [];
/** 길을 따라 `metres` 만큼 달린 자리. */
function along(metres) {
  for (const path of legs) for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1], [bx, bz] = path[i], long = Math.hypot(bx - ax, bz - az);
    if (metres <= long) return [ax + (bx - ax) * metres / long, az + (bz - az) * metres / long];
    metres -= long;
  }
  return legs.at(-1).at(-1);
}
const stand = option.stand?.endsWith('m') ? along(parseFloat(option.stand)) : option.stand?.split(',').map(Number);
const at = [...stand ?? legs[startLeg][0]], goal = option.drive && stand;
if (goal) {
  let best = Infinity;
  for (const path of legs) for (const [x, z] of path) { const away = Math.hypot(x - goal[0], z - goal[1]); if (away < best) { best = away; at[0] = x; at[1] = z; } }
}
tankRoot.position.set(at[0], 0, at[1]);
open(1);
run: for (let lap = 1; lap <= laps; lap++) {
  if (lap > 1) open(lap);
  for (let leg = lap === 1 ? startLeg : 0; leg < legs.length; leg++) {
    const path = legs[leg];
    for (let i = 1; i < path.length;) {
      if (Date.now() - began > limit * 1000 || field.clock > until) { stoppedEarly = true; break run; }
      field.tick++; field.clock += dt; row.seconds += dt;
      let step = stand ? 0 : speed * dt;
      if (goal && field.clock > 3) {
        const p = tankRoot.position, dx = goal[0] - p.x, dz = goal[1] - p.z, left = Math.hypot(dx, dz), go = Math.min(left, speed * dt);
        if (left > .1) { tankRoot.rotation.y = Math.atan2(dx, dz); p.x += dx / left * go; p.z += dz / left * go; }
      }
      while (i < path.length && step > 0) {
        const p = tankRoot.position, dx = path[i][0] - p.x, dz = path[i][1] - p.z, left = Math.hypot(dx, dz);
        if (left > 0) tankRoot.rotation.y = Math.atan2(dx, dz);
        if (left <= step) { p.x = path[i][0]; p.z = path[i][1]; step -= left; i++; } else { p.x += dx / left * step; p.z += dz / left * step; step = 0; }
      }
      // 시점은 처음 방향을 유지한다. 길이 굽으면 카메라가 전차 뒤나 옆을 비춘다.
      viewYaw ??= tankRoot.rotation.y;
      camera.position.set(tankRoot.position.x - Math.sin(viewYaw) * 34, 20, tankRoot.position.z - Math.cos(viewYaw) * 34);
      camera.lookAt(tankRoot.position.x, 3, tankRoot.position.z);
      camera.updateMatrixWorld();
      // 게임처럼 전차가 들이받은 건물은 무너진다. 세워 두면 뒤따르는 적만 그 건물에 걸린다.
      { const { x, z } = tankRoot.position; let fell = false; for (const b of field.cellOf(x, z)) if (!b.isDeck && b.state === 'intact' && gap(b, x, z) < 2) { b.state = 'ruined'; fell = true; } if (fell) field.closeRoads(); }
      if (field.tick % 20 === 1) await stream();
      if (field.tick % 30 === 1 || field.gatheringRoads()) field.refreshRoads(1);
      field.prepareSpawns();
      for (const e of enemies) if (e.alive) {
        if (e.isJet) {
          // 전투기는 지나간 뒤 떠난다.
          const p = e.root.position, t = tankRoot.position, a = field.clock * .6 + e.id;
          p.set(t.x + Math.sin(a) * 100, 40, t.z + Math.cos(a) * 100);
        } else field.moveEnemy(e, dt, field.clock * 1000);
      }
      if (field.clock >= killAt) {
        let near, best = Infinity;
        for (const e of enemies) if (e.alive) { const d = e.root.position.distanceTo(tankRoot.position); if (d < 148 && sees(e) && d < best) { best = d; near = e; } }
        if (near) { near.alive = false; count(near, 'killed'); wrecked.push({ spec: near.spec, until: field.clock + 10, e: near }); killAt = field.clock + killEvery; }
      }
      while (wrecked.length && wrecked[0].until < field.clock) release(wrecked.shift().e);
      const before = enemies.filter(e => e.alive);
      field.advanceWave(true);
      for (const e of before) if (!enemies.includes(e)) { count(e, 'retired'); release(e); }
      watchJams();
      for (const [quiet, last] of [['groundQuiet', 'lastGround'], ['airQuiet', 'lastAir']]) row[quiet] = Math.max(row[quiet], field.clock - row[last]);
      if (field.clock - row.lastGround > 150 && !holes.some(h => h.lap === lap && field.clock - h.clock < 300)) holes.push({
        lap, leg, clock: field.clock, at: [Math.round(tankRoot.position.x), Math.round(tankRoot.position.z)], wave: field.waves.number,
        group: field.waves.group, alive: before.map(e => e.kind), pending: field.waves.stats.pending,
        excluded: { ...field.waves.stats.excluded }, roads: field.networks?.heavy?.count,
      });
    }
  }
}
for (const r of rows) {
  for (const key of ['jammed', 'jamLongest', 'overlap']) r[key] = Math.round(r[key]);
  r.seconds = Math.round(r.seconds); r.groundQuiet = Math.round(r.groundQuiet); r.airQuiet = Math.round(r.airQuiet);
  delete r.lastGround; delete r.lastAir;
}
const unit = {};
for (const e of enemies) unit[side(e)] = (unit[side(e)] ?? 0) + 1;
console.log(JSON.stringify({ planId, stand: stand?.map(Math.round), seed, killEvery, startLeg, stoppedEarly, seconds: Math.round((Date.now() - began) / 1000),
  wave: field.waves.number, stats: { roadRestarts: stats.roadRestarts ?? 0, noSpawn: stats.noSpawn, excluded: field.waves.stats.excluded, lost: stats.lost, stuck: stats.stuck, failures: stats.spawnFailures },
  alive: unit, worker: { asked: workerStats.asked, built: workerStats.built, errors: workerStats.errors.slice(0, 3) }, holes: holes.slice(0, 8), rows,
  reused: stage.renew.count, jam: { ...jam, ...Object.fromEntries(['seconds', 'longest', 'ground', 'overlap', 'overlapLongest'].map(key => [key, Math.round(jam[key])])), worst: jam.worst.sort((a, b) => b.seconds - a.seconds).slice(0, 8) } }));
process.exit(0);
