// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import test from 'node:test';
import assert from 'node:assert/strict';
import { hashId } from './mapped/spatial.js';
import { paintPlots } from './world-real/street-plan.js';

const size = 64, level = id => 20 + hashId('plot' + id) % 190;
/** 화소 하나가 1m 인 64m 그림. 왼쪽 위가 (0, 0)이다. */
function draw(buildings) {
  let picture;
  const ctx = { canvas: { width: size, height: size }, getTransform: () => ({ a: 1, d: 1, e: 0, f: 0 }),
    createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }), putImageData(image) { picture = image.data.slice(); } };
  paintPlots(ctx, buildings);
  return (x, z) => picture[(z * size + x) * 4];
}
const wall = (id, x) => ({ id, ring: [[x, 0], [x, size]] });

test('담에서 가장 좁은 폭에 든 건물의 땅이고, 같은 폭이면 목록의 뒤에 있는 건물의 땅이다', () => {
  const at = draw([wall('가', 20), wall('나', 40)]);
  // 담에서 15m 밖은 어느 땅도 아니다.
  assert.deepEqual([at(4, 30), at(5, 30), at(54, 30), at(55, 30)], [0, level('가'), level('나'), 0]);
  // 29.5m 는 가에서 9.5m, 나에서 10.5m 로 둘 다 11.5m 폭이다. 가까운 가가 아니라 뒤에 있는 나의 땅이다.
  assert.equal(at(29, 30), level('나'));
  // 27.5m 는 가에서 7.5m 라 8.5m 폭이고, 나에서는 12.5m 라 더 넓은 폭이다.
  assert.equal(at(27, 30), level('가'));
  assert.equal(draw([wall('나', 40), wall('가', 20)])(29, 30), level('가'));
});

test('앞 조각의 땅이 다음 조각에 남지 않는다', () => {
  draw([wall('가', 20)]);
  const at = draw([wall('나', 60)]);
  assert.deepEqual([at(20, 30), at(60, 30)], [0, level('나')]);
});
