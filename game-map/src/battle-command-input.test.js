// 정본: [명령 메뉴](../../design/BATTLE-CANON.md#명령-메뉴)
import assert from 'node:assert/strict';
import test from 'node:test';
import { command, mountCommand } from './battle/command.js';

class Element extends EventTarget {
  children = [];
  dataset = {};
  style = {};
  attrs = new Set();
  classes = new Set();
  classList = {
    toggle: (name, on = !this.classes.has(name)) => { if (on) this.classes.add(name); else this.classes.delete(name); },
    add: name => this.classes.add(name), remove: name => this.classes.delete(name), contains: name => this.classes.has(name),
  };
  append(...children) { this.children.push(...children); }
  remove() {}
  contains(node) { return node === this || this.children.some(child => child.contains?.(node)); }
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
  const page = new EventTarget(), hud = new Element(), button = new Element(), halt = new Element();
  const document = {
    body: new Element(), createElement: () => new Element(),
    getElementById: id => id === 'battle-hud' ? hud : id === 'battle-pause' ? halt : null,
    querySelector: selector => selector === '[data-touch=command]' ? button : selector.startsWith('[data-cam=') ? new Element() : null,
  };
  for (const [key, value] of Object.entries({ document, addEventListener: page.addEventListener.bind(page) })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  const modes = { main: 'air', pod: 'both', hmg: 'ground', agl: 'ground' }, cycled = [], routes = [];
  let locked = false;
  const plans = ['short', 'middle', 'long'].map(id => ({ id, label: id }));
  const reset = mountCommand({ driveLocked: () => locked, lockDrive(on) { locked = on; }, navigation: { stops: [] } }, {
    targetMode: () => 'mixed', turretModes: new Proxy({}, { get: () => 'both' }), turretWeapon: id => ({ main: 'main', pod: 'pod', turret_front: 'hmg', hull_left: 'hmg' })[id],
    setTargetMode(mode) { for (const key in modes) modes[key] = mode; }, cycleTargetMode: key => cycled.push(key),
    ROE_META: { both: { label: '양용' } },
  }, () => {}, () => {}, { plans, activePlan: 'middle', follow: plan => routes.push(plan.id) }, () => {});
  t.after(() => reset.dispose());
  const [menu] = hud.children, cells = Object.fromEntries(menu.children.filter(node => node.dataset.direction).map(node => [node.dataset.direction, node]));
  const list = menu.children.at(-1);
  const send = (target, type, detail, at = now) => {
    const event = Object.assign(new Event(type), detail);
    Object.defineProperty(event, 'timeStamp', { value: at });
    target.dispatchEvent(event);
  };
  return {
    modes, cycled, routes, list, locked: () => locked,
    open() { if (!command.stage) command.open(); },
    /** 손가락이 `ms` 뒤에 같은 자리를 짚었다 40ms 뒤에 뗀다. */
    tap(target, ms) { now += ms; send(menu, 'pointerdown'); now += 40; send(target, 'click'); },
    cells,
    key(code) { send(page, 'keydown', { code }); send(page, 'keyup', { code }); },
    down() { send(button, 'pointerdown', { button: 0, pointerId: 7, clientX: 0, clientY: 0 }); },
    /** 16ms마다 `step` 만큼 민다. */
    drag(from, to, step = 12, axis = 'clientX') {
      const way = Math.sign(to - from) || 1;
      for (let at = from; at * way <= to * way; at += step * way) {
        now += 16;
        send(button, 'pointermove', { pointerId: 7, clientX: 0, clientY: 0, [axis]: at });
      }
    },
    rest(ms) { now += ms; },
    up() { send(button, 'pointerup', { pointerId: 7 }); },
  };
}

test('사격 칸을 빠르게 두 번 눌러도 모든 무기의 값이 바뀌지 않고, 다음 화면을 보고 누르면 바뀐다', t => {
  const { modes, open, tap, cells } = surface(t), before = { ...modes };
  open();
  tap(cells.right, 0); tap(cells.right, 120); tap(cells.right, 60);
  assert.equal(command.stage, 2);
  assert.deepEqual(modes, before);
  tap(cells.right, 200);
  assert.equal(command.stage, 3);
  assert.ok(Object.values(modes).every(mode => mode === 'ground'));
});

test('조종과 목적지와 포탑별을 두 번 눌러도 다음 화면의 값이 저장되지 않는다', t => {
  const { open, tap, cells, list, cycled, routes, locked } = surface(t);
  open(); tap(cells.down, 0); tap(cells.down, 150);
  assert.equal(locked(), false);
  command.close();
  open(); tap(cells.up, 0); tap(cells.up, 150);
  assert.deepEqual(routes, []);
  command.close();
  open(); tap(cells.right, 0); tap(cells.down, 500); tap(list.children[2], 150);
  assert.deepEqual(cycled, []);
  // 목록이 열린 뒤에는 잇따라 눌러 값을 넘긴다.
  tap(list.children[0], 400); tap(list.children[0], 60); tap(list.children[0], 60);
  assert.deepEqual(cycled, ['main', 'main', 'main']);
});

test('포탑별 목록은 주포·포드와 부포를 끼운 자리만 보이고, 같은 부포도 자리마다 제 줄로 바꾼다', t => {
  const { open, tap, cells, list, cycled } = surface(t);
  open(); tap(cells.right, 0); tap(cells.down, 500);
  const rows = list.children.filter(row => !row.hidden);
  assert.equal(rows.length, 4);
  tap(rows[2], 400); tap(rows[3], 400);
  assert.deepEqual(cycled, ['turret_front', 'hull_left']);
});

test('키보드로 빠르게 누른 두 방향은 그대로 듣는다', t => {
  const { modes, key } = surface(t);
  key('Tab'); key('KeyD'); key('KeyD');
  assert.ok(Object.values(modes).every(mode => mode === 'ground'));
});

test('명령 단추에서 한 번에 길게 밀면 첫 방향만 고르고, 멈췄다 다시 밀면 고른다', t => {
  const { modes, down, drag, rest, up } = surface(t), before = { ...modes };
  down(); drag(0, 240);
  assert.equal(command.stage, 2);
  assert.deepEqual(modes, before);
  rest(200); drag(243, 300);
  assert.ok(Object.values(modes).every(mode => mode === 'ground'));
  up();
});

test('민 뒤 바로 방향을 바꾸면 그 방향을 고른다', t => {
  const { modes, down, drag, up } = surface(t);
  down(); drag(0, 120); drag(108, 40);
  assert.ok(Object.values(modes).every(mode => mode === 'air'));
  up();
});

test('화면이 밀려 신호가 늦게 와도 이어서 민 것을 멈춘 것으로 보지 않는다', t => {
  const { modes, down, drag, rest, up } = surface(t), before = { ...modes };
  down(); drag(0, 60); rest(200); drag(140, 260);
  assert.equal(command.stage, 2);
  assert.deepEqual(modes, before);
  up();
});
