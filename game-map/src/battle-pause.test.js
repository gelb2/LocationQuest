// 정본: [멈춤과 음량](../../design/BATTLE-CANON.md#멈춤과-음량)
import assert from 'node:assert/strict';
import test from 'node:test';
import { command, mountCommand } from './battle/command.js';
import { frameClock } from './battle/frame-clock.js';

class Element extends EventTarget {
  children = [];
  dataset = {};
  attrs = new Set();
  classList = { toggle() {}, contains() { return false; } };
  append(...children) {
    for (const child of children) { child.parent = this; this.children.push(child); }
  }
  remove() { this.parent.children = this.parent.children.filter(node => node !== this); }
  contains(node) { return node === this || this.children.some(child => child.contains?.(node)); }
  setAttribute(key) { this.attrs.add(key); }
  hasAttribute(key) { return this.attrs.has(key); }
  removeAttribute(key) { this.attrs.delete(key); }
  toggleAttribute(key, on) { if (on) this.attrs.add(key); else this.attrs.delete(key); }
  querySelector() { return new Element(); }
  focus() {}
  hasPointerCapture() { return false; }
}

function surface(t) {
  const page = new EventTarget(), hud = new Element(), button = new Element();
  const halt = new Element(), name = new Element();
  halt.querySelector = () => name;
  const document = {
    body: new Element(), createElement: () => new Element(),
    getElementById: id => id === 'battle-hud' ? hud : id === 'battle-pause' ? halt : null,
    querySelector: selector => selector === '[data-touch=command]' ? button :
      selector.startsWith('[data-cam=') ? new Element() : null,
  };
  for (const [key, value] of Object.entries({ document, addEventListener: page.addEventListener.bind(page) })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const clock = frameClock();
  let now = 0, paused = false, played = 0;
  const reset = mountCommand({ driveLocked: () => false }, { targetMode: () => 'both' },
    () => {}, on => { paused = on; }, { plans: [] }, () => {});
  t.after(() => reset.dispose());
  const [menu] = hud.children;
  const run = frames => {
    for (let i = 0; i < frames; i++) { const dt = clock.step(now += 1000 / 60, paused); if (dt !== undefined) played += dt; }
    return played;
  };
  const key = code => page.dispatchEvent(Object.assign(new Event('keydown'), { code }));
  const click = node => node.dispatchEvent(new Event('click'));
  return { page, menu, halt, run, key, click, label: () => name.textContent, paused: () => paused };
}

test('멈춤 단추를 누르면 전투 시계가 서고 다시 누르면 멈춘 시간을 건너뛰어 이어진다', t => {
  const { halt, run, click, label, paused } = surface(t);
  const before = run(61);
  assert.ok(Math.abs(before - 1) < 1e-9);
  click(halt);
  assert.equal(paused(), true);
  assert.equal(label(), '계속');
  assert.equal(run(600), before, '멈춘 10초 동안 시계가 갔다');
  click(halt);
  assert.equal(paused(), false);
  assert.equal(command.stage, 0);
  assert.equal(label(), '멈춤');
  assert.ok(Math.abs(run(1) - before - 1 / 60) < 1e-9, '멈춘 시간이 한꺼번에 흘렀다');
});

test('시각이 거꾸로 가도 전투의 한 걸음은 음수가 되지 않는다', () => {
  const clock = frameClock();
  assert.equal(clock.step(9000, false), 0);
  assert.equal(clock.step(7000, false), 0);
  assert.ok(Math.abs(clock.step(7016, false) - .016) < 1e-9);
  assert.equal(clock.step(9000, false), .05);
});

test('Esc로 멈추고 Esc로 잇는다. 초점을 잃거나 바깥을 눌러도 멈춘 채다', t => {
  const { page, key, paused, menu } = surface(t);
  key('Escape');
  assert.equal(paused(), true);
  page.dispatchEvent(new Event('blur'));
  assert.equal(paused(), true);
  assert.ok(menu.hasAttribute('data-paused'));
  assert.equal(menu.children[1].hidden, false, '멈춤 화면에 소리 단추가 없다');
  assert.equal(menu.children[0].textContent, '멈춤');
  key('Escape');
  assert.equal(paused(), false);
  assert.equal(menu.hasAttribute('data-paused'), false);
});

test('명령 메뉴가 열린 상태에서 멈춤 단추를 누르면 닫지 않고 멈춘다', t => {
  const { halt, key, click, paused } = surface(t);
  key('Tab');
  assert.equal(paused(), false);
  click(halt);
  assert.equal(paused(), true);
  assert.equal(command.stage, 2);
});
