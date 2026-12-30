// 정본: [타임랩스](../../design/LIGHTING-EFFECTS-CANON.md#타임랩스)
import assert from 'node:assert/strict';
import test from 'node:test';
import { battleClockLayout } from './battle/on-page/clock.js';
import { movableClock, nearestSeat, placeOf, readShare, shareOf } from './mapped/clock-place.js';
import { turnX, turnY } from '../../game-mode/src/landscape.js';
import { seatBubble } from './battle/argos/talk-bubble.js';

const area = { left: 4, top: 4, right: 840, bottom: 386 };
const stick = { left: 12, top: 230, right: 240, bottom: 372 }, fire = { left: 680, top: 220, right: 832, bottom: 372 };
const clear = (seat, width, height, blocks) => blocks.every(b => seat.x >= b.right || seat.x + width <= b.left || seat.y >= b.bottom || seat.y + height <= b.top);

test('빈자리는 그대로, 조작 위에 놓으면 가장 가까운 빈자리로, 화면 밖은 안으로 옮긴다', () => {
  assert.deepEqual(nearestSeat(400, 100, 48, 48, area, [stick, fire]), { x: 400, y: 100 });
  const beside = nearestSeat(200, 300, 48, 48, area, [stick, fire]);
  assert.deepEqual(beside, { x: 244, y: 300 });
  for (const [x, y] of [[20, 300], [760, 330], [-500, 9000], [9000, -500]]) {
    const seat = nearestSeat(x, y, 157, 166, area, [stick, fire]);
    assert.ok(clear(seat, 157, 166, [stick, fire]));
    assert.ok(seat.x >= area.left && seat.y >= area.top && seat.x + 157 <= area.right && seat.y + 166 <= area.bottom);
  }
  assert.equal(nearestSeat(10, 10, 48, 48, area, [{ left: 0, top: 0, right: 844, bottom: 390 }]), undefined);
});

test('자리는 빈 공간의 비율이라 화면이 바뀌어도 안에 있고, 이상한 저장값은 버린다', () => {
  const share = shareOf(area.right - 48, area.top, 48, 48, area);
  assert.deepEqual(share, { x: 1, y: 0 });
  assert.deepEqual(placeOf(share, 48, 48, { left: 4, top: 4, right: 663, bottom: 371 }), { x: 615, y: 4 });
  assert.deepEqual(readShare('{"x":0.5,"y":1}'), { x: .5, y: 1 });
  for (const text of [null, '', '{', '[]', '{"x":2,"y":0}', '{"x":"0","y":0}', '{"x":0}', 'null']) assert.equal(readShare(text), undefined);
});

// 시계와 꼭지, 상자, 막는 것만 있는 화면. 기본 자리는 (700, 10)이다.
function screen(t, { saved, blocks = [stick, fire], width = 844, height = 390 } = {}) {
  const size = { width, height }, writes = [], data = new Map(saved ? [[battleClockLayout.positionKey, saved]] : []);
  const box = (left, top, right, bottom) => ({ left, top, right, bottom, width: right - left, height: bottom - top, x: left, y: top });
  const parent = { getBoundingClientRect: () => box(0, 0, size.width, size.height) };
  const attrs = new Set(), watch = {
    style: {}, offsetParent: parent, offsetWidth: 48, offsetHeight: 48,
    get offsetLeft() { return this.style.left ? parseFloat(this.style.left) : 700; },
    get offsetTop() { return this.style.top ? parseFloat(this.style.top) : 10; },
    toggleAttribute(key, on) { if (on) attrs.add(key); else attrs.delete(key); },
    hasAttribute: key => attrs.has(key),
  };
  const handle = Object.assign(new EventTarget(), { offsetHeight: 0, offsetTop: 0, setPointerCapture() {} });
  const values = {
    document: { body: { toggleAttribute() {} }, documentElement: {}, querySelectorAll: selector => selector.startsWith('#stick-zone, #fire-pad') ? blocks.map(b => ({ getBoundingClientRect: () => box(b.left, b.top, b.right, b.bottom) })) : [] },
    get innerWidth() { return size.width; }, get innerHeight() { return size.height; },
  };
  for (const key of Object.keys(values)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, ...Object.getOwnPropertyDescriptor(values, key) });
    t.after(() => before ? Object.defineProperty(globalThis, key, before) : delete globalThis[key]);
  }
  const store = {
    getItem: key => data.get(key) ?? null, confirm(key, value) { writes.push(value); data.set(key, value); },
    removeItem(key) { writes.push(null); data.delete(key); }, flush() {},
  };
  const mover = movableClock(watch, [handle, undefined].filter(Boolean), battleClockLayout, store);
  const send = (type, x, y, pointerId = 1) => {
    let stopped = false;
    const event = Object.defineProperties(new Event(type), Object.fromEntries(Object.entries({
      clientX: x, clientY: y, pointerId, button: 0, detail: 1, stopImmediatePropagation: () => { stopped = true; },
    }).map(([key, value]) => [key, { value }])));
    handle.dispatchEvent(event);
    return stopped;
  };
  const drag = (x, y) => { send('pointerdown', 724, 34); send('pointermove', 724 + x - 700, 34 + y - 10); send('pointerup', 724 + x - 700, 34 + y - 10); };
  const at = () => [watch.offsetLeft, watch.offsetTop];
  return { watch, mover, send, drag, at, writes, data, size };
}

test('끄는 동안 손가락을 따라오고 놓을 때 한 번만 저장한다. 다른 손가락은 끼어들지 않는다', t => {
  const { send, at, writes, watch } = screen(t);
  send('pointerdown', 724, 34);
  send('pointermove', 728, 37);
  assert.deepEqual(at(), [700, 10], '8px 안은 누르기다');
  send('pointermove', 524, 134);
  assert.deepEqual(at(), [500, 110]);
  send('pointerdown', 10, 10, 2); send('pointermove', 300, 300, 2); send('pointerup', 300, 300, 2);
  assert.deepEqual(at(), [500, 110]);
  assert.equal(writes.length, 0);
  send('pointermove', -900, 134);
  assert.deepEqual(at(), [4, 110], '화면 밖으로 나가지 않는다');
  send('pointerup', -900, 134);
  send('lostpointercapture', -900, 134);
  assert.equal(writes.length, 1);
  assert.equal(watch.hasAttribute('data-moved'), true);
  assert.equal(send('click', 0, 0), true, '끌고 난 누름은 펴기가 아니다');
  send('pointerdown', 28, 134); send('pointerup', 28, 134);
  assert.equal(send('click', 0, 0), false, '누르기는 그대로다');
});

test('조작 위에 놓으면 비키고, 저장한 자리는 다시 켜거나 화면이 바뀌어도 빈자리다', t => {
  const first = screen(t);
  first.drag(100, 300);
  assert.ok(clear({ x: first.at()[0], y: first.at()[1] }, 48, 48, [stick, fire]));
  const again = screen(t, { saved: first.writes[0] });
  again.mover.settle();
  again.at().forEach((value, i) => assert.ok(Math.abs(value - first.at()[i]) < 1e-6));
  Object.assign(again.size, { width: 667, height: 375 });
  again.mover.settle();
  const [x, y] = again.at();
  assert.ok(x >= 4 && x + 48 <= 663 && y >= 4 && y + 48 <= 371 && clear({ x, y }, 48, 48, [stick, fire]));
  assert.equal(again.writes.length, 0);
});

test('저장값이 없거나 이상하면 기본 자리고, 기본 자리 가까이에 놓으면 되돌아간다', t => {
  for (const saved of [undefined, '{"x":9}', 'x']) {
    const { mover, watch } = screen(t, { saved });
    mover.settle();
    assert.deepEqual(watch.style, {});
  }
  const moved = screen(t, { saved: '{"x":0,"y":0}' });
  moved.mover.settle();
  assert.deepEqual(moved.at(), [4, 4]);
  moved.send('pointerdown', 28, 28); moved.send('pointermove', 28 + 680, 28 + 20); moved.send('pointerup', 28 + 680, 28 + 20);
  assert.equal(moved.watch.style.left, '');
  assert.equal(moved.watch.hasAttribute('data-moved'), false);
  assert.equal(moved.data.size, 0);
});

test('손이 끊기면 끌기 전 자리로 돌아간다', t => {
  const { send, at, writes } = screen(t);
  send('pointerdown', 724, 34); send('pointermove', 424, 134); send('pointercancel', 424, 134);
  assert.deepEqual(at(), [700, 10]);
  assert.equal(writes.length, 0);
});

test('세로로 든 휴대폰은 돌린 좌표라 화면에서 아래로 끈 것이 가로 화면의 오른쪽이다', () => {
  // cw: 가로 화면의 x 는 창의 y, y 는 창 너비에서 x 를 뺀 값이다.
  assert.deepEqual([turnX(1, 100, 500, 844) - turnX(1, 100, 300, 844), turnY(1, 100, 500, 390) - turnY(1, 100, 300, 390)], [200, 0]);
});

test('말풍선은 옮긴 시계가 어디에 있어도 비키고, 옮기지 않은 시계의 자리 계산은 그대로다', () => {
  const none = { left: 0, right: 0, top: 0, bottom: 0 };
  for (const [left, top] of [[10, 10], [350, 120], [680, 40], [300, 220]]) {
    const panel = { left, top, right: left + 157, bottom: top + 166, moved: true };
    const seat = seatBubble({}, left + 80, top + 140, 300, 90, 844, 390, { ticker: none, log: none, feeds: none, panel });
    assert.ok(clear({ x: seat.left, y: seat.top }, 300, 90, [panel]), `${left},${top}`);
  }
});

test('태블릿에서 옮긴 시계는 아래 상태 글이 네 줄로 자랄 높이까지 비킨다', t => {
  const status = { left: 350, top: 320, right: 550, bottom: 362 }, before = globalThis.getComputedStyle;
  t.after(() => { if (before) globalThis.getComputedStyle = before; else delete globalThis.getComputedStyle; });
  const seatOf = (room, own) => {
    const { mover, at } = screen(t, { saved: JSON.stringify(shareOf(420, 268, 48, 48, { left: 4, top: 4, right: 840, bottom: 386 })), blocks: [status] });
    const found = document.querySelectorAll;
    document.querySelectorAll = selector => found(selector).map(element => ({ ...element, matches: sought => own && sought === '.field-status' }));
    globalThis.getComputedStyle = () => ({ getPropertyValue: name => name === '--battle-status-room' ? room : '' });
    mover.settle();
    return at();
  };
  const [, high] = seatOf(' 122px', true);
  assert.ok(Math.abs(high - (362 - 122 - 4 - 48)) < 1e-6, `시계의 윗변이 ${high}px 이다`);
  for (const [room, own] of [['', true], [' 122px', false]]) assert.ok(Math.abs(seatOf(room, own)[1] - 268) < 1e-6, '휴대폰과 데스크톱, 다른 요소는 지금 높이만 비운다');
});
