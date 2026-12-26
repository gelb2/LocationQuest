// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 브라우저 없이 서울 지도 조각으로 짧은 길을 여러 회차 돌며 지상과 공중의 등장·격파·거둠을 따로 센다.
// 땅은 모두 0m다. 실제 높이와 상판 위의 웨이브는 ../drive/waves.mjs 가 본다. 적과 웨이브는 wave-stage.mjs 에 있다.
// 사용: node --max-old-space-size=1536 verification/cheat/route-waves-sim.mjs --plan=short --laps=4 --seed=2 [--from=0 --kill=1.2 --limit=110]
//       한곳에 서서 버티기: --stand=x,z 나 --stand=2400m(출발점에서 달린 거리) --until=300 (게임 시각 초)
//       --drive=1 을 더하면 가장 가까운 길에서 출발해 그 자리까지 건물을 뚫고 몰고 들어간다.
// 적 객체는 게임처럼 기종마다 거둔 것을 다시 쓴다. 다시 쓸 때 비우는 값은 게임의 코드(enemies/station.js)가 정한다.
//       --time=1 은 본 스레드에서 도는 적의 주행·길 찾기·등장 자리 잡기의 CPU 시간을 틱마다 재서 `time` 에 적는다.
//       --keep=1 은 그 값을 비우지 않아, 다시 나온 적이 옛 길로 가던 결함을 되살린다.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { waveStage } from './wave-stage.mjs';
import { deckReach } from '../../game-map/src/battle/bridge-route.js';

const root = new URL('../../game-map/', import.meta.url);
const option = Object.fromEntries(process.argv.slice(2).map(arg => arg.replace(/^--/, '').split('=')));
const planId = option.plan ?? 'short', laps = Number(option.laps ?? 4), seed = Number(option.seed ?? 2);
const killEvery = Number(option.kill ?? 1.2), limit = Number(option.limit ?? 110), startLeg = Number(option.from ?? 0);
// 이 게임 시각(초) 뒤 첫 도로 요청에 답하지 않는다. 작업 스레드가 오류를 내거나 답을 잃은 경우다.
const silent = Number(option.silent ?? Infinity);
const until = Number(option.until ?? Infinity);
const dt = .05, speed = 8.4;

const { field, tankRoot, enemies, open, fight, look, report, start: startRoads, rows } = await waveStage({ dt, seed, killEvery, silent, keep: Boolean(option.keep), time: Boolean(option.time), ground: `
  export const field = {}, late = { steeringPolicy: { maxFwd: ${speed} }, camShake: 0 }, enemies = [], crushedWrecks = [];
  export const tankRoot = { position: new THREE.Vector3(), rotation: { y: 0 } };` });
const load = path => import(new URL(path, root));
const { readRoads } = await load('src/battle/navigation-data.js');
const { cityGraph, routeLegs, roadOrigin } = await load('src/battle/navigation-graph.js');
const { tileFrame } = await load('src/mapped/tile-index.js');
const { loadTile, tileScene } = await load('src/mapped/load-tiles.js');
const { readJson } = await load('src/mapped/load-scene.js');
const { mapBuffers } = await load('src/mapped/buffer-pool.js');
const { argosPlans } = await load('src/battle/argos-plans.js');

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

const stats = { noSpawn: 0, retired: 0, lost: 0, stuck: 0 };
Object.assign(field, {
  clock: 0, tick: 0, stats, tiles: new Map(),
  ready2: (x, z) => Boolean(tileOfPoint(x, z)), height: () => 0, land: () => 0, water: (x, z) => some('water', x, z) ? 1 : 0,
  deckAt: (x, z) => some('bridges', x, z) ? (field.deckTop = 0, {}) : undefined,
  deckReach: (p, deckY, free) => deckReach(field, p, deckY, free),
  cellOf: cell, near: (x, z) => cell(x, z), gap, note: () => {}, onFall: () => {},
  driven: () => false,
  march(from, dir, reach) {
    for (let t = 1; t < reach; t += 3) {
      const x = from.x + dir.x * t, y = from.y + dir.y * t, z = from.z + dir.z * t;
      if (cell(x, z).some(b => b.state === 'intact' && y < b.h && within(b, x, z) && inside(b, x, z))) return t;
    }
    return Infinity;
  },
});
startRoads(frame.half);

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
let stoppedEarly = false;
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
      field.tick++; field.clock += dt; rows.at(-1).seconds += dt;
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
      look();
      // 게임처럼 전차가 들이받은 건물은 무너진다. 세워 두면 뒤따르는 적만 그 건물에 걸린다.
      { const { x, z } = tankRoot.position; let fell = false; for (const b of field.cellOf(x, z)) if (!b.isDeck && b.state === 'intact' && gap(b, x, z) < 2) { b.state = 'ruined'; fell = true; } if (fell) field.closeRoads(); }
      if (field.tick % 20 === 1) await stream();
      if (field.tick % 30 === 1 || field.gatheringRoads()) field.refreshRoads(1);
      const before = fight(), row = rows.at(-1);
      if (field.clock - row.lastGround > 150 && !holes.some(h => h.lap === lap && field.clock - h.clock < 300)) holes.push({
        lap, leg, clock: field.clock, at: [Math.round(tankRoot.position.x), Math.round(tankRoot.position.z)], wave: field.waves.number,
        group: field.waves.group, alive: before.map(e => e.kind), pending: field.waves.stats.pending,
        excluded: { ...field.waves.stats.excluded }, roads: field.networks?.heavy?.count,
      });
    }
  }
}
const { alive, worker, reused, jam, time } = report();
console.log(JSON.stringify({ planId, stand: stand?.map(Math.round), seed, killEvery, startLeg, stoppedEarly, seconds: Math.round((Date.now() - began) / 1000),
  wave: field.waves.number, stats: { roadRestarts: stats.roadRestarts ?? 0, noSpawn: stats.noSpawn, excluded: field.waves.stats.excluded, lost: stats.lost, stuck: stats.stuck, failures: stats.spawnFailures },
  alive, worker, holes: holes.slice(0, 8), rows, reused, jam, time }));
process.exit(0);
