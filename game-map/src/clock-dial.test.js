// 정본: [타임랩스](../../design/LIGHTING-EFFECTS-CANON.md#타임랩스)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { dialGrip, hourTurn, minuteTurn, sunSpan, turned } from './mapped/clock-dial.js';
import { speak } from './shared/copy/index.js';

registerHooks({
  resolve: (name, context, next) => name.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : next(name, context),
});
await import('./shared/copy/language.fixture.js');

// 화면 없이 시계를 다는 데 필요한 만큼의 요소. 사건은 부모로 올라간다.
class Node extends EventTarget {
  constructor(classes = '') { super(); this.classes = classes.split(' '); }
  dataset = {}; attrs = new Map(); style = {}; children = []; hidden = false; captured = new Set();
  append(...nodes) { for (const node of nodes) { node.parent = this; this.children.push(node); } }
  setAttribute(key, value) { this.attrs.set(key, String(value)); }
  getAttribute(key) { return this.attrs.get(key) ?? null; }
  hasAttribute(key) { return this.attrs.has(key); }
  toggleAttribute(key, on) { if (on) this.attrs.set(key, ''); else this.attrs.delete(key); return on; }
  setPointerCapture(id) { this.captured.add(id); }
  getBoundingClientRect() { return { left: 100, top: 100, right: 200, bottom: 200, width: 100, height: 100 }; }
  focus() { document.activeElement = this; }
  blur() { document.activeElement = undefined; }
  matches() { return false; }
  closest(selector) { return selector.includes('#' + this.id) || this.classes.some(name => name && selector.includes('.' + name)) ? this : this.parent?.closest(selector) ?? null; }
  querySelector(selector) { const [name, inner] = selector.split(' '); return this.parts[name + (inner ?? '')] ??= this.part(name.slice(1), inner); }
  parts = {};
  part(name) { const node = new Node(name); node.parent = this; return node; }
}
/** 누른 자리에서 창으로 내려갔다 올라온다. 막으면 거기서 멈춘다. */
function send(target, type, fields = {}) {
  let stopped = false;
  const make = () => Object.defineProperties(new Event(type, { cancelable: true }), Object.fromEntries(Object.entries({
    button: 0, detail: 1, code: '', ...fields, target, stopPropagation() { stopped = true; },
  }).map(([key, value]) => [key, { value, configurable: true }])));
  window.dispatchEvent(Object.defineProperty(make(), 'phase', { value: 'capture' }));
  for (let node = target; node && !stopped; node = node.parent) node.dispatchEvent(make());
  return stopped;
}
let window;

async function surface(t, { battle = false, input = 'touch', device = 'phone', minute = 1150, day = 225 } = {}) {
  window = new EventTarget();
  const body = new Node(), stage = new Node(), ticks = [], heard = [];
  Object.assign(body.dataset, { input, device });
  const values = {
    document: { body, querySelectorAll: () => [], documentElement: new Node(), activeElement: undefined, createElement: () => new Node() },
    addEventListener: window.addEventListener.bind(window), dispatchEvent: window.dispatchEvent.bind(window), innerWidth: 844, innerHeight: 390, localStorage: { getItem: () => null, setItem() {} },
    requestAnimationFrame: done => ticks.push(done), cancelAnimationFrame() { ticks.length = 0; },
  };
  for (const [key, value] of Object.entries(values)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => before ? Object.defineProperty(globalThis, key, before) : delete globalThis[key]);
  }
  const { mountTimeline } = await import('./mapped/timeline.js');
  const clock = { now: undefined };
  const api = mountTimeline(stage, { battle, clock: { day, minute }, change(next) { clock.now = { ...next }; heard.push(clock.now); } });
  api.show(true);
  const [watch] = stage.children, at = name => watch.querySelector(name);
  return { api, watch, body, stage, clock, heard, dial: at('.time-dial'), key: at('.time-key'), play: at('.time-play'), pace: at('.time-speed'),
    digits: at('.time-now span'), part: at('.time-now small'), hour: at('.time-hour'), minute: at('.time-minute'),
    tick(time) { ticks.shift()?.(time); } };
}
/** 다이얼 가운데(150, 150)에서 40px 떨어진, 12시부터 잰 각도의 자리. */
const spot = (angle, pointerId = 1) => ({ pointerId, clientX: 150 + 40 * Math.sin(angle * Math.PI / 180), clientY: 150 - 40 * Math.cos(angle * Math.PI / 180) });
function drag(dial, from, to, id = 1) {
  const step = Math.sign(to - from) * 5;
  send(dial, 'pointerdown', spot(from, id));
  for (let angle = from + step; Math.abs(angle - from) < Math.abs(to - from); angle += step) send(dial, 'pointermove', spot(angle, id));
  send(dial, 'pointermove', spot(to, id));
}

test('시침은 한 바퀴에 12시간, 분침은 한 시간을 돌고 각도는 12시를 끊김 없이 넘는다', () => {
  assert.deepEqual([0, 60, 390, 720, 1150].map(hourTurn), [0, 30, 195, 0, 215]);
  assert.deepEqual([0, 15, 90, 1150].map(minuteTurn), [0, 90, 180, 60]);
  assert.equal(turned(350, 10), 20);
  assert.equal(turned(10, 350), -20);
  assert.equal(turned(-175, 175), -10);
});

test('노란 구간은 지금 보는 반나절의 해다', () => {
  assert.deepEqual(sunSpan(300, 330, 1170), [330, 390]);
  assert.deepEqual(sunSpan(800, 330, 1170), [0, 450]);
});

test('손가락 하나가 잡고, 잡은 순간과 가운데를 지나는 동안은 시각이 가지 않는다', () => {
  const grip = dialGrip();
  assert.equal(grip.take(4, 40, 0, 50), true);
  assert.equal(grip.take(5, 0, 40, 50), false);
  assert.equal(grip.move(40, 0, 50), 0);
  assert.equal(grip.move(0, 40, 50), 180);
  assert.equal(grip.move(1, 1, 50), 0);
  assert.equal(grip.move(0, -40, 50), 0);
  assert.equal(grip.drop(), false);
  grip.take(6, 40, 0, 50);
  assert.equal(grip.drop(), true);
});

test('잡으면 시각이 그대로이고 돌린 각도만큼 간다', async t => {
  const { dial, clock, heard, digits, hour } = await surface(t);
  send(dial, 'pointerdown', spot(100));
  assert.equal(heard.length, 0);
  assert.equal(digits.textContent, '19:10');
  send(dial, 'pointermove', spot(130));
  assert.deepEqual(clock.now, { day: 225, minute: 1210 });
  assert.equal(digits.textContent, '20:10');
  assert.equal(hour.style.transform, 'rotate(245deg)');
});

test('두 바퀴를 돌리면 하루가 가고, 거꾸로 돌리면 전날로 돌아온다', async t => {
  const { dial, clock } = await surface(t);
  drag(dial, 30, 750);
  assert.deepEqual(clock.now, { day: 226, minute: 1150 });
  send(dial, 'pointerup', spot(750));
  drag(dial, 0, -600);
  assert.deepEqual(clock.now, { day: 225, minute: 1390 });
});

test('정오와 자정을 끊김 없이 넘는다', async t => {
  const noon = await surface(t, { minute: 710 });
  drag(noon.dial, 0, 10);
  assert.deepEqual(noon.clock.now, { day: 225, minute: 730 });
  const last = await surface(t, { minute: 1430, day: 365 });
  drag(last.dial, 350, 360);
  assert.deepEqual(last.clock.now, { day: 1, minute: 10 });
  assert.equal(last.digits.textContent, '00:10');
});

test('다른 손가락은 다이얼을 바꾸지 않고, 다이얼을 잡은 손가락은 지도에 닿지 않는다', async t => {
  const { dial, clock, stage } = await surface(t, { battle: true });
  let leaked = 0;
  stage.addEventListener('pointerdown', () => leaked++);
  send(dial, 'pointerdown', spot(0, 7));
  send(dial, 'pointerdown', spot(90, 8));
  send(dial, 'pointermove', spot(180, 8));
  assert.equal(clock.now, undefined);
  assert.deepEqual([...dial.captured], [7]);
  send(dial, 'pointerup', spot(180, 8));
  send(dial, 'pointermove', spot(30, 7));
  assert.equal(clock.now.minute, 1210);
  assert.equal(leaked, 0);
});

test('손가락 전투에서 작은 시계를 누르면 펴지고, 다이얼이나 지도를 누르면 접힌다', async t => {
  const { watch, key, dial, stage, body } = await surface(t, { battle: true });
  const open = () => watch.hasAttribute('data-open');
  assert.equal(open(), false);
  send(key, 'click');
  assert.equal(open(), true);
  assert.equal(key.getAttribute('aria-expanded'), 'true');
  drag(dial, 0, 40);
  send(dial, 'pointerup', spot(40));
  assert.equal(open(), true, '돌리고 놓은 뒤에는 편 채로 있다');
  send(dial, 'pointerdown', spot(40)); send(dial, 'pointerup', spot(40));
  assert.equal(open(), false);
  assert.equal(key.getAttribute('aria-expanded'), 'false');

  send(key, 'click');
  const stick = new Node(), map = new Node(); stick.id = 'touch-ui'; body.append(stick); stage.append(map);
  const at = (x, id = 3) => ({ pointerId: id, clientX: x, clientY: 20 });
  send(stick, 'pointerdown', at(20)); send(stick, 'pointerup', at(20));
  assert.equal(open(), true, '스틱과 조작 단추');
  send(map, 'pointerdown', at(20)); send(map, 'pointerup', at(90));
  assert.equal(open(), true, '지도를 끄는 조준');
  send(dial, 'pointerdown', spot(0, 1));
  send(map, 'pointerdown', at(20)); send(map, 'pointerup', at(20));
  assert.equal(open(), true, '다이얼을 잡은 동안의 다른 손가락');
  send(dial, 'pointermove', spot(40, 1)); send(dial, 'pointerup', spot(40, 1));
  send(map, 'pointerdown', at(20)); send(map, 'pointerup', at(20));
  assert.equal(open(), false);
});

test('마우스 전투와 탐색에서는 다이얼을 눌러도 접지 않는다', async t => {
  for (const setup of [{ battle: true, input: 'pointer', device: 'desktop' }, { battle: false }]) {
    const { watch, dial } = await surface(t, setup);
    watch.toggleAttribute('data-open', true);
    send(dial, 'pointerdown', spot(0)); send(dial, 'pointerup', spot(0));
    assert.equal(watch.hasAttribute('data-open'), true);
  }
});

test('방향키는 1분, Shift 10분, Page 키 1시간, 휠 한 칸은 10분이고 스페이스는 넘겨보낸다', async t => {
  const { dial, clock } = await surface(t, { battle: true });
  const press = (code, shiftKey = false) => { const stopped = send(dial, 'keydown', { code, shiftKey }); return [clock.now?.minute, stopped]; };
  assert.deepEqual(press('Space'), [undefined, false]);
  assert.deepEqual(press('ArrowRight'), [1151, true]);
  assert.deepEqual(press('ArrowDown'), [1150, true]);
  assert.deepEqual(press('ArrowUp', true), [1160, true]);
  assert.deepEqual(press('PageDown'), [1100, true]);
  assert.deepEqual(press('Home'), [0, true]);
  assert.deepEqual(press('End'), [1439, true]);
  send(dial, 'wheel', { deltaY: -100, deltaMode: 0 });
  assert.deepEqual(clock.now, { day: 226, minute: 9 });
  for (let i = 0; i < 12; i++) send(dial, 'wheel', { deltaY: 2.5, deltaMode: 0 });
  assert.equal(clock.now.minute, 6);
});

test('꼭지를 누르면 시간이 흐르고, 다이얼을 잡은 동안은 기다린다', async t => {
  const { play, dial, watch, clock, digits, tick } = await surface(t);
  send(play, 'click');
  assert.equal(watch.dataset.playing, 'true');
  tick(0); tick(100);
  assert.equal(clock.now.minute, 1151);
  let written = 0;
  const text = digits.textContent;
  Object.defineProperty(digits, 'textContent', { get: () => text, set() { written++; } });
  tick(116);
  assert.ok(clock.now.minute > 1151 && clock.now.minute < 1152);
  assert.equal(written, 0, '분이 그대로면 글자를 고치지 않는다');
  const held = clock.now.minute;
  send(dial, 'pointerdown', spot(0));
  tick(132); tick(148);
  assert.equal(clock.now.minute, held);
  send(dial, 'pointerup', spot(0));
  tick(500); tick(600);
  assert.ok(Math.abs(clock.now.minute - held - 1) < 1e-9, '잡고 있던 시간이 한꺼번에 흐르지 않는다');
});

test('시계의 말은 전투와 탐색 모두 고른 언어로 바뀐다', async t => {
  t.after(() => speak('ko'));
  const { dial, part, pace, play } = await surface(t, { battle: true });
  const words = {};
  for (const lang of ['ko', 'en', 'ja', 'de']) {
    await speak(lang);
    window.dispatchEvent(new Event('lq:language'));
    words[lang] = [dial.getAttribute('aria-label'), part.textContent, pace.textContent, play.getAttribute('aria-label')];
  }
  assert.deepEqual(words.ko, ['시각', '저녁', '10분/초', '시간 흐르게 하기']);
  for (let i = 0; i < 4; i++) assert.equal(new Set(Object.values(words).map(row => row[i])).size, 4, JSON.stringify(words));
  await speak('en');
  const map = await surface(t);
  assert.equal(map.part.textContent, words.en[1]);
});
