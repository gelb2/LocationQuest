import assert from 'node:assert/strict';
import test from 'node:test';
import { clearBehindHud, lockMark, lockScale } from './battle/lock-mark.js';
import radio from './battle/argos/argos-radio.json' with { type: 'json' };
import { checkBroadcast } from '../../verification/cheat/argos-journal.mjs';
import { stencilWidth } from './battle/stencil.js';

const intersects = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

test('작전 로그와 뉴스 사이에 자리가 없으면 둘 다 피한 곳에 표적 상태와 이름을 표시한다', () => {
  const scale = lockScale(1330, 780);
  const boxes = [
    [1138, 72, 1306, 240], [1138, 252, 1306, 420],
    [24, 24, 464, 402], [476, 24, 905, 127],
  ].map(([left, top, right, bottom]) => ({ left: left / scale, top: top / scale, right: right / scale, bottom: bottom / scale }));
  const mark = {}, name = '[CHN] TYPE 99A';
  const subject = { inside: true, left: 195, top: 52, right: 240, bottom: 70 };
  lockMark(mark, subject, 1330 / scale, 780 / scale, 1, 'LOCKED', name, boxes, true);
  assert.ok(mark.nameX > boxes[2].right && mark.y - 8 > boxes[3].bottom);
  assert.ok(mark.y < boxes[2].bottom);
  assert.ok(mark.switchX > mark.x);
  const label = { left: Math.min(mark.x, mark.nameX) - 2, right: Math.max(mark.labelRight, mark.nameX + stencilWidth(name)) + 2,
    top: mark.y - 8, bottom: mark.y + 14 };
  assert.ok(!boxes.some(box => intersects(box, label)));
});

test('왼쪽 기록 위에 걸린 이름은 옆에 놓고 방송이 길어지면 아래의 빈자리로 옮긴다', () => {
  const log = { left: 10, top: 8, right: 98, bottom: 75 };
  const news = { left: 65, top: 82, right: 183, bottom: 310 };
  const feeds = [{ left: 211, top: 46, right: 278, bottom: 190 }, log, news];
  const subject = { inside: true, left: 10, top: 50, right: 25, bottom: 65 };
  const mark = lockMark({}, subject, 288, 624, 1, 'TRACK', '[USA] STRYKER', feeds);
  assert.ok(mark.nameX > log.right && mark.y < log.bottom);
  subject.top = 136;
  subject.bottom = 151;
  lockMark(mark, subject, 288, 624, 1, 'TRACK', '[USA] STRYKER', feeds);
  assert.ok(mark.nameX > news.right || mark.y - 8 > news.bottom);
});

test('표적 테두리와 연결선은 로그·뉴스를 침범한 부분만 지운다', () => {
  const boxes = [
    { left: 24, top: 24, right: 464, bottom: 402 },
    { left: 476, top: 24, right: 905, bottom: 127 },
  ];
  const cleared = [], ctx = { clearRect(...rect) { cleared.push(rect); } };
  clearBehindHud(ctx, boxes, 330, 44, 589, 128);
  assert.deepEqual(cleared, [[330, 44, 134, 84], [476, 44, 113, 83]]);
  clearBehindHud(ctx, boxes, 500, 130, 680, 310);
  assert.equal(cleared.length, 2);
});

test('휴대전화 방송 검사는 미완성 원문, 잘림, 조작부 겹침, 글 위에 그린 표적을 거부한다', () => {
  const rect = (x, top, width, height) => ({ x, top, width, height, right: x + width, bottom: top + height, chars: 1 });
  const view = {
    width: 360, height: 780, text: radio.timedGlobalNews[0].ticker, clipped: false, ink: [], phone: true,
    log: rect(12, 10, 112, 85), radio: rect(82, 103, 146, 194), records: rect(12, 101, 60, 44),
    map: rect(264, 58, 84, 84), cam: rect(264, 154, 84, 84), music: rect(236, 246, 44, 44),
    time: rect(292, 246, 56, 44), status: rect(70, 550, 220, 42), target: rect(280, 630, 52, 52),
  };
  checkBroadcast(view);
  assert.throws(() => checkBroadcast({ ...view, text: view.text.slice(0, -1) }));
  assert.throws(() => checkBroadcast({ ...view, clipped: true }));
  assert.throws(() => checkBroadcast({ ...view, radio: rect(82, 103, 146, 690) }));
  for (const name of ['log', 'records', 'map', 'cam', 'music', 'time', 'status']) {
    assert.throws(() => checkBroadcast({ ...view, [name]: rect(227, 296, 44, 44) }));
  }
  assert.throws(() => checkBroadcast({ ...view, ink: ['battle-lock / log'] }));
  assert.throws(() => checkBroadcast({ ...view, music: rect(236, 198, 44, 44) }));
  assert.throws(() => checkBroadcast({ ...view, target: rect(280, 224, 52, 52) }));
});

test('작은 지도에 걸린 표적 이름은 아래보다 왼쪽 자리를 먼저 쓴다', () => {
  const map = { left: 170, right: 238, top: 10, bottom: 102, feed: true };
  const subject = { inside: true, left: 100, top: 127, right: 125, bottom: 148 };
  const name = '[CHN] TYPE 99A';
  const mark = lockMark({}, subject, 250, 320, 1, 'LOCKED', name, [map]);
  assert.ok(mark.nameX + stencilWidth(name) < map.left);
  assert.equal(mark.y, 108);
});
