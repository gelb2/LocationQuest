// 정본: [해상도](../../design/RENDERING-STRATEGY-CANON.md#해상도)
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { deviceScale, drawRatio } from './world-real/draw-ratio.js';

const size = (width, height, options) => [width, height].map(side => Math.floor(side * drawRatio(width, height, options)));

test('기기마다 정한 배율은 아이폰 0.5, 아이패드 0.8, 그 밖은 1이다', () => {
  assert.equal(deviceScale({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5 }), .5);
  assert.equal(deviceScale({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 5 }), .8);
  assert.equal(deviceScale({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 0 }), 1);
  assert.equal(deviceScale({ userAgent: 'Mozilla/5.0 (Linux; Android 15)', platform: 'Linux armv81', maxTouchPoints: 5 }), 1);
});

test('긴 변 1,920과 짧은 변 1,080 안에서 그리고 들고 있는 방향이 바뀌어도 같다', () => {
  assert.deepEqual(size(912, 420, { sharp: 3, scale: .5 }), [960, 442]);
  assert.deepEqual(size(1366, 1024, { sharp: 2, scale: .8 }), [1152, 864]);
  assert.deepEqual(size(755, 342, { sharp: 2.8125, scale: 1 }), [1920, 869]);
  assert.deepEqual(size(1920, 1080, { sharp: 1, scale: 1 }), [1920, 1080]);
  assert.deepEqual(size(3840, 2160, { sharp: 1, scale: 1 }), [1920, 1080]);
  assert.equal(drawRatio(420, 912, { sharp: 3, scale: .5 }), drawRatio(912, 420, { sharp: 3, scale: .5 }));
  assert.equal(drawRatio(800, 600, { sharp: 1, scale: 1 }), 1);
});

test('전투와 탐색은 플레이하는 동안 해상도를 바꾸지 않는다', async () => {
  const map = await readFile(new URL('./world-real/map.js', import.meta.url), 'utf8');
  const calls = [...map.matchAll(/setPixelRatio\(([^\n]*)\);/g)].map(([, value]) => value);
  assert.ok(calls.length && calls.every(value => value.startsWith('drawRatio(')), calls.join(', '));
});
