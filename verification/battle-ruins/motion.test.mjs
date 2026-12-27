// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
import test from 'node:test';
import assert from 'node:assert/strict';
import { attachUploads, checkDrive } from './motion.mjs';
import { timers } from './timers.mjs';

function glTest() {
  const a = new Float32Array(32), b = new Uint16Array(15), wall = { geometry: { attributes: {}, index: { array: b } } };
  const matrix = { array: a, addUpdateRange(offset, count) { this.range = [offset, count]; } };
  const slot = { set: { mesh: { visible: true, count: 2, instanceMatrix: matrix } } };
  const data = { scraps: [null, slot, slot], cuts: [] };
  const calls = [];
  const gl = { bufferData(...args) { calls.push(args); }, bufferSubData(...args) { calls.push(args); } };
  const log = { gl };
  globalThis.window = { __still: log, __fell: [{ rubbleMesh: { userData: data } }],
    __battle: { scene: { getObjectByName: n => n === 'Ruin walls' ? wall : null } } };
  return { a, b, gl, log, matrix, calls };
}

test('실제 WebGL 호출만 세며 오프셋과 길이는 원소 수, 범위를 생략하면 남은 전체다', () => {
  const { a, b, gl, log, matrix, calls } = glTest();
  const hidden = new Float32Array(16);
  window.__fell[0].rubbleMesh.userData.scraps[1].set.lent = [{ count: 0, visible: true, instanceMatrix: { array: hidden } }];
  const sources = attachUploads();
  assert.equal(sources.matrices, 2);
  assert.equal(sources.walls, 1);
  assert.deepEqual(matrix.range, [0, 16]);
  assert.equal(matrix.needsUpdate, true);
  gl.bufferSubData(1, 0, a);
  const row = {};
  log.track.begin(row, 101);
  gl.bufferSubData(1, 4, a, 3, 4);
  gl.bufferSubData(1, 0, a.subarray(3, 11), 2, 0);
  gl.bufferSubData(1, 0, hidden);
  gl.bufferSubData(1, 0, b, 3);
  gl.bufferData(1, b, 2, 6, 2);
  gl.bufferData(1, new ArrayBuffer(11), 2);
  gl.bufferData(1, 2048, 2); // 할당만 한 바이트는 전송에 넣지 않는다.
  gl.bufferSubData(1, 0, new DataView(new ArrayBuffer(13), 2, 9));
  log.track.end();
  gl.bufferSubData(1, 0, a);
  assert.equal(row.matrixBytes, 104);
  assert.equal(row.matrixWrites, 3);
  assert.equal(row.wallBytes, 28);
  assert.equal(row.wallWrites, 2);
  assert.equal(row.bytes, 152);
  assert.equal(row.writes, 7);
  assert.equal(calls.length, 10);
  assert.equal(calls[1][2], a);
  assert.deepEqual(calls[1].slice(3), [3, 4]);
  delete globalThis.window;
});

test('갤럭시에 GPU 타이머가 없으면 계산과 호출 수는 재고 GPU 시간은 쓰지 않는다', async () => {
  class Fake {
    getExtension() { return null; }
    drawArrays() {}
  }
  globalThis.WebGL2RenderingContext = Fake;
  globalThis.window = { requestAnimationFrame: fn => fn(1) };
  try {
    await timers({ addInitScript: f => f() });
    const L = window.__still;
    L.gl = new Fake();
    L.rows = [];
    L.cpuOnly = true;
    window.requestAnimationFrame(() => L.gl.drawArrays(4, 0, 3));
    assert.equal(L.rows.length, 1);
    assert.equal(L.rows[0].t, 1);
    assert.equal(L.rows[0].d, 1);
    assert.equal(L.rows[0].gpu, undefined);
    assert.ok(Number.isFinite(L.rows[0].w));
    assert.equal(L.wait.length, 0);
  } finally {
    delete globalThis.WebGL2RenderingContext;
    delete globalThis.window;
  }
});

export function fixture() {
  const frames = Array.from({ length: 900 }, (_, i) => ({
    ms: i * 1000 / 60, w: 4, gpu: 7, gap: 1000 / 60, d: 317, t: 500321, p: 0, bytes: 92, writes: 2,
    matrixBytes: 64, matrixWrites: 1, wallBytes: 0, wallWrites: 0,
    x: i / 36, z: 5, yaw: i / 900 * Math.PI * 2, eye: Math.atan2(Math.sin(i / 900 * Math.PI * 2), Math.cos(i / 900 * Math.PI * 2)),
  }));
  return { expected: 40, duration: 15000, frames, controls: 996, warm: 96, proof: 64, fell: 40,
    extra: [], errors: [], enemies: 0, lost: false, timed: true };
}
test('15초, 실제 전차 이동, 한 바퀴, 실제 행렬 기록, 같은 피해 목록 모두 필요하다', () => {
  const input = fixture();
  assert.doesNotThrow(() => checkDrive(input));
  for (const change of [
    x => x.frames.pop() && x.frames.splice(610), x => x.frames.forEach(r => r.x = 0),
    x => x.frames.forEach(r => r.eye = 0), x => x.proof = 0, x => x.extra.push('다른 건물'),
    x => x.frames[6].matrixBytes = 110, x => x.frames[5].gpu = undefined, x => x.fell = 41,
    x => x.frames[0].ms = -1, x => x.frames[4].ms = x.frames[3].ms,
  ]) {
    const next = structuredClone(input);
    change(next);
    assert.throws(() => checkDrive(next));
  }
});

test('한 방향에 표본이 몰려도 여섯 방향을 같은 비중으로 비교하고 바이트는 전부 센다', async () => {
  const { summarizeDrive, judge } = await import('./drive-table.mjs');
  const input = fixture();
  for (const [i, f] of input.frames.entries()) f.w = 1 + Math.floor(i / 150);
  const row = summarizeDrive(input);
  assert.equal(row.w, 3.5);
  assert.equal(row.matrixBytes, 64 * 900);
  assert.equal(row.sent, 900);
  assert.equal(row.matrixP95, 64);
  assert.equal(judge(3, 3.5, 40), '통과');
  assert.equal(judge(3, 3.51, 40), '퇴행');
  assert.equal(judge(4, 2.01, 100), '개선 부족');
  assert.equal(judge(4, 2, 128), '통과');
  assert.equal(judge(null, null, 128), '미측정');
  input.timed = false;
  for (const f of input.frames) delete f.gpu;
  assert.equal(summarizeDrive(input).gpu, null);
});
