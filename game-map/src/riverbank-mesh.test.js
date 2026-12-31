// 정본: [고가도로와 다리](../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { withBridges } from './mapped/bridge-grade.js';
import { lanePavingOf, withLanePaving } from './mapped/lane-paving.js';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { withRoadPaving } from './mapped/road-paving.js';
import { withTunnels } from './mapped/tunnel-mouths.js';
import { withRailDecks, withViaducts } from './mapped/viaducts.js';
import { terrainMesh } from './world-real/terrain-mesh.js';
import { tileGrounds } from './world-real/tile-grounds.js';

const tiles = new URL('../public/cities/seoul/tiles/', import.meta.url);
const real = new URL('./world-real/', import.meta.url);
const json = file => JSON.parse(readFileSync(file));
const index = json(new URL('index.json', tiles));
const record = name => json(new URL(`${name}.json`, real));
const bridges = record('bridges'), roads = record('deck-roads'), paving = record('road-paving');
const tunnels = record('tunnel-records'), tunnelPaving = record('tunnel-paving');

// 8c0328877 approach-banks.log의 단면과 6fad9cf2b bank-cross-sections.log의 증가분.
// 각 단면의 세 점은 종전 메쉬의 한 삼각형 안에 있다.
const banks = [
  { id: '-1_8', points: [[-911.6501, 7800.5707, 20.5872], [-911.7584, 7800.2909, 20.5872], [-911.8667, 7800.0111, 18.0473]], least: .634, previousAdded: 5277 },
  { id: '-6_-15', points: [[-5552.9231, -14004.5793, 33.0859], [-5552.7282, -14004.8074, 36.1718], [-5552.5333, -14005.0355, 36.1718]], least: .771, previousAdded: 13490 },
  { id: '-24_-1', points: [[-22878.4754, -813.5132, 18.227], [-22878.2449, -813.7052, 18.227], [-22878.0143, -813.8972, 16.6026]], least: .405, previousAdded: 13750 },
];

function open(id) {
  const layer = name => {
    const file = new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, tiles);
    return existsSync(file) ? json(file) : JSON.parse(gunzipSync(readFileSync(new URL(file.href + '.gz'))));
  };
  const stored = name => {
    const file = new URL(`${name}/${id}.json`, real);
    return existsSync(file) ? json(file) : undefined;
  };
  const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, layer(name)])));
  withViaducts(data, withRailDecks(stored('viaducts'), stored('rail-decks')));
  withTunnels(data, tunnelPaving[id], tunnels[id]);
  withBridges(data, { ...bridges[id], roads: roads[id] });
  withRoadPaving(data, paving[id]);
  withLanePaving(data, lanePavingOf(id));
  return { ...tileGrounds(data), grid: data.elevation, ...data.manifest };
}

function meshOf({ grid, bounds: [west, north, east, south] }, approach) {
  const mark = performance.now();
  const { geometry } = terrainMesh(grid, undefined, approach, undefined, (x, z) => x >= west && x < east && z >= north && z < south);
  const ms = performance.now() - mark, { array } = geometry.attributes.position;
  return { geometry, index: geometry.index.array, array, ms };
}

const at = (array, i) => [array[i * 3], array[i * 3 + 1], array[i * 3 + 2]];
const turn = (ax, az, bx, bz) => az * bx - ax * bz;

function height({ array, index }, x, z) {
  for (let i = 0; i < index.length; i += 3) {
    const [ax, ay, az] = at(array, index[i]), [bx, by, bz] = at(array, index[i + 1]), [cx, cy, cz] = at(array, index[i + 2]);
    const area = turn(bx - ax, bz - az, cx - ax, cz - az);
    if (!area) continue;
    const b = turn(x - ax, z - az, cx - ax, cz - az) / area, c = turn(bx - ax, bz - az, x - ax, z - az) / area;
    if (b >= -1e-6 && c >= -1e-6 && b + c <= 1 + 1e-6) return ay + b * (by - ay) + c * (cy - ay);
  }
  assert.fail(`(${x}, ${z})에 지면이 없습니다.`);
}

function verifyFaces({ array, index }, [x, z], [west, north, east, south]) {
  let area = 0;
  const edges = new Map();
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i], b = index[i + 1], c = index[i + 2];
    const [ax, , az] = at(array, a), [bx, , bz] = at(array, b), [cx, , cz] = at(array, c);
    const twice = turn(bx - ax, bz - az, cx - ax, cz - az);
    assert.ok(twice > 0, '지면 삼각형은 위를 보고 넓이가 있다.');
    area += twice / 2;
    for (const [from, to] of [[a, b], [b, c], [c, a]]) {
      const [sx, , sz] = at(array, from), [tx, , tz] = at(array, to);
      if (Math.max(Math.abs(sx - x), Math.abs(tx - x), Math.abs(sz - z), Math.abs(tz - z)) > 6) continue;
      const key = `${Math.min(from, to)}:${Math.max(from, to)}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  assert.ok(Math.abs(area - (east - west) * (south - north)) < .01, '조각을 빈틈이나 겹침 없이 채운다.');
  assert.ok(edges.size > 20 && [...edges.values()].every(count => count === 2), '비탈 안쪽 변은 양쪽 삼각형이 함께 쓴다.');
}

test('실측한 둑 세 곳의 지면은 좁은 비탈을 따르고 칸 사이에 틈이 없다', t => {
  let saved = 0;
  for (const { id, points, least, previousAdded } of banks) {
    const tile = open(id), { approach, anchor, terrainAt } = tile;
    const baseline = meshOf(tile, { ...approach, banks: [] }), candidate = meshOf(tile, approach);
    try {
      const local = points.map(([x, z, y]) => [x - anchor[0], z - anchor[1], y]);
      for (const [x, z, y] of local) assert.ok(Math.abs(terrainAt(x, z) - y) < .015, `${id} ${x},${z}의 원래 높이`);
      const error = mesh => Math.max(...local.map(([x, z]) => Math.abs(height(mesh, x, z) - terrainAt(x, z))));
      const before = error(baseline), after = error(candidate), added = (candidate.index.length - baseline.index.length) / 3;
      saved += previousAdded - added;
      t.diagnostic(`${id} 최대 높이 오차 ${before.toFixed(6)}→${after.toFixed(6)}m, 삼각형 ${baseline.index.length / 3}→${candidate.index.length / 3} (+${added}, 앞 후보보다 ${previousAdded - added}개 감소), 메쉬 조립 ${baseline.ms.toFixed(1)}→${candidate.ms.toFixed(1)}ms`);
      assert.ok(before >= least, `${id} 기준판 최대 높이 오차 ${before}m`);
      assert.ok(after <= .23 && after < before * .6, `${id} 후보판 최대 높이 오차 ${after}m`);
      assert.ok(added > 0 && added <= previousAdded, `${id} 기준판보다 ${added}개 증가, 앞 후보는 ${previousAdded}개 증가`);
      verifyFaces(candidate, local[1], tile.bounds);
    } finally {
      baseline.geometry.dispose();
      candidate.geometry.dispose();
    }
  }
  assert.ok(saved > 0, '세 조각의 삼각형 합계가 앞 후보보다 줄어든다.');
});

test('곧은 둑의 길이 방향 점을 빼도 가로 비탈의 높이와 공유 변은 같다', () => {
  const tile = { grid: { cols: 6, rows: 6, origin: [0, 0], pitch: 12, heights: new Float32Array(36) }, bounds: [0, 0, 60, 60] };
  for (const eastward of [true, false]) {
    const point = (along, across) => eastward ? [along, across] : [across, along];
    const bank = [225, ...[6, 18, 30, 42, 54].flatMap(along => [...point(along * 100, 2100), 300])];
    const surface = (x, z) => {
      const across = Math.abs((eastward ? z : x) - 21);
      if (across <= 2.25) return 3;
      if (across <= 2.625) return 3 - 2 * (across - 2.25);
      return Math.max(0, 2.25 - 6 * (across - 2.625));
    };
    const approach = { surface, boxes: [[...point(6, 17), ...point(54, 25)]], banks: [bank] };
    // 두 둑이 겹친 칸은 길이 방향 점을 접지 않는다. 높이 함수와 분할 조건은 같다.
    const reference = meshOf(tile, { ...approach, banks: [bank, [...bank]] }), reduced = meshOf(tile, approach);
    try {
      assert.ok(reduced.index.length < reference.index.length);
      assert.ok(reduced.array.length < reference.array.length);
      for (const along of [18.125, 22.375, 31.875, 32, 35.75, 40.125]) for (const across of [17.875, 18.125, 18.375, 18.625, 18.75, 19.125, 23.625, 23.875]) {
        const sample = point(along, across);
        assert.ok(Math.abs(height(reduced, ...sample) - height(reference, ...sample)) < 1e-6, sample.join(','));
      }
      verifyFaces(reduced, point(22, 18.75), tile.bounds);
    } finally {
      reference.geometry.dispose();
      reduced.geometry.dispose();
    }
  }
});

function seam({ index, array }, x) {
  const edges = new Map();
  for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = at(array, index[i + k]), b = at(array, index[i + (k + 1) % 3]);
    if (a[0] !== x || b[0] !== x || Math.min(a[2], b[2]) < -360 || Math.max(a[2], b[2]) > -318) continue;
    const [p, q] = a[2] < b[2] ? [a, b] : [b, a];
    const key = p[2] + ',' + q[2];
    assert.ok(!edges.has(key), `경계 변 ${key}는 한 조각에서 한 번 그린다.`);
    edges.set(key, [p[1], q[1]]);
  }
  return edges;
}

test('하나의 둑이 걸친 두 조각에서 같은 경계 변과 높이를 쓴다', () => {
  const west = open('-2_8'), east = open('-1_8');
  const left = meshOf(west, west.approach), right = meshOf(east, east.approach);
  try {
    const a = seam(left, west.bounds[2]), b = seam(right, east.bounds[0]);
    assert.ok(a.size > 15 && [...a.keys()].some(key => key.split(',').map(Number).some(z => z % 1.5 !== 0)), '공유 경계에도 비탈에 맞춰 나눈 변이 있다.');
    assert.deepEqual([...a.keys()].sort(), [...b.keys()].sort());
    for (const [key, heights] of a) for (const [i, y] of heights.entries()) assert.ok(Math.abs(y - b.get(key)[i]) < .05, `경계 ${key}의 높이`);
  } finally {
    left.geometry.dispose();
    right.geometry.dispose();
  }
});
