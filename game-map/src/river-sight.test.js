import test from 'node:test';
import assert from 'node:assert/strict';
import { mirrorPace, riverSight } from './world-real/river-sight.js';

const fakeGl = () => {
  const gl = { ANY_SAMPLES_PASSED_CONSERVATIVE: 1, QUERY_RESULT_AVAILABLE: 2, QUERY_RESULT: 3, made: 0, open: 0, passed: true, ready: true,
    createQuery: () => ({ id: ++gl.made }), deleteQuery: () => { gl.made--; },
    beginQuery(_, query) { assert.equal(gl.open++, 0); query.passed = gl.passed; }, endQuery() { gl.open--; },
    getQueryParameter: (query, what) => what === 2 ? gl.ready : query.passed };
  return gl;
};
const cameraAt = x => ({ position: { x, y: 10, z: 0 } });
const setup = () => {
  const gl = fakeGl(), sight = riverSight(gl), camera = cameraAt(0), mesh = { onBeforeRender() { mesh.ready = true; } };
  sight.watch(mesh);
  const frame = (at = camera, away = 0) => { const seen = sight.seen(at, away); mesh.onBeforeRender(null, null, at); mesh.onAfterRender(null, null, at); return seen; };
  return { gl, sight, camera, mesh, frame };
};

test('건물에 가린 강은 거울을 쉬게 하고, 다시 보이면 바로 그린다', () => {
  const { gl, mesh, frame } = setup();
  assert.equal(frame(), true);
  assert.equal(mesh.ready, true);
  assert.equal(mesh.renderOrder, 1);
  gl.passed = false;
  const answers = Array.from({ length: 30 }, () => frame());
  assert.ok(answers.slice(0, 10).every(Boolean));
  assert.ok(answers.slice(14).every(seen => !seen));
  gl.passed = true;
  frame();
  assert.equal(frame(), true);
});

test('카메라가 바뀌거나 건너뛰거나 강이 시야각에 다시 들면 답을 기다리지 않고 거울을 그린다', () => {
  const { gl, sight, camera, frame } = setup();
  gl.passed = false;
  for (let i = 0; i < 30; i++) frame();
  assert.equal(sight.seen(camera), false);
  camera.position.x = 100;
  assert.equal(frame(), true);
  for (let i = 0; i < 30; i++) frame();
  assert.equal(frame(cameraAt(100)), true);
  for (let i = 0; i < 30; i++) frame(camera);
  sight.away();
  assert.equal(frame(camera), true);
});

test('다른 카메라가 그린 강은 묻지 않고, 답이 늦어 물을 자리가 없으면 보인다고 본다', () => {
  const { gl, sight, camera, mesh, frame } = setup();
  frame();
  mesh.onBeforeRender(null, null, cameraAt(5));
  assert.equal(gl.open, 0);
  mesh.onAfterRender();
  gl.passed = false;
  gl.ready = false;
  for (let i = 0; i < 60; i++) frame();
  assert.equal(sight.seen(camera), true);
  sight.dispose();
  assert.equal(gl.made, 0);
});

test('가까운 강은 매 프레임, 먼 강은 여섯 프레임에 한 번 거울을 그린다', () => {
  assert.deepEqual([0, 39, 40, 139, 140, 700].map(mirrorPace), [1, 1, 3, 3, 6, 6]);
  const { camera, frame } = setup();
  frame();
  const drawn = away => Array.from({ length: 60 }, () => frame(camera, away)).filter(Boolean).length;
  assert.equal(drawn(10), 60);
  assert.equal(drawn(120), 20);
  assert.equal(drawn(400), 10);
  camera.position.x += 100;
  assert.equal(frame(camera, 400), true);
});

test('건물에 가렸다가 드러난 강은 먼 강이어도 처음 열한 장을 모두 그린다. 화소가 늦게 나와도 옛 거울이 비치지 않는다', () => {
  for (const [covered, first] of [[true, 11], [false, 2]]) {
    const { gl, sight, camera, frame } = setup();
    for (let i = 0; i < 30; i++) sight.away(covered);
    const answers = Array.from({ length: 11 }, () => frame(camera, 400));
    assert.equal(answers.filter(Boolean).length, first, String(covered));
    assert.equal(answers[0], true);
    const later = Array.from({ length: 60 }, () => frame(camera, 400));
    assert.equal(later.filter(Boolean).length, 10, '그 뒤에는 거리의 차례로 돌아간다');
    gl.passed = false;
    for (let i = 0; i < 30; i++) frame(camera, 400);
    assert.equal(frame(camera, 400), false);
  }
});
