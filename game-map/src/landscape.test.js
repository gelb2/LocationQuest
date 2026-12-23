import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { heldSide, pictureSize, turnBox, turnX, turnY } from '../../game-mode/src/landscape.js';

// landscape.css 의 두 transform 을 그대로 적은 것. 돌린 화면의 점이 창의 어디에 그려지는지 알려 준다.
const window = { width: 393, height: 852 };
const drawn = { 1: (x, y) => [window.width - y, x], '-1': (x, y) => [y, window.height - x], 0: (x, y) => [x, y] };

test('손가락이 짚은 점은 어느 쪽으로 돌려도 화면에 그린 그 점이다', () => {
  for (const turn of [1, -1, 0]) for (const [x, y] of [[0, 0], [852, 393], [120, 300], [800, 12]]) {
    const [a, b] = drawn[turn](x, y);
    assert.deepEqual([turnX(turn, a, b, window.height), turnY(turn, a, b, window.width)], [x, y]);
  }
});

test('요소의 네모는 돌린 화면의 왼쪽 위와 폭·높이로 돌아온다', () => {
  const own = { left: 700, top: 280, right: 840, bottom: 380, width: 140, height: 100 };
  for (const turn of [1, -1]) {
    const [a, b] = drawn[turn](own.left, own.top), [c, d] = drawn[turn](own.right, own.bottom);
    const seen = { left: Math.min(a, c), right: Math.max(a, c), top: Math.min(b, d), bottom: Math.max(b, d), width: 100, height: 140 };
    assert.deepEqual(turnBox(turn, seen, window.width, window.height), { x: own.left, y: own.top, ...own });
  }
  assert.equal(turnBox(0, own), own);
});

test('CSS 의 회전은 좌표 변환과 같은 방향이다', () => {
  const css = readFileSync(new URL('./landscape.css', import.meta.url), 'utf8');
  assert.match(css, /data-landscape=cw\] \{[^}]*transform: translateX\(100dvw\) rotate\(90deg\)/);
  assert.match(css, /data-landscape=ccw\] \{[^}]*transform: translateY\(100dvh\) rotate\(-90deg\)/);
});

test('휴대폰을 돌리거나 주소창이 바뀌어도 그리기 크기는 같다', () => {
  // 아이폰 15: 가로 전체 화면, 가로 탭, 세로로 든 탭(돌린 뒤), 세로로 든 앱.
  for (const [width, height] of [[852, 393], [852, 334], [659, 393], [852, 393]]) assert.deepEqual(pictureSize(width, height, 852, 393), [852, 393]);
  // 화면을 나눠 쓰는 아이패드는 창의 크기로 그린다.
  assert.deepEqual(pictureSize(561, 744, 1133, 744), [561, 744]);
  assert.deepEqual(pictureSize(800, 500, 1133, 744), [800, 500]);
});

test('중력으로 눕힌 쪽을 알고, 세워 들었을 때는 바꾸지 않는다', () => {
  assert.equal(heldSide(9.3), 'cw');
  assert.equal(heldSide(-9.3), 'ccw');
  assert.equal(heldSide(1.2), undefined);
});
