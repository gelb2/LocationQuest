// 정본: [치트 검증판](../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { fpsShown, needFps, showFps } from './fps-meter.mjs';
import { gauge } from './all-in-one/page.mjs';

const root = new URL('..', import.meta.url), text = path => readFileSync(new URL(path, root), 'utf8');
function screen({ on = true, kept = {}, deny = false } = {}) {
  const meter = { hidden: !on }, window = { localStorage: { setItem(key, value) { if (deny) throw new Error('막힘'); kept[key] = value; } } };
  window.top = window;
  const context = { window, document: { querySelector: name => name === '#battle-meter' ? meter : null }, performance, setTimeout, Promise };
  return { kept, meter, window, evaluate: async (work, given) => runInNewContext(`(${work})(given)`, Object.assign(context, { given })) };
}

test('게임보다 먼저 값을 적고, 다른 창 안과 저장소가 막힌 문서에서는 아무 일도 하지 않는다', async () => {
  const main = screen(); await main.evaluate(showFps); assert.deepEqual(main.kept, { 'lq-battle-fps': '1' });
  const inner = screen(); inner.window.top = {}; await inner.evaluate(showFps); assert.deepEqual(inner.kept, {});
  await screen({ deny: true }).evaluate(showFps);
});
test('수치 칸이 숨어 있거나 없으면 재지 않는다', async () => {
  await needFps(screen(), '재기 전');
  await assert.rejects(needFps(screen({ on: false }), '재기 전'), /FPS 표시가 꺼져 있음: 재기 전/);
  const none = screen(); none.evaluate = async () => runInNewContext(`(${fpsShown})()`, { document: { querySelector: () => null } });
  await assert.rejects(needFps(none, '재기 전'), /꺼져 있음/);
});
test('종합테스트의 장 재기는 전투에서 표시가 꺼진 판과 도는 동안 꺼진 판을 버리고, 탐색은 그대로 잰다', async () => {
  const page = on => { const at = screen({ on }); at.window.__battle = { game: {} }; at.window.__gauge = { take: async () => [] }; return at; };
  assert.equal((await gauge(page(true), .01)).length, 0);
  await assert.rejects(gauge(page(false), .01), /꺼져 있음: 재기 전/);
  const off = page(true); off.window.__gauge.take = async () => { off.meter.hidden = true; return []; };
  await assert.rejects(gauge(off, .01), /꺼져 있음: 재는 동안/);
  const map = page(false); map.window.__battle = undefined; assert.equal((await gauge(map, .01)).length, 0);
});

/** 휴대폰에 넣는 장면을 가짜 화면에서 끝까지 돌린다. 기다리는 시간은 바로 지나간다. */
async function scene(meter) {
  class WebGL2RenderingContext {}
  for (const kind of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements', 'linkProgram']) WebGL2RenderingContext.prototype[kind] = () => {};
  let now = 2000;
  const kept = {}, renderer = { domElement: { width: 10, height: 5 }, render() {}, getContext: () => ({ isContextLost: () => false }) };
  const field = { clock: 9, waves: { number: 1 }, advanceWave() {}, lockDrive() {}, restartWaves() {}, near: () => [] };
  const window = { requestAnimationFrame() {}, localStorage: { setItem(key, value) { kept[key] = value; } }, __battle: { field, renderer, late: {}, game: { enemies: [], crushedWrecks: [], fireSalvo() {} }, tankRoot: { position: { x: 0, z: 0 } } } };
  const document = { querySelector: name => name === '#overlay' ? { hidden: true } : meter(now) };
  runInNewContext(text('verification/all-in-one/device-scene.js'), { window, document, WebGL2RenderingContext, performance: { now: () => now }, setInterval: () => 0, clearInterval() {}, setTimeout(work, ms) { now += ms; setImmediate(work); } });
  let told; await window.lqPair.run({ seconds: 1, fell: 0 }, each => { told = each; });
  return { told, kept };
}
test('실기기 장면은 표시를 켜고 들어가며, 꺼져 있으면 재지 않고 도는 동안 꺼지면 불합격이다', async () => {
  const good = await scene(() => ({ hidden: false }));
  assert.deepEqual(good.kept, { 'lq-battle-fps': '1' });
  assert.equal(good.told['FPS 표시'], '켬'); assert.equal(good.told.problem, undefined); assert.ok(good.told.complete && good.told.phases.length > 3);
  const dark = await scene(() => ({ hidden: true }));
  assert.equal(dark.told.problem, 'FPS 표시가 꺼져 있음'); assert.equal(dark.told.phases.length, 0); assert.ok(dark.told.complete);
  const lost = await scene(now => ({ hidden: now > 20000 }));
  assert.equal(lost.told['FPS 표시'], '도는 동안 꺼짐'); assert.match(lost.told.problem, /불합격/); assert.ok(lost.told.complete);
});

test('전투를 열어 장의 시간을 재는 대본은 모두 FPS 표시를 켠다', () => {
  // 새 대본이 걸리면 fps-meter.mjs를 쓰게 하고, 전투의 장을 재지 않는 것만 까닭과 함께 여기 적는다.
  const apart = {
    'desktop/tauri/probe/common.js': '함께 쓰는 앞부분이다. 재는 대본은 frames.js다',
    'game-map/tools/capture.mjs': '탐색 지도만 연다', 'verification/check-map-frames.mjs': '탐색 지도만 연다',
    'verification/check-app-return.mjs': '저장하는 함수의 시간만 잰다', 'verification/check-battle-audit.mjs': '연출의 시각만 본다',
    'verification/regression/transition.mjs': '전투를 시작하기 전 오프닝의 장만 잰다',
    'verification/battle-layout/entry.js': '게임 화면을 흉내 낸 배치 검사다', 'verification/map-page/stage.mjs': '가짜 시계다',
    'verification/cheat/field-scenes.mjs': '건물 사이의 거리다', 'verification/battle-ruins/parts.mjs': 'timers.mjs로 잰다',
    'verification/web-instruments/preload.mjs': 'check-web-instruments.mjs가 켜고 확인한다', 'android/tools/scene-pair.mjs': 'device-scene.js로 잰다',
  };
  const files = globSync(['android/tools/*.mjs', 'desktop/tauri/probe/*.js', 'game-map/tools/**/*.mjs', 'ios/scripts/*.mjs', 'verification/**/*.{js,mjs}'], { cwd: root.pathname }).filter(path => !/\.test\.|node_modules/.test(path));
  const timed = files.filter(path => { const code = text(path); return /requestAnimationFrame|probe\.frames/.test(code) && /p95|\bfps\b|\bgaps?\b|median|TIME_ELAPSED|probe\.summary/.test(code); });
  assert.ok(timed.length >= 8);
  assert.deepEqual(timed.filter(path => !apart[path] && !/fps-meter|lq-battle-fps/.test(text(path))), []);
  assert.deepEqual(Object.keys(apart).filter(path => !timed.includes(path)), [], '더는 걸리지 않는 예외');
});
