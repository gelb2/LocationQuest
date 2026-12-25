// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
// 실제 높이의 땅·상판·진입로 위에서 자동 주행하는 전차를 웨이브의 적이 쫓는다. 작전 길 가운데 고른 자리를 지나는 길의 앞뒤만 달린다.
//   node --max-old-space-size=2500 verification/drive/waves.mjs [--at=127.0133,37.5268] [--reach=1500] [--back=1] [--kill=1.2] [--seed=3] [--until=900] [--log=기록.json] [--time=1]
// `--at` 은 경도,위도이고 기본값은 한남대교의 가운데다. `--back=1` 은 거꾸로 달린다. 결과와 기록의 x, z 는 장면 좌표(m)다.
// 씨앗은 적의 나라만 바꾼다. 다른 흐름을 보려면 적 하나를 격파하는 간격 `--kill`(초)을 바꾼다.
// `--time=1` 은 본 스레드에서 도는 적의 주행·길 찾기·등장 자리 잡기의 CPU 시간을 틱마다 재서 `time` 에 적는다.
// `--log` 에는 전차의 0.1초 간격 자취, 떨어진 때와 2초 넘게 선 때, 4.5m 안으로 겹친 적의 쌍을 적는다.
import { writeFileSync } from 'node:fs';
import { waveStage } from '../cheat/wave-stage.mjs';
import { dt, follow, frame, navigation, plans, routes, steeringPolicy, stubs } from './world.mjs';
import { index } from '../../game-map/tools/battle-starts.mjs';
import { epsg5186 } from '../../game-map/src/mapped/tile-index.js';

const option = Object.fromEntries(process.argv.slice(2).map(arg => arg.replace(/^--/, '').split('=')));
const [lng, lat] = (option.at ?? '127.0133,37.5268').split(',').map(Number), reach = Number(option.reach ?? 1500);
const seed = Number(option.seed ?? 3), killEvery = Number(option.kill ?? 1.2);
const stage = await waveStage({ dt, seed, killEvery, time: Boolean(option.time), ground: `
  import { field } from '${stubs.field}'; import { tankRoot } from '${stubs.tank}'; import { enemies } from '${stubs.enemies}';
  export { field, tankRoot, enemies }; export { late } from '${stubs.late}'; export { crushedWrecks } from '${stubs.enemies}';` });
const { field, tankRoot, enemies, side, rows, open, look, fight, report, start } = stage;
steeringPolicy.maxFwd ??= 8.4;
Object.assign(field.stats, { noSpawn: 0, retired: 0, lost: 0, stuck: 0 });
start(frame.half);

// 고른 자리에서 가장 가까운 작전 길.
const [east, north] = epsg5186(lng, lat), mid = [east - index.regions.jung[0], index.regions.jung[1] - north];
let best;
for (const [name, order] of Object.entries(plans())) for (const leg of routes(order)) leg.points.forEach((p, i) => {
  const away = Math.hypot(p[0] - mid[0], p[1] - mid[1]);
  if (away < (best?.away ?? 60)) best = { away, name, leg, i };
});
if (!best) throw new Error(`${lng}, ${lat} 에서 60m 안을 지나는 작전 길이 없습니다.`);
const span = Math.round(reach / 32), points = best.leg.points.slice(Math.max(0, best.i - span), best.i + span);
if (option.back) points.reverse();

const round = (v, digits = 1) => +v.toFixed(digits), spot = ({ x, y, z }) => [x, z, y].map(v => round(v));
const track = [], falls = [], stops = [], pairs = new Map(), onDeck = new Set();
let still = { from: undefined, x: Infinity, z: Infinity, at: 0 };
field.onFall = who => {
  const p = tankRoot.position;
  falls.push({ who, clock: round(field.clock), ...who === '탱크' && { at: spot(p), down: round(p.y - field.height(p.x, p.z, p.y + .5)) } });
};
function watch(p) {
  rows[0].seconds += dt;
  look();
  if (field.tick % 30 === 1 || field.gatheringRoads()) field.refreshRoads(1);
  fight();
  if (field.tick % 6 === 0) {
    const { obstacle } = field, goal = navigation.paths[0]?.[navigation.cursor];
    track.push({ clock: round(field.clock), at: spot(p), yaw: round(tankRoot.rotation.y, 2), fall: round(tankRoot.userData.fall ?? 0, 2), aim: goal?.map(v => round(v)), shore: round(Math.min(999, field.clock - field.shore)),
      obstacle: obstacle ? obstacle.key ?? obstacle.id ?? obstacle.kind ?? true : null, near: enemies.filter(e => e.alive && side(e) === 'ground' && e.root.position.distanceTo(p) < 15).map(e => [e.kind, ...spot(e.root.position)]) });
  }
  if (Math.hypot(p.x - still.x, p.z - still.z) > 1.5) { still = { x: p.x, z: p.z, at: field.clock }; } else if (field.clock - still.at > 2) {
    if (!still.row) stops.push(still.row = { from: round(still.at), at: spot(p) });
    still.row.seconds = round(field.clock - still.at);
  }
  const live = enemies.filter(e => e.alive && side(e) === 'ground');
  if (field.tick % 30 === 0) for (const e of live) { const q = e.root.position; if (field.deckAt(q.x, q.z, q.y + .5)) onDeck.add(e.id); }
  for (const e of live) for (const o of live) {
    const q = e.root.position, r = o.root.position, away = Math.hypot(q.x - r.x, q.z - r.z), rise = Math.abs(q.y - r.y);
    if (o.id >= e.id || away >= 4.5 || rise >= 4) continue;
    const key = o.id + '-' + e.id;
    if (!pairs.has(key)) pairs.set(key, { pair: [o.kind, e.kind], clock: round(field.clock), at: spot(q), away: round(away), rise: round(rise, 2), seconds: 0 });
    pairs.get(key).seconds += dt;
  }
}
/** 게임의 로딩처럼 출발지에서 첫 자리를 미리 찾아 본다. */
const loading = () => { look(); return field.rehearseSpawns?.(async work => work()); };
open(1);
const began = Date.now(), arrived = await follow(points, watch, Number(option.until ?? 900), loading), { alive, worker, jam, time, rows: [row] } = report();
const overlaps = [...pairs.values()].map(each => ({ ...each, seconds: round(each.seconds) })), longest = stops.reduce((a, b) => b.seconds > (a?.seconds ?? 0) ? b : a, undefined);
const plan = { name: best.name, from: best.leg.from, to: best.leg.to, start: points[0].map(v => round(v)), end: points.at(-1).map(v => round(v)), back: Boolean(option.back) };
if (option.log) writeFileSync(option.log, JSON.stringify({ plan, seed, killEvery, points, track, falls, stops, overlaps }));
console.log(JSON.stringify({ plan, seed, killEvery, arrived, took: Math.round((Date.now() - began) / 1000), wave: field.waves.number, stuck: field.stats.stuck, lost: field.stats.lost, alive, worker, row, jam, overlaps, onDeck: onDeck.size,
  tank: { longest, falls: falls.filter(fall => fall.who === '탱크') }, falls: falls.length, time }));
process.exit(0);
