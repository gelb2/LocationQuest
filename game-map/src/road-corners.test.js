// 정본: [길과 건물 1층](../../design/GRAPHICS-RENDERING-CANON.md#길과-건물-1층)
// 차선과 경계석이 꺾인 자리의 마이터·베벨.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mitre } from './world-real/corner-join.js';
import { GeometryBatch } from './world-real/geometry.js';
import { roadEdges } from './world-real/road-edges.js';
import { paintLine } from './world-real/roads.js';
import { drain } from './world-real/steps.js';

const width = .3, half = width / 2, long = 10;
/** 메시의 세모마다 세 점. */
function faces(array) {
  return Array.from({ length: array.length / 9 }, (_, i) => [0, 3, 6].map(k => [array[i * 9 + k], array[i * 9 + k + 1], array[i * 9 + k + 2]]));
}
const area = ([a, b, c]) => {
  const u = b.map((value, i) => value - a[i]), v = c.map((value, i) => value - a[i]);
  return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
};
function painted(line, dash, off) {
  const batch = new GeometryBatch({ textured: false, paint: { userData: { thin: true } } });
  paintLine(batch, line, () => 0, width, dash, off);
  const normals = batch.normals.view, across = batch.acrossValues.view;
  assert.ok([...batch.vertices].every(Number.isFinite));
  assert.equal(across.length / 4, batch.vertices.length / 3);
  // 모든 세모가 획과 같은 쪽으로 감긴다.
  for (let i = 1; i < normals.length; i += 4) assert.equal(normals[i], -127);
  return { faces: faces(batch.vertices), across };
}
const bend = degrees => [[0, 0], [long, 0], [long + long * Math.cos(degrees * Math.PI / 180), long * Math.sin(degrees * Math.PI / 180)]];
const near = (list, [x, z], radius) => list.flat().filter(p => Math.hypot(p[0] - x, p[2] - z) < radius);
const distinct = points => new Set(points.map(p => `${p[0].toFixed(4)},${p[2].toFixed(4)}`)).size;

test('마이터 벡터는 96.4° 까지이고 안쪽 물림이 짧은 변의 절반을 넘지 않는다', () => {
  const into = [9, 9];
  assert.ok(mitre(into, 0, -1, 1, 0, .2, 10));
  assert.deepEqual(into.map(Math.abs), [1, 1]);
  assert.ok(!mitre(into, 0, 1, 0, -1, .2, 10) && !mitre(into, 1, 0, Math.cos(2), Math.sin(2), .2, 10) && !mitre(into, 0, -1, 1, 0, .42, .5));
});

test('20°·60°·90° 로 꺾인 차선은 두 변이 꼭짓점 둘을 함께 쓴다', () => {
  for (const degrees of [20, 60, 90, -20, -90]) {
    const { faces: made, across } = painted(bend(degrees));
    assert.equal(made.length, 12);
    const joint = near(made, [long, 0], 1);
    assert.equal(distinct(joint), 2, `${degrees}°`);
    for (const p of joint) assert.ok(Math.hypot(p[0] - long, p[2]) <= 1.5 * half + 1e-5);
    // 같은 꼭짓점은 같은 방향으로 넓힌다.
    const ways = new Map();
    made.flat().forEach((p, i) => { if (Math.hypot(p[0] - long, p[2]) > 1) return; const key = `${p[0].toFixed(4)},${p[2].toFixed(4)}`, way = `${Math.abs(across[i * 4])},${Math.abs(across[i * 4 + 2])}`; assert.equal(ways.get(key) ?? way, way); ways.set(key, way); });
    for (const face of made) assert.ok(area(face) > 1e-6);
  }
});

test('120°·170° 는 바깥쪽 삼각형 하나로 막는다', () => {
  for (const degrees of [120, 170, -120, -170]) {
    const { faces: made } = painted(bend(degrees));
    assert.equal(made.length, 13, `${degrees}°`);
    for (const face of made) assert.ok(area(face) > 1e-6);
    const wedge = made.find(face => face.filter(p => p[0] === long && p[2] === 0).length === 1);
    assert.ok(wedge, '가운데 점을 쓰는 삼각형');
    // 앞 획의 끝과 다음 획의 처음에 있는 점을 그대로 잇는다.
    const strokes = made.filter(face => face !== wedge).flat();
    for (const p of wedge) if (p[0] !== long || p[2] !== 0) assert.ok(strokes.some(q => Math.hypot(p[0] - q[0], p[2] - q[2]) < 1e-5));
  }
});

test('점선의 빈칸과 칠하지 않는 자리에는 베벨이 없고, 되돌아가는 선과 겹친 점은 NaN 을 만들지 않는다', () => {
  assert.equal(painted(bend(120), [3, 20]).faces.length, painted([[0, 0], [long, 0]], [3, 20]).faces.length);
  assert.equal(painted(bend(120), undefined, (x, z) => Math.hypot(x - long, z) < 1).faces.length % 2, 0);
  assert.equal(painted([[0, 0], [long, 0], [0, 0]]).faces.length, 12);
  assert.equal(painted([[0, 0], [long, 0], [long, .005], [long, long]]).faces.length, painted(bend(90)).faces.length);
  assert.equal(painted([[0, 0], [long, 0], [2 * long, 0]]).faces.length, 12);
});

test('마이터 물림보다 짧게 남은 점선 토막도 뒤집히지 않는다', () => {
  // 점선의 끝과 처음이 꺾인 점에서 1~5cm 안에 놓인다. painted 가 감는 방향을 본다.
  for (const rest of [.01, .03, .05]) for (const dash of [[long + rest, 2 * long], [long - rest, long]]) for (const face of painted(bend(90), dash).faces) assert.ok(area(face) > 1e-6);
});

const ring = points => [...points, points[0]];
function kerbs(footway, { crosswalks = [], box } = {}) {
  const outer = ring([[-20, -20], [60, -20], [60, 60], [-20, 60]]), made = [];
  const street = { roadSurfaces: [{ role: 'sidewalk', ring: ring(footway), holes: [] }, { role: 'carriageway', ring: outer, holes: [ring(footway)] }], crosswalks, fences: [] };
  const steps = roadEdges({ mobility: { roads: [], bridges: [] }, street, surface: { water: [] } }, () => 0);
  for (const part of box ?? [undefined]) drain(steps({ add: mesh => made.push(mesh) }, { kerb: {}, fixtures: {} }, part));
  const all = made.filter(mesh => mesh.name === 'Road kerbs').flatMap(mesh => faces(mesh.geometry.attributes.position.array));
  for (const face of all) assert.ok(face.flat().every(Number.isFinite) && area(face) > 1e-7, JSON.stringify(face));
  return all;
}
const edges = footway => footway.map((a, i) => { const b = footway[(i + 1) % footway.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]); });
const stones = footway => edges(footway).reduce((sum, length) => sum + (length < .15 ? 0 : Math.ceil(length / 3)), 0);
const ell = [[0, 0], [30, 0], [30, 15], [15, 15], [15, 30], [0, 30]];

test('경계석의 볼록·오목 90° 모서리는 단면 네 점을 함께 쓰고 삼각형이 늘지 않는다', () => {
  const made = kerbs(ell);
  assert.equal(made.length, stones(ell) * 6);
  // 모서리마다 두 돌의 단면이 마이터 선 위의 같은 네 점이다.
  for (const [x, z] of ell) {
    const section = near(made, [x, z], .7);
    assert.equal(distinct(section), 4, `${x},${z}`);
    for (const p of section) assert.ok(Math.abs(Math.abs(p[0] - x) - Math.abs(p[2] - z)) < 1e-4, `${x},${z}: ${p}`);
  }
});

test('급한 모서리와 짧은 변은 베벨 면 둘(삼각형 4개)로 잇는다', () => {
  const triangle = [[0, 0], [30, 0], [15, 30 * Math.sin(Math.PI / 3)]];
  assert.equal(kerbs(triangle).length, stones(triangle) * 6 + 3 * 4);
  // 10cm 변은 돌을 놓지 않고, 그 양쪽 돌을 잇는다.
  const chamfer = [[0, 0], [29.93, 0], [30, .07], [30, 30], [0, 30]];
  assert.equal(kerbs(chamfer).length, stones(chamfer) * 6 + 4);
  // 15cm 아래의 변이 이어져 30cm 넘게 벌어진 자리는 끊는다.
  const cut = [[0, 0], [29.7, 0], [29.8, .03], [29.9, .1], [29.97, .2], [30, .3], [30, 30], [0, 30]];
  assert.equal(kerbs(cut).length, stones(cut) * 6);
});

test('횡단보도에서 끊긴 끝은 잇지 않고, 칸으로 나눠 지어도 같은 삼각형이다', () => {
  const crosswalks = [{ ring: ring([[27, -3], [33, -3], [33, 3], [27, 3]]), holes: [] }], made = kerbs(ell, { crosswalks });
  assert.ok(made.length < kerbs(ell).length && made.length % 6 === 0);
  assert.equal(near(made, [30, 0], 1.5).length, 0);
  const inf = Infinity, quarters = [[-inf, -inf, 15, 15], [15, -inf, inf, 15], [-inf, 15, 15, inf], [15, 15, inf, inf]];
  for (const footway of [ell, [[0, 0], [30, 0], [15, 30 * Math.sin(Math.PI / 3)]]]) {
    const keys = list => list.map(face => face.flat().map(value => value.toFixed(3)).join()).sort();
    assert.deepEqual(keys(kerbs(footway, { box: quarters })), keys(kerbs(footway)));
  }
});
