// 다리 상판의 겹침과 높이를 정리하고, 도로가 다리와 만나는 곳의 높이 차를 잇는 진입로를 굽는다. 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리
//
//   node game-map/tools/geography/bridge-decks.mjs [서울 OSM 파일]
//
// 읽는 자료: 서울 지도 조각과 고가도로 목록, OpenStreetMap 도로망(bridge_ends.py). 쓰는 곳: game-map/src/world-real/bridges.json.
// 조각마다 drop(그리지 않을 상판의 자료 번호), level(조각마다 다르게 적힌 높이를 맞추거나 큰 다리를 올린 상판 높이, m),
// rise(고가의 차례 번호 → 단면마다 올린 값, cm),
// ramps([반폭, x, z, 높이, x, z, 높이, …], cm)와 같은 꼴의 banks(고가 끝에 이어진 땅 위 길의 좁은 둑),
// arms([[외곽 x, z, …], [길 x, z, 높이, …], …], cm: 외곽이 기록된 접속교. approach-faces.json), dips(올리지 못한 큰 다리 밑으로 낮춘 간선도로), wells([바닥, 외곽 x, z, …], cm: 곁의 차도 때문에 비탈로 못 낮추는 묻힌 상판 밑을 수직으로 판 자리)를 적는다. 이웃 조각에 걸친 진입로는 닿는 조각에 모두 적어 경계가 맞는다.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { boxOf } from '../../src/mapped/area-index.js';
import { bakedArms, deckKey, edgeDistance, withBridges } from '../../src/mapped/bridge-grade.js';
import { tileLayers, tileScene } from '../../src/mapped/load-tiles.js';
import { containsPoint } from '../../src/mapped/polygon-coverage.js';
import { roadIsFootpath } from '../../src/mapped/road-roles.js';
import { groundSampler } from '../../src/mapped/spatial.js';
import { withTunnels } from '../../src/mapped/tunnel-mouths.js';
import { sections, withViaducts } from '../../src/mapped/viaducts.js';
import { tileGrounds } from '../../src/world-real/tile-grounds.js';
import { isLasting } from '../../src/battle/strip-shape.js';
import { DROP, FORKS, LEVEL, PINS } from './deck-fixes.mjs';
import { deckQuads, footEnds, footLink, isFoot, linkClashes, touches } from './deck-foot.mjs';
import { flatParts, linkStrips, withLinks } from './deck-links.mjs';
import { openEdges } from './deck-open.mjs';
import { clearDecks, dipRoads, liftDecks, pinStrips } from './lift-decks.mjs';

const steep = .07, shortest = 24, longest = 150, least = .3, step = 3, tuck = 1.6;
const tiles = new URL('../../public/cities/seoul/tiles/', import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', tiles))), size = index.grid.size;
const read = (id, name) => {
  const path = new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, tiles), packed = new URL(path.href + '.gz');
  return existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(path);
};
const paving = JSON.parse(readFileSync(new URL('../../src/world-real/tunnel-paving.json', import.meta.url)));
const tunnels = JSON.parse(readFileSync(new URL('../../src/world-real/tunnel-records.json', import.meta.url)));
/** 고가의 단면 사이마다 판 하나. */
function addStrip(tile, strip) {
  const rows = sections(strip);
  rows.slice(1).forEach((b, at) => { const a = rows[at], shape = { ring: [a.l, b.l, b.r, a.r, a.l].map(tile.out), holes: [] }; tile.decks.push({ ...shape, y: (a.y + b.y) / 2, strip: true, box: boxOf(shape, 1) }); });
}
// 도시 좌표: 조각 번호 × 960m + 조각 안의 자리.
const city = new Map();
for (const id of Object.keys(index.tiles)) {
  const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, JSON.parse(read(id, name))])));
  const made = new URL(`../../src/world-real/viaducts/${id}.json`, import.meta.url);
  if (existsSync(made)) withViaducts(data, JSON.parse(readFileSync(made)));
  withTunnels(data, paving[id], tunnels[id]);
  // 762조각을 한꺼번에 쥔다. 상판과 길 높이에 쓰지 않는 건물·나무·가로 시설을 버리지 않으면 4GB를 쓴다. 땅 높이를 바꾸는 건물은 경기광주 터미널 하나이고 서울 조각에는 없다.
  data.structures = { buildings: [] }; data.vegetation = { trees: [] }; data.street = { roadSurfaces: data.street.roadSurfaces };
  const [east, south] = id.split('_').map(Number), out = ([x, z]) => [x + (east + .5) * size, z + (south + .5) * size];
  const tile = { id, out, data, own: { drop: [], level: {}, ramps: [], banks: [], arms: [], dips: [], wells: [] } };
  tile.decks = data.mobility.bridges.filter(deck => !deck.stones).map(deck => {
    const spans = (deck.lanes ?? []).flatMap(([, line]) => line.length > 1 ? [[line[0], line.at(-1)]] : []), long = ([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [a, b] = (spans.length ? spans : deck.ring.slice(1).map((p, at) => [deck.ring[at], p])).toSorted((p, q) => long(q) - long(p))[0];
    const shape = { ring: deck.ring.map(out), holes: (deck.holes ?? []).map(hole => hole.map(out)) };
    return { ...shape, y: deck.deckY, id: deckKey(deck), water: deck.crossesWater, name: deck.name, lasting: isLasting(deck), official: deck.role === 'official_deck_outline', axis: [(b[0] - a[0]) / (long([a, b]) || 1), (b[1] - a[1]) / (long([a, b]) || 1)], box: boxOf(shape, 4) };
  });
  // 고가를 만들 때 끝을 붙인 상판 높이. 뒤에서 상판의 높이를 바꾸거나 빼도 남는다.
  tile.made = tile.decks.filter(deck => deck.official).map(({ ring, holes, box, y }) => ({ ring, holes, box, y }));
  for (const strip of data.viaducts?.strips ?? []) addStrip(tile, strip);
  tile.roads = data.mobility.roads.filter(road => !roadIsFootpath(road)).flatMap(road => (road.centerlines ?? []).filter(line => line.length > 1).map(line => ({ id: road.sourceId, line: line.map(out), half: Math.max(2.5, (road.widthM ?? 6) / 2) })));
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
for (const [id, y] of LEVEL) whole.get(id).y = y;
const count = { level: 0, twice: 0, flat: 0, buried: 0, replaced: 0 };
for (const tile of city.values()) for (const deck of tile.decks) if (deck.official && Math.abs(deck.y - whole.get(deck.id).y) > .02) { deck.y = tile.own.level[deck.id] = whole.get(deck.id).y; count.level++; }
for (const tile of city.values()) {
  const decks = tile.decks.filter(deck => deck.official).toSorted((a, b) => whole.get(b.id).total - whole.get(a.id).total || (a.id < b.id ? -1 : 1)), strips = tile.decks.filter(deck => deck.strip), kept = [];
  const plain = groundSampler(tile.data.elevation), [ox, oz] = tile.out([0, 0]);
  for (const deck of decks) {
    const share = test => deck.points.filter(test).length / (deck.points.length || 1);
    // 이미 선 상판과 85% 넘게 겹치면 같은 다리를 두 번 적은 것이다.
    const replaced = DROP.has(deck.id), twice = !replaced && kept.some(other => share(p => containsPoint(other, p)) > .85);
    // 같은 높이의 고가가 그 자리의 절반 넘게 지나면 고가를 대신하던 평판이다.
    const flat = !twice && !replaced && strips.length && share(p => strips.some(strip => Math.abs(strip.y - deck.y) < 4 && inBox(p, strip.box) && containsPoint(strip, p))) > .5;
    // 물을 건너지 않으면서 절반 넘게 땅에 묻힌 상판은 땅 위 도로로 남긴다.
    const buried = !twice && !flat && !replaced && !deck.water && share(([x, z]) => plain(x - ox, z - oz) > deck.y + .3) > .5;
    if (!twice && !flat && !buried && !replaced) { kept.push(deck); continue; }
    count[replaced ? 'replaced' : twice ? 'twice' : flat ? 'flat' : 'buried']++;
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
/** 꺾은선을 `step` 간격으로 나눈 점들. */
function finely(line, gap) {
  const out = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], pieces = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / gap);
    for (let j = 1; j <= pieces; j++) out.push([a[0] + (b[0] - a[0]) * j / pieces, a[1] + (b[1] - a[1]) * j / pieces]);
  }
  return out;
}
// 도로망에서 다리 길의 끝 점과 이어진 땅 위 길.
const osm = process.argv[2] ?? new URL('../../.terrain-cache/seoul/osm/seoul-261211.osm.pbf', import.meta.url).pathname;
const ends = execFileSync('uv', ['run', '-q', new URL('bridge_ends.py', import.meta.url).pathname, osm, String(index.grid.west), String(index.grid.north)], { maxBuffer: 1 << 28 }).toString().trim().split('\n').map(row => JSON.parse(row));
/** 도로망의 다리 끝마다: 길이 떠나는 상판과, 상판 끝에서 밖으로 난 길(1m 간격). */
function leaving({ in: inside, out: outside, wide }) {
  const tile = at(outside[0]);
  if (!tile) return undefined;
  const decks = around(tile).flatMap(other => other.decks), on = finely(inside, 1).toReversed(), all = [...on.slice(0, -1), ...finely(outside, 1)];
  const last = all.findLastIndex((p, i) => i < on.length + 40 && decks.some(deck => deck.official && inBox(p, deck.box) && containsPoint(deck, p)));
  if (last < 0) return undefined;
  const deck = decks.find(item => item.official && inBox(all[last], item.box) && containsPoint(item, all[last]));
  // 상판을 가로지르며 만나는 길은 그 다리의 진입로가 아니다. 큰 다리의 옆 갈래로 빠지는 길은 상판 위를 20m 넘게 지나왔고 그 위에 다른 고가가 없다.
  const back = all[Math.max(0, last - 12)], run = Math.hypot(all[last][0] - back[0], all[last][1] - back[1]) || 1;
  const main = Math.abs((all[last][0] - back[0]) * deck.axis[0] + (all[last][1] - back[1]) * deck.axis[1]) / run >= .5;
  const along = main || deck.lasting && last >= 20 && all.slice(last - 20, last + 1).every(p => containsPoint(deck, p) && !decks.some(other => other !== deck && other.id !== deck.id && Math.abs(other.y - deck.y) > 1 && other.y > deck.y - 2 && inBox(p, other.box) && containsPoint(other, p)));
  return { tile, decks, deck, path: along && last >= on.length - 12 ? all.slice(last) : undefined, rest: along ? all.slice(last) : undefined, half: wide / 2, side: !main };
}
/** 길이 `reach`m 안에서 처음 닿는 비슷한 높이의 다른 상판과 그 자리. 길이 다음 상판 바로 앞에서 끝나면 그 상판이다. */
function following(deck, path, decks, near = other => Math.abs(other.y - deck.y) < 2.5, reach = 90) {
  const found = (p, slack) => decks.find(other => other !== deck && other.id !== deck.id && near(other) && inBox(p, other.box) && (containsPoint(other, p) || slack && edgeDistance(other, ...p) < 4));
  for (let i = 1; i < Math.min(path.length, reach); i++) { const next = found(path[i], i === path.length - 1); if (next) return { next, at: i }; }
  return undefined;
}
// 간선도로가 밑을 지나는 큰 다리를 올리고, 올린 높이로 땅과 고가를 다시 읽는다.
const links = [], paired = new Set(), roofs = new Map(), banks = new Map();
for (const end of ends) {
  const { deck, decks, path } = leaving(end) ?? {};
  if (!path) continue;
  const next = following(deck, path, decks);
  if (deck.lasting && path.length > 6) banks.set(deck.id, Math.min(banks.get(deck.id) ?? Infinity, height(path[2]) - deck.y));
  if (next) { links.push({ deck, next: next.next, p: path[next.at] }); paired.add(deck.id + '>' + next.next.id); }
  // 끝에서 60m 안에 길 위를 가로지르는 고가가 있으면 그 아래로 지나갈 만큼만 올린다.
  for (const p of path.slice(0, 60)) for (const other of decks) if (other.y - deck.y >= 2.5 && inBox(p, other.box) && containsPoint(other, p)) roofs.set(deck.id, Math.min(roofs.get(deck.id) ?? Infinity, other.y - deck.y));
}
const lift = liftDecks([...city.values()], { height, lasting: deck => deck.lasting, whole, links, roofs, banks });
/** 점에서 꺾은선(고가의 단면 가운데들)까지의 거리. */
const off = ([x, z], rows) => Math.min(...rows.slice(1).map((b, i) => { const a = rows[i].p, dx = b.p[0] - a[0], dz = b.p[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); }));
// 땅의 길과 만나는데 둑을 놓을 자리가 없는 고가 끝은 고가를 길 높이로 내린다. 상판이나 밑의 길을 해치면 lift-decks.mjs가 거절한다.
const soft = new Map(), refused = new Set();
for (const { in: inward, out: outward, wide } of ends) {
  const from = outward[0], tile = at(from);
  if (!tile) continue;
  const on = finely(inward, 1), deep = on[Math.min(on.length - 1, 10)];
  let top;
  for (const other of around(tile)) (other.data.viaducts?.strips ?? []).forEach((strip, index) => {
    const lifted = other.own.rise?.[index], rows = sections(strip).map(({ l, r, y }, i) => { const a = other.out(l), b = other.out(r); return { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], y: y + (lifted?.[i] ?? 0) / 100 }; });
    for (const end of [rows[0], rows.at(-1)]) if (Math.hypot(end.p[0] - from[0], end.p[1] - from[1]) < 4 && off(deep, rows) < 6 && !(top?.y >= end.y)) top = { y: end.y, at: end.p, id: String(strip.id) };
  });
  if (!top) continue;
  const path = finely(outward, 1), ground = height(path[Math.min(2, path.length - 1)]);
  if (path.length < 7 || ground === undefined || top.y - ground <= 1.2 || top.y - ground > 16) continue;
  const run = path.slice(0, Math.floor(Math.min(longest, Math.max(shortest, (top.y - ground) / steep))) + 1), dir = [run[2][0] - from[0], run[2][1] - from[1]], long = Math.hypot(...dir) || 1;
  const points = [[from[0] - dir[0] / long * tuck, from[1] - dir[1] / long * tuck, top.y], ...run.filter((_, i) => i % step === 0 || i === run.length - 1).map((p, i, list) => {
    const t = i / (list.length - 1), under = height(p) ?? ground;
    return [...p, Math.max(under, under + (top.y - ground) * (1 - t * t * (3 - 2 * t)))];
  })];
  const half = wide / 2;
  if (room({ half: half + .8, points }, around(tile)) >= Math.min(2, half + .8)) continue;
  (soft.get(top.id) ?? soft.set(top.id, []).get(top.id)).push({ at: top.at, top: ground + .04 });
}
const pinned = pinStrips([...city.values()], { height, pins: PINS, soft, refused });
console.log(`둑 자리가 없는 고가 끝 ${[...soft.values()].flat().length}곳 가운데 ${refused.size}곳은 상판이나 밑의 길 때문에 내리지 않았다.`);
for (const tile of city.values()) {
  for (const deck of tile.data.edge?.bridges ?? []) if (lift.report.some(([, id]) => id === deckKey(deck))) tile.own.level[deckKey(deck)] = whole.get(deckKey(deck)).y;
  withBridges(tile.data, tile.own);
  tile.decks = tile.decks.filter(deck => !deck.strip);
  for (const strip of tile.data.viaducts?.strips ?? []) addStrip(tile, strip);
  tile.roadAt = tileGrounds(tile.data).roadAt;
}
// 높이가 다 정해진 뒤에 상판과 나란히 붙는 고가의 방호벽을 연다. 굽는 때(viaducts.py)의 높이는 올리기 전 값이다.
let opened = 0;
for (const tile of city.values()) {
  const decks = around(tile).flatMap(other => other.decks).filter(deck => deck.official);
  (tile.data.viaducts?.strips ?? []).forEach((strip, index) => {
    const ranges = openEdges(strip, decks, tile.out);
    if (ranges.length) ((tile.own.open ??= {})[index] = ranges), opened += ranges.length;
  });
}
// 보행 상판: 땅에 놓인 짧은 연결 상판은 경사 이음으로 바꾸고, 이을 곳이 없는 뜬 끝은 난간으로 막는다.
const walks = new Map();
for (const tile of city.values()) for (const deck of tile.data.mobility.bridges.filter(isFoot)) {
  const id = deckKey(deck), ends = deck.endpoints, row = walks.get(id) ?? walks.set(id, { id, y: deck.deckY, name: deck.name, width: deck.widthM, ends: ends.map(tile.out), copies: [] }).get(id);
  row.copies.push({ tile, ring: deck.ring, ends, out: tile.out });
}
const linked = Object.values(linkStrips(index.grid, JSON.parse(readFileSync(new URL('deck-links.json', import.meta.url))))).flat().length;
const foot = footEnds([...walks.values()], {
  ground: height,
  covered: (p, y, id) => { const tile = at(p); return !!tile && touches(around(tile).flatMap(other => other.decks).filter(deck => deck.id !== id && (deck.official || deck.strip)), p, y); },
  // 이음이 고가에 닿으면 만들지 않는다.
  blocked: link => Object.entries(linkStrips(index.grid, [footLink(link, index.grid)])).some(([id, strips]) => {
    const tile = city.get(id), roads = around(tile).flatMap(other => (other.data.viaducts?.strips ?? []).filter(strip => !strip.foot).flatMap(strip => deckQuads(strip, other.out)));
    return strips.some(strip => linkClashes(deckQuads(strip, tile.out), roads));
  }),
});
for (const deck of foot.drop) for (const tile of city.values()) if ([...tile.data.mobility.bridges, ...tile.data.edge?.bridges ?? []].some(item => deckKey(item) === deck.id) && !tile.own.drop.includes(deck.id)) tile.own.drop.push(deck.id);
const cmFlat = points => points.flatMap(([x, z]) => [Math.round(x * 100), Math.round(z * 100)]);
for (const { tile, id, ring } of foot.trims) (tile.own.cut ??= {})[id] = cmFlat(ring);
for (const { tile, id, edge } of foot.caps) ((tile.own.caps ??= {})[id] ??= []).push(cmFlat(edge));
const footLinks = foot.links.map(link => footLink(link, index.grid));
writeFileSync(new URL('foot-links.json', import.meta.url), JSON.stringify(footLinks, null, 1) + '\n');
console.log(`보행 상판: 땅의 연결 상판 ${foot.drop.length}개를 빼고 경사 이음 ${foot.links.length}개를 놓았다. 고가에 닿아 잇지 않은 곳 ${foot.drop.length - foot.links.length}, 난간으로 막은 뜬 끝 ${foot.caps.length}곳, 다른 이음 ${linked}개`);
// 7m 넘게 위로 지나는 고가는 길을 막지 않는다.
const over = (decks, p, but) => decks.some(other => other !== but && other.y - but.y < 7 && inBox(p, other.box) && containsPoint(other, p));


const ramps = [], left = { deck: 0, high: [], low: [], short: 0, gap: 0 }, seen = new Set(), carried = new Set();
/** 상판 끝의 한 점에서 밖으로 난 길 `path`(1m 간격)를 상판 높이에서 땅까지 내린다. 같은 끝에서 한 번만 내리고, 갈라지는 다른 갈래(`fork`)만 더 내린다. */
function descend(deck, path, half, tile, decks, highest, cut = false, fork = false) {
  const from = path[0], probe = path[Math.min(2, path.length - 1)];
  if (path.length < 7) { left.short++; return; }
  if (over(decks, probe, deck)) { left.deck++; return; }
  const ground = height(probe), id = [Math.round(from[0] / 2), Math.round(from[1] / 2), Math.round(deck.y * 10)].join();
  if (ground === undefined || seen.has(id) && !fork) return;
  const rise = deck.y - .04 - ground;
  if (Math.abs(rise) < least) return;
  seen.add(id);
  if (rise > highest) { left.high.push([tile.id, deck.id, +rise.toFixed(1), from.map(Math.round)]); return; }
  if (rise < -2.5) { left.low.push([tile.id, deck.id, +rise.toFixed(1)]); return; }
  // 비슷한 높이의 다음 상판까지 90m가 안 되면 땅으로 내렸다 올리지 않고 바로 잇는다.
  const link = lift.report.some(([, one]) => one === deck.id) ? following(deck, path, decks, other => paired.has(deck.id + '>' + other.id) || paired.has(other.id + '>' + deck.id)) : undefined;
  if (link && link.at > 2 && Math.abs(link.next.y - deck.y) / link.at < .2) {
    // 이어받는 고가가 1m 안에서 더 높으면 땅을 상판 높이까지만 올린다. 더 올리면 땅이 상판 위로 비친다.
    const top = link.next.strip && link.next.y > deck.y && link.next.y - deck.y < 1 ? deck.y : link.next.y;
    const points = [];
    for (let i = 0; ; i = Math.min(i + step, link.at)) { points.push([...path[i], deck.y - .04 + (top - deck.y) * i / link.at]); if (i === link.at) break; }
    ramps.push({ half: half + .8, points, rise });
    return;
  }
  const reach = Math.min(longest, Math.max(shortest, Math.abs(rise) / steep)), stop = path.findIndex((p, i) => i > 2 && (i > reach || over(decks, p, deck))), run = path.slice(0, stop < 0 ? undefined : stop);
  if (run.length < 7) { left.short++; return; }
  // 폭 6m가 안 되는 길이나 상판이 먼저 끝난 길이 40m 안에 끊기면 6m 넘는 둑을 쌓지 않는다.
  if ((half < 3 || cut) && run.length < 40 && rise > 6) { left.short++; return; }
  const dir = [run[2][0] - from[0], run[2][1] - from[1]], long = Math.hypot(...dir) || 1, points = [[from[0] - dir[0] / long * tuck, from[1] - dir[1] / long * tuck, deck.y - .04]];
  for (let i = 0; ; i = Math.min(i + step, run.length - 1)) {
    const t = i / (run.length - 1), y = i < 2 ? ground : height(run[i]);
    if (y === undefined) return;
    // 땅이 상판 쪽으로 오르는 길에서는 남은 높이 차를 더하면 상판과 땅보다 높은 혹이 생긴다.
    const blend = y + rise * (1 - t * t * (3 - 2 * t));
    points.push([...run[i], rise > 0 ? Math.min(blend, Math.max(y, deck.y - .04)) : blend]);
    if (i === run.length - 1) break;
  }
  ramps.push({ half: half + .8, points, rise });
  if (process.env.STEEP && Math.abs(rise) / run.length > .13) { const next = decks.find(other => other !== deck && inBox(path[stop] ?? path.at(-1), other.box) && containsPoint(other, path[stop] ?? path.at(-1))); console.log('급함', tile.id, deck.name, deck.id, 'y', deck.y, '오름', rise.toFixed(1), '길이', run.length, stop < 0 ? '끝' : '다음 상판 ' + (next?.strip ? '고가' : next?.name + ' ' + next?.id) + ' y ' + next?.y, '너비', (half * 2).toFixed(0), run[0].map(Math.round).join()); }
}

/** 둑(옆면은 반폭 밖 `flank`m의 수직 옹벽)이 지나가지 않는 차도를 1.5m 넘게 막지 않는 가장 넓은 반폭(m). 함께 내려가는 갈래(`own`)는 막는 차도가 아니다. */
function room({ half, points }, near, own = [], flank = .05) {
  const line = points.map(([x, z, y]) => ({ p: [x, z], y }));
  let most = half;
  for (const tile of near) for (const road of tile.roads) if (!own.includes(road.id)) for (let i = 1; i < road.line.length; i++) {
    const from = road.line[i - 1], to = road.line[i];
    for (const q of finely([from, to], 3)) {
      const away = off(q, line);
      if (away - road.half - flank >= most) continue;
      const at = line.reduce((best, row, j) => Math.hypot(row.p[0] - q[0], row.p[1] - q[1]) < Math.hypot(line[best].p[0] - q[0], line[best].p[1] - q[1]) ? j : best, 0);
      const a = line[Math.max(0, at - 1)].p, b = line[Math.min(line.length - 1, at + 1)].p;
      const aligned = Math.abs((to[0] - from[0]) * (b[0] - a[0]) + (to[1] - from[1]) * (b[1] - a[1])) > .85 * Math.hypot(to[0] - from[0], to[1] - from[1]) * Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (away <= half && aligned) continue;
      const ground = height(q);
      if (ground !== undefined && line[at].y - ground > 1.5) most = away - road.half - flank;
    }
  }
  return most;
}
const banks2 = [], arms = [], faces = JSON.parse(readFileSync(new URL('./approach-faces.json', import.meta.url)));
let short = 0;
/** 외곽이 기록된 접속교는 외곽 전체를 길의 높이로 올린다. 함께 내려가지 않는 차도(`own`이 아닌 것)를 1.5m 넘게 덮으면 자료끼리 어긋난 것이라 멈춘다. */
function arm(ring, runs, near, own) {
  const cm = value => Math.round(value * 100), row = [ring.flat().map(cm), ...runs.map(({ points }) => points.flat().map(cm))], [{ box, level }] = bakedArms([row]), shape = { ring, holes: [] };
  for (const tile of near) for (const road of tile.roads) if (!own.includes(road.id)) for (const q of finely(road.line, 1)) {
    if (!inBox(q, box) || !containsPoint(shape, q)) continue;
    const top = level(...q), ground = height(q);
    if (top !== undefined && ground !== undefined && top - ground > 1.5) throw new Error(`접속교가 차도 ${road.id}를 덮는다: ${q.map(value => value.toFixed(1))} ${top.toFixed(1)}m, 땅 ${ground.toFixed(1)}m`);
  }
  arms.push({ box, row });
}
/** 상판 끝에서 `way`와 함께 떠났다가 갈림길에서 갈라지는 다른 갈래들(1m 간격)과 그 반폭. */
function forks({ at: [x, z], ways }, way, near) {
  const turn = way.findIndex(p => Math.hypot(p[0] - x, p[1] - z) < 1), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  if (turn < 0) return [];
  return near.flatMap(tile => tile.roads).filter(({ id }) => ways.includes(id)).flatMap(({ line }) => [line, line.toReversed()]).filter(line => far(line[0], [x, z]) < 1).map(line => finely(line, 1))
    .filter(line => !way.some(p => far(p, line[Math.min(10, line.length - 1)]) < 2))
    .map(line => ({ path: [...way.slice(0, turn), ...line], half: ends.find(end => far(end.in[0], line.at(-1)) < 1).wide / 2 }));
}
for (const end of ends) {
  const { tile, decks, deck, path, rest, half, side } = leaving(end) ?? {};
  if (!deck) continue;
  carried.add(deck.id);
  // 상판 자료가 도로망의 다리 길보다 먼저 끝나면 상판이 끝난 자리에서 내린다. 고가가 이어받으면 `descend`가 건너뛴다.
  const way = path ?? (deck.lasting || half > 2 ? rest : undefined), before = ramps.length;
  if (!way) { left.gap++; continue; }
  descend(deck, way, half, tile, decks, 16, !path);
  // 상판이 없는 다리 길과 큰 다리의 옆 갈래에 쌓은 둑은 그 밑을 지나는 차도를 막지 않는 폭으로 좁히고, 좁힐 수 없으면 쌓지 않는다.
  if (ramps.length === before || !side && (path || deck.lasting)) continue;
  const fork = FORKS.get(deck.id);
  if (fork) for (const other of forks(fork, way, around(tile))) descend(deck, other.path, other.half, tile, decks, 16, true, true);
  if (fork && faces[deck.id]) { arm(faces[deck.id], ramps.splice(before), around(tile), fork.ways); short++; continue; }
  for (const bank of ramps.splice(before)) {
    const wide = room(bank, around(tile), fork?.ways);
    if (wide >= Math.min(2, bank.half)) { banks2.push({ ...bank, half: wide }); short++; }
    else left.gap++;
  }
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
// 고가의 끝이 땅 위 길과 같은 점에서 이어지는데 높이가 1.2m 넘게 다르면 그 길을 고가 끝까지 올린다.
let met = 0;
for (const { in: inward, out: outward, wide } of ends) {
  const from = outward[0], tile = at(from);
  if (!tile) continue;
  const on = finely(inward, 1), deep = on[Math.min(on.length - 1, 10)];
  let top;
  for (const other of around(tile)) for (const strip of other.data.viaducts?.strips ?? []) {
    const rows = sections(strip).map(({ l, r, y }) => { const a = other.out(l), b = other.out(r); return { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], y }; });
    for (const end of [rows[0], rows.at(-1)]) if (Math.hypot(end.p[0] - from[0], end.p[1] - from[1]) < 4 && off(deep, rows) < 6 && !(top?.y >= end.y)) top = { y: end.y, id: 'strip/' + strip.id };
  }
  if (!top) continue;
  const path = finely(outward, 1), ground = height(path[Math.min(2, path.length - 1)]);
  if (ground === undefined || top.y - ground <= 1.2) continue;
  const before = ramps.length;
  descend(top, path, wide / 2, tile, around(tile).flatMap(other => other.decks).filter(deck => Math.abs(deck.y - top.y) >= (deck.strip ? 4 : 1)), 16);
  // 올린 둑이 곁의 다른 길을 벽처럼 막으면 올리지 않는다.
  if (ramps.length > before) {
    const bank = ramps.pop();
    const half = room(bank, around(tile));
    if (half >= Math.min(2, bank.half)) { banks2.push({ ...bank, half }); met++; }
  }
}
// 큰 다리에서 이어지는 긴 이음 밑의 간선도로도 전차가 지나가게 낮춘다.
const spans = flatParts(index.grid).map(({ ring, axis, y, name }) => ({ ...at(ring[0]), decks: [{ ring, holes: [], box: boxOf({ ring, holes: [] }), axis, y, name, id: name, official: true, lasting: true }] }));
const dips = dipRoads([...city.values(), ...spans], { height, lasting: deck => deck.lasting });
const roadsNear = (tile, points, reach) => {
  const box = boxOf({ ring: points.map(([x, z]) => [x, z]), holes: [] }, reach);
  return around(tile).flatMap(other => other.roads).flatMap(({ line }) => finely(line, 3)).filter(p => inBox(p, box));
};
const cleared = clearDecks([...city.values()], { height, roadsNear });
if (process.env.CLEARED) writeFileSync(process.env.CLEARED, JSON.stringify(cleared));
dips.push(...cleared.filter(({ kept }) => !kept));
const out = {}, cm = value => Math.round(value * 100);
for (const [key, rows, reach] of [['ramps', ramps, 9], ['banks', banks2, 3], ['dips', dips, 32]]) for (const { half, points } of rows) {
  const [west, north, east, south] = boxOf({ ring: points.map(([x, z]) => [x, z]), holes: [] }, half + reach);
  for (let x = Math.floor(west / size); x <= Math.floor(east / size); x++) for (let z = Math.floor(north / size); z <= Math.floor(south / size); z++) {
    const tile = city.get(x + '_' + z);
    if (!tile) continue;
    const [ox, oz] = tile.out([0, 0]);
    tile.own[key].push([cm(half), ...points.flatMap(([px, pz, y]) => [cm(px - ox), cm(pz - oz), cm(y)])]);
  }
}
for (const { well } of cleared) if (well) {
  const [west, north, east, south] = boxOf({ ring: well.ring, holes: [] });
  for (let x = Math.floor(west / size); x <= Math.floor(east / size); x++) for (let z = Math.floor(north / size); z <= Math.floor(south / size); z++) {
    const tile = city.get(x + '_' + z);
    if (!tile) continue;
    const [ox, oz] = tile.out([0, 0]);
    tile.own.wells.push([cm(well.floor), ...well.ring.flatMap(([px, pz]) => [cm(px - ox), cm(pz - oz)])]);
  }
}
for (const { box: [west, north, east, south], row: [ring, ...paths] } of arms) {
  for (let x = Math.floor(west / size); x <= Math.floor(east / size); x++) for (let z = Math.floor(north / size); z <= Math.floor(south / size); z++) {
    const tile = city.get(x + '_' + z);
    if (!tile) continue;
    const [ox, oz] = tile.out([0, 0]).map(cm), here = (values, each) => values.map((value, i) => i % each === 0 ? value - ox : i % each === 1 ? value - oz : value);
    tile.own.arms.push([here(ring, 2), ...paths.map(path => here(path, 3))]);
  }
}
for (const [id, { own }] of city) {
  const row = { ...own.drop.length && { drop: own.drop }, ...Object.keys(own.level).length && { level: own.level }, ...own.rise && { rise: own.rise }, ...own.open && { open: own.open }, ...own.cut && { cut: own.cut }, ...own.caps && { caps: own.caps }, ...own.ramps.length && { ramps: own.ramps }, ...own.banks.length && { banks: own.banks }, ...own.arms.length && { arms: own.arms }, ...own.dips.length && { dips: own.dips }, ...own.wells.length && { wells: own.wells } };
  if (Object.keys(row).length) out[id] = row;
}
const path = new URL('../../src/world-real/bridges.json', import.meta.url), text = JSON.stringify(withLinks(out, index.grid)) + '\n';
writeFileSync(path, text);
console.log(`상판: 겹쳐 적힌 것 ${count.twice}, 고가 자리의 평판 ${count.flat}, 땅에 묻힌 것 ${count.buried}, 긴 이음이나 고가가 대신하는 것 ${count.replaced}을 빼고 ${count.level}개의 높이를 맞췄다.`);
console.log(`큰 다리 ${lift.report.length}개와 고가 ${lift.raised}개를 올리고, 간선도로 ${dips.length}곳을 낮췄다. 파낸 상판 밑 ${cleared.filter(({ well }) => well).length}곳.`, JSON.stringify(lift.report));
console.log(`상판 차로를 막던 방호벽 ${opened}구간을 열었다.`);
console.log(`고가 끝에 이어진 땅 위 길 ${met}곳을 올리고, 상판 높이를 따라 고가 ${pinned}개의 높이를 맞췄다.`);
console.log(`진입로 ${ramps.length}개, 조각 ${Object.keys(out).length}개, ${Math.round(text.length / 1000)}kB. 다른 다리로 이어짐 ${left.deck}, 너무 짧음 ${left.short}, 상판이 다리 길보다 짧음 ${left.gap}(둑으로 이은 것 ${short}), 너무 높음 ${left.high.length}, 2.5m보다 낮음 ${left.low.length}`);
if (process.argv.includes('--left')) console.log(JSON.stringify(left.high), JSON.stringify(left.low));
