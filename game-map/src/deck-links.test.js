// 정본: [고가도로와 다리](../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import places from './battle/argos-places.json' with { type: 'json' };
import { decodeRoads } from './battle/navigation-data.js';
import { cityGraph, roadOrigin, routeLegs } from './battle/navigation-graph.js';
import { epsg5186 } from './mapped/tile-index.js';
import { deckLine, looseEnds, mergeOnDeck, sideForks, twinForks } from '../tools/deck-line.mjs';
import { linkStrips } from '../tools/geography/deck-links.mjs';
import { deckQuads, footEnds, footLink, linkClashes, trimRing } from '../tools/geography/deck-foot.mjs';
import { footStats, linkStats } from '../tools/geography/viaduct-audit.mjs';
import { areaIndex } from './mapped/area-index.js';
import { withBridges } from './mapped/bridge-grade.js';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { sections, withViaducts } from './mapped/viaducts.js';
import { containsPoint } from './mapped/polygon-coverage.js';
import { tileGrounds } from './world-real/tile-grounds.js';

const base = new URL('../', import.meta.url), tiles = new URL('public/cities/seoul/tiles/', base);
const json = path => JSON.parse(readFileSync(new URL(path, base)));
const index = JSON.parse(readFileSync(new URL('index.json', tiles))), { size, west, north } = index.grid;
const settled = json('src/world-real/bridges.json'), links = json('tools/geography/deck-links.json');
const read = (id, name) => {
  const path = new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, tiles), packed = new URL(path.href + '.gz');
  return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(path));
};
const loaded = new Map();
/** 조각 하나를 상판, 고가, 이음까지 얹어 연다. */
function opened(id) {
  const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, read(id, name)])));
  const made = new URL(`src/world-real/viaducts/${id}.json`, base);
  if (existsSync(made)) withViaducts(data, JSON.parse(readFileSync(made)));
  withBridges(data, { ...settled[id], roads: undefined });
  return data;
}
/** 조각의 상판과 고가를 도시 좌표의 면으로 만든다. */
function surfaces(id) {
  if (loaded.has(id)) return loaded.get(id);
  const data = opened(id), [east, south] = id.split('_').map(Number), x0 = west + (east + .5) * size, y0 = north - (south + .5) * size, out = ([x, z]) => [x0 + x, y0 - z], found = [];
  for (const deck of data.mobility.bridges) found.push({ ring: deck.ring.map(out), holes: deck.holes.map(hole => hole.map(out)), at: () => deck.deckY });
  for (const strip of data.viaducts?.strips ?? []) sections(strip).forEach((b, i, rows) => {
    if (!i) return;
    const a = rows[i - 1], mid = ({ l, r }) => out([(l[0] + r[0]) / 2, (l[1] + r[1]) / 2]), from = mid(a), to = mid(b), dx = to[0] - from[0], dy = to[1] - from[1];
    found.push({ link: String(strip.id).startsWith('link/'), ring: [a.l, b.l, b.r, a.r, a.l].map(out), holes: [], at: (x, y) => a.y + (b.y - a.y) * Math.max(0, Math.min(1, ((x - from[0]) * dx + (y - from[1]) * dy) / (dx * dx + dy * dy || 1))) });
  });
  loaded.set(id, found);
  return found;
}
/** 점 위의 상판 높이들. 상판은 가운데가 든 조각에 적혀 있어 둘레 조각도 함께 본다. */
function levels([x, y], keep = () => true) {
  const column = Math.floor((x - west) / size), row = Math.floor((north - y) / size);
  return [-1, 0, 1].flatMap(i => [-1, 0, 1].map(k => `${column + i}_${row + k}`)).filter(id => index.tiles[id]).flatMap(id => surfaces(id).filter(keep).flatMap(deck => areaIndex([deck])(x, y) ? [deck.at(x, y)] : []));
}

/** 도로망이 두 장소 사이에 내는 길. 도시 격자 좌표다. */
function drive(...ids) {
  const roads = decodeRoads(gunzipSync(readFileSync(new URL('public/cities/seoul/navigation/roads.bin.gz', base)))), net = cityGraph(roads);
  const [start, end] = ids.map(id => {
    const place = places.find(item => item.id === id), [x, y] = epsg5186(place.coords.lng, place.coords.lat);
    return [x - roads.grid[0], roads.grid[1] - y, place.tier === 'CORE' ? 0 : place.radiusM];
  });
  const from = roadOrigin(net, start.slice(0, 2)), [path] = routeLegs(net, from, [end]).paths;
  return { from, path };
}

test('조각별 목록의 이음은 지금 목록에서 만든 것과 같다', () => {
  const made = linkStrips(index.grid);
  assert.ok(links.length > 0);
  assert.deepEqual(Object.fromEntries(Object.entries(settled).flatMap(([id, row]) => row.links ? [[id, row.links]] : [])), made);
});

test('이음은 양 끝이 있던 상판의 높이에 닿고, 그 사이를 턱 없이 잇는다', () => {
  for (const { way, from, to, y, path } of links) {
    if (from) assert.ok(levels(path[0], deck => !deck.link).some(level => Math.abs(level - y[0]) < .4), `${way}: 시작 ${y[0]}`);
    if (to) assert.ok(levels(path.at(-1), deck => !deck.link).some(level => Math.abs(level - y[1]) < .4), `${way}: 끝 ${y[1]}`);
    let level = y[0];
    for (const point of path) {
      // 점이 두 단면이 맞닿은 선 위면 어느 쪽에도 들지 않을 수 있어 5cm 옆도 본다.
      const next = [point, [point[0] + .05, point[1] + .05]].flatMap(at => levels(at)).toSorted((a, b) => Math.abs(a - level) - Math.abs(b - level))[0];
      assert.ok(next !== undefined && Math.abs(next - level) < 1.2, `${way}: ${point} ${level} → ${next}`);
      level = next;
    }
  }
});

test('짧은 이음에는 난간을 세우지 않는다', () => {
  for (const strip of Object.values(linkStrips(index.grid, links.filter(({ levels }) => !levels))).flat()) for (const row of sections(strip)) assert.deepEqual([row.left, row.right], [1, 1], strip.id);
});

test('긴 이음은 경사가 8% 아래이고, 양 끝과 연결로가 붙는 자리 말고는 난간이 있다', () => {
  const long = links.filter(({ levels }) => levels);
  assert.deepEqual(long.map(({ way }) => way).sort((a, b) => a - b), [85983767, 85983771, 270338459, 908687237, 1313783494]);
  const strips = new Map(Object.values(linkStrips(index.grid, long)).flat().map(strip => [strip.id, sections(strip)]));
  for (const { way, y, levels: deck, open = [], path } of long) {
    assert.deepEqual([deck[0], deck.at(-1), deck.length], [...y, path.length]);
    let run = 0;
    path.forEach((p, i) => {
      if (!i) return;
      const long = Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]);
      assert.ok(Math.abs(deck[i] - deck[i - 1]) / long < .08, `${way}: ${run.toFixed(0)}m 경사 ${((deck[i] - deck[i - 1]) / long).toFixed(3)}`);
      run += long;
    });
    for (const side of ['left', 'right']) {
      const railed = strips.get('link/' + way).filter(row => row[side] === 0).length / path.length, cleared = open.filter(([at]) => at === side).reduce((sum, [, a, b]) => sum + b - a, 0);
      assert.ok(railed > 1 - (cleared + 40) / run, `${way}: ${side} 난간 ${(railed * 100).toFixed(0)}%`);
    }
  }
});

test('하나씩 대조해 더한 이음은 땅에서 끝날 때 그 자리 땅의 높이에 닿는다', () => {
  for (const { way, from, to, y, path } of links.filter(({ checked }) => checked)) for (const [deck, level, [x, n]] of [[from, y[0], path[0]], [to, y[1], path.at(-1)]]) {
    if (deck) continue;
    const id = `${Math.floor((x - west) / size)}_${Math.floor((north - n) / size)}`, [column, row] = id.split('_').map(Number);
    const ground = tileGrounds(opened(id)).plain(x - west - (column + .5) * size, north - n - (row + .5) * size);
    assert.ok(Math.abs(ground - level) < .6, `${way}: 땅 ${ground.toFixed(2)}, 이음 ${level}`);
  }
});

test('긴 이음의 교각은 상판 밑에 닿고, 차도와 다른 상판을 뚫지 않는다', () => {
  let count = 0;
  for (const [id, row] of Object.entries(settled)) for (const [x, z, top] of row.linkPiers ?? []) {
    count++;
    const data = opened(id), [column, line] = id.split('_').map(Number), deck = levels([west + (column + .5) * size + x / 100, north - (line + .5) * size - z / 100], one => one.link);
    assert.ok(deck.some(level => level - top / 100 > 1.4 && level - top / 100 < 2.2), `${id} ${x},${z}: 교각 ${top / 100}, 상판 ${deck}`);
    for (const road of data.mobility.roads) if (road.drivable && !road.bridge) for (let i = 1; i < road.path.length; i++) {
      const [a, b] = [road.path[i - 1], road.path[i]], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x / 100 - a[0]) * dx + (z / 100 - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      assert.ok(Math.hypot(a[0] + dx * t - x / 100, a[1] + dz * t - z / 100) > 1.5, `${id} ${x},${z}: 차도 ${road.id}`);
    }
  }
  assert.ok(count >= 19, `교각 ${count}개`);
});

test('양화대교가 선유도를 지나는 자리는 두 방향을 모두 잇고, 홍대에서 신림동 가는 길이 상판 옆 진입로로 나갔다 오지 않는다', () => {
  assert.deepEqual(links.filter(({ from, to }) => [from, to].sort().join() === 'bridges/180,bridges/543').map(({ way }) => way).sort(), [931397913, 931397914]);
  const { from, path } = drive('hongdae_daeheung', 'sillim_dong');
  // 두 다리가 만나는 자리(도시 격자 좌표) 둘레 80m에서 길 밑에는 1m마다 상판이 있다. 진입로의 높이는 14.6m, 두 이음 사이의 빈 틈 밑은 땅이다.
  let walked = 0;
  path.forEach((to, i) => {
    const start = i ? path[i - 1] : from, length = Math.hypot(to[0] - start[0], to[1] - start[1]);
    for (let d = 0; d < length; d++) {
      const [x, z] = [0, 1].map(k => start[k] + (to[k] - start[k]) * d / length);
      if (Math.hypot(x + 18856, z - 1880) > 80) continue;
      walked++;
      assert.ok(levels([west + x, north - z]).some(level => level > 22), `상판이 없는 자리 ${x.toFixed(0)}, ${z.toFixed(0)}`);
    }
  });
  assert.ok(walked > 150 && walked < 180, `80m 둘레를 ${walked}m에 지난다`);
});

test('양화대교 남쪽에서 노들로를 지나 땅에 닿을 때까지 길 밑에 상판이 있고, 턱이 없다', () => {
  // 도시 격자 좌표. 앞의 자리는 서울시 상판 180 위, 뒤의 자리는 이음이 땅에 닿기 10m 앞이다.
  const top = [-18990, 2093], foot = [-19216, 2470], gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (const ends of [['hongdae_daeheung', 'sillim_dong'], ['sillim_dong', 'hongdae_daeheung']]) {
    const { path } = drive(...ends), dense = path.flatMap((to, i) => { if (!i) return [to]; const from = path[i - 1], n = Math.ceil(gap(from, to)); return Array.from({ length: n }, (_, k) => [0, 1].map(a => from[a] + (to[a] - from[a]) * (k + 1) / n)); });
    const near = at => dense.reduce((best, p, i) => gap(p, at) < gap(dense[best], at) ? i : best, 0), [a, b] = [near(top), near(foot)].sort((x, y) => x - y);
    assert.ok(gap(dense[near(top)], top) < 12 && gap(dense[near(foot)], foot) < 12, ends + ': 양화대교 남쪽을 지나지 않는다');
    assert.ok(b - a < 1.08 * gap(top, foot), `${ends}: 곧은 거리 ${gap(top, foot).toFixed(0)}m를 ${b - a}m에 간다`);
    const line = dense.slice(a, b + 1);
    let level;
    for (const [x, z] of line) {
      // 첫 점은 상판 위(23.15m)이거나 이음이 땅에 닿기 직전(땅 13.95m에서 1m 안)이다.
      if (level === undefined) { level = levels([west + x, north - z]).find(y => Math.abs(y - (near(top) < near(foot) ? 23.15 : 14.45)) < .5); assert.ok(level !== undefined, `${ends}: 첫 점에 상판이 없다`); }
      const next = levels([west + x, north - z]).toSorted((p, q) => Math.abs(p - level) - Math.abs(q - level))[0];
      assert.ok(next !== undefined && Math.abs(next - level) < .4, `${ends}: ${x.toFixed(0)}, ${z.toFixed(0)}에서 ${level} → ${next}`);
      level = next;
    }
  }
});

test('이음 상판이 닿는 비스듬한 상판 끝에서는 가운데 길이 모서리로 꺾이지 않는다', () => {
  // 폭 30m, 길이 200m인 상판의 두 끝을 45도로 잘랐다. 가운데 선은 z=15다.
  const deck = { ring: [[0, 0], [200, 0], [230, 30], [30, 30], [0, 0]] };
  const joined = deckLine(deck, ([x]) => x < 100), alone = deckLine(deck);
  assert.ok(Math.abs(joined[0][1] - 15) < 8, `이음이 닿는 끝 ${joined[0]}`);
  assert.ok(Math.abs(alone[0][1] - 15) > 10, `이음이 없는 끝은 전과 같다 ${alone[0]}`);
  assert.deepEqual(joined.at(-1), alone.at(-1));
});

test('상판 끝에 이음 둘이 나란히 붙으면 이음마다 상판 안쪽에서 갈라져 들어간다', () => {
  const deck = { ring: [[0, 0], [100, 0], [100, 30], [0, 30], [0, 0]], holes: [], widthM: 30 }, line = [[0, 15, 9], [50, 15, 9], [100, 15, 9]];
  const twin = [[[96, 7, 9], [130, 7, 9]], [[130, 23, 9], [96, 23, 9]]];
  const forks = twinForks([{ deck, line }], twin);
  assert.deepEqual(forks.map(([, tip]) => tip), [[96, 7, 9], [96, 23, 9]]);
  for (const [root] of forks) assert.ok(line.includes(root) && Math.abs(root[0] - 74) < .01 && root[1] === 15);
  assert.deepEqual(twinForks([{ deck, line: [[0, 15, 9], [100, 15, 9]] }], twin.slice(1)), []);
  assert.deepEqual(twinForks([{ deck, line: [[0, 15, 9], [100, 15, 9]] }], twin.map(row => row.map(([x, z]) => [x, z, 14]))), []);
});

test('홍대와 신림동 사이의 길은 양화대교 북쪽 끝에서 되돌아가지 않는다', () => {
  // 양화로의 두 방향은 상판 도중 (-18428, 1428)과 (-18439, 1418)에서 끝난다. 그 북동쪽 150m에서 남서쪽 420m까지를 곧은 거리와 견준다.
  const north = [-18313, 1317], south = [-18725, 1732], gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (const ends of [['hongdae_daeheung', 'sillim_dong'], ['sillim_dong', 'hongdae_daeheung']]) {
    const { path } = drive(...ends), [a, b] = [north, south].map(at => path.findIndex(point => gap(point, at) < 25)).sort((a, b) => a - b);
    assert.ok(a >= 0, ends + ': 양화대교를 지나지 않는다');
    const walked = path.slice(a, b + 1).reduce((sum, point, i, all) => i ? sum + gap(point, all[i - 1]) : 0, 0);
    assert.ok(walked < 1.1 * gap(path[a], path[b]), `${ends}: 곧은 거리 ${gap(path[a], path[b]).toFixed(0)}m를 ${walked.toFixed(0)}m에 간다`);
  }
});

test('상판 도중에 끝나는 길은 향하던 쪽 22m 앞에서 가운데 선과 만난다', () => {
  const deck = { ring: [[0, 0], [300, 0], [300, 30], [0, 30], [0, 0]], holes: [], widthM: 30 }, line = () => [[0, 15, 9], [100, 15, 9], [200, 15, 9], [300, 15, 9]];
  const ramp = [[90, -40], [130, 8]], height = () => 9, join = (rows, at = height) => { const own = line(); return [sideForks([{ deck, line: own }], looseEnds(rows, at)), own]; };
  const [[[root, tip]], cut] = join([ramp]);
  assert.deepEqual(tip, [130, 8, 9]);
  assert.ok(root[1] === 15 && root[0] > 140 && root[0] < 152 && cut.includes(root), `${root}`);
  // 선의 점이 4m 안에 있으면 그 점을 쓴다.
  assert.deepEqual(join([[[10, 12], [80, 14]]])[0], [[[100, 15, 9], [80, 14, 9]]]);
  // 끝점이 두 번 적힌 길도 방향을 안다.
  assert.deepEqual(join([[...ramp, [130, 8]]])[0], [[root, tip]]);
  // 다른 길과 이어진 끝, 상판 밑의 끝, 상판 밖의 끝, 상판의 끝에서 44m 안의 끝은 그대로 둔다.
  assert.deepEqual(join([ramp, [[130, 8], [200, 8]], [[200, 8], [200, -40]]])[0], []);
  assert.deepEqual(join([ramp], () => 1)[0], []);
  assert.deepEqual(join([[[90, -90], [130, -40]]])[0], []);
  assert.deepEqual(join([[[0, -40], [30, 8]]])[0], []);
  // 두 점 사이에 바닥이 없으면 잇지 않는다.
  assert.deepEqual(sideForks([{ deck, line: line() }], looseEnds([ramp], height), () => false), []);
});

test('월드컵대교 북쪽의 가운데 길은 연결로를 이은 뒤에도 끊기지 않고, 두 갈래 상판의 틈을 건너지 않는다', () => {
  const roads = decodeRoads(gunzipSync(readFileSync(new URL('public/cities/seoul/navigation/roads.bin.gz', base)))), net = cityGraph(roads);
  // 도시 격자 좌표. 다리 한가운데에서 북쪽 끝까지 343m다. 가운데 길이 끊기면 가양대교로 돌아간다.
  const south = [-20203, -113], tip = [-20037, -413], { metres } = routeLegs(net, south, [[...tip, 0]]);
  assert.ok(metres < 1.1 * Math.hypot(tip[0] - south[0], tip[1] - south[1]), `${metres}m`);
  // 연결로의 이음(37381446)은 서쪽 갈래의 (-20165, -248)에 붙는다. 동쪽 갈래의 선은 8.5m 틈 건너 (-20132, -253)을 지난다.
  const { nodes, starts, targets } = net;
  const near = (node, x, z, radius) => Math.hypot(nodes[node * 2] - x, nodes[node * 2 + 1] - z) < radius;
  const crosses = (a, b) => near(a, -20165, -248, 4) && near(b, -20132, -253, 12);
  for (let a = 0; a < net.size; a++) {
    for (let i = starts[a]; i < starts[a + 1]; i++) {
      const b = targets[i];
      assert.ok(!crosses(a, b) && !crosses(b, a), `다리 양쪽을 잇는 링크 ${a} → ${b}`);
    }
  }
});

test('합류하는 이음은 같은 바닥의 두 길목에만 더하고, 있던 이음은 남긴다', () => {
  const net = { nodes: [[0, 0], [0, 0], [20, 0], [90, 0]], edges: [new Map(), new Map([[3, 90]]), new Map(), new Map([[1, 90]])], floors: [[undefined], [9], [9], [9]] };
  mergeOnDeck(net, [[[20, 0, 9], [0, 0, 9]], [[20, 0, 4], [0, 0, 4]]]);
  assert.deepEqual(net.edges.map(near => [...near]), [[], [[3, 90], [2, 20]], [[1, 20]], [[1, 90]]]);
});

test('이웃한 두 조각에 번호를 달리해 적힌 다리는 조각 경계의 양쪽에서 높이가 같고 한 겹이다', () => {
  // 도시 격자 좌표. 양평교는 x -20160, 이화교는 x -3840에서 조각이 갈린다.
  for (const [name, y, ...points] of [['양평교', 13.62, [-20200, 2128], [-20162, 2110], [-20158, 2109], [-20120, 2095]], ['이화교', 18.48, [-3900, -4733], [-3842, -4733], [-3838, -4733], [-3780, -4733]]])
    for (const [x, z] of points) {
      const found = levels([west + x, north - z]).filter(level => Math.abs(level - y) < 6);
      assert.ok(found.length === 1 && Math.abs(found[0] - y) < .05, `${name} ${x},${z}: ${found}`);
    }
});

test('양평교 서쪽의 두 접속교는 상판 끝에서 땅까지 이어 내려가고, 밑의 유턴 길 위에 뜬 상판이 없다', () => {
  const [east, south] = [-21.5 * size, 2.5 * size], { roadAt } = tileGrounds(opened('-22_2')), height = (x, z) => levels([west + x, north - z]).find(level => Math.abs(level - 13.62) < .05) ?? roadAt(x - east, z - south);
  // 도시 격자 좌표. 상판 위에서 출발해 갈림길을 지나 목동서로와 양평로로 간다.
  const fork = [[-20340, 2188.3], [-20377.9, 2204.7]];
  for (const way of [[...fork, [-20434.1, 2225.5]], [...fork, [-20389.6, 2219.1], [-20396.9, 2228.1]]]) {
    const rows = way.slice(1).flatMap((b, i) => { const a = way[i], long = Math.hypot(b[0] - a[0], b[1] - a[1]); return Array.from({ length: Math.ceil(long) }, (_, k) => height(a[0] + (b[0] - a[0]) * k / long, a[1] + (b[1] - a[1]) * k / long)); });
    assert.ok(Math.abs(rows[0] - 13.62) < .05 && rows.at(-1) < 10.3, `${rows[0]} → ${rows.at(-1)}`);
    for (const [i, y] of rows.entries()) assert.ok(!i || Math.abs(y - rows[i - 1]) < .2, `${i}m: ${rows[i - 1]} → ${y}`);
  }
  for (const [x, z] of [[-20418, 2214.5], [-20415, 2221], [-20394, 2225], [-20480, 2245]]) assert.deepEqual(levels([west + x, north - z]), [], `${x},${z}`);
});

test('길을 두른 외곽의 끝을 물리면 끝 변이 그만큼 안으로 들어온다', () => {
  const ring = [[-1, 0], [-1, 20], [-1, 30], [1, 30], [1, 20], [1, 0], [-1, 0]];
  const { ring: cut, path } = trimRing(ring, [0, 30], 12);
  assert.ok(cut.every(([, z]) => z <= 18.01), JSON.stringify(cut));
  assert.deepEqual(path.map(([x, z]) => [x, Math.round(z)]), [[0, 18], [0, 20], [0, 30]]);
  assert.equal(trimRing(ring, [0, 100]), undefined);
});

/** 남북으로 곧은 10m 길의 이음과 그것을 가로지르는 폭 8m 고가. */
const crossing = (level, road) => [
  deckQuads({ p: [[-100, 0, 100, 0, level * 100, 0], [-100, 1000, 100, 1000, level * 100, 0]] }, p => p),
  deckQuads({ p: [[-1000, 100, -1000, 900, road * 100, 0], [1000, 100, 1000, 900, road * 100, 0]] }, p => p),
];

test('이음 위의 고가는 4.3m, 밑의 고가는 5.32m를 띄워야 한다', () => {
  for (const [road, clashes] of [[24.4, false], [24.2, true], [20, true], [14.8, true], [14.6, false]]) assert.equal(linkClashes(...crossing(20, road)), clashes, String(road));
});

test('고가에 닿는 이음은 놓지 않고, 연결 상판을 뺀 양쪽 끝은 곁에 고가가 있어도 막는다', () => {
  const walk = (id, y, from, to) => ({ id, y, width: 2, ends: [[0, from], [0, to]], copies: [{ tile: 'a', ring: [[-1, from], [1, from], [1, to], [-1, to], [-1, from]], ends: [[0, from], [0, to]], out: p => p }] });
  const decks = () => [walk('south', 20, 0, 40), walk('ground', 5, 40, 50), walk('north', 21, 50, 90)];
  const options = { ground: () => 4, covered: (p, y, id) => y > 10 && p[1] > 20 && p[1] < 70, };
  const joinedUp = footEnds(decks(), options), shut = footEnds(decks(), { ...options, blocked: () => true });
  assert.equal(joinedUp.links.length, 1);
  assert.deepEqual([shut.drop.map(d => d.id), shut.links, shut.trims], [['ground'], [], []]);
  for (const id of ['south', 'north']) assert.ok(shut.caps.some(cap => cap.id === id && cap.edge.every(([, z]) => z === (id === 'south' ? 40 : 50))), id);
});

test('성수의 땅 위 연결 상판은 램프에 닿는 이음 대신 난간 둘로 끝난다', () => {
  const row = settled['-8_2'];
  assert.ok(row.drop.includes('osm/way/1029229030'));
  assert.equal(row.links, undefined);
  assert.deepEqual(Object.keys(row.caps).sort(), ['osm/way/1029229029', 'osm/way/667187544']);
  assert.deepEqual(json('tools/geography/foot-links.json'), []);
  // 막음 난간의 윗면(상판 + 1.14m)은 램프 바닥판 가장자리(윗면 - 0.62m) 밑에 있다.
  const data = tileScene(index, '-8_2', Object.fromEntries(tileLayers.map(name => [name, read('-8_2', name)])));
  withViaducts(data, json('src/world-real/viaducts/-8_2.json'));
  withBridges(data, { ...row, roads: undefined });
  const roads = data.viaducts.strips.flatMap(strip => deckQuads(strip, p => p));
  for (const deck of data.mobility.bridges.filter(item => item.caps)) for (const [[ax, az], [bx, bz]] of deck.caps) for (const u of [0, .25, .5, .75, 1]) {
    const x = ax + (bx - ax) * u, z = az + (bz - az) * u;
    for (const { line: [[fx, fz], [tx, tz]], y } of roads.filter(quad => containsPoint(quad, [x, z]))) {
      const at = ((x - fx) * (tx - fx) + (z - fz) * (tz - fz)) / ((tx - fx) ** 2 + (tz - fz) ** 2), surface = y[0] + (y[1] - y[0]) * Math.max(0, Math.min(1, at));
      assert.ok(surface - .62 > deck.deckY + 1.14, `${deck.sourceId} ${surface}`);
    }
  }
});

test('보행 이음은 고가에 닿지 않고, 뜬 보행 끝은 모두 막혀 있다', () => {
  assert.deepEqual(linkStats().clashing, []);
  // 놓지 않은 성수 이음(결정 전의 경로와 높이)은 램프에 닿는 것으로 센다.
  const rejected = footLink({ id: 'x/1029229030', width: 2.2, y: [20.02, 22.42], path: [[203151.63, 548887.87], [203155.83, 548896.94], [203146.59, 548902.15], [203147.91, 548912.07]].map(([x, n]) => [x - west, north - n]) }, index.grid);
  const data = tileScene(index, '-8_2', Object.fromEntries(tileLayers.map(name => [name, read('-8_2', name)])));
  withViaducts(data, json('src/world-real/viaducts/-8_2.json'));
  withBridges(data, { ...settled['-8_2'], roads: undefined });
  const [[id, [strip]]] = Object.entries(linkStrips(index.grid, [rejected]));
  assert.equal(id, '-8_2');
  assert.ok(linkClashes(deckQuads(strip, p => p), data.viaducts.strips.flatMap(road => deckQuads(road, p => p))));
  const { loose, broken, capped } = footStats();
  assert.deepEqual([loose, broken], [[], []]);
  assert.ok(capped >= 80, String(capped));
});
