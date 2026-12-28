// 정본: [주행 입력](../../design/BATTLE-CANON.md#주행-입력과-길-막힘)
// 앱이 알린 외장 키와 웹 화면의 키가 실제 명령 메뉴와 주행·발사 코드에 한 번씩만 닿는지 본다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { driveKeys } from '../../game-mode/src/input/drive-keys.js';
import { hardwareKeys } from '../../game-mode/src/input/hardware-keys.js';
import { typing } from '../../game-mode/src/input/typing.js';
import { strikes } from './battle/breach.js';
import { commandKeys } from './battle/command/keys.js';
import { makeCommand } from './battle/command/model.js';

const source = readFileSync(new URL('../../game-mode/src/input/keyboard.js', import.meta.url), 'utf8').replace(/^import .*$/gm, '');

class KeyEvent extends Event {
  constructor(type, { code, key, repeat = false, shiftKey = false, ...init }) { super(type, init); Object.assign(this, { code, key, repeat, shiftKey }); }
}

function surface(t) {
  const page = new EventTarget(), keys = { w: false, s: false, a: false, d: false }, count = { salvo: 0, pod: 0, target: 0, hold: 0, archive: 0, click: 0 };
  /** 초점을 받는 요소. `is` 는 맞는 선택자의 앞머리다. */
  const element = (is, more = {}) => ({
    matches: selector => selector.startsWith(is),
    closest: () => null,
    dispatchEvent(event) { Object.defineProperty(event, 'target', { value: this }); return page.dispatchEvent(event); },
    ...more,
  });
  const body = element('[data-battle]', { hasAttribute: name => name === 'data-battle' });
  const document = { body, activeElement: body, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
  for (const [key, value] of Object.entries({ document, addEventListener: page.addEventListener.bind(page), KeyboardEvent: KeyEvent, getComputedStyle: node => ({ visibility: node.unseen ? 'hidden' : 'visible' }) })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  const command = makeCommand();
  // 실제와 같은 차례로 붙인다: 짝 거르기, 명령 메뉴, 주행과 발사.
  const install = (...given) => {
    hardwareKeys(...given);
    commandKeys({ command, hud: { hidden: false, hasAttribute: () => false }, sound: { focus() {} }, archive: () => count.archive++, hold: () => count.hold++, dragging: () => false });
  };
  new Function('window', 'document', 'keys', 'audio', 'late', 'driveKeys', 'hardwareKeys', 'fireSalvo', 'fireTurretMissilePod', 'typing', source)(
    page, document, keys, { ensureDriveAudio() {} }, {}, driveKeys, install, () => count.salvo++, () => count.pod++, typing);
  page.addEventListener('lq:next-target', () => count.target++);
  const app = detail => page.dispatchEvent(new CustomEvent('lq:key', { detail }));
  /** 웹 화면이 스스로 알린 키. 기본 동작을 막지 않았으면 참이다. */
  const web = (type, code, more = {}) => document.activeElement.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code, key: code, ...more }));
  return {
    page, keys, count, command, document, element,
    /** 초점을 옮기고 창에 알린다. */
    focus(node) { document.activeElement = node; page.dispatchEvent(Object.defineProperty(new Event('focusin'), 'target', { value: node })); },
    pass(ms) { now += ms; t.mock.timers.tick(ms); },
    down: code => app({ code, down: true }), up: code => app({ code, down: false }), cancel: () => app({ cancel: true }), app,
    webDown: (code, more) => web('keydown', code, more), webUp: (code, more) => web('keyup', code, more),
    button() { return element('button', { closest(selector) { return selector.includes('button') ? this : null; }, click() { count.click++; } }); },
  };
}

test('웹 화면에 키가 오지 않아도 앱이 알린 키로 달리고 쏘고 메뉴를 연다', t => {
  const { keys, count, command, down, up } = surface(t);
  for (const [code, way] of Object.entries({ KeyW: 'w', ArrowUp: 'w', KeyS: 's', ArrowDown: 's', KeyA: 'a', ArrowLeft: 'a', KeyD: 'd', ArrowRight: 'd' })) {
    down(code); assert.equal(keys[way], true, code);
    up(code); assert.equal(keys[way], false, code);
  }
  for (const code of ['Space', 'KeyQ', 'KeyR', 'Escape', 'KeyH']) { down(code); up(code); }
  assert.deepEqual(count, { salvo: 1, pod: 1, target: 1, hold: 1, archive: 1, click: 0 });
  down('Tab'); up('Tab');
  assert.equal(command.stage, 1);
  down('Tab'); up('Tab');
  assert.equal(command.stage, 0);
});

test('앱이 알린 숫자 키는 타격의 수만큼 게임에 한 번씩 닿는다', t => {
  const { page, down, up, webDown, webUp } = surface(t), heard = [];
  page.addEventListener('keydown', event => { if (event.code.startsWith('Digit')) heard.push([event.code, event.key]); });
  const wanted = strikes.map((_, i) => ['Digit' + (i + 1), String(i + 1)]);
  assert.equal(wanted.at(-1)[0], 'Digit5');
  for (const [code] of wanted) { down(code); webDown(code); up(code); webUp(code); }
  assert.deepEqual(heard, wanted);
});

test('같은 누름이 앱과 웹 화면 양쪽에서 와도 차례와 관계없이 한 번만 듣는다', t => {
  const { count, command, pass, down, up, webDown, webUp } = surface(t);
  const orders = [
    code => { down(code); webDown(code); up(code); webUp(code); },
    code => { webDown(code); down(code); webUp(code); up(code); },
    code => { down(code); up(code); pass(30); webDown(code); webUp(code); },
    code => { webDown(code); webUp(code); pass(30); down(code); up(code); },
  ];
  orders.forEach((order, i) => {
    for (const code of ['Space', 'KeyQ', 'KeyR', 'KeyH', 'Escape']) order(code);
    assert.deepEqual(count, { salvo: i + 1, pod: i + 1, target: i + 1, archive: i + 1, hold: i + 1, click: 0 }, '차례 ' + i);
    order('Tab');
    assert.equal(command.stage, 1, '메뉴 ' + i);
    // 열린 메뉴에서는 H 와 Esc 가 하는 일이 다르다. 다음 차례는 닫고 시작한다.
    command.close();
    pass(1000);
  });
});

test('빠르게 두 번 누르면 짝이 늦게 와도 두 번으로 듣는다', t => {
  const { count, pass, down, up, webDown, webUp } = surface(t);
  for (let i = 0; i < 2; i++) { down('KeyQ'); up('KeyQ'); pass(60); }
  for (let i = 0; i < 2; i++) { webDown('KeyQ'); webUp('KeyQ'); }
  assert.equal(count.pod, 2);
});

test('뗀 뒤에 늦게 온 웹 화면의 누름과 되풀이로 다시 달리지 않는다', t => {
  const { keys, down, up, webDown, webUp } = surface(t);
  down('KeyW'); up('KeyW');
  webDown('KeyW'); webDown('KeyW', { repeat: true });
  assert.equal(keys.w, false);
  webUp('KeyW'); down('KeyW');
  assert.equal(keys.w, true);
});

test('함께 누른 W 와 ↑ 는 하나를 떼도 남고, 반대 방향은 둘 다 눌린 것으로 전한다', t => {
  const { keys, down, up, webDown } = surface(t);
  down('KeyW'); webDown('KeyW'); down('ArrowUp');
  up('KeyW'); assert.equal(keys.w, true);
  down('KeyS'); assert.deepEqual([keys.w, keys.s], [true, true]);
  up('ArrowUp'); assert.deepEqual([keys.w, keys.s], [false, true]);
});

test('연결 해제와 앱 비활성의 취소는 쥔 키를 모두 놓고, 다시 누르면 듣는다', t => {
  const { keys, count, pass, down, up, cancel } = surface(t);
  down('KeyW'); down('KeyA'); down('Space');
  cancel();
  assert.deepEqual(keys, { w: false, s: false, a: false, d: false });
  pass(2000);
  assert.equal(count.salvo, 1, '취소한 스페이스가 되풀이됐다');
  up('KeyW'); assert.equal(keys.w, false);
  down('KeyW'); assert.equal(keys.w, true);
});

test('창이 초점을 잃으면 앱이 알린 키도 놓고 되풀이를 멈춘다', t => {
  const { page, keys, count, pass, down } = surface(t);
  down('KeyW'); down('Space');
  page.dispatchEvent(new Event('blur'));
  pass(2000);
  assert.equal(keys.w, false);
  assert.equal(count.salvo, 1);
});

test('쥔 스페이스는 되풀이되고 한 번짜리 동작은 되풀이되지 않는다', t => {
  const { count, pass, down, up, webDown } = surface(t);
  down('Space'); pass(500); pass(90);
  assert.equal(count.salvo, 3);
  up('Space'); pass(1000);
  assert.equal(count.salvo, 3);
  for (const code of ['KeyQ', 'KeyR', 'KeyH', 'Escape']) { down(code); pass(700); up(code); }
  assert.deepEqual([count.pod, count.target, count.archive, count.hold], [1, 1, 1, 1]);
  // 웹 화면도 그 키를 알리면 그쪽의 되풀이만 쓴다.
  down('Space'); webDown('Space'); pass(1000);
  assert.equal(count.salvo, 4);
  webDown('Space', { repeat: true });
  assert.equal(count.salvo, 5);
});

test('글자를 적는 칸의 키와 정하지 않은 키는 앱에서 받지 않는다', t => {
  const { count, keys, document, element, app, down, up, webDown } = surface(t);
  document.activeElement = element('textarea');
  for (const code of ['KeyW', 'KeyQ', 'Space', 'Escape', 'Tab']) { down(code); up(code); }
  assert.deepEqual([keys.w, count.pod, count.salvo, count.hold], [false, 0, 0, 0]);
  document.activeElement = document.body;
  let told = 0;
  addEventListener('keydown', () => told++);
  for (const detail of [{ code: 'KeyZ', down: true }, { code: 'constructor', down: true }, { code: 'KeyW', down: 'true' }, { code: 'KeyW' }, {}, null]) app(detail);
  assert.equal(told, 0);
  // 단축키와 한글 조합은 웹 화면의 것을 그대로 둔다.
  assert.equal(webDown('KeyR', { metaKey: true }), true);
  assert.equal(webDown('KeyW', { isComposing: true }), true);
  assert.deepEqual([count.target, keys.w], [0, false]);
});

test('초점이 있는 단추는 Enter 와 스페이스로 한 번만 눌린다', t => {
  const { count, document, button, pass, down, up, webDown, webUp } = surface(t);
  document.activeElement = button();
  down('Enter');
  assert.equal(count.click, 1);
  assert.equal(webDown('Enter'), false, '브라우저가 한 번 더 누른다');
  up('Enter'); webUp('Enter');
  pass(1000);
  down('Space'); assert.equal(count.click, 1);
  webDown('Space'); up('Space');
  assert.equal(count.click, 2);
  assert.equal(webUp('Space'), false, '브라우저가 한 번 더 누른다');
  assert.equal(count.salvo, 0);
  pass(1000);
  // 웹 화면이 먼저 알렸으면 누르는 일도 브라우저에 맡긴다.
  assert.equal(webDown('Enter'), true); down('Enter');
  assert.equal(webDown('Space'), true); down('Space'); up('Space');
  assert.equal(webUp('Space'), true);
  assert.equal(count.click, 2);
});

test('글자를 적는 칸에서 웹 화면이 알린 키도 게임에 닿지 않고 그 칸에 남는다', t => {
  const { count, keys, command, element, focus, webDown, webUp } = surface(t);
  focus(element('textarea'));
  for (const code of ['KeyW', 'ArrowUp', 'KeyQ', 'KeyR', 'KeyH', 'Space', 'Tab', 'Escape']) {
    assert.equal(webDown(code), true, code + ' 의 기본 동작을 막았다'); webUp(code);
  }
  assert.deepEqual(count, { salvo: 0, pod: 0, target: 0, hold: 0, archive: 0, click: 0 });
  assert.deepEqual([keys.w, command.stage], [false, 0]);
});

test('글자 칸으로 초점이 가거나 페이지가 가려지거나 멈춤·기록을 열면 쥔 주행과 발사를 놓는다', t => {
  const { page, count, keys, document, element, focus, pass, down, up, webDown, webUp } = surface(t);
  const screen = element('button', { closest: selector => selector.startsWith('#battle-command[data-paused]') ? screen : null });
  const covers = {
    '글자 칸': () => focus(element('textarea')),
    '멈춤과 기록': () => focus(screen),
    가림() { document.hidden = true; page.dispatchEvent(new Event('visibilitychange')); document.hidden = false; },
  };
  for (const [name, cover] of Object.entries(covers)) for (const [press, lift] of [[down, up], [webDown, webUp]]) {
    const before = count.salvo;
    press('KeyW'); press('Space');
    assert.deepEqual([keys.w, count.salvo], [true, before + 1], name);
    cover();
    assert.equal(keys.w, false, name);
    focus(document.body);
    // 쥔 채로 돌아왔다. 되풀이는 새로 누른 것이 아니다.
    webDown('KeyW', { repeat: true }); webDown('Space', { repeat: true }); pass(1000);
    assert.deepEqual([keys.w, count.salvo], [false, before + 1], name);
    lift('Space'); lift('KeyW'); press('KeyW');
    assert.equal(keys.w, true, name);
    lift('KeyW'); pass(1000);
  }
});

test('취소하고 바로 다른 길로 누른 키를 앞 누름의 짝으로 버리지 않는다', t => {
  const { keys, count, cancel, down, up, webDown, webUp } = surface(t);
  down('KeyW'); cancel(); webDown('KeyW');
  assert.equal(keys.w, true);
  cancel(); assert.equal(keys.w, false);
  down('KeyW'); assert.equal(keys.w, true);
  up('KeyW');
  down('KeyQ'); up('KeyQ'); cancel(); webDown('KeyQ'); webUp('KeyQ');
  assert.equal(count.pod, 2);
});

test('떼는 신호 하나를 놓쳐도 다음 누름은 어느 길로 와도 듣는다', t => {
  const { count, keys, pass, down, up, webDown, webUp } = surface(t);
  webDown('KeyQ'); pass(600); down('KeyQ'); webDown('KeyQ'); up('KeyQ'); webUp('KeyQ');
  assert.equal(count.pod, 2);
  pass(600);
  down('KeyQ'); pass(600); webDown('KeyQ'); webUp('KeyQ');
  assert.equal(count.pod, 4);
  pass(600);
  webDown('KeyW'); pass(600); down('KeyW'); up('KeyW');
  assert.equal(keys.w, false);
});

/** 멈춤 화면에서 연 소리 창. 닫기, 못 쓰는 단추 넷, 막대, 켜기 단추가 차례로 있다. */
function soundDialog(all) {
  const { document, element, count, focus } = all, dialog = { closed: 0, dispatchEvent: () => true, close() { dialog.closed++; }, querySelectorAll: () => items };
  const node = (is, more = {}) => {
    const made = element(is, {
      tabIndex: 0, getClientRects: () => [1], focus() { focus(made); }, click() { count.click++; },
      closest: selector => selector === 'dialog:modal' ? dialog : is === 'button' && selector.includes('button') ? made : null, ...more,
    });
    return made;
  };
  const close = node('button'), mute = node('button');
  const range = node('input[type=range]', { value: 50, stepUp() { this.value++; }, stepDown() { this.value--; } });
  const blocked = node('button', { closest: selector => selector === '[hidden], [inert]' ? blocked : null });
  const items = [close, node('button', { matches: selector => selector === ':disabled' }), blocked, node('button', { tabIndex: -1 }), node('button', { getClientRects: () => [] }), node('button', { unseen: true }), range, mute];
  document.getElementById = id => id === 'map-sound' ? { open: true } : null;
  document.querySelector = selector => selector === '#battle-command[data-paused]' ? {} : null;
  focus(close);
  return { dialog, close, range, mute };
}

test('앱의 키만 와도 소리 창에서 초점을 옮기고 막대를 움직이고 단추를 누르고 닫는다', t => {
  const all = surface(t), { document, count, command, pass, down, up } = all, { dialog, close, range, mute } = soundDialog(all);
  const tap = code => { down(code); up(code); };
  const told = [];
  for (const type of ['input', 'change']) all.page.addEventListener(type, () => told.push(type));
  tap('Tab'); assert.equal(document.activeElement, range, '못 쓰는 단추를 건너뛰지 않았다');
  tap('ArrowRight'); tap('ArrowUp'); assert.equal(range.value, 52);
  tap('ArrowLeft'); assert.equal(range.value, 51);
  assert.deepEqual(told, ['input', 'change', 'input', 'change', 'input', 'change']);
  down('ArrowDown'); pass(500); up('ArrowDown'); assert.equal(range.value, 49);
  tap('Tab'); assert.equal(document.activeElement, mute);
  tap('Enter'); tap('Space'); assert.equal(count.click, 2);
  tap('Tab'); assert.equal(document.activeElement, close);
  down('ShiftLeft'); tap('Tab'); assert.equal(document.activeElement, mute);
  tap('Tab'); assert.equal(document.activeElement, range); up('ShiftLeft');
  tap('Tab'); assert.equal(document.activeElement, mute);
  tap('Escape'); assert.equal(dialog.closed, 1);
  assert.deepEqual([command.stage, count.salvo, count.hold], [0, 0, 0]);
});

test('웹 화면도 같은 키를 알리면 초점과 막대의 기본 동작이 두 번 일어나지 않는다', t => {
  const all = surface(t), { document, pass, down, up, webDown, webUp } = all, { dialog, close, range } = soundDialog(all);
  down('Tab'); assert.equal(webDown('Tab'), false); up('Tab'); webUp('Tab');
  assert.equal(document.activeElement, range);
  down('ArrowRight'); assert.equal(webDown('ArrowRight'), false); up('ArrowRight'); webUp('ArrowRight');
  assert.equal(range.value, 51);
  pass(1000);
  // 웹 화면이 먼저 알렸으면 브라우저가 한다. 앱의 짝은 아무것도 하지 않는다.
  assert.equal(webDown('ArrowRight'), true); down('ArrowRight'); webUp('ArrowRight'); up('ArrowRight');
  assert.equal(range.value, 51);
  assert.equal(webDown('Tab'), true); all.focus(close); down('Tab'); webUp('Tab'); up('Tab');
  assert.equal(document.activeElement, close);
  pass(1000);
  down('Escape'); assert.equal(webDown('Escape'), false);
  assert.equal(dialog.closed, 1);
});

test('앱이 없는 브라우저의 키는 그대로 듣는다', t => {
  const { keys, count, webDown, webUp } = surface(t);
  webDown('KeyW'); webDown('KeyW', { repeat: true });
  assert.equal(keys.w, true);
  webUp('KeyW'); assert.equal(keys.w, false);
  webDown('Space'); webDown('Space', { repeat: true }); webUp('Space');
  webDown('Space'); webUp('Space');
  assert.equal(count.salvo, 3);
  webDown('KeyQ'); webDown('KeyQ', { repeat: true }); webUp('KeyQ');
  assert.equal(count.pod, 1);
});
