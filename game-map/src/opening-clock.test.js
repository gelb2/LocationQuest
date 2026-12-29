// 정본: [오프닝](../../design/BATTLE-CANON.md#오프닝)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { Event, openDocument, Target } from '../../verification/explore-page/dom.mjs';
import { T_TOTAL } from './battle/opening/timeline.js';

const folder = new URL('./battle/opening/', import.meta.url).href;
const stubs = new Map([
  ['../../shared/copy/index.js', 'export const language = () => "en"'],
  ['./opening.css', 'export {}'],
  ['./effects.js', 'export const openingEffects = canvas => globalThis.openingClockEffects(canvas)'],
  ['./sound.js', 'export const openingSound = () => globalThis.openingClockSound'],
]);
const hook = registerHooks({
  resolve(id, context, next) {
    if (context.parentURL?.startsWith(folder) && stubs.has(id)) {
      return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(stubs.get(id)) };
    }
    return next(id, context);
  },
});
const { openingShow } = await import('./battle/opening/show.js').finally(() => hook.deregister());
const turn = () => new Promise(resolve => setImmediate(resolve));

function opening(t) {
  const doc = openDocument('<html><body></body></html>');
  const create = doc.createElement;
  const queued = new Map(), drawn = [], audio = [], fades = [];
  let clock = 0, next = 0;
  doc.createElement = tag => {
    const node = create(tag);
    node.appendChild = child => { node.append(child); return child; };
    node.animate = (_, options) => {
      const finished = new Promise(resolve => fades.push({ duration: options.duration, resolve }));
      return { finished };
    };
    return node;
  };
  const given = {
    document: doc, window: new Target(), dispatchEvent() {},
    matchMedia: () => ({ matches: false }),
    getComputedStyle: () => ({ getPropertyValue: () => '0' }),
    ResizeObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame(callback) {
      const id = next++;
      queued.set(id, callback);
      return id;
    },
    cancelAnimationFrame(id) { queued.delete(id); },
    openingClockEffects: canvas => ({ resize() {}, hit() {}, draw(time) { drawn.push({ canvas, time: Math.round(time * 1000) }); } }),
    openingClockSound: {
      begin() { audio.push('begin'); }, end() { audio.push('end'); },
      hold() { audio.push('hold'); }, resume() { audio.push('resume'); }, beep() {}, speak() {},
    },
  };
  for (const [key, value] of Object.entries(given)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else delete globalThis[key];
    });
  }
  t.mock.method(performance, 'now', () => clock);
  t.mock.method(performance, 'mark', () => {});
  const pictures = Array.from({ length: 10 }, () => ({ src: './test-picture.jpg' }));
  const show = openingShow({ pictures, files: {} });
  return {
    show, queued, drawn, audio, fades, root: () => doc.getElementById('argos-opening'),
    hidden(on, elapsed = 0) { clock += elapsed; doc.hidden = on; doc.dispatchEvent(new Event('visibilitychange')); },
    frame(elapsed = 16) {
      clock += elapsed;
      for (const id of [...queued.keys()]) {
        const callback = queued.get(id);
        if (!callback) continue;
        queued.delete(id);
        callback(clock);
      }
    },
  };
}

test('숨기면 첫 예약을 취소하고 복귀할 때마다 멈췄던 재생 시각에서 한 장만 그린다', t => {
  const { show, queued, drawn, audio, hidden, frame } = opening(t);
  show.begin();
  assert.deepEqual([...queued.keys()], [0]);
  for (let i = 0; i < 2; i++) {
    const stale = [...queued.values()][0];
    hidden(true);
    hidden(true, 50);
    assert.equal(queued.size, 0);
    hidden(false, 950);
    hidden(false);
    stale(performance.now());
    assert.equal(queued.size, 1);
    frame();
  }
  assert.deepEqual(drawn.map(({ time }) => time), [16, 32]);
  assert.deepEqual(audio, ['begin', 'hold', 'resume', 'hold', 'resume']);
  show.drop();
  assert.equal(queued.size, 0);
});

test('닫고 곧바로 열면 이전 예약이 새 오프닝을 그리지 않는다', t => {
  const { show, queued, drawn, root, frame } = opening(t);
  show.begin();
  frame();
  const stale = [...queued.values()][0], oldCanvas = drawn[0].canvas;
  show.drop();
  assert.equal(queued.size, 0);
  show.begin();
  stale(performance.now());
  assert.equal(drawn.length, 1);
  assert.equal(queued.size, 1);
  frame();
  assert.equal(drawn.length, 2);
  assert.notEqual(drawn[1].canvas, oldCanvas);
  assert.equal(drawn[1].canvas, root().querySelector('#fx-canvas'));
  show.drop();
  assert.equal(queued.size, 0);
});

test('뒤로 가면 그림 예약과 소리를 끝내고 검게 덮는다', t => {
  const { show, queued, drawn, audio, fades, hidden, frame } = opening(t);
  show.begin();
  show.quit();
  assert.equal(queued.size, 0);
  assert.equal(fades[0].duration, 600);
  hidden(true);
  hidden(false, 1200);
  frame();
  show.drop();
  assert.equal(queued.size, 0);
  assert.equal(drawn.length, 0);
  assert.deepEqual(audio, ['begin', 'end']);
});

test('준비를 기다리는 마지막 장면은 한 번만 끝나고 복귀 뒤에도 머문다', t => {
  const { show, queued, drawn, audio, root, hidden, frame } = opening(t);
  show.begin();
  frame(1000 * T_TOTAL - 100);
  assert.deepEqual(audio, ['begin']);
  assert.equal(queued.size, 1);
  frame(101);
  const end = root().querySelector('#end-card');
  assert.ok(end.classList.contains('visible'));
  assert.equal(queued.size, 0);
  assert.deepEqual(audio, ['begin', 'end']);
  hidden(true);
  hidden(false, 1000);
  frame();
  assert.equal(queued.size, 0);
  assert.equal(drawn.length, 1);
  assert.equal(root().querySelector('#end-card'), end);
  show.drop();
  assert.deepEqual(audio, ['begin', 'end']);
});

test('눌러 넘기면 검게 덮을 때까지 재생하고 전환을 마치면 예약을 남기지 않는다', async t => {
  const { show, root, queued, drawn, audio, fades, frame } = opening(t);
  const handed = [];
  show.begin();
  const leaving = show.leave(seconds => handed.push(seconds), () => { handed.push('전투'); });
  root().dispatchEvent(new Event('pointerdown'));
  await turn();
  frame();
  assert.equal(drawn.length, 1);
  assert.deepEqual(audio, ['begin']);
  assert.equal(fades[0].duration, 600);
  fades[0].resolve();
  await turn();
  assert.deepEqual([audio, handed], [['begin', 'end'], [.9, '전투']]);
  for (let i = 0; i < 4; i++) { frame(); await turn(); }
  assert.equal(queued.size, 0);
  assert.equal(drawn.length, 1);
  assert.equal(fades[1].duration, 900);
  fades[1].resolve();
  await leaving;
  assert.equal(root(), null);
  assert.equal(queued.size, 0);
  assert.deepEqual(audio, ['begin', 'end']);
});
