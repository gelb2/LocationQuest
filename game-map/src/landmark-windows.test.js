// 정본: [서울 건물의 벽과 창](../../design/TERRAIN-DATA-CANON.md)
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLibrary } from './world-real/factory/index.js';
import { landmark } from './world-real/factory/models/landmark.js';

const lib = buildLibrary({ size: 16 }), ring = [[-30, -20], [30, -20], [30, 20], [-30, 20], [-30, -20]];
const mall = (window, fine) => landmark(lib, { fine, args: { type: 'retail', name: '시험 매장', facing: 180, seed: 3, skin: { finish: 'stone', wall: '#a7a59f', trim: '#8b8983', frame: '#33393b', window } }, building: { ring, height: 40, floors: 8 } });
/** 2층부터 맨 위층까지의 유리 넓이(㎡). 유리는 어둡고 푸른 면이다. */
function glass({ parts }) {
  const at = parts.attributes.position.array, tint = parts.attributes.color, index = parts.index.array, scale = tint.normalized ? 255 : 1;
  let sum = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => index[i + k]), y = (at[a * 3 + 1] + at[b * 3 + 1] + at[c * 3 + 1]) / 3, [r, , blue] = [0, 1, 2].map(k => tint.array[a * tint.itemSize + k] / scale);
    if (y < 8 || y > 38 || blue <= r * 1.1 || blue > .2) continue;
    const u = [0, 1, 2].map(k => at[b * 3 + k] - at[a * 3 + k]), v = [0, 1, 2].map(k => at[c * 3 + k] - at[a * 3 + k]);
    sum += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
  }
  return sum;
}

test('종류별 모형으로 선 매장은 자료의 창을 위층까지 내고, 창 자료가 없는 창고형 매장만 판벽이다', () => {
  const wall = 200 * 30;
  for (const window of ['pair', 'ribbon', 'grid', 'curtain']) for (const fine of [true, false]) assert.ok(glass(mall(window, fine)) > wall * .2, `${window} ${fine ? '가까운' : '먼'} 모형의 유리 ${glass(mall(window, fine)).toFixed(0)}㎡`);
  for (const fine of [true, false]) assert.ok(glass(mall(undefined, fine)) < 1);
});
