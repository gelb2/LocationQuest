// 정본: [담장과 옹벽](../../design/RENDERING-STRATEGY-CANON.md#담장과-옹벽) · [계단·사면·터널 입구·공사장](../../design/GRAPHICS-RENDERING-CANON.md#계단사면터널-입구공사장)
import { tunnelBodies, tunnelCut, tunnelMouths, withTunnels } from './mapped/tunnel-mouths.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { containsPoint } from './mapped/polygon-coverage.js';
import { onBallast, railPieces, sleepers } from './mapped/rail-lines.js';
import { standLetter, standTrees } from './mapped/stand-woods.js';
import { detailNames, makeDetailRange } from './world-real/detail-range.js';
import { GeometryBatch } from './world-real/geometry.js';
import { drain } from './world-real/steps.js';
import { railBedSteps, railSteps } from './world-real/street-rails.js';
import { bentPlan, recordSteps, slopePairs, stairPlan } from './world-real/street-records.js';
import { craneSite, siteSteps } from './world-real/street-sites.js';
import { relief, wallFrame } from './world-real/street-buildings/exterior-geometry.js';
import { assembleWalls } from './world-real/street-walls.js';
import { costOf, drawTile, readTile } from '../tools/factory/draw/measure.mjs';

const plain = color => new THREE.MeshStandardMaterial({ color }), none = () => false;
const mats = { garden: plain('#9c948a'), concrete: plain('#a9aba6') }, land = new THREE.MeshStandardMaterial({ vertexColors: true });
const tile = (records, street = {}) => ({ street: { records, fences: [], roadSurfaces: [], ...street }, mobility: { roads: [] }, structures: { buildings: [] } });
const square = (x, z, wide, deep) => [[x, z], [x + wide, z], [x + wide, z + deep], [x, z + deep], [x, z]];
const areaIs = ring => Math.abs(ring.slice(1).reduce((sum, [x, z], index) => sum + ring[index][0] * z - x * ring[index][1], 0)) / 2;
/** Every triangle of a mesh as three points in the tile's metres. */
function corners(mesh) {
  const at = mesh.geometry.attributes.position, index = mesh.geometry.index, out = [], matrix = new THREE.Matrix4();
  for (let copy = 0; copy < (mesh.isInstancedMesh ? mesh.count : 1); copy++) {
    if (mesh.isInstancedMesh) mesh.getMatrixAt(copy, matrix);
    for (let i = 0; i < (index ?? at).count; i++) out.push(new THREE.Vector3().fromBufferAttribute(at, index ? index.getX(i) : i).applyMatrix4(matrix));
  }
  return out;
}

test('every wall of a tile is one mesh of shared lengths that stand where the merged boxes stood', () => {
  const ground = (x, z) => 20 + x * .04 + Math.sin(z / 9), path = [[-60, 10], [-30, 12], [-30, 45.5], [4, 70]];
  const rows = [{ id: 'a', role: 'garden_wall', path }, { id: 'b', role: 'retaining_wall', heightM: 2, path: path.map(([x, z]) => [x + 80, z]) }, { id: 'c', role: 'median', path }];
  const group = new THREE.Group();
  assembleWalls(group, rows, ground, [], mats, none);
  assert.deepEqual(group.children.map(mesh => mesh.name), ['Street walls']);
  const [mesh] = group.children, made = corners(mesh);
  assert.equal(mesh.geometry.attributes.position.count / 3, 18, 'triangles of one length');
  // The same lengths as two boxes each, in the way the walls were merged before.
  const batch = new GeometryBatch();
  for (const row of rows.slice(0, 2)) for (let index = 1; index < path.length; index++) {
    const [a, b] = [row.path[index - 1], row.path[index]], length = Math.hypot(b[0] - a[0], b[1] - a[1]), count = Math.ceil(length / 4), at = part => [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
    for (let piece = 0; piece < count; piece++) {
      const wall = wallFrame(at(piece / count), at((piece + 1) / count)), [x, , z] = wall.at(wall.length / 2, 0), across = [-1.6, 1.6].map(reach => wall.at(wall.length / 2, 0, reach)).map(([px, , pz]) => ground(px, pz));
      const low = Math.min(...across, ground(x, z)), top = row.role === 'garden_wall' ? low + 1.75 : Math.max(...across) + 1.1;
      relief(batch, wall, 0, wall.length, low - .4, top, -.11, .11);
      relief(batch, wall, 0, wall.length, top, top + .09, -.17, .17);
    }
  }
  const before = corners(batch.mesh(mats.garden));
  assert.equal(mesh.count * 20, before.length / 3);
  // Every corner of before has one here. The stone on a retaining wall is set to 9 cm by the shader, so here it may stand up to 10 cm off.
  const near = new Map(), key = (x, z) => Math.round(x) + ',' + Math.round(z);
  for (const p of made) near.set(key(p.x, p.z), [...near.get(key(p.x, p.z)) ?? [], p]);
  for (const p of before) {
    const around = [-1, 0, 1].flatMap(dx => [-1, 0, 1].flatMap(dz => near.get((Math.round(p.x) + dx) + ',' + (Math.round(p.z) + dz)) ?? []));
    assert.ok(around.some(q => Math.hypot(p.x - q.x, p.z - q.z) < .002 && Math.abs(p.y - q.y) < .1), p.toArray().join());
  }
  // The faces look outwards, as a solid box's do: the volume they enclose is that of the walls, not its negative.
  let volume = 0;
  for (let i = 0; i < made.length; i += 3) volume += made[i].clone().sub(made[0]).dot(made[i + 1].clone().sub(made[0]).cross(made[i + 2].clone().sub(made[0]))) / 6;
  assert.ok(volume > 0, String(volume));
});

test('on a slope the sloped walls run on without a step', () => {
  const group = new THREE.Group(), ground = x => x * .3;
  assembleWalls(group, [{ id: 'a', role: 'garden_wall', path: [[0, 0], [40, 0]] }], ground, [], { ...mats, sloped: true }, none);
  const [mesh] = group.children, at = new THREE.Matrix4(), ends = [];
  for (let index = 0; index < mesh.count; index++) { mesh.getMatrixAt(index, at); ends.push([0, 1].map(x => new THREE.Vector3(x, 1, 0).applyMatrix4(at))); }
  for (let index = 1; index < ends.length; index++) assert.ok(ends[index][0].distanceTo(ends[index - 1][1]) < .01);
  for (const [a, b] of ends) for (const p of [a, b]) assert.ok(Math.abs(p.y - ground(p.x) - 1.75) < .01, String(p.y));
});

test('walls keep their place in the parts that show only around a close camera', () => {
  const group = new THREE.Group();
  assembleWalls(group, [{ id: 'a', role: 'garden_wall', path: [[0, 0], [800, 0]] }], () => 0, [], mats, none);
  assert.ok(detailNames.has(group.children[0].name));
  const range = makeDetailRange(group), camera = new THREE.PerspectiveCamera(), [mesh, { children: [far] }] = group.children, all = mesh.count;
  camera.position.set(0, 2, 0); camera.lookAt(10, 2, 0); camera.updateMatrixWorld();
  range.update(camera, new THREE.Vector3(10, 0, 0));
  // 4m 담장이 84m까지는 모형, 130m까지는 벽과 갓돌, 224m까지는 벽 하나로 선다.
  assert.deepEqual([all, mesh.count, far.name.split(' ')[0], far.count], [200, 21, 'Impostor', 11 * 2 + 24]);
});

test('Gwangju: a tile of walls is one draw call under 0.5 MB', () => {
  const root = new URL('../public/tiles', import.meta.url).pathname, index = JSON.parse(readFileSync(root + '/index.json'));
  for (const id of ['13_16', '13_17', '13_18', '10_19']) {
    const data = readTile(root, index, id), { walls, records, sites } = drawTile(data);
    assert.equal(walls.drawCalls, 1, id);
    assert.ok(walls.bytes < .5e6 && walls.triangles < 110_000, `${id} ${walls.bytes} ${walls.triangles}`);
    assert.equal(records.drawCalls + sites.drawCalls, 0, id);
  }
});

test('29 km of walls, as much as a tile of Cheongnyangni holds, stay under the vertex memory of a Gwangju tile', () => {
  const rows = Array.from({ length: 290 }, (_, index) => ({ id: 'w' + index, role: index % 4 ? 'garden_wall' : 'retaining_wall', path: Array.from({ length: 41 }, (_, at) => [-400 + at * 2.5, -430 + index * 2.9]) }));
  const group = new THREE.Group();
  assembleWalls(group, rows, () => 0, [], mats, none);
  const cost = costOf(group);
  assert.equal(cost.drawCalls, 1);
  assert.ok(cost.bytes < 2.3e6, String(cost.bytes));
  assert.ok(cost.triangles <= 11_600 * 18, String(cost.triangles));
});

test('a stair keeps its outline, climbs the way the ground does and never lies under it', () => {
  const ring = [[0, 0], [2, .3], [2, 12.3], [0, 12], [0, 0]], slope = (x, z) => 10 - z * .35, plan = stairPlan({ ring }, slope, none);
  assert.ok(plan.axis[1] < -.9, 'up is towards lower z');
  assert.ok(plan.count >= 26 && plan.count <= 30, String(plan.count));
  assert.ok(plan.high > .12 && plan.high < .18, String(plan.high));
  assert.ok(plan.starts.every((at, index) => !index || at - plan.starts[index - 1] > .19));
  const group = new THREE.Group(), tally = drain(recordSteps(group, tile([{ id: 's', role: 'stairs', ring, point: [1, 6] }]), { ground: slope, concrete: mats.concrete, land, detail: null }));
  assert.deepEqual([tally.stairs.records, tally.stairs.drawn], [1, 1]);
  const at = corners(group.children[0]);
  let tread = 0, levels = new Set();
  for (let i = 0; i < at.length; i += 3) {
    const [a, b, c] = [at[i], at[i + 1], at[i + 2]], normal = b.clone().sub(a).cross(c.clone().sub(a));
    // The dark strip against a riser lies over its tread and counts once with it.
    if (normal.y < normal.length() * .99 || group.children[0].geometry.attributes.color.getX(i) < .5) continue;
    tread += normal.length() / 2;
    levels.add(a.y.toFixed(3));
    const middle = a.clone().add(b).add(c).divideScalar(3);
    assert.ok(middle.y > slope(middle.x, middle.z) - .03, `${middle.y} under ${slope(middle.x, middle.z)}`);
  }
  assert.ok(Math.abs(tread - areaIs(ring)) < .05, `${tread} of ${areaIs(ring)}`);
  assert.equal(levels.size, plan.count);
});

test('on level ground a stair beside a building climbs to its wall', () => {
  const built = (x, z) => z > 3 && z < 12 && Math.abs(x) < 10, plan = stairPlan({ ring: square(-2, 0, 4, 3) }, () => 5, built);
  assert.deepEqual([plan.axis.map(Math.round).map(value => value + 0), plan.count], [[0, 1], 5]);
});

test('the two lines of a slope are one face, from the lower line to the higher, and a steep one is held by beams', () => {
  const foot = [[0, 0], [10, -1], [40, 0]], crest = [[40, 0], [25, 7], [0, 0]], ground = (x, z) => Math.max(0, z) * .6;
  const rows = [{ id: 'f', role: 'slope', path: crest }, { id: 'c', role: 'slope', path: foot }, { id: 'l', role: 'slope', path: [[200, 0], [230, 4]] }], pairs = slopePairs(rows, ground);
  assert.deepEqual(pairs.map(pair => pair.rows.length), [2, 1]);
  assert.deepEqual(pairs[0].foot.map(([x]) => x).sort((a, b) => a - b), [0, 10, 40]);
  const group = new THREE.Group(), tally = drain(recordSteps(group, tile([...rows, { id: 'r', role: 'steep_slope', point: [20, 20] }, { id: 'n', role: 'steep_slope', point: [-300, 60] }]), { ground, concrete: mats.concrete, land, detail: null }));
  assert.deepEqual([tally.slope.records, tally.slope.drawn], [3, 3]);
  assert.deepEqual([tally.steep_slope.records, tally.steep_slope.drawn, tally.steep_slope.carried], [2, 1, 1]);
  assert.equal(group.children.length, 1);
});

// 터널의 두 끝에 닿는 길. 산 위에는 길이 없다.
const reached = (rows, west, east) => {
  const data = tile(rows), road = (from, to) => ({ id: 'r' + from, role: 'road_surface', ring: [[from, -10], [from, 40], [to, 40], [to, -10], [from, -10]], holes: [] });
  return { ...data, street: { ...data.street, roadSurfaces: [road(west - 60, west), road(east, east + 60)] } };
};

test('a covered road and a tunnel mouth are drawn from their outlines', () => {
  const road = { id: 'n', role: 'tunnel_area', attrs: { NAME: '석계역방음터널', HEIG: 5, WIDT: 20 }, ring: [[0, 0], [20, 0], [26, 90], [6, 92], [0, 0]], point: [12, 40] };
  const hill = { id: 'h', role: 'tunnel_area', attrs: { HEIG: 0 }, ring: [[200, 0], [200, 9], [480, 12], [480, 2], [200, 0]], point: [300, 5] };
  const line = { id: 'p', role: 'tunnel_line', path: [[198, -2], [200, 0], [200, 9], [198, 11]], point: [200, 4] };
  const group = new THREE.Group(), tally = drain(recordSteps(group, reached([road, hill, line], 200, 480), { ground: x => 30 + Math.max(0, x - 200) * .05, concrete: mats.concrete, land, detail: null }));
  assert.deepEqual([tally.tunnel_area.drawn, tally.tunnel_line.drawn], [2, 1]);
  assert.deepEqual(group.children.map(mesh => mesh.name).sort(), ['Street records', 'Tunnel earth', 'Tunnel panels', 'Tunnel steel']);
  const panels = new THREE.Box3().setFromObject(group.children.find(mesh => mesh.name === 'Tunnel panels'));
  assert.ok(Math.abs(panels.max.y - 35) < .1 && panels.min.x > -1 && panels.max.z < 93, JSON.stringify(panels));
  assert.ok(group.children.every(mesh => [...mesh.geometry.attributes.position.array].every(Number.isFinite)));
});

test('높이가 적힌 산 터널은 양쪽 끝에 입구를 내고, 길을 가로지르는 입구 선은 벽으로 세우지 않는다', () => {
  const hill = { id: 'h', role: 'tunnel_area', attrs: { NAME: '구룡터널', HEIG: 6.8 }, ring: [[100, 0], [100, 9], [300, 9], [300, 0], [100, 0]], point: [200, 5] };
  const line = { id: 'p', role: 'tunnel_line', path: [[40, -20], [40, 30]], point: [40, 5] };
  const rise = x => 30 + Math.max(0, 60 - Math.abs(x - 200) * .6);
  const group = new THREE.Group(), tally = drain(recordSteps(group, reached([hill, line], 100, 300), { ground: rise, concrete: mats.concrete, land, detail: null }));
  assert.equal(tally.tunnel_area.drawn, 1);
  assert.deepEqual(group.children.map(mesh => mesh.name).sort(), ['Street records', 'Tunnel earth', 'Tunnel steel']);
  const walls = new THREE.Box3().setFromObject(group.children.find(mesh => mesh.name === 'Street records'));
  assert.ok(walls.min.x > 95 && walls.max.x < 301 && walls.min.x < 101 && walls.max.x > 299, JSON.stringify(walls));
});

test('터널 입구 안쪽의 땅은 길 높이로 파고 그 밖의 산은 그대로 둔다', () => {
  const hill = { id: 'h', role: 'tunnel_area', attrs: { NAME: '봉천터널', HEIG: 4.5 }, ring: [[100, 0], [100, 9], [300, 9], [300, 0], [100, 0]], point: [200, 5] };
  const rise = x => 30 + Math.max(0, 60 - Math.abs(x - 200) * .6), { surface, boxes } = tunnelCut(reached([hill], 100, 300), rise);
  assert.equal(boxes.length, 2);
  for (const x of [101, 107, 113, 287, 299]) assert.ok(Math.abs(surface(x, 4) - 29.85) < .01, x + ' ' + surface(x, 4));
  for (const [x, z] of [[120, 4], [200, 4], [107, 12.5], [95, 4]]) assert.equal(surface(x, z), rise(x));
  // 두 굴을 외곽 하나로 적은 넓은 기록은 입구 둘로 나눈다.
  const pair = { ...hill, ring: [[100, 0], [100, 30], [300, 30], [300, 0], [100, 0]] };
  assert.equal(tunnelMouths(reached([pair], 100, 300))[0].ends.length, 4);
});

test('길이 닿지 않는 터널 끝에는 입구를 내지 않고, 산속 포장과 입구를 가로막는 담만 뺀다', () => {
  const hill = { id: 'h', role: 'tunnel_area', attrs: { NAME: '구리터널' }, ring: [[100, 0], [100, 9], [300, 9], [300, 0], [100, 0]], point: [200, 5] };
  const half = reached([hill], 100, 420);
  assert.deepEqual(tunnelMouths(half)[0].ends.map(({ left }) => left[0][0]), [100]);
  // 묻힌 구간은 입구를 낸 쪽에서만 내벽 깊이만큼 짧다.
  const xs = tunnelBodies(half)[0].ring.map(([x]) => x);
  assert.ok(Math.min(...xs) > 112 && Math.min(...xs) < 118 && Math.max(...xs) === 300, JSON.stringify(xs));

  const data = reached([hill], 100, 300), wall = (id, role, path) => ({ id, role, path }), keep = [[40, 0], [90, 0]];
  data.street.fences = [wall('across', 'retaining_wall', [[95, -20], [95, 30]]), wall('beside', 'median', [[60, 4.5], [99, 4.5]]), wall('city', 'city_wall', [[95, -20], [95, 30]]), wall('far', 'garden_wall', keep)];
  data.street.roadSurfaces.push({ id: 'under', role: 'road_surface', ring: hill.ring, holes: [] });
  const cut = withTunnels(data, { under: [{ ring: [[100, 0], [100, 9], [114, 9], [114, 0], [100, 0]], holes: [] }] });
  const across = cut.street.fences.filter(row => row.id === 'across').map(row => row.path.map(([, z]) => Math.round(z)));
  assert.deepEqual(across, [[-20, 0], [9, 30]]);
  assert.deepEqual(['beside', 'city', 'far'].map(id => cut.street.fences.filter(row => row.id === id).length), [1, 1, 1]);
  // 길과 입구 사이가 끊긴 자리는 굴의 폭으로 잇는다.
  const gap = reached([hill], 88, 300), join = withTunnels(gap).street.roadSurfaces.find(row => row.id.startsWith('tunnel/door/'));
  assert.ok(Math.min(...join.ring.map(([x]) => x)) < 88 && Math.max(...join.ring.map(([x]) => x)) >= 114, JSON.stringify(join.ring));
  // 산책로는 차가 다니는 길이 아니다.
  const path = tile([hill]);
  path.mobility.roads = [{ id: 'p', role: 'path', ring: [[40, -10], [40, 40], [100, 40], [100, -10], [40, -10]], holes: [] }];
  assert.equal(tunnelMouths(path)[0].ends.length, 0);
  assert.deepEqual(cut.street.roadSurfaces.filter(row => row.id.startsWith('under')).map(row => [row.id, row.role, Math.max(...row.ring.map(([x]) => x))]), [['under~0', 'road_surface', 114]]);
});

test('a railway is drawn from its rails: ballast over the whole bed, sleepers between each pair, one bar a straight run', () => {
  const line = (id, x, DIVI = 'RRD004', STRU = 'RRS999') => ({ id, role: 'rail_line', attrs: { DIVI, STRU }, path: [[x, -200], [x, 0], [x + 3, 200]] });
  // Two electric tracks 4.2 m apart, one of their rails recorded twice, and a monorail that has no rails on the ground.
  const rows = [line('a', 0), line('b', 1.5), line('c', 5.7, 'RRD004', 'RRS002'), line('d', 7.2), line('e', 7.25), line('m', 60, 'RRD005')];
  const data = { ...tile(rows), mobility: { roads: [], bridges: [] } }, ground = (x, z) => 20 + z * .01, rails = railPieces(rows);
  assert.ok(rails.repeated > 120, String(rails.repeated));
  const ties = sleepers(rails);
  assert.ok(Math.abs(ties.length - 2 * 400 / .6) < 30, String(ties.length));
  assert.ok(ties.every(tie => Math.abs(tie.gauge - 1.5) < .06));
  const bare = onBallast(rails);
  assert.deepEqual([[3.5, 0], [-2, 0], [-4, 0], [60, 0]].map(([x, z]) => bare(x, z)), [true, true, false, false]);
  const group = new THREE.Group(), tally = drain(railBedSteps(group, data, { ground, detail: null }));
  assert.deepEqual(group.children.map(mesh => mesh.name), ['Rail bed', 'Rail works']);
  drain(railSteps(group, tally));
  assert.equal(group.children.length, 7, 'a tile pays seven draws for its railway, the far wires among them');
  assert.ok(tally.stands >= 7 && tally.stands <= 10, String(tally.stands));
  const bed = group.children[0], box = new THREE.Box3().setFromObject(bed);
  assert.ok(box.min.x < -3 && box.max.x > 13 && box.max.x < 16, JSON.stringify(box));
  // No piece of the ballast lies under the ground it covers, apart from the foot of its shoulder.
  const at = bed.geometry.attributes.position;
  for (let i = 0; i < at.count; i++) if (bare(at.getX(i), at.getZ(i))) assert.ok(at.getY(i) > ground(at.getX(i), at.getZ(i)) + .2);
  const laid = group.children.filter(mesh => mesh.name === 'Sleepers').reduce((sum, mesh) => sum + mesh.count * mesh.geometry.attributes.position.count / 18, 0);
  assert.equal(laid, ties.length, 'every sleeper is laid once');
  const bars = group.children.find(mesh => mesh.name === 'Rails');
  assert.ok(bars.count < 4 * 400 / 9, String(bars.count));
});

test('a street bridge over a railway leaves the rails on the ground, and a railway bridge carries them', () => {
  const rows = [0, 1.5].map(x => ({ id: 'r' + x, role: 'rail_line', attrs: { DIVI: 'RRD004' }, path: [[x, -100], [x, 100]] }));
  const deck = (ring, point) => ({ ring: [...ring, ring[0]], holes: [], point, deckY: 12 }), top = bridges => drain(railBedSteps(new THREE.Group(), { ...tile(rows), mobility: { roads: [], bridges } }, { ground: () => 5, detail: null })).bed(.7, 0);
  assert.ok(top([deck([[-40, -8], [40, -8], [40, 8], [-40, 8]], [0, 0])]) < 5.5);
  assert.ok(top([deck([[-4, -30], [6, -30], [6, 30], [-4, 30]], [1, 0])]) > 12);
});

test('a building site has its fence, gate, earth, stacks and, when large, a tower crane; an empty lot has bare earth and weeds', () => {
  const large = { id: 'x', role: 'site', attrs: { state: '공사장' }, ring: square(0, 0, 45, 30), point: [20, 15] }, small = { ...large, id: 'y', ring: square(100, 0, 16, 14), point: [108, 7] }, bare = { ...large, id: 'z', attrs: { state: '빈 땅' }, ring: square(200, 0, 25, 20), point: [210, 10] };
  const draw = rows => { const group = new THREE.Group(), tally = drain(siteSteps(group, tile(rows), { ground: () => 12, land, detail: null })); return { group, tally, box: name => { const meshes = group.children.filter(each => each.name === name); return meshes.length ? meshes.reduce((all, mesh) => all.union(new THREE.Box3().setFromObject(mesh)), new THREE.Box3()) : undefined; } }; };
  const all = draw([large, small, bare]);
  assert.ok(areaIs(large.ring) > craneSite);
  assert.deepEqual(all.tally, { records: 3, drawn: 3, cranes: 1 });
  // 흙은 한 메시, 선 것은 64m 칸마다의 무리다. 멀리서는 큰 부품만 상자로 남는다.
  assert.equal(all.group.children.filter(({ name }) => name === 'Site earth').length, 1);
  const works = all.group.children.filter(({ name }) => name === 'Site works');
  assert.equal(works.length, all.group.children.length - 1);
  const boxes = works.reduce((sum, { userData: { far } }) => sum + far.impostor.length, 0), faces = works.reduce((sum, { geometry }) => sum + geometry.index.count / 3, 0);
  assert.ok(boxes > 20 && boxes * 12 < faces * .3, boxes + ' / ' + faces);
  for (const { geometry, userData: { middle, wide } } of works) {
    assert.ok(new THREE.Vector3(...middle).distanceTo(geometry.boundingSphere.center) < .01 && wide >= geometry.boundingSphere.radius, '거리는 칸의 공에서 가장 가까운 곳까지로 잰다');
  }
  assert.ok(draw([large]).box('Site works').max.y > 45);
  const low = draw([small]).box('Site works');
  assert.ok(low.max.y < 19 && low.max.y > 15 && low.min.x > 99 && low.max.x < 117, JSON.stringify(low));
  assert.equal(draw([bare]).box('Site works'), undefined);
  assert.ok(costOf(all.group).triangles < 60_000, String(costOf(all.group).triangles));
});

test('a biotope stand is planted in its own kinds, with young trees under a wood of three storeys', () => {
  assert.deepEqual(['H1', 'H7', 'H12', 'E9', 'X1', undefined].map(standLetter), ['A', 'G', 'L', '9', undefined, undefined]);
  const low = { id: 'a', role: 'H7', structure: 3, ring: square(0, 0, 70, 70), point: [35, 35] }, tiny = { id: 'b', role: 'H5', ring: square(200, 0, 4, 4), point: [202, 2] }, walled = { id: 'c', role: 'H1', ring: square(300, 0, 4, 4), point: [302, 2] };
  const trees = standTrees([low, tiny, walled].map(stand => ({ ...stand, holes: [] })), [{ x: 10, z: 10 }], { clear: x => x < 299, letterAt: () => '.' });
  assert.ok(trees.filter(tree => containsPoint({ ring: low.ring, holes: [] }, [tree.x, tree.z])).length >= 18);
  assert.equal(trees.filter(tree => tree.x >= 200).length, 1);
  assert.ok(trees.every(tree => tree.low < 1 && tree.species >= 0 && tree.species < 6));
});

test('a bent stair follows its bend and a bent stand rises row behind row', () => {
  const arc = (radius, from = 0, to = Math.PI) => Array.from({ length: 13 }, (_, at) => { const turn = from + (to - from) * at / 12; return [Math.cos(turn) * radius, Math.sin(turn) * radius]; });
  const ring = [...arc(20), ...arc(17).reverse()];
  ring.push(ring[0]);
  // The ground climbs along the bend.
  const climb = (x, z) => Math.atan2(Math.max(0, z), x) * 3, stair = bentPlan({ ring, attrs: { STRU: 'SRD001' } }, climb);
  assert.ok(stair.levels.length > 50 && stair.levels.length < 70, String(stair.levels.length));
  for (const [step, [p, q]] of stair.lines.slice(0, -1).entries()) assert.ok(Math.abs(stair.levels[step][0] - climb((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)) < .5, String(step));
  const stand = bentPlan({ ring, attrs: { STRU: 'SRD002' } }, () => 4);
  assert.equal(stand.levels.length, 3);
  assert.ok(stand.levels.every((row, step) => !step || row.every((level, at) => level > stand.levels[step - 1][at] + .15)));
  assert.equal(bentPlan({ ring: square(0, 0, 20, 2) }, climb), undefined);
  const group = new THREE.Group(), tally = drain(recordSteps(group, tile([{ id: 'a', role: 'stairs', ring, point: [0, 18], attrs: { STRU: 'SRD001' } }]), { ground: climb, concrete: mats.concrete, land, detail: null }));
  assert.equal(tally.stairs.drawn, 1);
  const at = corners(group.children[0]);
  let tread = 0;
  for (let i = 0; i < at.length; i += 3) { const normal = at[i + 1].clone().sub(at[i]).cross(at[i + 2].clone().sub(at[i])); if (normal.y > normal.length() * .99 && group.children[0].geometry.attributes.color.getX(i) > .5) tread += normal.length() / 2; }
  assert.ok(Math.abs(tread - areaIs(ring)) < 2, `${tread} of ${areaIs(ring)}`);
});
