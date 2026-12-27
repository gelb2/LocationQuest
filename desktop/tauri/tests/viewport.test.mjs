import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkViewport } from '../scripts/viewport.mjs';

function frames(fullscreen = false) {
  return [
    { event: 'frame', inner: [3200, 1800], layout: [1600, 900], webview: [0, 0, 1600, 900], fullscreen },
    { event: 'viewport', inside: [1600, 900], home: [0, 0, 1600, 900], canvas: [0, 0, 1600, 900], scale: 2 },
  ];
}

test('창은 지정한 크기, 전체 화면은 실제 표시 영역을 채운다', () => {
  checkViewport(frames(), [1600, 900], false);
  checkViewport(frames(true), [1280, 800], true);
  assert.throws(() => checkViewport(frames(), [1600, 900], true), /전체 화면/);
});

test('창과 웹뷰가 같아도 웹 문서가 제목 줄만큼 줄면 실패한다', () => {
  const rows = frames();
  rows[1].inside = [1600, 868];
  assert.throws(() => checkViewport(rows, [1600, 900], false), /웹 문서/);
  rows[1].inside = [1600, 900];
  rows[1].home[3] = 868;
  assert.throws(() => checkViewport(rows, [1600, 900], false), /첫 화면/);
  rows[1].home[3] = 900;
  rows[1].canvas[1] = 32;
  assert.throws(() => checkViewport(rows, [1600, 900], false), /구석/);
  assert.throws(() => checkViewport([], [1600, 900], false), /기록/);
});
