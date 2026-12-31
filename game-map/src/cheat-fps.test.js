// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 게임의 FPS 표시(frame-meter.js)와 치트의 재는 창구(gate/meter.js)를 함께 돌린다. 장은 시험이 넘긴다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { chooseMeter, meterChosen, openFrameMeter } from '../../game-mode/src/ui/frame-meter.js';
import { restoreCounts } from './shared/draw-counts.js';
import { fpsLine } from '../../verification/cheat/fps-line.mjs';

const stubs = { 'field/hook.js': 'export const field = {};', './gate.js': "export const cheatNames = {}, lastLevel = 6, SECONDARY_IDS = [], SLOT_IDS = [], strikes = [], WEAPON_CATALOG = {};" };
const hook = registerHooks({ resolve(id, context, next) { const found = Object.keys(stubs).find(name => id.endsWith(name)); return found && context.parentURL?.includes('/src/cheat/') ? { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(stubs[found]) } : next(id, context); } });
const [{ openFps, spanWords }, { openMeter }, { sweep }, { measureParts }] = await Promise.all(['gate/fps.js', 'gate/meter.js', 'sweep.js', 'parts/run.js'].map(name => import('./cheat/' + name))).finally(() => hook.deregister());

/** 전투 한 판. `first` 는 치트가 게임보다 먼저 한 장을 받는지다. */
function rig(t, { first = false, pace = 20 } = {}) {
  let time = 1000, ticket = 0, live = true, blind = false;
  const waiting = new Map(), saved = [], ends = [], back = [], world = { pace, paused: false, drawn: 0 };
  const lend = (name, value) => { const was = Object.getOwnPropertyDescriptor(globalThis, name); Object.defineProperty(globalThis, name, { value, configurable: true, writable: true }); back.push(() => was ? Object.defineProperty(globalThis, name, was) : delete globalThis[name]); };
  const element = () => ({ hidden: false, textContent: '', children: [], appendChild(child) { this.children.push(child); return child; }, append(child) { this.children.push(child); }, replaceChildren() { this.children = []; }, remove() {}, get firstElementChild() { return this.children[0]; }, getBoundingClientRect: () => ({ left: 1000, top: 26, width: blind ? 0 : 168, height: 52 }) });
  const parts = { 'battle-meter': Object.assign(element(), { hidden: true }), 'battle-hud': element() }, marks = new Set();
  const page = Object.assign(new EventTarget(), { hidden: false, createElement: element, getElementById: id => parts[id], body: { toggleAttribute: (name, on) => on ? marks.add(name) : marks.delete(name), hasAttribute: name => marks.has(name) } });
  for (const [name, value] of Object.entries({ document: page, performance: { now: () => time }, innerWidth: 1280, innerHeight: 800, getComputedStyle: () => ({ visibility: 'visible' }), localStorage: { getItem: () => null, setItem: (...each) => saved.push(each) }, requestAnimationFrame: work => { waiting.set(++ticket, work); return ticket; }, cancelAnimationFrame: id => waiting.delete(id) })) lend(name, value);
  const info = { autoReset: true, render: { calls: 0, triangles: 0, points: 0, lines: 0 }, memory: {}, reset() { this.render.calls = this.render.triangles = 0; } };
  const renderer = { info, shadowMap: { needsUpdate: false, render() {} }, domElement: { width: 1440, height: 810 }, render({ calls, triangles }) { if (info.autoReset) info.reset(); info.render.calls += calls; info.render.triangles += triangles; } };
  const game = openFrameMeter({ renderer, element: parts['battle-meter'], body: page.body, page });
  const battle = { step(now) { if (world.paused) game.pause(); else game.begin(now); }, picture() { const { calls, triangles } = info.render; renderer.render({ calls: 20, triangles: 5000 }); restoreCounts(info, calls, triangles, 0, 0); game.end(); } };
  const lifetime = { defer: work => ends.push(work) }, meter = openMeter({ renderer, battle, lifetime, dimmed: () => false, metered: () => page.body.hasAttribute('data-meter') });
  const fps = openFps({ info, meter, rest: async seconds => { for (const end = time + seconds * 1000; time < end;) frame(); }, lifetime });
  function play(now) {
    battle.step(now);
    if (!world.paused) fps.look();
    if (!live) return;
    renderer.render({ calls: 100, triangles: 200000 }); renderer.render({ calls: 30, triangles: 40000 });
    battle.picture();
  }
  /** 한 장. 게임의 한 걸음과 치트의 셈은 브라우저가 정한 차례로 온다. */
  function frame() {
    time += world.pace;
    const now = time, asked = [...waiting.values()];
    waiting.clear();
    if (!first) play(now);
    for (const work of asked) work(now);
    if (first) play(now);
  }
  const run = seconds => { for (const end = time + seconds * 1000; time < end;) frame(); };
  game.start();
  t.after(() => { for (const end of ends.reverse()) end(); game.dispose(); chooseMeter(false, null); for (const undo of back) undo(); });
  return { world, info, game, meter, fps, saved, parts, run, frame, line: parts['battle-hud'].children[0], stop: () => { live = false; }, hide: () => { blind = true; }, count: n => { const { size, calls, triangles } = meter.taken; return [size, new Set(calls.subarray(n, size)), new Set(triangles.subarray(n, size))]; } };
}

test('전투를 열면 FPS 표시가 켜지고, 저장된 값은 바꾸지 않는다', t => {
  const at = rig(t);
  assert.equal(at.parts['battle-meter'].hidden, false);
  assert.equal(meterChosen(), true);
  assert.deepEqual(at.saved, []);
  assert.equal(at.info.autoReset, false);
});
for (const first of [false, true]) test(`표시와 치트가 같은 장의 수를 한 번씩만 센다: 치트가 ${first ? '먼저' : '나중'}`, async t => {
  const at = rig(t, { first });
  await at.fps.ready();
  at.meter.startFrames(); at.run(3);
  // 본 그림 130 과 건카메라 20. 두 번 세면 300, 지워지면 0 이다.
  const [size, calls, triangles] = at.count(0);
  assert.ok(size > 100);
  assert.deepEqual([[...calls], [...triangles]], [[150], [245000]]);
  assert.equal(at.parts['battle-meter'].children[2].textContent, '150·245K');
  at.meter.stopFrames();
  assert.equal(at.info.autoReset, false, '재기를 끝내도 표시는 이어서 센다');
  at.run(1);
  assert.equal(at.parts['battle-meter'].children[2].textContent, '150·245K');
});
test('화면의 숫자와 우리가 잰 숫자를 나란히 주고, 크게 다르면 그렇게 적는다', async t => {
  const at = rig(t);
  await at.fps.ready();
  at.meter.startFrames(); at.run(6);
  const found = at.fps.told();
  assert.deepEqual([found['FPS 표시'], found.fps.screen, found.fps.ours, found.fps.apart, found.problem], ['켬', 50, 50, false, undefined]);
  assert.ok(found.fps.pairs >= 8);
  assert.equal(fpsLine(found), `FPS 표시: 켬 · 화면에 나온 숫자 50 · 같은 때 우리가 잰 숫자 50 (${found.fps.pairs}번 견줌)`);
  // 화면의 숫자가 30에 붙어 있으면 다르다고 적는다.
  Object.defineProperty(at.parts['battle-meter'].children[0], 'textContent', { get: () => '30 FPS', set() {} });
  at.run(30);
  const apart = at.fps.done();
  assert.ok(apart.fps.apart && apart.fps.screen < 40 && apart.fps.ours === 50, JSON.stringify(apart));
  assert.match(fpsLine(apart), /두 숫자가 크게 다름$/);
});
test('멈춘 동안에는 켜져 있기만 하면 되고 숫자를 견주지 않는다', async t => {
  const at = rig(t);
  await at.fps.ready();
  at.meter.startFrames(); at.run(4);
  at.world.paused = true; at.world.pace = 8; at.run(5);
  const { fps: { pairs } } = at.fps.told();
  at.world.paused = false; at.world.pace = 20; at.run(1);
  assert.equal(at.fps.told().fps.pairs, pairs, '이은 뒤 표시의 1초가 찰 때까지 기다린다');
  at.run(3);
  const found = at.fps.done();
  assert.ok(found.fps.pairs > pairs);
  assert.deepEqual([found['FPS 표시'], found.fps.screen, found.fps.ours], ['켬', 50, 50]);
});
test('도는 동안 꺼지면 다시 켜고 불합격으로 적는다', async t => {
  const at = rig(t);
  await at.fps.ready();
  at.meter.startFrames(); at.run(2);
  chooseMeter(false, null);
  assert.equal(at.parts['battle-meter'].hidden, false);
  assert.equal(at.info.autoReset, false);
  at.run(2);
  const found = at.fps.done();
  assert.deepEqual([found['FPS 표시'], found.problem], ['도는 동안 꺼짐', '도는 동안 FPS 표시가 꺼져 불합격']);
  assert.deepEqual([...at.count(0)[1]], [150], '껐다 켠 사이에도 셈이 끊기지 않는다');
  at.meter.stopFrames(); at.game.stop();
  assert.equal(at.info.autoReset, true, '전투를 나가면 three.js 의 처음 값이다');
  // 다시 재면 앞의 까닭은 남지 않는다.
  at.game.start(); await at.fps.ready();
  assert.equal(at.fps.told()['FPS 표시'], '켬');
});
test('꺼져 있으면 켜고 다시 보고, 그래도 숫자가 서지 않거나 보이지 않으면 시작하지 않는다', async t => {
  const at = rig(t);
  chooseMeter(false, null);
  await at.fps.ready();
  assert.equal(at.fps.told()['FPS 표시'], '켬');
  at.fps.done();
  at.world.paused = true;
  await assert.rejects(at.fps.ready(), { message: 'FPS 표시가 꺼져 있음' });
  assert.deepEqual([at.fps.told()['FPS 표시'], at.fps.told().problem], ['꺼져 있음', 'FPS 표시가 꺼져 있음']);
  at.world.paused = false; at.hide();
  await assert.rejects(at.fps.ready(), /FPS 표시가 꺼져 있음/);
});
test('표시 위의 한 줄에 바퀴와 거리, 끈 항목을 적고 바뀔 때만 고친다', t => {
  const at = rig(t);
  let writes = 0, text = '';
  Object.defineProperty(at.line, 'textContent', { get: () => text, set(value) { text = value; writes++; } });
  at.fps.label({ lap: 2, view: '탑뷰', dist: 185, off: ['그림자', 'HUD'] }); at.fps.label({ lap: 2, view: '탑뷰', dist: 185.2, off: ['그림자', 'HUD'] });
  assert.deepEqual([text, writes, at.line.hidden], ['2바퀴 · 탑뷰 185m · 끔 그림자, HUD', 1, false]);
  at.fps.done();
  assert.equal(at.line.hidden, true);
  assert.equal(spanWords({ lap: 1, dist: 34 }), '1바퀴 · 34m · 모두 켬');
  assert.equal(spanWords({ lap: '3/18번째', dist: 34, name: '화염방사기' }), '3/18번째 · 34m · 화염방사기');
  assert.equal(spanWords({ lap: 1, off: ['가', '나', '다', '라'] }), '1바퀴 · 끔 가, 나 외 2개');
});

test('전수 검사와 기여도 재기도 표시가 꺼져 있으면 재지 않는다', async t => {
  rig(t);
  for (const [name, value] of Object.entries({ devicePixelRatio: 1, location: { pathname: '/', search: '' } })) { globalThis[name] = value; t.after(() => delete globalThis[name]); }
  const problem = 'FPS 표시가 꺼져 있음', begun = [];
  /** 무엇을 불러도 받는 창구. 재기 시작했는지만 본다. */
  const gate = new Proxy({
    on: {}, held: false, errors: [], canvas: { width: 1, height: 1 }, view: { dist: 34, pitch: .36 }, switches: { open: () => ({}), close() {} }, state: () => ({ helped: {} }), audible: () => 'none',
    fps: { ready: async () => { throw new Error(problem); }, label() {}, told: () => ({ 'FPS 표시': '꺼져 있음', problem }), done() { return this.told(); } }, startFrames: () => begun.push('재기'),
  }, { get: (all, name) => name in all ? all[name] : () => {} });
  const all = await sweep(gate), parts = await measureParts(gate, {}, { pours: [] });
  for (const report of [all, parts]) {
    assert.equal(Object.keys(report)[0], 'FPS 표시');
    assert.deepEqual([report['FPS 표시'], report.problem, report.complete], ['꺼져 있음', problem, true]);
    assert.match(report.stopped, /FPS 표시가 꺼져 있음/);
  }
  assert.equal(all.passed, false);
  assert.deepEqual(begun, []);
});
