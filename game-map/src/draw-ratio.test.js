// 정본: [해상도](../../design/RENDERING-STRATEGY-CANON.md#해상도)
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { drawLimit, drawRatio } from './world-real/draw-ratio.js';

const size = (width, height, sharp, limit) => [width, height].map(side => Math.floor(side * drawRatio(width, height, { sharp, limit }) + 1e-9));

test('아이폰·갤럭시·아이패드는 같은 상한 안에서 그린다', () => {
  assert.deepEqual(size(1366, 1024, 2, drawLimit.touch), [1387, 1040]);
  assert.deepEqual(size(1180, 820, 2, drawLimit.touch), [1440, 1000]);
  assert.deepEqual(size(912, 420, 3, drawLimit.touch), [1440, 663]);
  assert.deepEqual(size(755, 297, 2.8125, drawLimit.touch), [1440, 566]);
});

test('데스크톱은 1920×1080 안에서 그리고, 기기의 화소보다 촘촘히 그리지 않는다', () => {
  assert.deepEqual(size(1920, 1080, 1, drawLimit.desktop), [1920, 1080]);
  assert.deepEqual(size(3840, 2160, 1, drawLimit.desktop), [1920, 1080]);
  assert.equal(drawRatio(800, 600, { sharp: 1, limit: drawLimit.desktop }), 1);
});

test('들고 있는 방향이 바뀌어도 같다', () => {
  for (const limit of Object.values(drawLimit)) assert.equal(drawRatio(420, 912, { sharp: 3, limit }), drawRatio(912, 420, { sharp: 3, limit }));
});

test('전투와 탐색은 플레이하는 동안 해상도를 바꾸지 않는다', async () => {
  const map = (await Promise.all(['map.js', 'map/picture.js'].map(name => readFile(new URL('./world-real/' + name, import.meta.url), 'utf8')))).join('\n');
  const calls = [...map.matchAll(/setPixelRatio\(([^\n]*)\);/g)].map(([, value]) => value);
  assert.ok(calls.length === 2 && calls.every(value => value.startsWith('drawRatio(')), calls.join(', '));
});
