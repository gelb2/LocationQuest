// 정본: [고가도로와 다리](../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { bankWalls, bridgeGrade, edgeDistance, groundWalls, withBridges } from './mapped/bridge-grade.js';
import { lanePavingOf, withLanePaving } from './mapped/lane-paving.js';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { withRoadPaving } from './mapped/road-paving.js';
import { withTunnels } from './mapped/tunnel-mouths.js';
import { withRailDecks, withViaducts } from './mapped/viaducts.js';
import { appendArms } from './world-real/bridge-supports.js';
import { GeometryBatch } from './world-real/geometry.js';
import { terrainMesh } from './world-real/terrain-mesh.js';
import { tileGrounds } from './world-real/tile-grounds.js';

const tiles = new URL('../public/cities/seoul/tiles/', import.meta.url);
const real = new URL('./world-real/', import.meta.url);
const json = file => JSON.parse(readFileSync(file));
const index = json(new URL('index.json', tiles));
const record = name => json(new URL(`${name}.json`, real));
const bridges = record('bridges'), roads = record('deck-roads'), paving = record('road-paving');
const tunnels = record('tunnel-records'), tunnelPaving = record('tunnel-paving');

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
  return { ...tileGrounds(data), data, grid: data.elevation, ...data.manifest };
}

const at = (array, i) => [array[i * 3], array[i * 3 + 1], array[i * 3 + 2]];

function meshOf({ grid, bounds: [west, north, east, south] }, approach) {
  const { geometry } = terrainMesh(grid, undefined, approach, undefined, (x, z) => x >= west && x < east && z >= north && z < south);
  return { geometry, index: geometry.index.array, array: geometry.attributes.position.array };
}

/** 삼각형마다 위에서 본 넓이(위를 보면 양수)와 45°보다 급한지, 세 점을 준다. */
function* faces({ index, array }) {
  for (let i = 0; i < index.length; i += 3) {
    const points = [0, 1, 2].map(k => at(array, index[i + k])), [a, b, c] = points;
    const u = b.map((value, k) => value - a[k]), v = c.map((value, k) => value - a[k]);
    const x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0], long = Math.hypot(x, y, z);
    yield { points, up: y / 2, steep: long > 1e-9 && y / long < Math.SQRT1_2 };
  }
}

const flat = (cols, rows) => ({ cols, rows, origin: [0, 0], pitch: 12, heights: new Float32Array(cols * rows) });

function built(banks, ground = () => 0) {
  const data = { mobility: { bridges: [], roads: [], bikePaths: [] }, street: { roadSurfaces: [] }, surface: { water: [] } };
  withBridges(data, { banks });
  const grade = bridgeGrade(data), surface = grade.over(ground), walls = groundWalls(data), batch = new GeometryBatch();
  appendArms(batch, walls, surface);
  const tile = { grid: flat(9, 9), bounds: [0, 0, 96, 96] };
  return { surface, walls, batch, mesh: meshOf(tile, { surface, boxes: grade.boxes, rims: grade.walls }) };
}

/** 외곽의 변마다 1m 간격으로, 양쪽 높이가 10cm 넘게 다른 자리를 옹벽 면이 위에서 아래까지 덮는지 센다. */
function walled(rims, ground, batch) {
  const panels = [], p = batch.vertices;
  for (let i = 0; i < p.length; i += 9) panels.push([0, 1, 2].map(k => [p[i + k * 3], p[i + k * 3 + 1], p[i + k * 3 + 2]]));
  let long = 0, bare = 0;
  for (const { ring, holds } of rims) for (let i = 1; i < ring.length; i++) {
    const [a, b] = [ring[i - 1], ring[i]], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let k = .5; k < length; k++) {
      const x = a[0] + (b[0] - a[0]) * k / length, z = a[1] + (b[1] - a[1]) * k / length, nx = (b[1] - a[1]) / length * .05, nz = (a[0] - b[0]) / length * .05, way = holds(x + nx, z + nz) ? 1 : -1;
      const inner = ground(x + nx * way, z + nz * way), outer = ground(x - nx * way, z - nz * way);
      if (Math.abs(inner - outer) < .1) continue;
      long++;
      const here = panels.filter(panel => [0, 2].every(axis => Math.min(...panel.map(q => q[axis])) - .02 <= (axis ? z : x) && Math.max(...panel.map(q => q[axis])) + .02 >= (axis ? z : x)));
      if (!here.length || Math.max(...here.flat().map(q => q[1])) < Math.max(inner, outer) - .05 || Math.min(...here.flat().map(q => q[1])) > Math.min(inner, outer)) bare++;
    }
  }
  return { long, bare };
}

test('좁은 둑은 비탈 없이 반폭의 선에서 수직 옹벽으로 선다', () => {
  const { surface, walls, batch, mesh } = built([[300, 1000, 4800, 300, 8600, 4800, 300]]);
  try {
    assert.equal(surface(48, 45.01), 3);
    assert.equal(surface(48, 44.99), 0);
    const all = [...faces(mesh)];
    assert.equal(all.filter(face => face.steep).length, 0);
    assert.ok(all.every(face => face.up > -1e-9));
    assert.ok(Math.abs(all.reduce((sum, face) => sum + face.up, 0) - 96 * 96) < .01);
    const { long, bare } = walled(walls, surface, batch);
    assert.ok(long > 150);
    assert.equal(bare, 0);
  } finally {
    mesh.geometry.dispose();
  }
});

test('땅보다 낮은 둑은 깎고 옹벽이 안을 향해 선다', () => {
  const { surface, walls, batch, mesh } = built([[300, 1000, 4800, 200, 8600, 4800, 200]], () => 4);
  try {
    assert.equal(surface(48, 48), 2);
    assert.equal(surface(48, 60), 4);
    const { long, bare } = walled(walls, surface, batch);
    assert.ok(long > 150);
    assert.equal(bare, 0);
    // 옹벽의 앞면이 파인 길 쪽(가운데 z=48)을 본다.
    const p = batch.vertices;
    for (let i = 0; i < p.length; i += 9) {
      const u = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]], v = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]];
      const nz = u[0] * v[1] - u[1] * v[0];
      if (Math.abs(nz) > 1e-6) assert.ok(nz * (48 - p[i + 2]) > 0);
    }
  } finally {
    mesh.geometry.dispose();
  }
});

test('60°보다 크게 꺾인 둑은 외곽을 나눠 스스로 엇갈리지 않고 모서리를 메운다', () => {
  const walls = bankWalls([[300, 1000, 1000, 300, 5000, 1000, 300, 1000, 1400, 300]]);
  assert.equal(walls.length, 2);
  const cross = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (const { ring } of walls) for (let i = 1; i < ring.length; i++) for (let j = i + 2; j < ring.length; j++) {
    const [a, b, c, d] = [ring[i - 1], ring[i], ring[j - 1], ring[j]];
    assert.ok(!(cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0), `변 ${i}와 ${j}`);
  }
  assert.ok(walls.some(wall => wall.holds(51, 10.5)), '꺾인 바깥 모서리');
  assert.ok(walls.every(wall => edgeDistance(wall, 30, 10) > 0));
});

test('서울의 모든 좁은 둑 조각에서 지면은 뒤집힌 면 없이 조각을 채우고, 둑 옆의 45°보다 급한 지면이 거의 없으며 옹벽이 막는다', () => {
  let tiles = 0, steep = 0, long = 0, bare = 0;
  for (const id of Object.keys(bridges).filter(id => bridges[id].banks && index.tiles[id])) {
    const tile = open(id), { approach, data, terrainAt, bounds: [west, north, east, south] } = tile, mesh = meshOf(tile, approach), walls = bankWalls(data.banks);
    try {
      let area = 0;
      for (const face of faces(mesh)) {
        area += face.up;
        assert.ok(face.up > -1e-6, `${id} 뒤집힌 면 ${face.points[0]}`);
        if (face.steep) {
          const [x, z] = [0, 2].map(axis => (face.points[0][axis] + face.points[1][axis] + face.points[2][axis]) / 3);
          if (walls.some(wall => x > wall.box[0] - 2 && x < wall.box[2] + 2 && z > wall.box[1] - 2 && z < wall.box[3] + 2 && edgeDistance(wall, x, z) < 1.5)) steep++;
        }
      }
      // 조각의 넓이는 12m 칸의 합이다.
      assert.ok(Math.abs(area - (east - west) * (south - north)) < 1, `${id} 넓이 ${area}`);
      const batch = new GeometryBatch();
      appendArms(batch, groundWalls(data), terrainAt);
      const inside = walls.map(wall => ({ ...wall, ring: wall.ring })), found = walled(inside, terrainAt, batch);
      long += found.long; bare += found.bare; tiles++;
    } finally {
      mesh.geometry.dispose();
    }
  }
  assert.ok(tiles > 70, `${tiles}`);
  // 비탈을 두었던 종전 지면은 같은 자리에 172,394개였다.
  assert.ok(steep < 1500, `급한 지면 ${steep}`);
  assert.ok(long > 5000 && bare <= long * .01, `옹벽 ${long}m 가운데 빈 곳 ${bare}`);
});

function seam({ index, array }, x) {
  const edges = new Map();
  for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = at(array, index[i + k]), b = at(array, index[i + (k + 1) % 3]);
    if (a[0] !== x || b[0] !== x || Math.min(a[2], b[2]) < -360 || Math.max(a[2], b[2]) > -318) continue;
    const [p, q] = a[2] < b[2] ? [a, b] : [b, a];
    // 두 옹벽 선이 거의 만나는 자리의 5mm 안 토막은 한 점으로 본다.
    const [from, to] = [p, q].map(point => Math.round(point[2] * 200) / 200), key = from + ',' + to;
    if (from === to) continue;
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
    assert.ok(a.size > 15 && [...a.keys()].some(key => key.split(',').map(Number).some(z => z % 1.5 !== 0)), '공유 경계에도 옹벽의 선에서 자른 변이 있다.');
    assert.deepEqual([...a.keys()].sort(), [...b.keys()].sort());
    for (const [key, heights] of a) for (const [i, y] of heights.entries()) assert.ok(Math.abs(y - b.get(key)[i]) < .05, `경계 ${key}의 높이`);
  } finally {
    left.geometry.dispose();
    right.geometry.dispose();
  }
});
