// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { movingCover } from './mapped/moving-cover.js';

test('옮기는 판이 있는 동안에만 지도와 단추를 잠그고, 진행 막대는 뒤로 가지 않는다', t => {
  const before = { document: globalThis.document, MutationObserver: globalThis.MutationObserver };
  t.after(() => Object.assign(globalThis, before));
  let changed;
  const bar = { setAttribute() {} };
  globalThis.document = { createElement: () => bar };
  globalThis.MutationObserver = class { constructor(run) { changed = run; } observe() {} };
  const overlay = { hidden: true, textContent: '', append(child) { child.parentNode = overlay; } };
  const parts = [{ inert: false }, null, { inert: false }], locked = () => { changed(); return parts.filter(Boolean).map(part => part.inert); };
  const moving = movingCover(overlay, parts);
  let shows = 0;
  const show = () => { shows++; bar.parentNode = null; overlay.hidden = false; };
  const told = moving(show);
  told(-1);
  assert.equal(shows, 0, '기다린 조각이 없으면 판을 띄우지 않는다');
  assert.deepEqual(locked(), [false, false], '기다릴 것이 없으면 잠그지 않는다');
  told(4);
  assert.deepEqual([shows, bar.value, locked()], [1, 0, [true, true]]);
  told(2);
  assert.equal(bar.value, .4);
  told(6);
  assert.equal(bar.value, .4, '볼 조각이 늘어도 뒤로 가지 않는다');
  told(0);
  assert.ok(shows === 1 && bar.value < 1, '그림을 올리는 일이 남아 끝까지 채우지 않는다');
  told(-1);
  assert.equal(bar.value, 1);
  overlay.hidden = true;
  assert.deepEqual(locked(), [false, false]);
  // 조각은 다 서 있어도 옮긴 구역의 자료를 받는 중이면 바로 덮고 잠근다.
  const held = moving(show, Promise.resolve());
  assert.deepEqual([shows, bar.value, locked()], [2, 0, [true, true]]);
  held(-1);
  assert.equal(bar.value, 1);
  // 지도를 새로 열거나 열지 못한 판에는 막대가 없다.
  overlay.hidden = false; bar.parentNode = null;
  assert.deepEqual(locked(), [false, false]);
});
