// 정본: [기기별 그림 크기](../../design/RENDERING-STRATEGY-CANON.md#기기별-그림-크기)
import test from 'node:test';
import assert from 'node:assert/strict';
import { packedPicture } from './world-real/packed-picture.js';

const worker = () => ({ posted: [], ended: 0, postMessage(message) { this.posted.push(message); }, terminate() { this.ended++; } });

test('the picture comes back from the thread, which then ends', async () => {
  const thread = worker(), result = packedPicture('bytes', undefined, () => thread);
  assert.deepEqual(thread.posted, [{ bytes: 'bytes' }]);
  thread.onmessage({ data: { picture: 'blocks' } });
  assert.equal(await result, 'blocks');
  assert.equal(thread.ended, 1);
});

test('a failure and an abort end the thread', async () => {
  const failing = worker(), failed = packedPicture('bytes', undefined, () => failing);
  failing.onmessage({ data: { error: 'no' } });
  await assert.rejects(failed, /no/);
  const stopped = worker(), leave = new AbortController(), left = packedPicture('bytes', leave.signal, () => stopped);
  leave.abort();
  await assert.rejects(left, { name: 'AbortError' });
  assert.deepEqual([failing.ended, stopped.ended], [1, 1]);
});
