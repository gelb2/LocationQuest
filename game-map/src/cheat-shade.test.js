// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { shadeOf } from './cheat/parts/shade.js';

const hook = registerHooks({ resolve: (id, context, next) => id.endsWith('field/hook.js') && context.parentURL?.includes('/src/cheat/') ? { shortCircuit: true, url: 'data:text/javascript,export const field = {};' } : next(id, context) });
const { openMeter } = await import('./cheat/gate/meter.js').finally(() => hook.deregister());
const { composing } = await import('./battle/shadow.js');

const taken = (redrawn, more = {}) => ({ size: redrawn.length, gaps: Float64Array.from(redrawn, () => 10), busies: Float64Array.from(redrawn, on => on ? 9 : 5), redrawn: Uint8Array.from(redrawn), shades: Uint32Array.from(redrawn, on => on ? 60 : 20), shadeTriangles: Uint32Array.from(redrawn, on => on ? 1000 : 100), started: 107, ...more });
test('다시 그린 장과 나머지 장의 그림자를 따로 세고, 앞의 여섯 장과 견줄 자리를 적는다', () => {
  const list = Array(20).fill(0); list[8] = list[9] = 1;
  assert.deepEqual(shadeOf(taken(list), 100), { frames: 20, redrawn: 2, calls: 20, triangles: 100, whole: [{ run: 2, calls: 60, triangles: 1000, before: 27, from: 87, to: 127, cpu: 4 }] });
});
test('앞뒤의 장이 모자라거나 다른 다시 그린 장과 붙어 있으면 수만 센다', () => {
  const list = Array(40).fill(0); list[2] = list[20] = list[24] = list[39] = 1;
  const { redrawn, whole } = shadeOf(taken(list), 100);
  assert.equal(redrawn, 4); assert.deepEqual(whole.map(each => [each.calls, 'before' in each]), [[60, false], [60, true], [60, false], [60, false]]);
});

test('그리기 안에서 그림자를 다시 그린 장만 표시하고, 그림자 맵에 부른 수만 센다', t => {
  let now = 1000, ticket;
  const saved = ['document', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'].map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]), ends = [];
  for (const [name, value] of Object.entries({ document: { hidden: false }, performance: { now: () => now }, requestAnimationFrame: work => { ticket = work; return 1; }, cancelAnimationFrame: () => { ticket = undefined; } })) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  t.after(() => { for (const end of ends.reverse()) end(); for (const [name, was] of saved) was ? Object.defineProperty(globalThis, name, was) : delete globalThis[name]; });
  const info = { autoReset: true, render: { calls: 0, triangles: 0 }, memory: {}, reset() { this.render.calls = this.render.triangles = 0; } }, draw = (calls, triangles) => { info.render.calls += calls; info.render.triangles += triangles; };
  let owed = false, broken = false;
  // three.js 의 그림자 맵 위에 전투의 그림자(battle/shadow.js)를 얹은 꼴. 전투의 몫은 매 장 그리고, 그 안에서 그리기를 다시 부른다.
  const shadowMap = { needsUpdate: false, render(deep) { if (deep === 'units') return; if (broken) { broken = false; composing.patching = true; shadowMap.needsUpdate = true; draw(7, 700); shadowMap.needsUpdate = false; composing.patching = false; } if (owed) { owed = false; shadowMap.needsUpdate = true; } if (shadowMap.needsUpdate) { draw(40, 4000); shadowMap.needsUpdate = false; } renderer.render('units'); } };
  const renderer = { info, shadowMap, domElement: {}, render(what) { shadowMap.render(what); draw(what === 'units' ? 3 : 100, what === 'units' ? 30 : 9000); } }, plain = shadowMap.render;
  const battle = { step() {}, picture() {} }, meter = openMeter({ renderer, battle, lifetime: { defer: work => ends.push(work) }, dimmed: () => false });
  const frame = before => { before?.(); renderer.render('picture'); now += 20; const work = ticket; work(now); };
  meter.startFrames();
  frame(); frame(); frame(() => { shadowMap.needsUpdate = true; }); frame(); frame(() => { owed = true; });
  // 부서진 자리의 네모만 다시 그린 장은 나머지 장이고, 부른 수는 그대로 센다.
  frame(() => { broken = true; });
  // 건카메라처럼 그리기 밖에서 내린 것은 다시 그린 것이 아니다.
  frame(() => { shadowMap.needsUpdate = true; shadowMap.needsUpdate = false; });
  const got = meter.stopFrames(), of = list => [...list.subarray(0, got.size)];
  assert.deepEqual(of(got.redrawn), [0, 1, 0, 1, 0, 0]);
  assert.deepEqual(of(got.shades), [3, 43, 3, 43, 10, 3]); assert.deepEqual(of(got.shadeTriangles), [30, 4030, 30, 4030, 730, 30]);
  assert.deepEqual(of(got.calls), [103, 143, 103, 143, 110, 103]); assert.equal(got.started, 1020);
  for (const end of ends.splice(0).reverse()) end();
  assert.equal(shadowMap.render, plain); assert.deepEqual(Object.getOwnPropertyDescriptor(shadowMap, 'needsUpdate'), { value: false, writable: true, enumerable: true, configurable: true });
});
