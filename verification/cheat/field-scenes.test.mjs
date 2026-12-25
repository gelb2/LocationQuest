import assert from 'node:assert/strict';
import test from 'node:test';
import { checkDeploy, checkRails, checkReturn, railWays, readWalkers, shaderFault, walkerSpots, walkersAway } from './field-scenes.mjs';

const box = (x, z, w, d) => ({ x, z, w, d });
const gap = (b, x, z) => Math.hypot(Math.max(0, Math.abs(x - b.x) - b.w / 2), Math.max(0, Math.abs(z - b.z) - b.d / 2));
function world({ walls = [], people = [], high = 8, crowded = true } = {}) {
  const halt = { ...box(0, 0, 8, 8), id: 'halt/0/0', over: true, state: 'intact', baseY: high };
  const spans = [0, 32].map(x => ({ ...box(x, 0, 32, 10), isDeck: true, state: 'intact', topAt: () => high }));
  // 자리 하나는 늘 비워 둔다. 보이지 않는 자리는 읽지 않아야 한다.
  const crowd = { isBatchedMesh: true, name: 'Walkers', visible: people.length > 0, instanceCount: people.length + 1, matrixWorld: { clone: () => ({ elements: [] }) },
    getVisibleAt: i => i < people.length, getMatrixAt: i => ({ elements: Object.assign(Array(16).fill(0), { 12: people[i][0], 14: people[i][1] }) }) };
  // 전투 묶음에는 보행자가 없다. 지도 장면에서만 찾아야 한다.
  const scene = { traverse: each => each({ name: 'Argos' }) }, map = { traverse: each => { each({ name: 'Walkers', isInstancedMesh: true }); if (crowded) each(crowd); } };
  const tile = { id: 't', state: 'built', offset: [0, 0], halts: [halt], decks: [{ strip: { rail: 1 }, spans }], piers: [] };
  const all = [...walls.map(each => ({ ...each, state: 'intact' })), halt, ...spans];
  const field = { tiles: new Map([['t', tile]]), land: () => 0, water: () => 0, ready2: () => true, gap, near: (x, z, reach) => all.filter(b => gap(b, x, z) < reach) };
  globalThis.window = { __battle: { field, scene, world: { scene: map }, tankRoot: { position: { x: 0, y: 0, z: 0 } } } };
}
test('고가역 밑으로 곧게 지날 길과 선로를 따라 달릴 자리를 고른다', () => {
  world();
  const { under, above } = railWays('t');
  assert.deepEqual([under.halt, under.high, above.y, above.at], ['halt/0/0', 8, 8, [0, 0]]);
  assert.ok(Math.abs(above.yaw - Math.PI / 2) < 1e-9);
  world({ walls: [box(0, 14, 200, 4), box(0, -14, 200, 4)] });
  assert.ok(Math.abs(Math.sin(railWays('t').under.yaw)) > .99, '벽 사이로는 벽과 나란히 간다');
  world({ walls: [box(12, 0, 4, 90), box(-12, 0, 4, 90), box(0, 14, 90, 4)] });
  assert.equal(railWays('t').under, undefined);
  world({ high: 3 });
  assert.deepEqual([railWays('t').under, railWays('t').above], [undefined, undefined]);
});
test('그린 사람만 읽고, 벽에 붙지 않은 자리를 사람 5m 옆에서 고른다', () => {
  world({ people: [[90, 90], [40, 40], [42, 40]] });
  const people = readWalkers(), spots = walkerSpots(people);
  assert.deepEqual(people, [[90, 90], [40, 40], [42, 40]]);
  assert.deepEqual(spots.map(({ person }) => person), [[40, 40], [90, 90]]);
  assert.ok(spots.every(({ at, person }) => Math.abs(Math.hypot(at[0] - person[0], at[1] - person[1]) - 5) < 1e-9));
  world({ people: [[40, 40]], walls: [box(40, 40, 60, 60)] });
  assert.deepEqual(walkerSpots(readWalkers()), []);
  world();
  assert.deepEqual(readWalkers(), []);
  world({ crowded: false });
  assert.equal(readWalkers(), undefined);
  assert.deepEqual(walkersAway([[3, 0], [0, 14], [60, 0]], [0, 0]), { drawn: 3, nearest: 3, around: 1 });
  assert.deepEqual(walkersAway([], [0, 0]), { drawn: 0, nearest: null, around: 0 });
});
test('막히거나 떨어지거나 비키지 않으면 실패한다', () => {
  const good = { under: { metres: 39, under: 9, high: .3, pushed: 0 }, above: { metres: 16, low: 7 }, people: { looks: [{ before: 5, drawn: 0, nearest: null, around: 0 }, { before: 5, drawn: 4, nearest: 12, around: 2 }] }, radio: { open: 1, close: 1 } };
  checkRails(good);
  for (const bad of [{ under: { ...good.under, metres: 10 } }, { under: { ...good.under, high: 8 } }, { above: { metres: 16, low: 0 } },
    { people: { looks: [{ before: 5, drawn: 4, nearest: 5, around: 2 }] } }, { people: { looks: [{ before: 5, drawn: 4, nearest: 40, around: 0 }] } }, { people: { looks: [] } }, { radio: { open: 1, close: 0 } }]) assert.throws(() => checkRails({ ...good, ...bad }));
});
test('뒤로 가기로 전투가 살아나거나 예약 사격이 남으면 실패한다', () => {
  const good = { first: { clock: 9, shots: 3 }, out: { battle: false, address: false, clock: 10 }, back: { battle: false, address: false, clock: 10 }, again: { same: true, clock: 20, shots: 8, lift: 0, queue: 0, errors: [] } };
  checkReturn(good);
  for (const bad of [{ back: { ...good.back, battle: true } }, { back: { ...good.back, clock: 14 } }, { out: { ...good.out, address: true } },
    { again: { ...good.again, queue: 2 } }, { again: { ...good.again, same: false } }]) assert.throws(() => checkReturn({ ...good, ...bad }));
});
test('탐색에서 투입할 때 로딩 막이 뜨거나 페이지를 새로 열거나 셰이더 오류가 나면 실패한다', () => {
  const good = { reloaded: false, curtains: [], shaders: [], clock: 2 };
  checkDeploy(good);
  for (const bad of [{ reloaded: true }, { curtains: ['전투를 준비합니다'] }, { shaders: ['x'] }, { clock: 0 }]) assert.throws(() => checkDeploy({ ...good, ...bad }));
  for (const text of ['THREE.THREE.WebGLProgram: Shader Error 0 - VALIDATE_STATUS false', '전투 셰이더 링크 오류', 'Error: 지도 3D 재질을 컴파일할 수 없습니다.']) assert.match(text, shaderFault);
  assert.doesNotMatch('GPU stall due to ReadPixels', shaderFault);
});
