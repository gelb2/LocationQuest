// 다리 상판의 겹침과 높이를 정리하고, 도로가 다리와 만나는 곳의 높이 차를 잇는 진입로를 굽는다. 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리
//
//   node game-map/tools/geography/bridge-decks.mjs [서울 OSM 파일]
//
// 읽는 자료: 서울 지도 조각과 고가도로 목록, OpenStreetMap 도로망(bridge_ends.py). 쓰는 곳: game-map/src/world-real/bridges.json.
// 조각마다 drop(그리지 않을 상판의 자료 번호), level(조각마다 다르게 적힌 상판 높이를 하나로 맞춘 값, m),
// ramps([반폭, x, z, 높이, x, z, 높이, …], cm)를 적는다. 이웃 조각에 걸친 진입로는 닿는 조각에 모두 적어 경계가 맞는다.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { boxOf } from '../../src/mapped/area-index.js';
import { deckKey, withBridges } from '../../src/mapped/bridge-grade.js';
import { tileLayers, tileScene } from '../../src/mapped/load-tiles.js';
import { containsPoint } from '../../src/mapped/polygon-coverage.js';
import { roadIsFootpath } from '../../src/mapped/road-roles.js';
import { groundSampler } from '../../src/mapped/spatial.js';
import { withTunnels } from '../../src/mapped/tunnel-mouths.js';
import { sections, withViaducts } from '../../src/mapped/viaducts.js';
import { tileGrounds } from '../../src/world-real/tile-grounds.js';

const steep = .07, shortest = 24, longest = 130, least = .3, step = 3, tuck = 1.6;
const tiles = new URL('../../public/cities/seoul/tiles/', import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', tiles))), size = index.grid.size;
const read = (id, name) => {
  const path = new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, tiles), packed = new URL(path.href + '.gz');
  return existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(path);
};
const paving = JSON.parse(readFileSync(new URL('../../src/world-real/tunnel-paving.json', import.meta.url)));
// 도시 좌표: 조각 번호 × 960m + 조각 안의 자리.
const city = new Map();
for (const id of Object.keys(index.tiles)) {
  const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, JSON.parse(read(id, name))])));
  const made = new URL(`../../src/world-real/viaducts/${id}.json`, import.meta.url);
  if (existsSync(made)) withViaducts(data, JSON.parse(readFileSync(made)));
  withTunnels(data, paving[id]);
  const [east, south] = id.split('_').map(Number), out = ([x, z]) => [x + (east + .5) * size, z + (south + .5) * size];
  const tile = { id, out, data, own: { drop: [], level: {}, ramps: [] } };
  tile.decks = data.mobility.bridges.filter(deck => !deck.stones).map(deck => {
    const spans = (deck.lanes ?? []).flatMap(([, line]) => line.length > 1 ? [[line[0], line.at(-1)]] : []), long = ([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [a, b] = (spans.length ? spans : deck.ring.slice(1).map((p, at) => [deck.ring[at], p])).toSorted((p, q) => long(q) - long(p))[0];
    const shape = { ring: deck.ring.map(out), holes: (deck.holes ?? []).map(hole => hole.map(out)) };
    return { ...shape, y: deck.deckY, id: deckKey(deck), water: deck.crossesWater, official: deck.role === 'official_deck_outline', axis: [(b[0] - a[0]) / (long([a, b]) || 1), (b[1] - a[1]) / (long([a, b]) || 1)], box: boxOf(shape, 4) };
  });
  for (const strip of data.viaducts?.strips ?? []) {
    const rows = sections(strip);
    rows.slice(1).forEach((b, at) => { const a = rows[at], shape = { ring: [a.l, b.l, b.r, a.r, a.l].map(out), holes: [] }; tile.decks.push({ ...shape, y: (a.y + b.y) / 2, strip: true, box: boxOf(shape, 1) }); });
  }
  tile.roads = data.mobility.roads.filter(road => !roadIsFootpath(road)).flatMap(road => (road.centerlines ?? []).filter(line => line.length > 1).map(line => ({ line: line.map(out), half: Math.max(2.5, (road.widthM ?? 6) / 2) })));
  city.set(id, tile);
}
const at = ([x, z]) => city.get(Math.floor(x / size) + '_' + Math.floor(z / size));
const height = p => { const tile = at(p); if (!tile) return undefined; const [ox, oz] = tile.out([0, 0]); return tile.roadAt(p[0] - ox, p[1] - oz); };
const around = tile => { const [east, south] = tile.id.split('_').map(Number); return [-1, 0, 1].flatMap(x => [-1, 0, 1].map(z => city.get((east + x) + '_' + (south + z)))).filter(Boolean); };
const inBox = ([x, z], [west, north, east, south]) => x >= west && x <= east && z >= north && z <= south;
/** 외곽 안의 점들(도시 좌표). */
function inside(shape, most = 60) {
  const [west, north, east, south] = boxOf(shape), gap = Math.max(1, Math.hypot(east - west, south - north) / most), out = [];
  for (let x = west + gap / 2; x < east; x += gap) for (let z = north + gap / 2; z < south; z += gap) if (containsPoint(shape, [x, z])) out.push([x, z]);
  return { points: out, area: out.length * gap * gap };
}

// 같은 상판이 조각마다 다른 높이로 적힌 것은 가장 넓게 걸친 조각의 높이로 맞춘다.
const whole = new Map();
for (const tile of city.values()) for (const deck of tile.decks) if (deck.official) {
  Object.assign(deck, inside(deck));
  const row = whole.get(deck.id) ?? whole.set(deck.id, { total: 0, most: 0 }).get(deck.id);
  row.total += deck.area;
  if (deck.area > row.most) Object.assign(row, { most: deck.area, y: deck.y });
}
const count = { level: 0, twice: 0, flat: 0, buried: 0 };
for (const tile of city.values()) for (const deck of tile.decks) if (deck.official && Math.abs(deck.y - whole.get(deck.id).y) > .02) { deck.y = tile.own.level[deck.id] = whole.get(deck.id).y; count.level++; }
for (const tile of city.values()) {
  const decks = tile.decks.filter(deck => deck.official).toSorted((a, b) => whole.get(b.id).total - whole.get(a.id).total || (a.id < b.id ? -1 : 1)), strips = tile.decks.filter(deck => deck.strip), kept = [];
  const plain = groundSampler(tile.data.elevation), [ox, oz] = tile.out([0, 0]);
  for (const deck of decks) {
    const share = test => deck.points.filter(test).length / (deck.points.length || 1);
    // 이미 선 상판과 85% 넘게 겹치면 같은 다리를 두 번 적은 것이다.
    const twice = kept.some(other => share(p => containsPoint(other, p)) > .85);
    // 같은 높이의 고가가 그 자리의 절반 넘게 지나면 고가를 대신하던 평판이다.
    const flat = !twice && strips.length && share(p => strips.some(strip => Math.abs(strip.y - deck.y) < 4 && inBox(p, strip.box) && containsPoint(strip, p))) > .5;
    // 물을 건너지 않으면서 절반 넘게 땅에 묻힌 상판은 땅 위 도로로 남긴다.
    const buried = !twice && !flat && !deck.water && share(([x, z]) => plain(x - ox, z - oz) > deck.y + .3) > .5;
    if (!twice && !flat && !buried) { kept.push(deck); continue; }
    count[twice ? 'twice' : flat ? 'flat' : 'buried']++;
    tile.own.drop.push(deck.id);
    deck.gone = true;
  }
  tile.decks = tile.decks.filter(deck => !deck.gone);
}
for (const tile of city.values()) {
  const near = around(tile);
  // 옆 조각에서 그리지 않는 상판과 높이를 맞춘 상판은 조각 가장자리의 사본에도 같게 적용한다.
  for (const deck of tile.data.edge?.bridges ?? []) {
    if (near.some(other => other !== tile && other.own.drop.includes(deckKey(deck))) && !tile.decks.some(own => own.id === deckKey(deck)) && !tile.own.drop.includes(deckKey(deck))) tile.own.drop.push(deckKey(deck));
    if (whole.has(deckKey(deck)) && Math.abs(deck.deckY - whole.get(deckKey(deck)).y) > .02) tile.own.level[deckKey(deck)] = whole.get(deckKey(deck)).y;
  }
  tile.roadAt = tileGrounds(withBridges(tile.data, tile.own)).roadAt;
}
const over = (decks, p, but) => decks.some(other => other !== but && inBox(p, other.box) && containsPoint(other, p));
/** 꺾은선을 `step` 간격으로 나눈 점들. */
function finely(line, gap) {
  const out = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], pieces = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / gap);
    for (let j = 1; j <= pieces; j++) out.push([a[0] + (b[0] - a[0]) * j / pieces, a[1] + (b[1] - a[1]) * j / pieces]);
  }
  return out;
}

const ramps = [], left = { deck: 0, high: [], low: [], short: 0, gap: 0 }, seen = new Set(), carried = new Set();
/** 상판 끝의 한 점에서 밖으로 난 길 `path`(1m 간격)를 상판 높이에서 땅까지 내린다. */
function descend(deck, path, half, tile, decks, highest) {
  const from = path[0], probe = path[Math.min(2, path.length - 1)];
  if (path.length < 7) { left.short++; return; }
  if (over(decks, probe, deck)) { left.deck++; return; }
  const ground = height(probe), id = [Math.round(from[0] / 2), Math.round(from[1] / 2), Math.round(deck.y * 10)].join();
  if (ground === undefined || seen.has(id)) return;
  const rise = deck.y - .04 - ground;
  if (Math.abs(rise) < least) return;
  seen.add(id);
  if (rise > highest) { left.high.push([tile.id, deck.id, +rise.toFixed(1), from.map(Math.round)]); return; }
  if (rise < -2.5) { left.low.push([tile.id, deck.id, +rise.toFixed(1)]); return; }
  const reach = Math.min(longest, Math.max(shortest, Math.abs(rise) / steep)), stop = path.findIndex((p, i) => i > 2 && (i > reach || over(decks, p, deck))), run = path.slice(0, stop < 0 ? undefined : stop);
  if (run.length < 7) { left.short++; return; }
  const dir = [run[2][0] - from[0], run[2][1] - from[1]], long = Math.hypot(...dir) || 1, points = [[from[0] - dir[0] / long * tuck, from[1] - dir[1] / long * tuck, deck.y - .04]];
  for (let i = 0; ; i = Math.min(i + step, run.length - 1)) {
    const t = i / (run.length - 1), y = i < 2 ? ground : height(run[i]);
    if (y === undefined) return;
    points.push([...run[i], y + rise * (1 - t * t * (3 - 2 * t))]);
    if (i === run.length - 1) break;
  }
  ramps.push({ half: half + .8, points, rise });
}

// 도로망에서 다리 길의 끝 점과 이어진 땅 위 길.
const osm = process.argv[2] ?? new URL('../../.terrain-cache/seoul/osm/seoul-261211.osm.pbf', import.meta.url).pathname;
const ends = execFileSync('uv', ['run', '-q', new URL('bridge_ends.py', import.meta.url).pathname, osm, String(index.grid.west), String(index.grid.north)], { maxBuffer: 1 << 28 }).toString().trim().split('\n').map(row => JSON.parse(row));
for (const { in: inside, out: outside, wide } of ends) {
  const tile = at(outside[0]);
  if (!tile) continue;
  const decks = around(tile).flatMap(other => other.decks), on = finely(inside, 1).toReversed(), all = [...on.slice(0, -1), ...finely(outside, 1)];
  const last = all.findLastIndex((p, i) => i < on.length + 40 && decks.some(deck => deck.official && inBox(p, deck.box) && containsPoint(deck, p)));
  if (last < 0) continue;
  const deck = decks.find(item => item.official && inBox(all[last], item.box) && containsPoint(item, all[last]));
  carried.add(deck.id);
  // 상판을 가로지르며 만나는 길은 그 다리의 진입로가 아니다.
  const back = all[Math.max(0, last - 12)], run = Math.hypot(all[last][0] - back[0], all[last][1] - back[1]) || 1;
  if (Math.abs((all[last][0] - back[0]) * deck.axis[0] + (all[last][1] - back[1]) * deck.axis[1]) / run < .5) { left.gap++; continue; }
  if (last < on.length - 12) { left.gap++; continue; }
  descend(deck, all.slice(last), wide / 2, tile, decks, 12);
}
// 도로망에 다리로 적히지 않은 낮은 상판(복개·작은 다리)은 상판을 길이 방향으로 지나는 차도를 잇는다.
for (const tile of city.values()) {
  const near = around(tile), decks = near.flatMap(other => other.decks), roads = near.flatMap(other => other.roads);
  for (const deck of tile.decks) if (deck.official && !carried.has(deck.id)) for (const { line, half } of roads) for (const way of [line, line.toReversed()]) {
    if (!way.some((p, i) => i && Math.min(p[0], way[i - 1][0]) <= deck.box[2] && Math.max(p[0], way[i - 1][0]) >= deck.box[0] && Math.min(p[1], way[i - 1][1]) <= deck.box[3] && Math.max(p[1], way[i - 1][1]) >= deck.box[1])) continue;
    const points = finely(way, 1), last = points.findLastIndex(p => containsPoint(deck, p));
    if (last < 1 || last > points.length - 7) continue;
    const dir = [points[last + 1][0] - points[last][0], points[last + 1][1] - points[last][1]], long = Math.hypot(...dir) || 1;
    if (Math.abs(dir[0] * deck.axis[0] + dir[1] * deck.axis[1]) / long > .8) descend(deck, points.slice(last), half, tile, decks, 2.5);
  }
}
const out = {}, cm = value => Math.round(value * 100);
for (const { half, points } of ramps) {
  const [west, north, east, south] = boxOf({ ring: points.map(([x, z]) => [x, z]), holes: [] }, half + 9);
  for (let x = Math.floor(west / size); x <= Math.floor(east / size); x++) for (let z = Math.floor(north / size); z <= Math.floor(south / size); z++) {
    const tile = city.get(x + '_' + z);
    if (!tile) continue;
    const [ox, oz] = tile.out([0, 0]);
    tile.own.ramps.push([cm(half), ...points.flatMap(([px, pz, y]) => [cm(px - ox), cm(pz - oz), cm(y)])]);
  }
}
for (const [id, { own }] of city) {
  const row = { ...own.drop.length && { drop: own.drop }, ...Object.keys(own.level).length && { level: own.level }, ...own.ramps.length && { ramps: own.ramps } };
  if (Object.keys(row).length) out[id] = row;
}
const path = new URL('../../src/world-real/bridges.json', import.meta.url), text = JSON.stringify(out) + '\n';
writeFileSync(path, text);
console.log(`상판: 겹쳐 적힌 것 ${count.twice}, 고가 자리의 평판 ${count.flat}, 땅에 묻힌 것 ${count.buried}을 빼고 ${count.level}개의 높이를 맞췄다.`);
console.log(`진입로 ${ramps.length}개, 조각 ${Object.keys(out).length}개, ${Math.round(text.length / 1000)}kB. 다른 다리로 이어짐 ${left.deck}, 너무 짧음 ${left.short}, 상판이 다리 길보다 짧음 ${left.gap}, 너무 높음 ${left.high.length}, 2.5m보다 낮음 ${left.low.length}`);
if (process.argv.includes('--left')) console.log(JSON.stringify(left.high), JSON.stringify(left.low));
