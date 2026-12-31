import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { pairSheet } from './pair-sheet.mjs';

test('한 장의 간격에서 초당 장수와 느린 장을 셈한다', () => {
  class WebGL2RenderingContext {}
  for (const kind of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements', 'linkProgram']) WebGL2RenderingContext.prototype[kind] = () => {};
  const kept = {}, window = { requestAnimationFrame() {}, localStorage: { setItem(key, value) { kept[key] = value; } } };
  runInNewContext(readFileSync(new URL('./pair-scene.js', import.meta.url), 'utf8'), { window, WebGL2RenderingContext, performance, setTimeout });
  assert.deepEqual(kept, { 'lq-battle-fps': '1' }, '전투를 열기 전에 게임의 FPS 표시를 켠다');
  const rows = Array.from({ length: 100 }, (_, i) => ({ gap: i < 90 ? 16 : 56, work: 10, draw: 6, calls: 400 }));
  assert.deepEqual({ ...window.lqPair.sum(rows) }, { frames: 100, fps: 50, median: 16, p95: 56, slow5: 56, max: 56, over34: 10, over50: 10, work: 10, draw: 6, calls: 400 });
});

test('표는 판과 구간마다 한 줄이고, 재지 못한 판과 빠진 파일을 숨기지 않는다', () => {
  const phase = { name: '그대로', fps: 40, median: 25, p95: 33, slow5: 40, max: 50, work: 20, draw: 12, calls: 400, foes: 10, wrecks: 5, shaders: 0 };
  const text = pairSheet([{ build: 'a', told: { complete: true, phases: [phase] }, app: { missing: ['/x.json'], device: [{ heat: '보통' }], lines: ['3.1 error 깨짐'] } }, { build: 'b', told: { complete: true, problem: '열리지 않음', phases: [] } }, { build: 'a', told: { phases: [{ ...phase, fps: 50 }] } }]);
  assert.match(text, /\| 2 \| b \| 재지 못함 \| 열리지 않음/);
  assert.match(text, /a 그대로 평균\(2판\): 45장/);
  assert.match(text, /빠진 파일 1개/);
  assert.match(text, /오류 1건/);
  assert.doesNotMatch(text, /메모리/);
});

test('메모리를 잰 판은 때마다 그때의 값과 최고를 따로 적는다', () => {
  const text = pairSheet([{ build: 'a', told: { complete: true, phases: [] }, memory: [{ mark: '열림', now: { web: 700 }, peak: { web: 900 } }] }]);
  assert.match(text, /\| 1 \| a \| 열림 \| 700 \/ 900 \| - \/ - \|/);
});

test('FPS 표시가 꺼진 판은 재지 않고, 도는 동안 꺼진 판은 평균에 넣지 않는다', async () => {
  class WebGL2RenderingContext {}
  for (const kind of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements', 'linkProgram']) WebGL2RenderingContext.prototype[kind] = () => {};
  let now = 0;
  const window = { requestAnimationFrame() {}, __battle: { game: {}, field: { clock: 2 } } }, document = { querySelector: () => ({ hidden: true }) }, told = [];
  runInNewContext(readFileSync(new URL('./pair-scene.js', import.meta.url), 'utf8'), { window, document, WebGL2RenderingContext, performance: { now: () => now += 1000 }, setTimeout: done => queueMicrotask(done) });
  document.querySelector = name => ({ hidden: name === '#overlay' || name === '#battle-meter' });
  await window.lqPair.run({}, value => told.push(value));
  assert.equal(told.at(-1).problem, 'FPS 표시가 꺼져 있음');
  assert.equal(told.at(-1).phases.length, 0);
  const phase = { name: '그대로', fps: 40, median: 25, p95: 33, slow5: 40, max: 50, work: 20, draw: 12, calls: 400, foes: 10, wrecks: 5, shaders: 0 };
  const text = pairSheet([{ build: 'a', told: { complete: true, 'FPS 표시': '도는 동안 꺼짐', problem: '도는 동안 FPS 표시가 꺼져 불합격', phases: [phase] } }, { build: 'b', told: { complete: true, 'FPS 표시': '켬', phases: [phase] } }]);
  assert.match(text, /^FPS 표시: 1 a 도는 동안 꺼짐 · 2 b 켬/);
  assert.match(text, /\| 1 \| a \| 재지 못함 \| 도는 동안 FPS/);
  assert.doesNotMatch(text, /a 그대로 평균/);
});
