// 정본: [고가도로와 다리](../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { index, sceneOf } from '../tools/battle-starts.mjs';
import { edgeDistance } from './mapped/bridge-grade.js';
import { withBridges } from './mapped/bridge-grade.js';
import { deckLanes } from './mapped/deck-roads.js';
import { containsPoint } from './mapped/polygon-coverage.js';
import { tileOf } from './mapped/tile-index.js';
import { sections } from './mapped/viaducts.js';
import { drawRules, hold } from './shared/draw-rules.js';
import { pixelWorld } from './pixel-real/world.js';
import { supportSteps } from './world-real/bridge-supports.js';
import { drawStructure } from './pixel-real/furniture.js';
import { ink } from './pixel-real/inks.js';
import { allPieces, deckHeight, farSectors, hanStructureSteps, hanStructures, inMainSpan, laneMargin, medianMargin, structurePieces, structurePiers, tilePieces } from './world-real/han-structures.js';
import { spanSender } from './world-real/part-spans.js';
import { viaductSteps } from './world-real/viaducts.js';

const read = name => JSON.parse(readFileSync(new URL(name, import.meta.url)));
const settled = read('./world-real/bridges.json'), roads = read('./world-real/deck-roads.json');
const size = index.grid.size, cache = new Map();
const open = id => {
  if (!cache.has(id)) cache.set(id, index.tiles[id] ? withBridges(sceneOf(id), { ...settled[id], roads: roads[id] }) : undefined);
  return cache.get(id);
};
const records = Object.entries(hanStructures);
const baseId = item => String(item.sourceId ?? item.id).split(':')[0];
const move = (col, row) => ([x, z]) => [x + col * size, z + row * size];

/** 도시 좌표의 점 둘레 조각에서 상판과 고가 단면을 모은다. */
const nearby = new Map();
function decksAround(x, z) {
  const col = Math.round(x / size), row = Math.round(z / size), key = col + '_' + row;
  if (!nearby.has(key)) {
    const found = [];
    for (let c = col - 1; c <= col + 1; c++) for (let r = row - 1; r <= row + 1; r++) {
      const data = open(c + '_' + r);
      if (!data) continue;
      const shift = move(c, r);
      for (const bridge of data.mobility.bridges) if (bridge.ring?.length > 3 && !bridge.stones) found.push({ id: baseId(bridge), y: bridge.deckY, ring: bridge.ring.map(shift), holes: (bridge.holes ?? []).map(hole => hole.map(shift)), narrow: bridge.widthM < 6, lanes: deckLanes(bridge).map(({ path }) => path.map(shift)) });
      for (const strip of data.viaducts?.strips ?? []) {
        const rows = sections(strip);
        for (let i = 1; i < rows.length; i++) {
          const [a, b] = [rows[i - 1], rows[i]];
          const parts = Math.max(1, Math.ceil(Math.hypot(b.l[0] - a.l[0], b.l[1] - a.l[1]) / 4)), at = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
          for (let j = 0; j < parts; j++) {
            const [t, u] = [j / parts, (j + 1) / parts];
            const edge = (side, margin) => ({ line: [at(a[side], b[side], t), at(a[side], b[side], u)].map(shift), margin });
            found.push({ edges: [edge('l', medianMargin('strip/' + strip.id)), edge('r', laneMargin)], id: 'strip/' + strip.id, y: a.y + (b.y - a.y) * (t + u) / 2, ring: [at(a.l, b.l, t), at(a.l, b.l, u), at(a.r, b.r, u), at(a.r, b.r, t), at(a.l, b.l, t)].map(shift), holes: [], lanes: [] });
          }
        }
      }
    }
    for (const deck of found) { const xs = deck.ring.map(([px]) => px), zs = deck.ring.map(([, pz]) => pz); deck.box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]; }
    nearby.set(key, found);
  }
  return nearby.get(key);
}
const decksAt = (x, z, reach = 0) => decksAround(x, z).filter(({ box: [w, n, e, s] }) => x >= w - reach && x <= e + reach && z >= n - reach && z <= s + reach);
const along = ([a, b], step = 1) => { const count = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / step)); return Array.from({ length: count + 1 }, (_, i) => [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * i / count)); };
const lineGap = ([x, z], path) => path.slice(1).reduce((least, [bx, bz], i) => {
  const [ax, az] = path[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.min(least, Math.hypot(x - ax - t * dx, z - az - t * dz));
}, Infinity);
/** 고가 조각에서 점이 차로 밖으로 나간 거리. 차로는 양쪽 끝에서 여백만큼 안쪽이고, 음수면 차로 안이다. */
const offLane = ([x, z], { edges: [left, right] }) => Math.max(...[[left, right], [right, left]].map(([{ line: [a, b], margin }, other]) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], long = Math.hypot(dx, dz) || 1, side = ([px, pz]) => (dx * (pz - a[1]) - dz * (px - a[0])) / long;
  return margin - side([x, z]) * Math.sign(side(other.line[0]));
}));
/** 기록의 길이 방향 구간. */
const reach = record => record.parts.flatMap(part => part.spans ?? part.pylons ?? part.range ?? []);
const spot = ({ from: [x, z], way: [ux, uz] }, s, q = 0) => [x + ux * s - uz * q, z + uz * s + ux * q];

test('적은 상판 높이가 실제 상판과 같다', () => {
  for (const [key, record] of records) {
    if (record.parts[0].kind === 'girder') {
      for (const id of record.decks) {
        const y = record.parts.find((_, i) => record.decks[i] === id).y, [x, , z] = structurePieces({ ...record, parts: [record.parts[record.decks.indexOf(id)]] })[0][0];
        assert.ok(decksAt(x, z, 2).some(deck => deck.id === id && Math.abs(deck.y - y) <= .05), `${key} ${id}`);
      }
      continue;
    }
    const stations = reach(record), [from, to] = [Math.min(...stations), Math.max(...stations)];
    let seen = 0;
    for (let s = from + 2; s < to; s += 10) {
      // 상행과 하행 사이의 틈(동호)과 두 선로 사이(철교)는 옆에서 찾는다.
      const found = [0, -4, 4, -9, 9, -15, 15].flatMap(q => { const point = spot(record, s, q + (record.offsets ? 0 : 0)); return decksAt(...point).filter(deck => record.decks.includes(deck.id) && containsPoint(deck, point)); });
      if (!found.length) continue;
      seen++;
      const least = Math.min(...found.map(deck => Math.abs(deck.y - deckHeight(record, s))));
      assert.ok(least <= (Array.isArray(record.y) ? .25 : .05), `${key} s ${s} ${deckHeight(record, s)} ${found[0].y}`);
    }
    assert.ok(seen > 5, `${key} ${seen}`);
  }
});

test('상판 위 10m 아래의 구조물은 차로에서 1.5m 넘게 떨어진다', () => {
  for (const [key, record] of records) {
    // 철교의 상판은 선로다. 거더와 아래층은 상판 밑이다.
    if (key.startsWith('rail_') || record.parts[0].kind === 'girder') continue;
    for (const [a, b, width] of structurePieces(record)) for (const [x, y, z] of along([a, b])) {
      // 제 상판 밑의 부재는 상판이 가린다.
      if (y < deckHeight(record, (x - record.from[0]) * record.way[0] + (z - record.from[1]) * record.way[1]) - .5) continue;
      for (const deck of decksAt(x, z, 4)) {
        const up = y - deck.y;
        // 폭 6m 아래의 보행·자전거 상판은 차가 다니지 않는다. 머리 위 4.5m면 된다.
        if (up <= .3 || up >= (deck.narrow ? 4.5 : 10)) continue;
        const inside = containsPoint(deck, [x, z]);
        // 고가의 조각에서 옆으로 멀리 벗어난 점은 그 조각의 차로를 재지 않는다.
        if (deck.edges && !inside && edgeDistance(deck, x, z) > 2) continue;
        if (deck.lanes.length) {
          assert.ok(deck.lanes.every(path => lineGap([x, z], path) - width / 2 >= 1.5), `${key} lane ${Math.round(x)},${Math.round(z)} up ${up.toFixed(1)}`);
        } else if (record.decks.includes(deck.id) && deck.id.startsWith('strip/')) {
          // 차로 기록이 없는 고가는 옆 끝의 차로 여백에서 잰다.
          assert.ok(offLane([x, z], deck) - width / 2 >= 1.5, `${key} lane ${Math.round(x)},${Math.round(z)} up ${up.toFixed(1)} ${(offLane([x, z], deck) - width / 2).toFixed(2)}`);
        } else assert.ok(!inside, `${key} inside ${deck.id} up ${up.toFixed(1)}`);
      }
    }
  }
});

test('남의 상판과 고가를 뚫지 않는다', () => {
  for (const [key, record] of records) for (const [a, b, , height] of structurePieces(record)) for (const [x, y, z] of along([a, b], 3)) {
    for (const deck of decksAt(x, z)) {
      if (record.decks.includes(deck.id) || !containsPoint(deck, [x, z])) continue;
      // 제 상판 밑을 지나는 상판은, 제 상판 위에 선 부재와 닿지 않는다.
      const own = record.way ? deckHeight(record, (x - record.from[0]) * record.way[0] + (z - record.from[1]) * record.way[1]) : -Infinity;
      if (deck.y < own - 3 && y >= own - .5) continue;
      // 보행 상판 위에는 부재 밑면까지 2.5m, 차도 상판 위에는 전차 높이 8.9m를 비운다.
      const head = deck.narrow ? 2.5 + height / 2 : record.parts[0].kind === 'girder' ? 4.5 + height / 2 : 8.9;
      assert.ok(y < deck.y - .7 || y > deck.y + head, `${key} ${deck.id} ${Math.round(x)},${Math.round(z)} y ${y.toFixed(1)} deck ${deck.y}`);
    }
  }
});

test('모든 막대는 있는 조각 하나에만 들고 64m 아래다', () => {
  const pieces = allPieces(), tiles = new Set(pieces.map(([a, b]) => Math.round((a[0] + b[0]) / 2 / size) + '_' + Math.round((a[2] + b[2]) / 2 / size)));
  let count = 0;
  for (const id of tiles) { assert.ok(index.tiles[id], id); count += tilePieces(tileOf(id)).length; }
  assert.equal(count, pieces.length);
  for (const [a, b, width, height] of pieces) {
    assert.ok([...a, ...b, width, height].every(Number.isFinite));
    assert.ok(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) <= 64);
  }
});

test('경간 수', () => {
  const spans = key => hanStructures[key].parts[0].spans.length - 1;
  assert.deepEqual(['han255', 'han256', 'rail_ab', 'rail_c', 'seongsu', 'seongsan', 'dongho'].map(spans), [5, 5, 10, 10, 3, 7, 6]);
  assert.equal(hanStructures.rail_ab.parts[0].planes.length, 2);
});

/** 조각 하나에 교각을 세우고 `[길이, 옆]` 을 모은다. */
function pierStations(key) {
  const record = hanStructures[key], [from, to] = record.piers.range, made = [];
  const ids = new Set();
  for (let s = from - 120; s <= to + 120; s += 60) { const [x, z] = spot(record, s); ids.add(Math.round(x / size) + '_' + Math.round(z / size)); }
  for (const id of ids) {
    const data = open(id);
    if (!data) continue;
    const [col, row] = tileOf(id), group = new THREE.Group();
    const bridges = data.mobility.bridges.filter(item => record.decks.includes(baseId(item)));
    for (const _ of supportSteps(group, { ...data, mobility: { ...data.mobility, bridges }, viaducts: data.viaducts }, () => 2, [], mats));
    const found = [...group.userData.piers ?? []];
    if (record.decks.some(id => id.startsWith('strip/'))) {
      const viaduct = new THREE.Group();
      for (const _ of viaductSteps(viaduct, data, () => 2, mats));
      found.push(...viaduct.userData.piers ?? []);
    }
    for (const { at } of found) for (const [x, z] of at) {
      const dx = x + col * size - record.from[0], dz = z + row * size - record.from[1], [ux, uz] = record.way;
      made.push([dx * ux + dz * uz, dz * ux - dx * uz]);
    }
  }
  return made.filter(([, q]) => Math.abs(q) < (record.piers.side ?? 30));
}
const mats = Object.fromEntries(['deck', 'bridge', 'span', 'spanMetal', 'footway', 'darkMetal', 'laneWhite', 'laneYellow'].map(name => [name, new THREE.MeshBasicMaterial()]));
mats.spanPaint = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });

test('주경간 안에는 교각이 없고 양 끝에는 있다', () => {
  for (const [key, record] of records.filter(([, { piers }]) => piers)) {
    const stations = pierStations(key).map(([s]) => s);
    if (record.piers.clear) {
      const [from, to] = record.piers.clear;
      assert.ok(!stations.some(s => s > from && s < to), `${key} 주경간 ${stations.filter(s => s > from && s < to).map(Math.round)}`);
      for (const end of [from, to]) assert.ok(stations.some(s => Math.abs(s - end) < 40), `${key} 끝 ${end}`);
      continue;
    }
    const at = record.piers.at, [from, to] = record.piers.range;
    for (const end of at) assert.ok(stations.some(s => Math.abs(s - end) < 2), `${key} 기둥 ${end}: ${[...new Set(stations.map(Math.round))]}`);
    const loose = stations.filter(s => s > from + 3 && s < to - 3 && !at.some(end => Math.abs(s - end) < 2));
    assert.equal(loose.length, 0, `${key} ${[...new Set(loose.map(Math.round))]}`);
  }
});

test('교각 자리는 조각 안 좌표로 바뀌고, 고가 교각은 주경간만 뺀다', () => {
  const record = structurePiers('bridges/471', [-18, 2]);
  assert.deepEqual(record.from, [-17610 + 18 * size, 2442 - 2 * size]);
  assert.equal(structurePiers('bridges/471', undefined), undefined);
  assert.equal(structurePiers('bridges/516', [-24, -2]), undefined);
  const [x, z] = spot(hanStructures.guri, 0), tile = [Math.round(x / size), Math.round(z / size)];
  assert.ok(inMainSpan([(x - tile[0] * size) * 100, (z - tile[1] * size) * 100], tile));
  assert.ok(!inMainSpan([0, 0], [0, 0]));
});

test('조각마다 메시 하나이고 삼각형이 상한 안이며 화면 밖 거르기가 켜져 있다', () => {
  const ids = new Set(allPieces().map(([a, b]) => Math.round((a[0] + b[0]) / 2 / size) + '_' + Math.round((a[2] + b[2]) / 2 / size)));
  let total = 0;
  for (const id of ids) {
    const tile = tileOf(id), group = new THREE.Group();
    for (const _ of hanStructureSteps(group, tile, mats));
    assert.equal(group.children.length, 1, id);
    const [mesh] = group.children, { position, color, normal } = mesh.geometry.attributes, triangles = position.count / 3;
    assert.equal(mesh.name, 'Bridge superstructures');
    assert.equal(mesh.frustumCulled, true);
    assert.equal(mesh.castShadow, true);
    assert.equal(color.count, position.count);
    assert.equal(triangles, tilePieces(tile).length * 8);
    assert.ok(triangles <= 9000, `${id} ${triangles}`);
    total += triangles;
    mesh.geometry.computeBoundingSphere();
    const { center, radius } = mesh.geometry.boundingSphere, point = new THREE.Vector3(), edge = new THREE.Vector3(), other = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i);
      assert.ok(Number.isFinite(point.x + point.y + point.z));
      assert.ok(point.distanceTo(center) <= radius + 1e-3);
      // 조각 안 좌표다. 막대는 조각 밖으로 반 마디 넘게 나가지 않는다.
      assert.ok(Math.abs(point.x) <= size / 2 + 40 && Math.abs(point.z) <= size / 2 + 40, id);
    }
    for (let i = 0; i < position.count; i += 3) {
      point.fromBufferAttribute(position, i); edge.fromBufferAttribute(position, i + 1).sub(point); other.fromBufferAttribute(position, i + 2).sub(point);
      assert.ok(edge.cross(other).length() > 1e-3, `${id} 납작한 삼각형 ${i / 3}`);
      assert.ok(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) > .9);
    }
  }
  assert.ok(total <= 40000, String(total));
});

test('먼 한강과 2D 지도가 같은 막대 목록을 쓴다', async t => {
  const { loadFarHan } = await import('./world-real/far-han.js'), { west, north } = index.grid;
  t.mock.method(globalThis, 'fetch', async url => new Response(readFileSync(new URL(`../public/cities/seoul/${url}`, import.meta.url))));
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
  t.after(() => { delete globalThis.createImageBitmap; });
  const far = await loadFarHan('', [west + size / 2, north - size / 2], index.grid, mats, '');
  const steel = [];
  far.group.traverse(mesh => { if (mesh.isMesh && mesh.geometry.attributes.color) steel.push(mesh); });
  assert.equal(steel.length, farSectors().length);
  assert.ok(steel.length >= 8);
  let triangles = 0;
  for (const mesh of steel) {
    assert.equal(mesh.material.name, 'Impostor bridge');
    assert.equal(mesh.frustumCulled, true);
    mesh.geometry.computeBoundingSphere();
    // 다리 몇 개를 덮는 크기다. 한강 전체(16km)를 덮는 메시는 컬링되지 않는다.
    assert.ok(mesh.geometry.boundingSphere.radius < 3000, String(mesh.geometry.boundingSphere.radius));
    triangles += mesh.geometry.attributes.position.count / 3;
  }
  assert.ok(triangles <= 7000, `먼 삼각형 ${triangles}`);

  const tile = [-18, 2], data = open(tile.join('_'));
  assert.deepEqual(data.manifest.tile, tile);
  const world = pixelWorld(data), drawn = world.structures([-1e5, -1e5, 1e5, 1e5]);
  assert.equal(drawn.length, tilePieces(tile).length);
  assert.ok(drawn.length > 0);
});

test('ready 가 아닌 기록은 아무것도 그리지 않는다', () => {
  assert.deepEqual(structurePieces({ ...hanStructures.seogang, ready: false }), []);
  assert.ok(structurePieces(hanStructures.seogang).length > 50);
});

test('먼 윤곽은 다리마다 주탑, 리브, 현, 케이블을 남긴다', () => {
  for (const [key, record] of records) {
    const near = structurePieces(record), far = structurePieces(record, true);
    assert.ok(far.length > 0 && far.length <= near.length, key);
    // 가장 높은 곳과 길이 방향의 끝이 가까운 것과 같다.
    const top = pieces => Math.max(...pieces.flatMap(([a, b]) => [a[1], b[1]]));
    // 아래층과 거더는 상판에 가려 높이가 윤곽이 아니다.
    if (!['lower', 'girder'].includes(record.parts[0].kind)) assert.ok(Math.abs(top(far) - top(near)) < 1, `${key} ${top(far)} ${top(near)}`);
    for (const axis of [0, 2]) for (const pick of [Math.min, Math.max]) {
      const end = pieces => pick(...pieces.flatMap(([a, b]) => [a[axis], b[axis]]));
      assert.ok(Math.abs(end(far) - end(near)) < 45, `${key} ${axis} ${end(far) - end(near)}`);
    }
  }
});

/** 2D 막대 하나가 칠한 화소. 1m 가 2화소(0.5m/px)다. */
function painted(piece) {
  const dots = new Map(), metres = .5, lift = Math.SQRT1_2 / metres;
  drawStructure({ metres, lift, project: (x, z, y) => [x / metres, z / metres - y * lift], put: (x, y, at, color) => dots.set(x + ',' + y, color) }, piece);
  const cells = [...dots.keys()].map(key => key.split(',').map(Number));
  return { colors: new Set(dots.values()), wide: new Set(cells.map(([x]) => x)).size, tall: new Set(cells.map(([, y]) => y)).size, count: dots.size };
}

test('2D 막대는 남북, 동서, 세로 모두 실제 폭이고 기록의 색이다', () => {
  const bar = (path, levels, width, height) => painted({ path, levels, width, height, color: '#b5483c' });
  assert.equal(bar([[0, 0], [0, 20]], [10, 10], 3, 3).wide, 6);
  assert.equal(bar([[0, 0], [20, 0]], [10, 10], 3, 0).tall, 6);
  assert.equal(bar([[0, 0], [0, 0]], [2, 40], 3, 3).wide, 6);
  // 비스듬한 막대는 직각으로 6화소라 넓이가 길이 × 6에 가깝다.
  const slant = bar([[0, 0], [20, 20]], [10, 10], 3, 0);
  assert.ok(Math.abs(slant.count / (40 * Math.SQRT2) - 6) < 1.2, String(slant.count));
  assert.deepEqual([...slant.colors], [ink('#b5483c')]);
  assert.equal(new Set(['seogang', 'dongho', 'seongsan'].map(key => ink(hanStructures[key].color))).size, 3);
});

test('2D 지도의 막대는 기록의 색을 가진다', () => {
  const tile = tilePieces([-18, 2]).map(piece => piece[4]), drawn = pixelWorld(open('-18_2')).structures([-1e5, -1e5, 1e5, 1e5]).map(({ color }) => color);
  assert.deepEqual(new Set(drawn), new Set(tile));
});

test('고덕토평의 중앙 쪽 차선만 안으로 긋는다', () => {
  assert.ok(medianMargin('strip/1056163918') > laneMargin);
  assert.equal(medianMargin('strip/261477845'), laneMargin);
});

test('먼 한강 다리는 240m 칸으로 나눠 다리의 끝까지만 보낸다', async t => {
  const { loadFarHan } = await import('./world-real/far-han.js'), { west, north } = index.grid;
  t.mock.method(globalThis, 'fetch', async url => new Response(readFileSync(new URL(`../public/cities/seoul/${url}`, import.meta.url))));
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
  t.after(() => { delete globalThis.createImageBitmap; });
  const centre = [west + size / 2, north - size / 2], far = await loadFarHan('', centre, index.grid, mats, '');
  const meshes = [];
  far.group.traverse(mesh => { if (mesh.isMesh && mesh.material.name === 'Impostor bridge') meshes.push(mesh); });
  assert.ok(meshes.length > farSectors().length);
  for (const { geometry } of meshes) {
    assert.ok(geometry.userData.spans);
    const corners = [...geometry.index.array].sort((a, b) => a - b);
    assert.equal(corners.length, geometry.attributes.position.count);
    assert.ok(corners.every((corner, at) => corner === at));
  }

  // 화면과 같은 전송기로 그려 보낸 색인 범위를 모은다.
  let sent = [], drawing;
  const gl = { getExtension: () => ({ multiDrawElementsWEBGL: (mode, counts, from, type, starts, at, drawn) => {
    for (let i = 0; i < drawn; i++) sent.push([drawing, starts[i], counts[i]]);
  } }), drawElements() {}, drawArrays() {} };
  const renderer = { getContext: () => gl, info: { update() {} }, getRenderTarget: () => ({ height: 1000 }), properties: { get: ({ version }) => ({ __version: version }) },
    renderBufferDirect: (camera, scene, geometry) => { drawing = geometry; gl.drawElements(4, geometry.index.count, 5123, 0); } };
  const sender = spanSender(renderer);
  sender.attach(far.group, true);
  far.group.updateMatrixWorld(true);
  t.after(() => { sender.close(); far.dispose(); });
  const draw = (camera, inner, outer, target, height = 0) => {
    far.update(target, inner, outer, true, 0, height);
    camera.updateMatrixWorld();
    sender.stand(camera, {});
    sent = [];
    for (const mesh of meshes) {
      mesh.onBeforeRender(renderer, null, camera);
      renderer.renderBufferDirect(camera, null, mesh.geometry, mesh.material, mesh, null);
      mesh.onAfterRender();
    }
    return sent;
  };
  const eyeAt = (x, y, z, tx, ty, tz) => { const camera = new THREE.PerspectiveCamera(44, 2, .5, 40000); camera.position.set(x, y, z); camera.lookAt(tx, ty, tz); return camera; };
  const ground = (x, z, yaw) => eyeAt(x, 10, z, x + Math.sin(yaw) * 100, 10, z + Math.cos(yaw) * 100);
  // 보낸 색인 범위에 든 칸마다 눈에서 칸 상자까지의 거리를 잰다.
  const distances = (eye, cells) => cells.flatMap(([geometry, offset, count]) => {
    const { spans } = geometry.userData, from = offset / geometry.index.array.BYTES_PER_ELEMENT, point = new THREE.Box3();
    const found = [];
    for (let i = 0; i < spans.count; i++) {
      if (spans.start[i] < from || spans.start[i] >= from + count) continue;
      point.min.fromArray(spans.boxes, i * 6); point.max.fromArray(spans.boxes, i * 6 + 3);
      found.push(point.distanceToPoint(eye.position));
    }
    return found;
  });

  // 검사에서 어긋난 자리(조각 -7_-3). 가장 가까운 다리도 끝보다 멀어 아무것도 보내지 않는다.
  for (const yaw of [Math.PI / 2, -Math.PI / 2, 0, Math.PI]) {
    const camera = ground(-7 * size, -3 * size, yaw);
    assert.equal(draw(camera, 300, 800, camera.position).length, 0, `yaw ${yaw}`);
  }

  // 성산대교 곁. 먼 막대의 좌표는 장면 좌표다.
  const pieces = structurePieces(hanStructures.seongsan, true), [x, , z] = pieces[pieces.length >> 1][0];
  for (const [outer, battle] of [[800, false], [560, true]]) {
    const camera = ground(x, z, Math.PI / 2), end = drawRules({ battle }).bridge.end.m * (1 + hold);
    const found = distances(camera, draw(camera, 300, outer, camera.position));
    assert.ok(found.length > 0);
    for (const metres of found) assert.ok(metres <= end + 1e-3, `${metres} > ${end}`);
  }

  // 위에서 볼 때는 다리의 끝보다 먼 다리도 남는다.
  const aerial = eyeAt(x, 1400, z + 1400, x, 0, z);
  aerial.userData.mapAerial = true;
  const high = distances(aerial, draw(aerial, 500, 20000, new THREE.Vector3(x, 0, z), 1400));
  assert.ok(high.some(metres => metres > drawRules().bridge.end.m * (1 + hold)));
});
