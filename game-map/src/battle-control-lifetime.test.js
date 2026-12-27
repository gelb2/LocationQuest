// 정본: [탐색과 전투를 오갈 때](../../design/BATTLE-CANON.md#탐색과-전투를-오갈-때) · 안내: [지도 전투 조작](../../game-mode/README.md#지도-전투-조작)
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { command, mountCommand } from './battle/command.js';
import { mountIdle } from './battle/idle.js';

class Element extends EventTarget {
  children = [];
  dataset = {};
  attrs = new Set();
  classList = { toggle() {}, contains() { return false; } };
  append(...children) {
    for (const child of children) { child.parent = this; this.children.push(child); }
  }
  remove() { this.parent.children = this.parent.children.filter(node => node !== this); }
  setAttribute(key) { this.attrs.add(key); }
  hasAttribute(key) { return this.attrs.has(key); }
  removeAttribute(key) { this.attrs.delete(key); }
  toggleAttribute(key, on) { if (on) this.attrs.add(key); else this.attrs.delete(key); }
  querySelector() { return new Element(); }
  focus() {}
  setPointerCapture(id) { this.capture = id; }
  hasPointerCapture(id) { return this.capture === id; }
  releasePointerCapture() { this.capture = undefined; }
}

function surface(t) {
  const page = new EventTarget(), body = new Element(), hud = new Element(), button = new Element();
  const timers = new Map(), observers = new Set();
  const halt = new Element();
  const document = {
    body, createElement: () => new Element(),
    getElementById: id => id === 'battle-hud' ? hud : id === 'battle-pause' ? halt : null,
    querySelector: selector => selector === '[data-touch=command]' ? button :
      selector.startsWith('[data-cam=') || selector === '.stage' ? new Element() : null,
  };
  class MutationObserver {
    observe() { observers.add(this); }
    disconnect() { observers.delete(this); }
  }
  for (const [key, value] of Object.entries({ document, MutationObserver, addEventListener: page.addEventListener.bind(page) })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => { timers.set(fn, ms); return fn; });
  t.mock.method(globalThis, 'clearTimeout', id => timers.delete(id));
  const send = (target, type, detail) => target.dispatchEvent(Object.assign(new Event(type), detail));
  const key = code => send(page, 'keydown', { code });
  const press = () => send(button, 'pointerdown', { button: 0, pointerId: 7, clientX: 0, clientY: 0 });
  const mount = () => mountCommand({ driveLocked: () => false }, { targetMode: () => 'both' },
    () => {}, () => {}, { plans: [] }, () => {});
  return { page, hud, button, timers, observers, key, press, mount };
}

const input = ['keydown', 'keyup', 'blur', 'pointerdown', 'pointerup', 'pointercancel',
  'pointerover', 'pointerout', 'pointermove', 'click', 'wheel', 'focusin', 'focusout'];

test('명령은 임시 복귀 뒤 다시 열리고 완전 종료 때 키·버튼·닫기 예약을 해제한다', t => {
  const { page, hud, button, timers, key, press, mount } = surface(t);
  const reset = mount();
  const menu = hud.children[0], cells = menu.children.slice();
  key('Tab');
  assert.equal(command.stage, 1);
  reset();
  assert.equal(command.stage, 0);
  press();
  assert.equal(button.capture, 7);
  key('ArrowDown');
  key('ArrowRight');
  assert.equal(command.stage, 3);
  assert.deepEqual([...timers.values()], [250]);
  reset.dispose();
  reset.dispose();
  assert.equal(button.capture, undefined);
  assert.equal(timers.size, 0);
  assert.equal(hud.children.length, 0);
  for (const type of input) assert.equal(getEventListeners(page, type).length, 0, type);
  for (const type of ['pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'lostpointercapture'])
    assert.equal(getEventListeners(button, type).length, 0, type);
  for (const node of [...cells, ...cells.at(-1).children]) assert.equal(getEventListeners(node, 'click').length, 0);
  key('Tab'); press();
  assert.equal(command.stage, 0);
  const replacement = mount();
  key('Tab');
  reset.dispose();
  assert.equal(command.stage, 1);
  replacement.dispose();
});

test('잠시 숨긴 조작판은 재사용하고 완전히 닫으면 감시·입력·3초 예약을 다시 걸지 않는다', t => {
  const { page, hud, observers, timers, key } = surface(t);
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const idle = mountIdle({ hud });
  idle.start();
  assert.deepEqual([...timers.values()], [3000]);
  idle.stop();
  key('KeyW');
  assert.equal(timers.size, 0);
  idle.start();
  assert.deepEqual([...timers.values()], [3000]);
  assert.equal(observers.size, 1);
  const [check] = timers.keys();
  timers.delete(check);
  now = 3000;
  check();
  assert.ok(document.body.hasAttribute('data-battle-idle'), '탐색에서 누른 키가 전투 조작으로 남았다');
  idle.wake();
  assert.equal(timers.size, 1);
  idle.dispose();
  idle.dispose();
  assert.equal(observers.size, 0);
  for (const type of input) assert.equal(getEventListeners(page, type).length, 0, type);
  idle.start(); idle.wake(); key('KeyW');
  assert.equal(timers.size, 0);
});

test('같은 화면에서 다시 준비해도 전역 입력을 한 벌만 쓴다', t => {
  const { mount, page, hud, timers, observers } = surface(t);
  const count = () => input.reduce((sum, type) => sum + getEventListeners(page, type).length, 0);
  for (let i = 0; i < 5; i++) {
    const reset = mount(), idle = mountIdle({ hud });
    idle.start();
    assert.equal(count(), 17);
    reset(); idle.stop();
    assert.equal(count(), 17);
    reset.dispose(); idle.dispose();
    assert.equal(count(), 0);
    assert.equal(timers.size + observers.size + hud.children.length, 0);
  }
});

test('전투는 전투 단추의 규칙을 붙인 idle.js 로만 쉬는 화면을 부른다', () => {
  assert.match(readFileSync(new URL('./battle/index.js', import.meta.url), 'utf8'), /import \{ mountIdle \} from '\.\/idle\.js'/);
});
