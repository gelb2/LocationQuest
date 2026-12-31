// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { DataTexture } from 'three';
import { BufferPool, mapBuffers } from './mapped/buffer-pool.js';
import { inflate } from './mapped/load-scene.js';
import { dropOnUpload } from './webgl-resources.js';
import { GeometryBatch } from './world-real/geometry.js';

const pool = options => new BufferPool({ limit: 1 << 20, largest: 1 << 19, ...options });

test('돌아온 버퍼를 다시 내주고 옛 배열은 끊는다', () => {
  const p = pool(), first = p.array(Float32Array, 25_000);
  first.fill(7);
  p.recycle(first);
  assert.equal(first.length, 0);
  const next = p.array(Uint8Array, 90_000);
  assert.equal(next.length, 90_000);
  assert.deepEqual([p.made, p.reused], [1, 1]);
  p.recycle(first);
  assert.equal(next.length, 90_000);
  assert.equal(p.returned, 1);
});

test('빌려주지 않은 배열은 돌려받지 않고 넘겨받은 배열은 돌려받는다', () => {
  const p = pool(), stranger = new Float32Array(20_000), adopted = new Float32Array(20_000);
  p.recycle(stranger);
  assert.equal(stranger.length, 20_000);
  p.adopt(adopted.buffer);
  p.recycle(adopted);
  assert.equal(adopted.length, 0);
  assert.equal(p.held, 80_000);
});

test('너무 큰 버퍼를 작은 요청에 쓰지 않는다', () => {
  const p = pool();
  p.recycle(p.array(Uint8Array, 400_000));
  assert.ok(p.take(20_000).byteLength < 30_000);
  assert.equal(p.made, 2);
});

test('한도를 넘으면 오래된 것부터 다른 스레드로 보낼 자리에 두고 거기도 차면 비운다', () => {
  const p = pool({ limit: 200_000, surplus: 100_000 }), all = [1, 2, 3, 4].map(() => p.take(98_304));
  all.forEach(buffer => p.give(buffer));
  assert.equal(p.held, 196_608);
  assert.equal(p.dropped, 1);
  const spare = p.spare();
  assert.deepEqual(spare.map(buffer => buffer.byteLength), [98_304]);
  assert.equal(p.spare().length, 0);
  p.give(p.take(600_000));
  assert.equal(p.dropped, 2);
  p.clear();
  assert.equal(p.held, 0);
});

test('같은 크기의 조각을 되풀이해 열면 새 버퍼를 만들지 않는다', () => {
  const p = pool({ limit: 4 << 20, largest: 1 << 20 });
  for (let round = 0; round < 40; round++) {
    const tile = [262_144, 262_144, 94_092, 80_640, 180_000, 700_000].map(size => p.array(Uint8Array, size));
    tile.forEach(array => p.recycle(array));
  }
  assert.equal(p.made, 6);
});

test('GPU에 올린 그림의 배열이 풀로 돌아온다', () => {
  const data = mapBuffers.array(Uint8Array, 64 * 64 * 4), texture = dropOnUpload(new DataTexture(data, 64, 64));
  const { returned } = mapBuffers;
  texture.onUpdate(texture);
  assert.equal(texture.image.data, null);
  assert.equal(data.length, 0);
  assert.equal(mapBuffers.returned, returned + 1);
});

test('다시 쓴 버퍼로 만든 벽도 처음 만든 벽과 같다', () => {
  const make = () => {
    const batch = new GeometryBatch();
    for (let i = 0; i < 9000; i++) batch.triangle([i, 0, 1], [i, 2, 1], [i % 7, 2, 5]);
    return batch.mesh().geometry;
  };
  const first = make(), copy = Object.fromEntries(Object.entries(first.attributes).map(([name, { array }]) => [name, array.slice()]));
  for (const { array } of Object.values(first.attributes)) { array.fill(99); mapBuffers.recycle(array); }
  const { reused } = mapBuffers, again = make();
  assert.ok(mapBuffers.reused > reused);
  for (const [name, { array }] of Object.entries(again.attributes)) assert.deepEqual(array.slice(), copy[name]);
});

test('압축을 풀 때 크기가 정확한 배열을 받고 잘린 자료는 거절한다', async () => {
  const text = Buffer.from('서울'.repeat(30_000)), packed = new Uint8Array(gzipSync(text));
  const plain = await inflate(packed);
  assert.equal(Buffer.compare(Buffer.from(plain), text), 0);
  const wrong = packed.slice();
  new DataView(wrong.buffer).setUint32(wrong.length - 4, text.length - 1, true);
  await assert.rejects(inflate(wrong));
});

test('지도의 풀은 기기와 상관없이 12MB까지, 다른 스레드로 보낼 것은 8MB까지만 쌓는다', () => {
  mapBuffers.clear();
  const all = Array.from({ length: 30 }, () => mapBuffers.take(2 ** 20));
  all.forEach(buffer => mapBuffers.give(buffer));
  assert.deepEqual([mapBuffers.held, mapBuffers.surplusHeld], [12 * 2 ** 20, 8 * 2 ** 20]);
  mapBuffers.clear();
  assert.deepEqual([mapBuffers.held, mapBuffers.surplusHeld, mapBuffers.free.length], [0, 0, 0]);
});

test('평면도 작업자는 비우라는 말을 받으면 제 풀을 비우고, 페이지가 보낸 넘친 버퍼는 그 뒤에도 받아 쓴다', async t => {
  const saved = ['onmessage', 'postMessage'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]), answers = [];
  t.after(() => { mapBuffers.clear(); for (const [key, was] of saved) if (was) Object.defineProperty(globalThis, key, was); else delete globalThis[key]; });
  globalThis.onmessage = null;
  globalThis.postMessage = data => answers.push(data);
  await import('./world-real/plan-worker.js');
  const send = data => globalThis.onmessage({ data }), spare = () => [new ArrayBuffer(200_000), new ArrayBuffer(300_000)];
  mapBuffers.clear();
  send({ id: 1, settings: {}, spare: spare() });
  assert.equal(mapBuffers.held, 500_000);
  send({ empty: 'buffers' });
  assert.equal(mapBuffers.held, 0);
  send({ id: 3, settings: {}, spare: spare() });
  assert.equal(mapBuffers.held, 500_000);
  send({ empty: true });
  assert.equal(mapBuffers.held, 0);
  send({ id: 2, settings: {}, spare: spare() });
  assert.equal(mapBuffers.held, 500_000);
  assert.equal(answers.length, 0);
});
