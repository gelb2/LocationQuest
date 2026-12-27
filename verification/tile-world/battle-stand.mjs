// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 저장소의 조각 목록과 도로망으로 휴대폰 전투를 열고, 출발 직후와 달린 뒤에 다 선 조각(`standsWhole`)을 적는다. 받기만 하고 짓지 않은 조각은 세지 않는다.
//   node verification/tile-world/battle-stand.mjs <지도 폴더> <경도> <위도> <route|manual> [초]
// route 는 안내하는 길을 자동으로 달리고, manual 은 같은 길을 안내 없이 손으로 달린다. 어느 쪽이든 전차의 가장 빠른 속도로 막힘없이 간다.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Vector3 } from 'three';
globalThis.matchMedia = () => ({ matches: true, addEventListener() {} });
const [folder, lon, lat, way, seconds = '20'] = process.argv.slice(2), root = new URL(`../../game-map/public/${folder}`, import.meta.url), src = '../../game-map/src/';
// 길을 찾는 모듈은 대역을 걸기 전에 읽는다.
const { checkIndex, tileFrame } = await import(src + 'mapped/tile-index.js');
const { decodeRoads } = await import(src + 'battle/navigation-data.js');
const { cityGraph, roadOrigin, routeLegs } = await import(src + 'battle/navigation-graph.js');
const { argosPlans } = await import(src + 'battle/argos-plans.js');
const { presetsFromStart, stopToRoad } = await import(src + 'battle/operation-plan.js');
const { sampleLeg } = await import(src + 'battle/bridge-route.js');
const { battleAhead, routeTiles } = await import(src + 'world-real/tile-stream.js');
const { detailReach } = await import(src + 'world-real/detail-range/names.js');
const { battle, openWorld } = await import('./world.mjs');

const index = checkIndex(JSON.parse(readFileSync(new URL('tiles/index.json', root)))), region = Object.keys(index.regions)[0], frame = tileFrame(index, region);
const [east, north] = index.regions[region], shift = [index.grid.west - east, north - index.grid.north];
const net = cityGraph(decodeRoads(gunzipSync(readFileSync(new URL('navigation/roads.bin.gz', root)))));
const inGrid = ([x, z]) => [x - shift[0], z - shift[1]], inScene = ([x, z]) => [x + shift[0], z + shift[1]];

/** 전차가 서는 자리와, 거기서 가장 가까운 차도. */
const place = inGrid(frame.point(Number(lon), Number(lat))), start = roadOrigin(net, place);
/** 안내하는 길. 서울은 작전 화면이 처음 골라 두는 길이고, 갈 곳이 정해져 있지 않은 광주는 시내로 간다. */
function legs() {
  if (!folder) return routeLegs(net, start, [inGrid(frame.point(127.2553, 37.4095))]).paths;
  const argos = argosPlans({ point: (lng, lat) => inGrid(frame.point(lng, lat)) }), plans = presetsFromStart(argos, { at: start }), first = plans.find(({ id }) => id === 'custom') ?? plans[0];
  const paths = routeLegs(net, start, first.stops.map(stopToRoad)).paths;
  return [sampleLeg(paths[0]), ...paths.slice(1)];
}
const paths = legs().map(leg => leg.map(inScene)); paths[0].unshift(inScene(place));
const path = paths.flat(), speed = 8.4;
/** 길을 따라 `metres` 간 자리와, 그 자리 다음의 길 점. */
function along(metres) {
  for (let i = 1; i < path.length; i++) {
    const [x, z] = path[i - 1], [u, v] = path[i], length = Math.hypot(u - x, v - z);
    if (metres <= length && length) return { x: x + (u - x) * metres / length, z: z + (v - z) * metres / length, next: i, yaw: Math.atan2(u - x, v - z) };
    metres -= length;
  }
  return { x: path.at(-1)[0], z: path.at(-1)[1], next: path.length - 1, yaw: 0 };
}
/** navigation.js 의 `ahead` 와 같은 값으로 앞길의 조각을 고른다. */
const ahead = next => way === 'route' ? routeTiles(frame, paths[0], Math.min(next, paths[0].length - 1), { following: paths[1], stopReach: paths.length === 1 ? detailReach : 0, distance: battleAhead * frame.size }) : [];

const from = along(0), map = await openWorld(new URL(src + 'world-real/tile-world.js', import.meta.url).href, { battle: true, map: index, region, start: new Vector3(from.x, 0, from.z), city: { id: folder ? 'seoul' : 'gwangju', far: { spanM: 1 } } }), { world } = map;
const target = new Vector3(), whole = () => world.openTiles().filter(world.standsWhole);
function look({ x, z, yaw }) { target.set(x, 0, z); map.look(target, [-Math.sin(yaw) * 40, 22, -Math.cos(yaw) * 40]); }
map.prompt();
look(from);
await world.prepareBattle([from.x, from.z], () => {});
await world.prepareBattleView(map.camera, target, work => map.turn(work), () => {});
/** 달리는 한 장. 조각을 받는 데 0.5초가 든다. */
let shown = 0;
async function frameAt(metres) { const spot = along(metres); battle.route = ahead(spot.next); look(spot); await map.frame(target, { fighting: true }); if (++shown % 30 === 0) await map.answerAll(); return spot; }
await frameAt(0);
const began = whole(), route = ahead(1);
let spot = from;
for (let i = 1; i <= Number(seconds) * 60; i++) spot = await frameAt(i / 60 * speed);
const later = whole();
await map.close({ note: false });
console.log(JSON.stringify({ start: { at: [from.x, from.z], stands: began }, later: { at: [spot.x, spot.z], stands: later }, route, errors: [...new Set(map.take().filter(line => line.startsWith('오류')))] }));
process.exit(0);
