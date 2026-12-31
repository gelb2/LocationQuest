// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import test from 'node:test';
import { BufferAttribute, BufferGeometry } from 'three';

import { resourceLine } from './cheat/resources.js';
import { gpuArrays } from './gpu-arrays.js';
import { heldBytes } from './world-real/tile-bytes.js';

const read = line => JSON.parse(line.slice('[자원] '.length));

function diagnostics(n) {
  const pool = { held: n, surplusHeld: n, free: n, reused: n, reusedBytes: n, made: n, madeBytes: n, returned: n, dropped: n };
  const arrays = { awake: n, bytes: n, reads: n, readBytes: n };
  const cuts = { asked: n, used: n, late: n, dropped: n, failed: n, waiting: n, shelf: n, held: n };
  const cutWork = { vertices: n, used: n, peak: n, records: n, borrowed: n, short: n };
  const world = { arrays: () => arrays };
  const battle = { mapBuffers: () => ({ page: pool, worker: pool }), world, field: { cutsAhead: () => cuts, cutWorkCounts: () => cutWork }, workers: () => 5 };
  const stats = { held: n, blobs: n, blobBytes: n, blobLimit: n, persistent: true, local: true, bundles: { bundles: n, models: n, bytes: n, limit: n } };
  const resources = { map: { tiles: 3, geometries: 7, textures: 8, programs: 9, heldBytes: { plans: 3, other: { near: 4 } }, propBytes: 11 }, shelf: stats, soundtrack: { held: 0, bytes: n } };
  return { battle, pool, arrays, cuts, cutWork, resources };
}

test('자원 로그는 기존 집계와 버퍼, 배열, 절단, 작업자 집계를 1,500자 안에 담는다', () => {
  const { battle, pool, arrays, cuts, cutWork, resources } = diagnostics(1234567890);
  const state = { clock: 116.4, wave: 6, alive: 60, buildings: 40 };
  const line = resourceLine('tick', state, { memory: { geometries: 2053, textures: 309 } }, resources, battle);
  assert.ok(line.length < 1500, line.length);
  assert.deepEqual(read(line), {
    phase: 'tick', ...state, geometries: 2053, textures: 309, programs: 9, tiles: 3, heldBytes: 7, propBytes: 11,
    shelf: resources.shelf, soundtrack: resources.soundtrack,
    buffers: { page: pool, worker: pool }, arrays, cuts, cutWork, workers: 5,
  });
});

test('자원 로그는 집계가 준비되기 전과 수치가 길 때에도 iOS에서 한 줄로 읽힌다', () => {
  const loading = read(resourceLine('enter', {}, undefined, undefined, { workers: () => 0 }));
  assert.deepEqual(loading.buffers, { page: null, worker: null });
  assert.equal(loading.arrays, null);
  assert.equal(loading.cuts, null);
  assert.equal(loading.cutWork, null);
  assert.equal(loading.workers, 0);
  const n = Number.MAX_SAFE_INTEGER, { battle, resources } = diagnostics(n);
  const line = resourceLine('leave', { clock: n, wave: n, alive: n, buildings: n }, undefined, resources, battle);
  assert.ok(line.length < 1500, line.length);
  const sample = read(line);
  assert.equal(sample.cuts.held, n);
  assert.equal(sample.cutWork.short, n);
  assert.equal(sample.arrays.bytes, n);
  assert.equal(sample.buffers.worker.held, n);
  assert.equal(sample.workers, 5);
});

test('자원 로그를 읽어도 GPU 배열의 getter와 마지막 사용 시각은 건드리지 않는다', t => {
  const arrays = gpuArrays({ getParameter: () => ({}), bindBuffer() {}, getBufferSubData() {} });
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(new Float32Array(3), 3);
  const normal = new BufferAttribute(new Float32Array(3), 3);
  for (const [name, attribute] of Object.entries({ position, normal })) {
    geometry.setAttribute(name, attribute);
    arrays.keep(geometry, attribute);
    attribute.onUploadCallback();
  }
  t.after(() => geometry.dispose());
  assert.equal(position.array.byteLength, 12);
  const access = [position, normal].map(attribute => t.mock.getter(attribute, 'array'));
  const tile = { slot: {}, group: { traverse: visit => visit({ name: '벽', geometry }) } };
  const resources = { map: { get heldBytes() { return heldBytes(tile); } } };
  for (let i = 0; i < 11; i++) arrays.settle();
  const sample = read(resourceLine('tick', {}, undefined, resources, { world: { arrays: arrays.counts } }));
  assert.equal(sample.heldBytes, 12);
  assert.deepEqual(sample.arrays, { awake: 1, bytes: 12, reads: 1, readBytes: 12 });
  assert.deepEqual(access.map(getter => getter.mock.callCount()), [0, 0]);
  arrays.settle();
  assert.equal(arrays.counts().awake, 0, '배열을 사용한 뒤 12번째 정리에서 놓는다');
  assert.equal(position.resting, true);
});

test('축약한 집계도 1,500자를 넘으면 읽을 수 있는 한 줄을 남긴다', () => {
  const resources = { soundtrack: { detail: '긴'.repeat(2000) } };
  const line = resourceLine('leave', {}, undefined, resources);
  assert.ok(line.length <= 1500, line.length);
  assert.deepEqual(read(line), { phase: 'leave', truncated: true });
});
