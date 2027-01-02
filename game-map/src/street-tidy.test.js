// 정본: [해가 다른 거리 기록 맞추기](../../design/TERRAIN-DATA-CANON.md#해가-다른-거리-기록-맞추기)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileFetch } from './file-fetch.js';
import { readJson } from './mapped/load-scene.js';
import { loadTile, loadTileIndex, tileScene } from './mapped/load-tiles.js';
import { containsAt } from './mapped/polygon-coverage.js';
import { tidyStreetSteps, withTidyStreets } from './mapped/street-tidy.js';
import { tileFrame } from './mapped/tile-index.js';
import { cityTileSteps } from './pixel-real/city-world.js';
import { crossingPaint } from './world-real/road-marks.js';
import { tileRecordSteps } from './world-real/tile-records.js';

const box = (x, z, w, d) => [[x, z], [x + w, z], [x + w, z + d], [x, z + d], [x, z]];
const shape = (id, ring, more) => ({ id, ring, holes: [], ...more });
const surface = (id, ring, role = 'sidewalk') => shape(id, ring, { role });
const zebra = (id, center, axis = [1, 0], lengthM = 12, widthM = 5) => shape(id, box(center[0] - lengthM / 2, center[1] - widthM / 2, lengthM, widthM), { center, axis, lengthM, widthM });
const mark = (type, ...points) => ({ type, points });
const tree = (id, x, z) => ({ id, source: 'street_trees', point: [x, z] });

/** 동서로 난 20m 차도(z -10..10)와 양옆 보도. */
function scene({ markings = [], crosswalks = [], trees = [], signals = [], surfaces = [], buildings = [] } = {}) {
  return {
    street: { roadSurfaces: [surface('street_objects/right_of_way/north', box(-100, -20, 200, 10)), surface('street_objects/right_of_way/south', box(-100, 10, 200, 10)), ...surfaces], crosswalks, signals },
    mobility: { bridges: [], roads: [{ id: 'r', role: 'primary', ring: box(-100, -10, 200, 20), holes: [], markings }] },
    structures: { buildings }, vegetation: { trees },
  };
}
const marks = data => data.mobility.roads[0].markings;
const length = ({ points }) => points.reduce((sum, [x, z], i) => i ? sum + Math.hypot(x - points[i - 1][0], z - points[i - 1][1]) : 0, 0);

test('교차로에서 서로 가로지르는 유도선은 지우고 나란한 차선은 둔다', () => {
  const guides = [mark('dashed', [-15, -6], [15, 6]), mark('dashed', [-15, 6], [15, -6])];
  const parallel = [mark('dashed', [40, -3], [70, -3]), mark('dashed', [40, 3], [70, 3])];
  const data = withTidyStreets(scene({ markings: [...guides, ...parallel] }));
  assert.deepEqual(marks(data), parallel);
});

test('끝끼리 이은 선과 25도보다 눕게 만나는 선은 가로지른 것이 아니다', () => {
  const joined = [mark('dashed', [0, 0], [20, 0]), mark('dashed', [20, 0], [20, 8])];
  const shallow = [mark('dashed', [40, 0], [80, 1]), mark('dashed', [40, 1], [80, 0])];
  assert.deepEqual(marks(withTidyStreets(scene({ markings: [...joined, ...shallow] }))), [...joined, ...shallow]);
});

test('60m가 넘는 차선은 가로지르는 자리 양쪽 12m만 비운다', () => {
  const lane = mark('dashed', [-50, 0], [50, 0]), median = mark('median', [0, -9], [0, 9]);
  const made = marks(withTidyStreets(scene({ markings: [lane, median] })));
  assert.deepEqual(made.filter(each => each.type === 'dashed').map(each => [each.points[0][0], each.points.at(-1)[0]]), [[-50, -12], [12, 50]]);
  assert.deepEqual(made.filter(each => each.type === 'median'), [median]);
});

test('노란 연석선은 가장자리 1m에서는 남고 5m에서는 잘린다', () => {
  const near = mark('yellow', [-10, -9], [10, -9]), far = mark('yellow', [-10, -5], [10, -5]);
  assert.deepEqual(marks(withTidyStreets(scene({ markings: [near, far] }))), [near]);
  // 30m를 넘는 기록은 6m까지 둔다.
  const long = mark('yellow', [-40, -5], [40, -5]);
  assert.deepEqual(marks(withTidyStreets(scene({ markings: [long] }))), [long]);
});

test('가장자리를 벗어난 끝만 자르고 6m보다 짧은 토막은 버린다', () => {
  const bent = mark('yellow', [-30, -9], [0, -9], [0, 0], [20, 0]);
  const made = marks(withTidyStreets(scene({ markings: [bent] })));
  assert.equal(made.length, 1);
  assert.deepEqual(made[0].points[0], [-30, -9]);
  assert.ok(length(made[0]) > 30 && length(made[0]) < 40);
  assert.deepEqual(marks(withTidyStreets(scene({ markings: [mark('yellow', [0, -9], [2, -9], [2, 0], [20, 0])] }))), []);
});

test('교통섬에 절반 넘게 올라간 횡단보도는 칠하지 않고 기록은 남긴다', () => {
  const island = surface('street_objects/square/1:0', box(-8, -10, 16, 20));
  const data = withTidyStreets(scene({ surfaces: [island], crosswalks: [zebra('on', [0, 0]), zebra('off', [40, 0])] }));
  assert.deepEqual(data.street.crosswalks.map(row => [row.id, Boolean(row.unpainted)]), [['on', true], ['off', false]]);
  let faces = 0;
  const batch = { triangle() { faces++; }, edges() {} };
  Array.from(crossingPaint(batch, batch, { roadSurfaces: [], crosswalks: [data.street.crosswalks[0]], humps: [] }, () => 0));
  assert.equal(faces, 0);
});

test('가로수: 횡단보도 위는 없애고 차도 가장자리는 보도로 옮기고 한가운데는 없앤다', () => {
  const data = withTidyStreets(scene({
    crosswalks: [zebra('x', [0, 0])], markings: [mark('median', [20, 0], [60, 0])],
    surfaces: [surface('street_objects/ngii-fill/1', box(-70, -10, 10, 10), 'road_surface')],
    trees: [tree('crossing', 0, 0), tree('kerb', 30, -8), tree('median', 40, 1), tree('middle', 80, 0), tree('footway', 80, -15), tree('pit', -65, -5), { id: 'forest', source: 'forest', point: [0, 0] }],
  }));
  const made = Object.fromEntries(data.vegetation.trees.map(each => [each.id, each.point]));
  assert.deepEqual(Object.keys(made).sort(), ['footway', 'forest', 'kerb', 'median', 'pit']);
  assert.ok(made.kerb[1] < -10 && made.kerb[1] > -11.2, String(made.kerb));
  assert.deepEqual([made.median, made.footway, made.pit], [[40, 1], [80, -15], [-65, -5]]);
});

test('횡단보도에 걸친 지하철 출입구는 길을 따라 비켜서고 받은 행은 그대로다', () => {
  const row = { id: 'e', role: 'subway_entrance', point: [0, -12], toRoad: [0, 1] };
  const data = withTidyStreets(scene({ signals: [row], crosswalks: [zebra('x', [0, -12], [1, 0], 6, 4)] }));
  const [moved] = data.street.signals;
  assert.equal(moved.point[1], -12);
  assert.ok(Math.abs(moved.point[0]) >= 6 && Math.abs(moved.point[0]) <= 8, String(moved.point));
  assert.deepEqual(row.point, [0, -12]);
});

test('두 번 맞춰도 결과가 같고, 포장 기록이 없으면 건드리지 않는다', () => {
  const data = withTidyStreets(scene({ crosswalks: [zebra('x', [0, 0])], trees: [tree('kerb', 30, -8)], markings: [mark('dashed', [-50, 5], [50, 5]), mark('median', [30, -9], [30, 9]), mark('yellow', [-30, -9], [0, -9], [0, 0], [20, 0])] }));
  const once = JSON.stringify(data);
  assert.equal(JSON.stringify(withTidyStreets(data)), once);
  const bare = scene({ markings: [mark('yellow', [0, 0], [20, 0])] });
  bare.street.roadSurfaces = [];
  assert.equal(marks(withTidyStreets(bare)).length, 1);
});

// 아래는 검토 화면에 찍힌 두 조각(종로 -13_-2, 강남 -9_7)의 실제 기록이다.
const base = new URL('../public/cities/seoul/', import.meta.url).href, here = new URL('./world-real/', import.meta.url);
const record = name => { try { return JSON.parse(readFileSync(new URL(name, here))); } catch (error) { if (error.code === 'ENOENT') return undefined; throw error; } };
const index = await loadTileIndex(base, { fetcher: fileFetch });
const bridges = record('bridges.json'), deckRoads = record('deck-roads.json'), roadPaving = record('road-paving.json'), tunnelPaving = record('tunnel-paving.json'), tunnels = record('tunnel-records.json');
const recordsOf = id => ({ viaducts: record(`viaducts/${id}.json`), paving: tunnelPaving[id], tunnels: tunnels[id], bridges: { ...bridges[id], roads: deckRoads[id] }, roads: roadPaving[id] });
const packed = new Map();
async function layers(id) {
  if (!packed.has(id)) packed.set(id, (await loadTile(base, index, id, { fetcher: fileFetch })).bytes);
  return Object.fromEntries(Object.entries(packed.get(id)).map(([name, bytes]) => { const read = readJson(bytes); return [name, read.schemaVersion ? read : read.data]; }));
}
const drain = steps => { for (;;) { const { done, value } = steps.next(); if (done) return value; } };

/** 3D 페이지가 조각을 여는 차례(world-real/tile-records.js)를 그대로 밟는다. */
async function solid(id) {
  const records = recordsOf(id), tile = { id, data: tileScene(index, id, await layers(id)), entries: {} };
  const files = { loadViaducts: () => records.viaducts, loadTunnelPaving: () => records.paving, loadTunnelRecords: () => records.tunnels, loadBridges: () => records.bridges, loadRoadPaving: () => records.roads };
  drain(tileRecordSteps(tile, { files, grid: index.grid, draft: () => undefined }));
  return tile.data;
}
/** 2D 지도가 조각을 여는 차례(pixel-real/city-world.js). */
async function flat(id) {
  const frame = tileFrame(index, 'jongno');
  return drain(cityTileSteps(index, frame, id, await layers(id), { seoul: true, records: recordsOf(id) }));
}

const jongno = await solid('-13_-2'), gangnam = await solid('-9_7');
const raw = { jongno: tileScene(index, '-13_-2', await layers('-13_-2')), gangnam: tileScene(index, '-9_7', await layers('-9_7')) };
const allMarks = data => data.mobility.roads.flatMap(road => road.markings ?? []);
const treeIds = data => new Set(data.vegetation.trees.map(each => each.id));
const byId = (list, part) => list.find(row => row.id.includes(part));

test('종로: 횡단보도와 차도의 가로수 네 그루가 없어진다', () => {
  for (const id of ['224101', '224102', '224104', '1937']) {
    assert.ok(treeIds(raw.jongno).has('street_trees/' + id), id);
    assert.ok(!treeIds(jongno).has('street_trees/' + id), id);
  }
  const painted = jongno.street.crosswalks.filter(row => !row.unpainted);
  for (const { source, point } of jongno.vegetation.trees) if (source === 'street_trees') assert.ok(!painted.some(row => containsAt(row, ...point)), String(point));
});

test('종로: 교통섬 위 횡단보도 26451은 칠하지 않고, 떠 있던 노란 선은 없다', () => {
  assert.equal(byId(jongno.street.crosswalks, '/26451:').unpainted, true);
  assert.equal(byId(jongno.street.crosswalks, '/18720:').unpainted, undefined);
  const floating = data => allMarks(data).filter(each => each.type === 'yellow' && each.points.some(([x, z]) => Math.hypot(x + 283.59, z - 167.44) < 1) && each.points.some(([x, z]) => Math.hypot(x + 263.62, z - 167.38) < 1));
  assert.equal(floating(raw.jongno).length, 1);
  assert.equal(floating(jongno).length, 0);
});

/** 상자 안에서 25도 넘게 만나는 점선 쌍의 수. */
function crossings(data, [west, north, east, south]) {
  const segments = allMarks(data).filter(each => each.type === 'dashed').flatMap(each => each.points.slice(1).map((b, i) => [each.points[i], b, each]));
  let count = 0;
  for (const [a, b, own] of segments) for (const [c, d, other] of segments) {
    if (own === other) continue;
    const ux = b[0] - a[0], uz = b[1] - a[1], vx = d[0] - c[0], vz = d[1] - c[1], cross = ux * vz - uz * vx;
    if (Math.abs(cross) < Math.sin(25 * Math.PI / 180) * Math.hypot(ux, uz) * Math.hypot(vx, vz)) continue;
    const t = ((c[0] - a[0]) * vz - (c[1] - a[1]) * vx) / cross, s = ((c[0] - a[0]) * uz - (c[1] - a[1]) * ux) / cross;
    const x = a[0] + ux * t, z = a[1] + uz * t;
    if (t > .05 && t < .95 && s > .05 && s < .95 && x > west && x < east && z > north && z < south) count++;
  }
  return count;
}

test('강남: 교차로의 유도선 아홉 개가 없어지고 들어오는 차선은 남는다', () => {
  const junction = [320, -470, 400, -340];
  assert.ok(crossings(raw.gangnam, junction) > 0);
  assert.equal(crossings(gangnam, junction), 0);
  const kept = new Set(allMarks(gangnam).map(each => JSON.stringify(each)));
  const gone = allMarks(raw.gangnam).filter(each => each.type === 'dashed' && !kept.has(JSON.stringify(each)) && each.points.every(([x, z]) => x > 320 && x < 400 && z > -470 && z < -340));
  assert.equal(gone.length, 9);
  assert.ok(gone.every(each => length(each) <= 60));
  assert.ok(allMarks(gangnam).filter(each => each.type === 'dashed').length > 100);
});

test('강남: 지하철 출입구 3106206003은 횡단보도 18848을 비켜선다', () => {
  const crossing = byId(gangnam.street.crosswalks, '/18848:'), entrance = data => byId(data.street.signals, '3106206003');
  const covers = ({ point: [x, z], toRoad: [dx, dz] }) => {
    const n = Math.hypot(dx, dz);
    for (let u = -3.1; u <= 3.1; u += .31) for (let v = -1.7; v <= 1.7; v += .34) if (containsAt(crossing, x + dz / n * u + dx / n * v, z - dx / n * u + dz / n * v)) return true;
    return false;
  };
  assert.ok(covers(entrance(raw.gangnam)));
  assert.ok(!covers(entrance(gangnam)));
});

test('을지로3가: 투입한 전차의 차체 자리에 섰던 가로수 126127은 맞춘 자료에 없다', async () => {
  const id = '-12_-1', yaw = -1.5103, sin = Math.sin(yaw), cos = Math.cos(yaw);
  /** 차체 범위(battle/street-knock.js 의 `under`). 전차는 조각의 (4.58, -347.58)에 선다. */
  const inHull = ({ point: [x, z] }) => {
    const dx = x - 4.58, dz = z + 347.58, lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
    return Math.abs(lx) < (lz > 2.8 ? 3.6 : 6.2) + .3 && lz > -7.2 && lz < 8.6;
  };
  const before = tileScene(index, id, await layers(id)).vegetation.trees.filter(inHull).map(each => each.id);
  assert.ok(before.some(each => each.includes('126127')), before.join());
  assert.deepEqual((await solid(id)).vegetation.trees.filter(inHull).map(each => each.id), []);
});

test('2D와 3D는 같은 차선, 가로수, 횡단보도, 출입구를 그린다', async () => {
  for (const [id, page] of [['-13_-2', jongno], ['-9_7', gangnam]]) {
    const { data, world } = await flat(id);
    assert.deepEqual(allMarks(data), allMarks(page), id);
    assert.deepEqual(data.vegetation.trees, page.vegetation.trees, id);
    assert.deepEqual(data.street.crosswalks, page.street.crosswalks, id);
    assert.deepEqual(data.street.signals, page.street.signals, id);
    assert.ok(world);
  }
});

test('실제 조각은 5ms 안팎의 토막으로 나뉘고 두 번 걸어도 같다', () => {
  for (const data of [jongno, gangnam]) {
    const once = JSON.stringify([allMarks(data), data.vegetation.trees, data.street.crosswalks, data.street.signals]);
    let steps = 0;
    for (const work = tidyStreetSteps(data); !work.next().done;) steps++;
    assert.ok(steps > 20, String(steps));
    assert.equal(JSON.stringify([allMarks(data), data.vegetation.trees, data.street.crosswalks, data.street.signals]), once);
  }
});

test('화면에 차도로 그리지 않는 길(recorded)과 블록 골목의 폭에 선 가로수는 그대로 둔다', () => {
  for (const flag of ['recorded', 'block']) {
    const data = scene({ trees: [tree('t', 0, 0)] });
    data.mobility.roads[0][flag] = true;
    assert.deepEqual(withTidyStreets(data).vegetation.trees.map(each => each.point), [[0, 0]], flag);
  }
});

test('포장 기록으로 칠하는 길(recorded)에서는 차선 1m, 중앙선 없는 길 가운데 1.5m 안의 가로수만 옮기거나 지운다', () => {
  const paving = surface('street_objects/ngii-road/1:0', box(-100, -10, 200, 20), 'road_surface');
  const data = scene({
    surfaces: [paving], markings: [mark('dashed', [-100, -7], [100, -7]), mark('median', [20, 0], [60, 0])],
    trees: [tree('lane', 0, -7.7), tree('centre', -40, 1), tree('median', 40, 1), tree('beside', 0, 5), tree('footway', 0, -15)],
  });
  Object.assign(data.mobility.roads[0], { recorded: true, centerlines: [[[-100, 0], [100, 0]]] });
  const made = Object.fromEntries(withTidyStreets(data).vegetation.trees.map(each => [each.id, each.point]));
  assert.deepEqual(Object.keys(made).sort(), ['beside', 'footway', 'lane', 'median']);
  assert.ok(made.lane[1] < -10 && made.lane[1] > -11.2, String(made.lane));
  assert.deepEqual([made.median, made.beside, made.footway], [[40, 1], [0, 5], [0, -15]]);
});

test('지하철 출입구는 나무와 가로등이 겹치지 않는 자리로 비켜선다', () => {
  const row = { id: 'e', role: 'subway_entrance', point: [0, -12], toRoad: [0, 1] };
  const data = scene({ signals: [row], crosswalks: [zebra('x', [0, -12], [1, 0], 6, 4)] });
  data.street.lamps = [{ point: [8, -12] }];
  const [moved] = withTidyStreets(data).street.signals;
  assert.ok(moved.point[0] <= -6, String(moved.point));
});

test('서울 -4_4: 차선 옆 가로수 189799는 차로에 남지 않는다', async () => {
  const before = tileScene(index, '-4_4', await layers('-4_4')).vegetation.trees.find(each => each.id === 'street_trees/189799');
  const made = (await solid('-4_4')).vegetation.trees.find(each => each.id === 'street_trees/189799');
  assert.ok(before);
  assert.notDeepEqual(made?.point, before.point);
});
