// 정본: design/RENDERING-STRATEGY-CANON.md#메모리와-끊김
import test from 'node:test';
import assert from 'node:assert/strict';
import { shortPasses } from './webgl-resources.js';

test('휴대폰은 한 화면에 이어 그리다가 삼각형이 정한 수를 넘을 때마다 끊어 보낸다', () => {
  const sent = [], targets = [], drawn = [], gl = { TRIANGLES: 4, LINES: 1, flush: () => sent.push(drawn.length) };
  const renderer = { info: { update: (...draw) => drawn.push(draw) }, getContext: () => gl, setRenderTarget(...to) { targets.push([this === renderer, ...to]); } };
  shortPasses(renderer, 100);
  const { update } = renderer.info;
  update(180, 4, 1);
  update(900, 1, 1);
  assert.deepEqual(sent, []);
  update(30, 4, 4);
  assert.deepEqual(sent, [3]);
  update(180, 4, 1);
  // 다른 화면으로 옮기면 GPU가 스스로 끊는다. 새로 센다.
  renderer.setRenderTarget('film', 0, 0);
  update(180, 4, 1);
  assert.deepEqual(sent, [3]);
  assert.deepEqual(targets, [[true, 'film', 0, 0]]);
  assert.equal(drawn.length, 5);
});
