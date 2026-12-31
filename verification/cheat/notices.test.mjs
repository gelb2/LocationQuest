import assert from 'node:assert/strict';
import test from 'node:test';
import { countNotice, deferredResize } from './notices.mjs';

test('미룬 크기 알림만 따로 세고, 글이 조금이라도 다르면 오류로 남긴다', () => {
  const notices = {};
  assert.equal(countNotice(notices, deferredResize), true);
  assert.equal(countNotice(notices, deferredResize), true);
  for (const other of ['', undefined, 'ResizeObserver is not defined', deferredResize + ' x', "TypeError: undefined is not an object (evaluating 'a.b')"]) assert.equal(countNotice(notices, other), false);
  assert.deepEqual(notices, { [deferredResize]: 2 });
});
