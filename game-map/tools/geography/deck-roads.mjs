// 상판이 싣는 길을 도로망의 층 정보로 가려, 상판에 그릴 차선과 상판에 세울 가로등·표지판을 굽는다. 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리
//
//   node game-map/tools/geography/deck-roads.mjs [서울 OSM 파일] [--report 파일]
//
// 읽는 자료: 서울 지도 조각, 고가도로 목록, bridges.json(bridge-decks.mjs를 돌린 다음에), OpenStreetMap 도로망(bridge_ways.py).
// 쓰는 곳: game-map/src/world-real/deck-roads.json. 조각마다
//   marks: 상판 번호 → [[폭, 갈래, x, z, …], …]. 갈래는 0 양방향, 1 한 방향(점의 순서가 차가 가는 방향), 2와 3은 이웃 조각이 그리는 0과 1
//   over:  땅에 그려진 길 가운데 상판이 싣는 길의 번호
//   stands: 상판 번호 → [x, z, …] 상판에 설 시설의 기록된 자리
//   raised: [x, z, 옮긴 x, 옮긴 z, 높이, 차도 쪽 x·100, z·100, 고가 폭, …] 고가에 설 시설
//   gone:  [x, z, …] 받칠 상판이 자료에 없어 물 위에 홀로 서는 시설의 자리
// 길이와 자리는 0.1m 단위의 정수다.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { areaIndex, boxOf } from '../../src/mapped/area-index.js';
import { edgeDistance, withBridges } from '../../src/mapped/bridge-grade.js';
import { along as axisPoint, lineValue, measure } from '../../src/mapped/bridge-axis.js';
import { deckMarks } from '../../src/mapped/deck-marks.js';
import { parting } from '../../src/mapped/deck-roads.js';
import { tileLayers, tileScene } from '../../src/mapped/load-tiles.js';
import { containsPoint } from '../../src/mapped/polygon-coverage.js';
import { roadIsFootpath } from '../../src/mapped/road-roles.js';
import { withTunnels } from '../../src/mapped/tunnel-mouths.js';
import { sections, withViaducts } from '../../src/mapped/viaducts.js';
import { settleWideWater } from '../../src/mapped/water-level.js';
import { hanBridge, hanBridges } from '../../src/world-real/han-bridges.js';
import { tileGrounds } from '../../src/world-real/tile-grounds.js';
import { carryOver, facing, middled } from './deck-middles.mjs';

// stray: 도로망의 선이 상판의 난간 밖으로 어긋나 적힌 거리(m).
const step = 3, lane = 3.2, cell = 48, grain = 4, stray = 6;
const real = new URL('../../src/world-real/', import.meta.url), tiles = new URL('../../public/cities/seoul/tiles/', import.meta.url);
const json = url => JSON.parse(existsSync(url) ? readFileSync(url) : gunzipSync(readFileSync(new URL(url.href + '.gz'))));
const index = json(new URL('index.json', tiles)), size = index.grid.size, half = size / 2;
const paving = json(new URL('tunnel-paving.json', real)), tunnels = json(new URL('tunnel-records.json', real)), settled = json(new URL('bridges.json', real));
const inBox = ([x, z], [west, north, east, south]) => x >= west && x <= east && z >= north && z <= south;
const dm = value => Math.round(value * 10), long = path => path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0);

/** 상판의 폭. 갈래가 붙은 상판은 폭이 수백 m로 적혀 있어, 넓이와 둘레로 어림한 값의 두 배를 넘으면 어림값을 쓴다. */
function widthOf({ ring }, recorded) {
  const area = Math.abs(ring.slice(1).reduce((sum, [x, z], i) => sum + ring[i][0] * z - x * ring[i][1], 0)) / 2, guess = 2 * area / long(ring);
  return recorded > guess * 2 ? guess * 1.2 : recorded;
}

// 도시 좌표: 격자 북서쪽 모서리에서 잰 동·남 미터.
const city = new Map(), decks = [], structures = new Map();
const put = (map, box, item) => { for (let x = Math.floor(box[0] / cell); x <= Math.floor(box[2] / cell); x++) for (let z = Math.floor(box[1] / cell); z <= Math.floor(box[3] / cell); z++) { const key = x + '_' + z; if (!map.has(key)) map.set(key, []); map.get(key).push(item); } };
const near = (map, [x, z]) => map.get(Math.floor(x / cell) + '_' + Math.floor(z / cell)) ?? [];
for (const id of Object.keys(index.tiles)) {
  const data = settleWideWater(tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, json(new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, tiles))]))));
  const made = new URL(`viaducts/${id}.json`, real);
  if (existsSync(made)) withViaducts(data, json(made));
  withTunnels(data, paving[id], tunnels[id]);
  withBridges(data, settled[id]);
  const [east, south] = id.split('_').map(Number), ox = (east + .5) * size, oz = (south + .5) * size, out = ([x, z]) => [x + ox, z + oz];
  const own = [];
  for (const deck of data.mobility.bridges) {
    if (deck.stones || !(deck.ring?.length > 3) || roadIsFootpath(deck)) continue;
    // 서울 자료에는 같은 다리가 두세 번 들어 있다. 먼저 적힌 것만 쓴다.
    const same = own.find(({ deck: { point: [x, z], widthM } }) => Math.hypot(x - deck.point[0], z - deck.point[1]) < 2 && Math.abs(widthM - deck.widthM) < 1);
    if (same) { same.twins.push(deck.id); continue; }
    const shape = { ring: deck.ring.map(out), holes: (deck.holes ?? []).map(hole => hole.map(out)) }, box = boxOf(shape, 1);
    own.push({ ...shape, box, key: deck.id, twins: [], deck: { point: deck.point, widthM: deck.widthM, middles: deck.middles }, y: deck.deckY, tile: id, wide: widthOf(shape, deck.widthM), ways: [], name: deck.name });
  }
  decks.push(...own);
  for (const deck of own) put(structures, deck.box, deck);
  for (const strip of data.viaducts?.strips ?? []) if (!strip.rail) {
    const rows = sections(strip);
    rows.slice(1).forEach((b, i) => { const a = rows[i], shape = { ring: [a.l, b.l, b.r, a.r, a.l].map(out), holes: [] }, box = boxOf(shape, 1); put(structures, box, { ...shape, box, y: (a.y + b.y) / 2, strip: true, ends: [a, b].map(({ l, r, y }) => ({ l: out(l), r: out(r), y })) }); });
  }
  const { roadAt } = tileGrounds(data), wet = areaIndex(data.surface.water.filter(water => water.role !== 'stream' || water.wide || water.sourceId === 'streams/water/434'));
  // 조각의 자료를 모두 들고 있지 않게, 상판 둘레의 땅 높이만 4m 격자로 남긴다.
  const across = size / grain, floor = new Float32Array(across * across).fill(NaN);
  for (const { ring } of [...data.mobility.bridges, ...data.edge?.bridges ?? []]) {
    const [west, north, east, south] = boxOf({ ring }, 8).map(value => Math.max(0, Math.min(across - 1, Math.floor((value + half) / grain))));
    for (let row = north; row <= south; row++) for (let col = west; col <= east; col++) if (Number.isNaN(floor[row * across + col])) floor[row * across + col] = roadAt((col + .5) * grain - half, (row + .5) * grain - half);
  }
  const things = [...data.street.lamps, ...data.street.signals].filter(({ role }) => !role || role.endsWith('sign')).map(({ point, name, role, id }) => ({ at: out(point), spot: point.map(dm), name, role, id, wet: Boolean(wet(...point)), ground: roadAt(...point) }));
  city.set(id, { ox, oz, things, floor, roads: new Set(data.mobility.roads.map(road => +String(road.sourceId ?? road.id).replace(/^osm\/way\//, ''))) });
}
const heightAt = ([x, z]) => { const tile = city.get(Math.floor(x / size) + '_' + Math.floor(z / size)); return tile?.floor[Math.floor((z - tile.oz + half) / grain) * (size / grain) + Math.floor((x - tile.ox + half) / grain)]; };

const option = process.argv.indexOf('--report'), given = process.argv[2]?.startsWith('--') ? undefined : process.argv[2];
const osm = given ?? new URL('../../.terrain-cache/seoul/osm/seoul-261211.osm.pbf', import.meta.url).pathname;
const ways = execFileSync('uv', ['run', '-q', new URL('bridge_ways.py', import.meta.url).pathname, osm, String(index.grid.west), String(index.grid.north)], { maxBuffer: 1 << 28 }).toString().trim().split('\n').map(row => JSON.parse(row));
const segments = new Map();
for (const way of ways) {
  if (way.back) way.path.reverse();
  way.half = Math.max(2.5, (way.lanes || (way.oneway ? 2 : 2)) * lane / 2);
  for (let i = 1; i < way.path.length; i++) {
    const [a, b] = [way.path[i - 1], way.path[i]], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length > .01) put(segments, [Math.min(a[0], b[0]) - 24, Math.min(a[1], b[1]) - 24, Math.max(a[0], b[0]) + 24, Math.max(a[1], b[1]) + 24], { way, a, d: [(b[0] - a[0]) / length, (b[1] - a[1]) / length], length });
  }
}
/** 점 둘레의 길: 길마다 가장 가까운 구간과, 점에서 길까지 옆으로 잰 거리(길의 오른쪽이 양수). */
function waysNear(p, reach) {
  const found = new Map();
  for (const { way, a, d, length } of near(segments, p)) {
    const t = Math.max(0, Math.min(length, (p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1])), dx = p[0] - a[0] - d[0] * t, dz = p[1] - a[1] - d[1] * t, away = Math.hypot(dx, dz);
    if (away <= reach && !(found.get(way)?.away <= away)) found.set(way, { way, away, d, side: -dx * d[1] + dz * d[0] });
  }
  return [...found.values()];
}
/** 점을 지나 `d`에 직각인 선이 상판의 테두리와 만나는 양옆의 거리. 구멍은 보지 않는다. 조각마다 잘려 적힌 상판(`parts`)은 점이 든 것 가운데 가장 먼 쪽을 쓴다. */
function across({ ring, parts }, p, d) {
  if (parts) return parts.filter(part => containsPoint(part, p)).map(part => across(part, p, d)).reduce(([a, b], [low, high]) => [Math.min(a, low), Math.max(b, high)], [Infinity, -Infinity]);
  let low = -Infinity, high = Infinity;
  const n = [-d[1], d[0]];
  for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i], u = (a[0] - p[0]) * d[0] + (a[1] - p[1]) * d[1], v = (b[0] - p[0]) * d[0] + (b[1] - p[1]) * d[1];
    if (u > 0 === v > 0) continue;
    const t = u / (u - v), s = (a[0] + (b[0] - a[0]) * t - p[0]) * n[0] + (a[1] + (b[1] - a[1]) * t - p[1]) * n[1];
    if (s <= 0) low = Math.max(low, s); else high = Math.min(high, s);
  }
  return [low, high];
}
const along = (deck, p, d) => { const [low, high] = across(deck, p, d); return high - low <= deck.wide * 1.7 + 6; };
/** 점 위아래에 겹친 상판을 높은 것부터 적는다. 높이가 1.2m 안에서 같으면 하나다. */
const over = p => near(structures, p).filter(item => inBox(p, item.box) && containsPoint(item, p)).sort((a, b) => b.y - a.y).filter((item, i, all) => !i || all[i - 1].y - item.y > 1.2 || !item.strip);

/** 차도의 자리를 측량한 다리(han-bridges.json)에서 점 `p`를 `d`쪽으로 지나는 차도: 점에서 오른쪽으로 잰 양옆과 차도 가운데의 점. 측량한 구간 밖이면 없다. */
const planned = hanBridges.filter(({ roads }) => roads).map(record => {
  const { ox, oz } = city.get(record.tile), at = measure(record, [ox, oz]), place = axisPoint(record, [ox, oz]);
  return (p, d) => {
    const [s, off] = at(p), turn = d[0] * record.way[0] + d[1] * record.way[1];
    if (Math.abs(turn) < .9) return undefined;
    const road = record.roads[turn > 0 ? 'ahead' : 'back'].find(({ line }) => s >= line[0][0] && s <= line.at(-1)[0]);
    if (!road) return undefined;
    const center = lineValue(road.line, s), middle = (center - off) * Math.sign(turn);
    return Math.abs(middle) < 9 ? { low: middle - road.wide / 2, high: middle + road.wide / 2, center: place(s, center) } : undefined;
  };
});
const surveyed = (p, d) => { for (const at of planned) { const found = at(p, d); if (found) return found; } };

// 길을 3m마다 짚어 싣는 상판을 고른다. 겹친 상판이 여럿이면 다리 길의 층 순서와 상판의 높이 순서를 맞춘다.
for (const way of ways) {
  const tally = new Map(), walk = [];
  for (let i = 1; i < way.path.length; i++) {
    const [a, b] = [way.path[i - 1], way.path[i]], length = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(length / step), d = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    for (let k = 0; k < n; k++) {
      // 도로망의 선은 상판과 몇 m 어긋나 있다. 월드컵대교의 북쪽으로 가는 길은 두 상판 사이의 틈에 적혀 있어, 측량한 차도의 가운데로 옮겨 짚는다.
      const spot = [a[0] + (b[0] - a[0]) * (k + .5) / n, a[1] + (b[1] - a[1]) * (k + .5) / n], p = way.over && !way.link && surveyed(spot, d)?.center || spot, under = over(p), order = walk.push({ p, d, length: length / n, under }) - 1;
      if (!under.length) continue;
      const fit = under.filter(item => item.strip || along(item, p, d));
      let chosen;
      if (way.over) {
        const layers = [...new Set(waysNear(p, 14).filter(({ way: other, away, d: e }) => other.over && away <= other.half + 2 && Math.abs(d[0] * e[0] + d[1] * e[1]) > .9).map(({ way: other }) => other.layer).concat(way.layer))].sort((x, y) => y - x);
        const levels = fit.filter((item, at) => !at || fit[at - 1].y - item.y > 1.2);
        // 층이 상판보다 많으면 위층부터 맞춘다.
        const level = levels[layers.indexOf(way.layer)];
        chosen = level && fit.filter(item => Math.abs(item.y - level.y) <= 1.2);
      } else {
        const ground = heightAt(p);
        chosen = !(ground > -Infinity) ? undefined : fit.filter(item => !item.strip && item.y - ground < 2.5);
      }
      for (const item of chosen ?? []) if (!item.strip) { if (!tally.has(item)) tally.set(item, []); tally.get(item).push({ p, d, length: length / n, order, layer: way.layer }); }
    }
  }
  // 같은 길이 60m 안에서 다시 같은 상판에 놓이면 그 사이도 그 상판의 길이다. 곁에 붙는 연결로의 층 번호가 달라 빠진 자리다.
  for (const [deck, found] of tally) for (let i = found.length - 1; i > 0; i--) {
    const between = walk.slice(found[i - 1].order + 1, found[i].order);
    if (between.length && between.length * step < 60 && between.every(({ under }) => under.includes(deck))) found.splice(i, 0, ...between.map(({ p, d, length }, k) => ({ p, d, length, order: found[i - 1].order + 1 + k, layer: way.layer })));
  }
  for (const [deck, found] of tally) if (found.length >= 2) deck.ways.push({ way, found, long: found.reduce((sum, { length }) => sum + length, 0) });
}
// 다리 길을 하나라도 실으면 땅 위 길은 싣지 않는다.
for (const deck of decks) if (deck.ways.some(({ way }) => way.over)) deck.ways = deck.ways.filter(({ way }) => way.over);

/** 상판의 차선 줄기. 길을 따라가며 상판의 폭을 재고, 마주 오는 길이 있으면 양방향 한 줄기, 없으면 한 방향 줄기로 만든다. */
function stretches(deck) {
  if (deck.wide < 6) return [];
  const foot = deck.wide < 8 ? .5 : Math.min(2.8, deck.wide * .16), made = [];
  // 같은 길의 앞 토막은 보지 않는다. 폭이 바뀌어 토막이 나도 차선은 이어진다.
  const covered = (p, chain) => made.some(({ widthM, path, from }) => { if (from === chain) return false; for (let i = 1; i < path.length; i++) { const [a, b] = [path[i - 1], path[i]], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t) < widthM / 2) return true; } return false; });
  const carried = new Set(deck.ways.map(({ way }) => way));
  // 끝과 끝이 이어지는 길은 한 줄로 잇는다.
  const chains = deck.ways.toSorted((a, b) => b.long - a.long).map(({ way, found }) => ({ way, found }));
  for (let joined = true; joined;) {
    joined = false;
    outer: for (const a of chains) for (const b of chains) {
      if (a === b || a.way.oneway !== b.way.oneway) continue;
      const p = a.found.at(-1), q = b.found[0];
      if (Math.hypot(p.p[0] - q.p[0], p.p[1] - q.p[1]) < step * 1.6 && p.d[0] * q.d[0] + p.d[1] * q.d[1] > .9) { a.found = [...a.found, ...b.found]; chains.splice(chains.indexOf(b), 1); joined = true; break outer; }
    }
  }
  for (const { found } of chains.sort((a, b) => b.found.length - a.found.length)) {
    const rows = found.map(({ p, d, layer }) => {
      const plan = hanBridge(deck.key) && surveyed(p, d);
      if (plan) return { p, d, low: plan.low, high: plan.high, two: false, fixed: true };
      let [low, high] = across(deck, p, d);
      const broad = !(high > low && high - low <= deck.wide * 1.7 + 6), edge = ({ way, at }) => carried.has(way) && at > low - 1 && at < high + 1 || way.over && way.layer === layer && !way.link && at > low - stray && at < high + stray && !over([p[0] - d[1] * at, p[1] + d[0] * at]).length;
      // 앞뒤로 이어진 길의 끝은 빼고 나란히 지나는 길만 본다. 갓길을 지나는 선과, 도로망이 어긋나 난간 밖에 적힌 선도 이 상판에 실린 길이다.
      const met = waysNear(p, 40).filter(({ side, away, d: e }) => away - Math.abs(side) < .5 && Math.abs(d[0] * e[0] + d[1] * e[1]) > .8).map(({ way, side, d: e }) => { const same = d[0] * e[0] + d[1] * e[1] > 0; return { way, same, at: same ? -side : side }; }).filter(edge);
      const two = met.some(({ way, same }) => !way.oneway || !same), apart = two && met.every(({ way }) => way.oneway), main = same => { const all = met.filter(item => item.same === same), through = all.filter(({ way }) => !way.link); return through.length ? through : all; };
      // 두 방향의 본선 사이. 왼쪽 방향의 가장 오른쪽 길과 이쪽 방향의 가장 왼쪽 길 가운데다.
      const theirs = Math.max(...main(false).map(({ at }) => at)), ours = Math.min(...main(true).map(({ at }) => at)), mid = apart ? (theirs + ours) / 2 : 0;
      // 두 본선이 엇갈려 지나는 자리에는 가운데가 없다.
      if (apart && theirs > ours + 2) return undefined;
      const share = apart ? parting(0, 1, met.filter(({ same }) => same).map(({ way }) => way), met.filter(({ same }) => !same).map(({ way }) => way)) : .5;
      return { p, d, two, mid, share, ...!broad && { low: low + foot, high: high - foot } };
    });
    const lined = middled(rows);
    let run = [];
    const flush = () => {
      if (run.length > 2) {
        const widths = run.map(({ low, high }) => high - low).sort((a, b) => a - b), width = widths[widths.length >> 1], middles = run.map(({ low, high, left, center }) => center ?? (left ? low + width / 2 : (low + high) / 2)), points = run.map(({ p, d }, i) => [p[0] - d[1] * middles[i], p[1] + d[0] * middles[i]]);
        let smooth = points;
        for (let turn = 0; turn < 3; turn++) smooth = smooth.map((p, i) => i && i < smooth.length - 1 ? [0, 1].map(axis => (smooth[i - 1][axis] + p[axis] + smooth[i + 1][axis]) / 3) : p);
        const path = simplify(smooth, .12);
        if (width >= 2.8 && long(path) >= 7) made.push({ widthM: width, oneway: !run[0].two, path, from: found });
      }
      run = [];
    };
    for (const row of [...lined, undefined, ...facing(lined)]) {
      const center = row && [row.p[0] - row.d[1] * (row.low + row.high) / 2, row.p[1] + row.d[0] * (row.low + row.high) / 2];
      if (!row || row.high - row.low < 2.8 || covered(center, found)) { flush(); continue; }
      // 폭이 조금씩 바뀌는 상판도 한 줄기 안에서는 가장 좁은 곳과 가장 넓은 곳이 가깝게 끊는다. 줄기는 한 폭으로 그려 좁은 곳에서 난간을 넘는다.
      // 폭만 달라 끊은 줄기는 앞 줄기의 끝에서 다시 시작한다. 다음 점에서 시작하면 짚는 간격(3m)만큼 차선이 빈다.
      if (run.length) {
        const a = run.at(-1), wide = row.high - row.low, widths = run.map(({ low, high }) => high - low), most = Math.max(wide, ...widths), least = Math.min(wide, ...widths), apart = Math.hypot(row.p[0] - a.p[0], row.p[1] - a.p[1]) > step * 2;
        if (apart || a.two !== row.two || most - least > Math.max(.9, least * .16)) { const kept = run.length > 2 && !apart && carryOver(a, row); flush(); if (kept) run.push(kept); }
      }
      run.push(row);
    }
    flush();
  }
  return untangled(made);
}
/** 긴 줄기와 20도 넘게 어긋나 엇갈리는 짧은 줄기를 뺀다. 여러 갈래가 얽힌 자리에 남은 토막이다. */
function untangled(made) {
  const crossing = (p, q) => p.path.slice(1).some((b, i) => q.path.slice(1).some((d, k) => {
    const a = p.path[i], c = q.path[k], [ux, uz, vx, vz] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]], turn = ux * vz - uz * vx;
    if (Math.abs(turn) < Math.sin(Math.PI / 9) * Math.hypot(ux, uz) * Math.hypot(vx, vz)) return false;
    const t = ((c[0] - a[0]) * vz - (c[1] - a[1]) * vx) / turn, s = ((c[0] - a[0]) * uz - (c[1] - a[1]) * ux) / turn;
    return t >= 0 && t <= 1 && s >= 0 && s <= 1;
  }));
  const kept = [];
  for (const line of made.toSorted((a, b) => long(b.path) - long(a.path))) if (!kept.some(other => crossing(line, other))) kept.push(line);
  return made.filter(line => kept.includes(line));
}
function simplify(points, most) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points.at(-1)], dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz) || 1;
  let far = 0, at = 0;
  points.forEach((p, i) => { const away = Math.abs((p[0] - a[0]) * dz - (p[1] - a[1]) * dx) / length; if (i && i < points.length - 1 && away > far) [far, at] = [away, i]; });
  return far <= most ? [a, b] : [...simplify(points.slice(0, at + 1), most).slice(0, -1), ...simplify(points.slice(at), most)];
}
/** 차선이 난간에서 0.3m 안까지 닿거나 넘는 길이. */
const spill = (deck, list) => list.reduce((sum, { widthM, path }) => {
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]], length = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(length / 4), d = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    for (let k = 0; k < n; k++) { const [low, high] = across(deck, [a[0] + (b[0] - a[0]) * (k + .5) / n, a[1] + (b[1] - a[1]) * (k + .5) / n], d); if (Math.min(-low, high) < widthM / 2 + .3) sum += length / n; }
  }
  return sum;
}, 0);
/** 줄기가 칠하는 넓이(m²). 0.8m 격자로 세지 않고 줄기의 길이와 폭으로 어림한다. */
const painted = list => list.reduce((sum, { widthM, path }) => sum + widthM * long(path), 0);

/** 여러 조각에 잘려 적힌 상판을 하나로 잇는다. 따로 재면 잘린 끝에서 폭과 중앙선이 달라진다. */
function whole(parts) {
  if (parts.length === 1) return parts[0];
  const ways = new Map();
  for (const { way, found } of parts.flatMap(part => part.ways)) { const own = ways.get(way) ?? ways.set(way, new Map()).get(way); for (const item of found) own.set(item.order, item); }
  const area = ({ ring }) => Math.abs(ring.slice(1).reduce((sum, [x, z], i) => sum + ring[i][0] * z - x * ring[i][1], 0));
  return { ...parts.toSorted((a, b) => area(b) - area(a))[0], parts, ways: [...ways].map(([way, own]) => ({ way, found: [...own.values()].sort((a, b) => a.order - b.order) })).map(row => ({ ...row, long: row.found.reduce((sum, { length }) => sum + length, 0) })) };
}
/** 줄기에서 그 조각의 상판 안에 놓인 부분. 어느 조각에도 들지 않는 자리는 첫 조각이 맡는다. */
function within(part, parts, lines) {
  if (parts.length === 1) return lines;
  return lines.flatMap(({ path, ...line }) => {
    const pieces = [];
    let run;
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)), at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      for (let k = 0; k < n; k++) {
        const p = at((k + .5) / n);
        if (!containsPoint(part, p) && !(part === parts[0] && !parts.some(other => containsPoint(other, p)))) { run = undefined; continue; }
        if (!run) pieces.push(run = [at(k / n)]);
        run.push(at((k + 1) / n));
      }
    }
    return pieces.map(piece => ({ ...line, path: simplify(piece, .02) }));
  });
}

const out = {}, own = id => out[id] ??= {}, report = [], split = Map.groupBy(decks, ({ key }) => key);
// 연결로가 여럿 붙은 상판은 폭이 들쭉날쭉해 잔 토막이 난다. 칠하는 넓이가 4분의 1도 늘지 않으면 기존 줄기를 쓴다.
for (const parts of split.values()) {
  const deck = whole(parts), made = stretches(deck), olds = parts.map(part => { const { ox, oz } = city.get(part.tile); return deckMarks(part.deck.middles).map(({ widthM, path }) => ({ widthM, path: path.map(([x, z]) => [x + ox, z + oz]) })); });
  const news = parts.map(part => within(part, parts, made)), count = (of, lists) => lists.map((list, i) => of(list, parts[i])), sum = list => list.reduce((a, b) => a + b, 0);
  const [before, after] = [olds, news].map(lists => count(painted, lists)), over = [olds, news].map(lists => count((list, part) => spill(part, list), lists)), pieces = [olds, news].map(lists => lists.map(({ length }) => length));
  // 기존 줄기가 난간을 넘으면 넓이가 조금 줄어도 새 줄기를 쓴다.
  const better = pick => { const [a, b, c, d, n, m] = [before, after, ...over, ...pieces].map(pick); return b > a * 1.1 + 10 && !(m > n * 3 && b < a * 1.25) || c > d + 10 && b > a * .75; }, all = better(sum);
  parts.forEach((part, i) => {
    const old = olds[i], fresh = news[i], use = all || better(list => list[i]);
    part.lines = use ? fresh : old;
    part.made = use;
    // 겹쳐 적힌 상판에는 차선을 다시 긋지 않는다.
    if (part.lines.length) for (const twin of part.twins) (own(part.tile).marks ??= {})[twin] = [];
    report.push({ key: part.key, tile: part.tile, name: part.name, wide: part.wide, area: Math.round(Math.abs(part.ring.reduce((sum, p, i, all) => { const q = all[(i + 1) % all.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2), ways: part.ways.map(({ way, long }) => `${way.id}/${way.over ? way.layer : '땅'}/${Math.round(long)}`), before: Math.round(before[i]), after: Math.round(after[i]), spill: over.map(list => Math.round(list[i])), use });
  });
}
// 조각 경계에 걸친 상판은 두 조각에 다 적혀 있다. 이웃 조각도 같은 자리에 긋는 차선은 그 자리가 속한 조각만 그린다.
const lineAt = new Map();
for (const deck of decks) for (const line of deck.lines) for (let i = 1; i < line.path.length; i++) { const [a, b] = [line.path[i - 1], line.path[i]]; put(lineAt, [Math.min(a[0], b[0]) - 3, Math.min(a[1], b[1]) - 3, Math.max(a[0], b[0]) + 3, Math.max(a[1], b[1]) + 3], { tile: deck.tile, y: deck.y, line: [a, b] }); }
const besideLine = (p, { line: [a, b] }) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t); };
let shared = 0;
for (const deck of decks) {
  const { ox, oz } = city.get(deck.tile), home = ([x, z]) => Math.abs(x - ox) <= half && Math.abs(z - oz) <= half, rows = [];
  for (const { widthM, oneway, path } of deck.lines) {
    let run, last;
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]], length = Math.hypot(b[0] - a[0], b[1] - a[1]), cuts = new Set([0, 1]);
      for (const axis of [0, 1]) for (const edge of [-half, half]) { const t = ((axis ? oz : ox) + edge - a[axis]) / (b[axis] - a[axis]); if (t > 0 && t < 1) cuts.add(t); }
      for (let k = 1, n = Math.ceil(length / 8); k < n; k++) cuts.add(k / n);
      const stops = [...cuts].sort((p, q) => p - q), point = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      for (let k = 1; k < stops.length; k++) {
        const p = point((stops[k - 1] + stops[k]) / 2), away = !home(p) && near(lineAt, p).some(item => item.tile !== deck.tile && Math.abs(item.y - deck.y) < 1 && besideLine(p, item) < 2.5);
        if (away) shared += length * (stops[k] - stops[k - 1]);
        if (!run || away !== last) { run = [point(stops[k - 1])]; rows.push({ widthM, oneway, away, path: run }); last = away; }
        run.push(point(stops[k]));
      }
    }
  }
  if (deck.made || rows.some(({ away }) => away)) (own(deck.tile).marks ??= {})[deck.key] = rows.map(({ widthM, oneway, away, path }) => [dm(widthM), +Boolean(oneway) + 2 * away, ...simplify(path, .02).flatMap(([x, z]) => [dm(x - ox), dm(z - oz)])]);
}
console.log('이웃 조각이 그리는 차선', Math.round(shared) + 'm');
// 상판이 싣는 다리 길이 땅에도 그려진 조각을 적는다.
for (const [id, tile] of city) { const found = new Set(); for (const deck of decks) for (const { way } of deck.ways) if (way.over && tile.roads.has(way.id)) found.add(way.id); if (found.size) own(id).over = [...found].sort((a, b) => a - b); }

// 이름이 다리를 가리키는 등은 가장 가까운 상판에 선다. 다른 등은 상판 안에 있고 곁에 땅 위 길이 없을 때만 상판에 선다.
const bridgeName = /^(?:[가-힣]+?(?:대교|철교|교)|잠수교)/, reach = 15, count = { deck: 0, strip: 0, moved: 0, ground: 0, gone: 0 };
/** 고가 칸 위의 자리: 칸의 어디쯤인지 재어 높이를 잇고, 난간에서 0.6m 안쪽으로 당긴다. */
function onStrip({ ends: [a, b] }, [x, z]) {
  const mid = ({ l, r }) => [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2], p = mid(a), q = mid(b), dx = q[0] - p[0], dz = q[1] - p[1], length = Math.hypot(dx, dz) || 1;
  const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / length ** 2)), n = [-dz / length, dx / length], cx = p[0] + dx * t, cz = p[1] + dz * t;
  const wide = Math.hypot(a.r[0] - a.l[0], a.r[1] - a.l[1]) * (1 - t) + Math.hypot(b.r[0] - b.l[0], b.r[1] - b.l[1]) * t, off = (x - cx) * n[0] + (z - cz) * n[1], keep = Math.sign(off || 1) * Math.min(Math.abs(off), wide / 2 - .6);
  return { at: [cx + n[0] * keep, cz + n[1] * keep], y: a.y + (b.y - a.y) * t, to: [-n[0] * Math.sign(keep), -n[1] * Math.sign(keep)], wide, away: Math.max(0, Math.abs(off) - wide / 2) };
}
const roadDecks = decks.filter(deck => deck.ways.length || deck.lines.length), lost = [];
for (const [id, tile] of city) for (const { at, spot, name, role, id: thing, wet, ground } of tile.things) {
  const around = roadDecks.filter(({ box }) => inBox(at, [box[0] - reach, box[1] - reach, box[2] + reach, box[3] + reach])).map(deck => ({ deck, away: containsPoint(deck, at) ? 0 : edgeDistance(deck, ...at) })).filter(({ away }) => away <= reach).sort((a, b) => a.away - b.away || b.deck.y - a.deck.y);
  const named = name && bridgeName.exec(name)?.[0], beside = Math.min(Infinity, ...waysNear(at, 24).filter(({ way }) => !way.over).map(({ way, away }) => away - way.half));
  let found = around[0];
  if (found && named) {
    const same = around.filter(({ deck, away }) => deck.name?.replaceAll(' ', '').startsWith(named) && away < found.away + 3);
    if (same.length) [found] = same;
    if (named === '잠수교') found = around.filter(({ away }) => away < found.away + 6).sort((a, b) => a.deck.y - b.deck.y)[0];
  }
  const stands = found && (named ? found.away <= 3 || wet || beside > 6 && found.away <= 8 : found.away <= (wet ? 3 : 0) && beside > 4);
  // 고가 위의 등: 고가에서 3m 안이고 곁에 땅 위 길이 없다.
  const strip = beside > 4 && !(stands && found.away <= 3) ? near(structures, at).filter(item => item.strip && inBox(at, [item.box[0] - 3, item.box[1] - 3, item.box[2] + 3, item.box[3] + 3]) && (containsPoint(item, at) || edgeDistance(item, ...at) <= 3)).map(item => onStrip(item, at)).filter(({ y, away }) => away <= 3 && y - ground > 2.5).sort((a, b) => a.away - b.away || b.y - a.y)[0] : undefined;
  if (strip) {
    (own(id).raised ??= []).push(...spot, dm(strip.at[0] - tile.ox), dm(strip.at[1] - tile.oz), dm(strip.y), Math.round(strip.to[0] * 100), Math.round(strip.to[1] * 100), dm(strip.wide));
    count.strip++; if (!wet) count.land = (count.land ?? 0) + 1;
  } else if (stands && found.deck.y - ground > .3) {
    ((own(id).stands ??= {})[found.deck.key] ??= []).push(...spot);
    count.deck++; if (found.away) count.moved++;
  } else if (wet && !(found && found.deck.y - ground <= .3) && beside > 3) { (own(id).gone ??= []).push(...spot); count.gone++; lost.push({ id, name, role, thing, spot, beside: +beside.toFixed(1), strip: near(structures, at).some(item => item.strip && inBox(at, item.box) && (containsPoint(item, at) || edgeDistance(item, ...at) < 6)), over: Math.min(Infinity, ...waysNear(at, 24).filter(({ way }) => way.over).map(({ way, away }) => away - way.half)) }); }
  else if (found) count.ground++;
}
const text = JSON.stringify(Object.fromEntries(Object.entries(out).sort(([a], [b]) => a < b ? -1 : 1))) + '\n';
writeFileSync(new URL('deck-roads.json', real), text);
const used = report.filter(({ use }) => use);
console.log(`차가 다니는 상판 ${report.length}개 가운데 길을 찾은 것 ${report.filter(({ ways }) => ways.length).length}개, 차선을 새로 구운 것 ${used.length}개. 차선이 없는 상판 ${report.filter(({ before }) => !before).length}개 → ${report.filter(({ before, after, use }) => !(use ? after : before)).length}개`);
console.log(`시설: 상판에 선 것 ${count.deck}(테두리 밖에서 옮긴 것 ${count.moved}), 상판 곁의 땅에 둔 것 ${count.ground}, 고가에 선 것 ${count.strip}(땅 위 ${count.land ?? 0}), 받칠 것이 없어 뺀 것 ${count.gone}. ${Math.round(text.length / 1000)}kB`);
if (option > 0) writeFileSync(process.argv[option + 1], JSON.stringify({ report, lost }));
