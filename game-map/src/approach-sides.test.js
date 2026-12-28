// 정본: [고가도로와 다리](../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { brinks, edgeDistance, withBridges } from './mapped/bridge-grade.js';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { appendArms } from './world-real/bridge-supports.js';
import { GeometryBatch } from './world-real/geometry.js';
import { roadEdges } from './world-real/road-edges.js';
import { assembleRoadPaint, paintPiece } from './world-real/roads.js';
import { drain } from './world-real/steps.js';
import { terrainMesh } from './world-real/terrain-mesh.js';
import { rimPieces } from './world-real/terrain-rims.js';
import { tileGrounds } from './world-real/tile-grounds.js';

const base = new URL('../', import.meta.url), tiles = new URL('public/cities/seoul/tiles/', base), size = 960;
const json = path => JSON.parse(readFileSync(new URL(path, base))), index = JSON.parse(readFileSync(new URL('index.json', tiles)));
const layer = (id, name) => {
  const path = new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, tiles), packed = new URL(path.href + '.gz');
  return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(path));
};

// 상판 끝에서 땅으로 내려가는 접속교. 자리는 도시 격자(동, 남 m)이고, 길은 상판 끝에서 땅에 닿는 곳까지다.
const places = [
  { name: '양평교 서쪽', id: '-22_2', deck: 13.62, key: 'bridges/ngii-bridge_area/A0070000-221', box: [-20415, 2180, -20360, 2240],
    ways: [[[-20366, 2199.6], [-20377.9, 2204.7], [-20400.4, 2213]], [[-20366, 2199.6], [-20377, 2204.3], [-20392, 2222.1]]] },
];
const opened = places.map(place => {
  const data = withBridges(tileScene(index, place.id, Object.fromEntries(tileLayers.map(name => [name, layer(place.id, name)]))), { ...json('src/world-real/bridges.json')[place.id], roads: undefined });
  const [east, south] = place.id.split('_').map(at => (Number(at) + .5) * size), [w, n, e, s] = place.box, box = [w - east, n - south, e - east, s - south];
  // 상판 옆 3m는 상판으로 오르는 다른 길의 땅이라 여기서 보지 않는다.
  const shape = data.mobility.bridges.find(({ id }) => id === place.key), inside = (x, z) => x > box[0] && x < box[2] && z > box[1] && z < box[3] && edgeDistance(shape, x, z) > 3;
  return { ...place, data, inside, local: ([x, z]) => [x - east, z - south], ...tileGrounds(data) };
});
/** 메시의 삼각형마다 세 점을 준다. */
function* faces({ geometry: { attributes: { position: { array: p } }, index } }) {
  const at = i => { const k = (index ? index.array[i] : i) * 3; return [p[k], p[k + 1], p[k + 2]]; };
  for (let i = 0; i < (index ? index.count : p.length / 3); i += 3) yield [at(i), at(i + 1), at(i + 2)];
}
const middle = face => [0, 1, 2].map(axis => (face[0][axis] + face[1][axis] + face[2][axis]) / 3), spread = face => Math.max(...face.map(p => p[1])) - Math.min(...face.map(p => p[1]));
const drawn = make => { const made = []; make({ add: mesh => made.push(mesh) }); return made; };
const paints = Object.fromEntries(['laneWhite', 'laneYellow', 'laneBlue', 'kerb', 'darkMetal'].map(name => [name, { name }]));

test('접속교는 차로 전체 폭이 상판 높이에서 땅까지 고르게 내려간다', () => {
  for (const { name, deck, ways, local, roadAt } of opened) for (const way of ways) {
    const line = way.map(local), rows = line.slice(1).flatMap((b, i) => {
      const a = line[i], long = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / long, dz = (b[1] - a[1]) / long;
      return Array.from({ length: Math.ceil(long) }, (_, k) => [-5, -2.5, 0, 2.5, 5].map(off => roadAt(a[0] + dx * k - dz * off, a[1] + dz * k + dx * off)));
    });
    assert.ok(Math.abs(rows[0][2] - deck) < .2 && rows.at(-1)[2] < 10.3, `${name}: ${rows[0]} → ${rows.at(-1)}`);
    for (const [k, across] of rows.entries()) {
      if (k) assert.ok(Math.abs(across[2] - rows[k - 1][2]) < .2, `${name} ${k}m: ${rows[k - 1][2]} → ${across[2]}`);
      // 차로 가운데만 올리고 가장자리를 땅에 두면 옆이 톱니로 무너진다.
      for (const y of across) assert.ok(Math.abs(y - across[2]) < .5, `${name} ${k}m 가로 단면: ${across.map(value => value.toFixed(2))}`);
    }
  }
});

test('접속교 옆의 땅 메시는 급한 비탈이나 틈 없이 바깥선에서 끊긴다', () => {
  for (const { name, data, approach, inside } of opened) {
    const mesh = terrainMesh(data.elevation, {}, approach);
    let area = 0;
    for (const face of faces(mesh)) {
      const [a, b, c] = face, [x, , z] = middle(face), up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
      area += up / 2;
      assert.ok(up > -1e-6, `${name} 뒤집힌 면 ${x},${z}`);
      if (inside(x, z)) assert.ok(spread(face) < .8, `${name} 급한 비탈 ${x.toFixed(1)},${z.toFixed(1)}: ${spread(face).toFixed(2)}m`);
    }
    const { cols, rows, pitch } = data.elevation;
    assert.ok(Math.abs(area - (cols - 1) * (rows - 1) * pitch ** 2) < 1, `${name} 넓이 ${area}`);
  }
});

test('끊긴 바깥선은 길바닥에서 땅속까지 내려간 옹벽이 빈 곳 없이 막는다', () => {
  for (const { name, approach: { rims }, terrainAt } of opened) {
    const batch = new GeometryBatch();
    appendArms(batch, rims, terrainAt);
    const panels = [];
    for (let i = 0, p = batch.vertices; i < p.length; i += 18) panels.push(Array.from({ length: 6 }, (_, k) => [p[i + k * 3], p[i + k * 3 + 1], p[i + k * 3 + 2]]));
    let long = 0;
    for (const { ring, holds } of rims) for (let i = 1; i < ring.length; i++) {
      const [a, b] = [ring[i - 1], ring[i]], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let k = .5; k < length; k++) {
        const x = a[0] + (b[0] - a[0]) * k / length, z = a[1] + (b[1] - a[1]) * k / length, nx = (b[1] - a[1]) / length * .05, nz = (a[0] - b[0]) / length * .05, way = holds(x + nx, z + nz) ? 1 : -1;
        const top = terrainAt(x + nx * way, z + nz * way), foot = terrainAt(x - nx * way, z - nz * way);
        if (top - foot < .1) continue;
        long++;
        const here = panels.filter(panel => Math.min(...panel.map(q => q[0])) - .01 <= x && Math.max(...panel.map(q => q[0])) + .01 >= x && Math.min(...panel.map(q => q[2])) - .01 <= z && Math.max(...panel.map(q => q[2])) + .01 >= z);
        assert.ok(here.some(panel => Math.max(...panel.map(q => q[1])) >= top && Math.min(...panel.map(q => q[1])) < foot - .3), `${name} ${x.toFixed(1)},${z.toFixed(1)}: ${foot.toFixed(2)} → ${top.toFixed(2)}`);
      }
    }
    assert.ok(long > 60, `${name} 옹벽 ${long}m`);
  }
});

test('접속교 옆에 뜬 경계석과 늘어진 길바닥 표시가 없다', () => {
  for (const { name, data, roadAt, inside } of opened) {
    let stones = 0, marks = 0;
    for (const mesh of drawn(group => drain(roadEdges(data, roadAt)(group, paints)))) if (mesh.name === 'Road kerbs') for (const face of faces(mesh)) {
      const [x, , z] = middle(face);
      if (!inside(x, z)) continue;
      stones++;
      for (const [px, y, pz] of face) assert.ok(Math.abs(y - roadAt(px, pz)) < .35, `${name} 경계석 ${px.toFixed(1)},${pz.toFixed(1)}: ${y.toFixed(2)}, 땅 ${roadAt(px, pz).toFixed(2)}`);
    }
    for (const mesh of drawn(group => assembleRoadPaint(group, { ...data, mobility: { ...data.mobility, bridges: [] } }, roadAt, paints))) for (const face of faces(mesh)) {
      const [x, y, z] = middle(face);
      if (!inside(x, z)) continue;
      marks++;
      assert.ok(spread(face) < .75 && Math.abs(y - roadAt(x, z)) < .3, `${name} 표시 ${x.toFixed(1)},${z.toFixed(1)}: ${spread(face).toFixed(2)}m`);
    }
    // 차도를 따라가는 경계석과 표시까지 사라지지 않았는지.
    assert.ok(stones > 150 && marks > 60, `${name} 경계석 삼각형 ${stones}, 표시 삼각형 ${marks}`);
  }
});

test('좁은 둑의 옆면에 걸친 표시 조각은 그리지 않는다', () => {
  const ground = x => x < 0 ? 3 : 0, brink = brinks({ banks: [[200, -200, -1000, 300, -200, 1000, 300]] }, ground), batch = new GeometryBatch();
  assert.equal(brinks({}, ground), undefined);
  assert.ok(brink(.1, 0) && !brink(-1.5, 0) && !brink(200, 0));
  paintPiece(batch, [[-1, 0], [1, 0], [1, 1]], ground, brink);
  assert.equal(batch.vertices.length, 0);
  paintPiece(batch, [[-3, 0], [-2, 0], [-2, 1]], ground, brink);
  assert.equal(batch.vertices.length, 9);
});

test('끊기는 선이 지나는 칸은 넓이를 잃지 않고 볼록한 조각으로 나뉜다', () => {
  const area = ring => ring.reduce((sum, [x, z], i) => { const [u, w] = ring[(i + 1) % ring.length]; return sum + (x * w - u * z) / 2; }, 0), cell = [[0, 0], [0, 1], [1, 1], [1, 0]];
  // 칸 안에서 꺾이는 선, 칸을 가로지르는 선, 칸에 닿지 않는 선.
  for (const [edges, count] of [[[[-.5, .2, .4, .5], [.4, .5, .3, 1.4]], 3], [[[-1, .5, 2, .6]], 2], [[[2, 0, 2, 1]], 1]]) {
    const pieces = rimPieces(cell, edges);
    assert.equal(pieces.length, count);
    assert.ok(Math.abs(pieces.reduce((sum, piece) => sum + Math.abs(area(piece)), 0) - 1) < 1e-9);
  }
});
