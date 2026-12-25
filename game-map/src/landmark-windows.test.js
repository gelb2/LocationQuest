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

/** 2층부터 맨 위층까지 유리의 [켜진 넓이, 전체 넓이]. 유리는 밤 불빛이 음수로 적힌 면이고, 꺼진 유리는 -0.12다. */
function night({ parts }) {
  const at = parts.attributes.position.array, finish = parts.attributes.finish, index = parts.index.array, area = [0, 0];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => index[i + k]), glow = finish.array[a * finish.itemSize + 2];
    if (at[a * 3 + 1] < 8 || glow > -.05) continue;
    const u = [0, 1, 2].map(k => at[b * 3 + k] - at[a * 3 + k]), v = [0, 1, 2].map(k => at[c * 3 + k] - at[a * 3 + k]), size = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
    area[1] += size; if (glow < -.13) area[0] += size;
  }
  return area;
}

test('전용 모형의 창도 밤에 일반 건물과 같은 비율로 켜진다: 창 48%, 유리벽 40%', () => {
  const tower = (type, window, size, name = '시험') => landmark(lib, { args: { type, name, facing: 180, seed: 5, skin: { finish: 'stone', wall: '#a7a59f', trim: '#8b8983', frame: '#33393b', window } }, building: { ring: ring.map(([x, z]) => [x * size, z * size]), height: 60, floors: 16 } });
  // 창이 적은 건물은 벽에 구멍을 내고(pierced), 많은 건물은 유리를 벽에 붙인다(storey). 두 길을 모두 본다.
  for (const [type, window, share] of [['university', 'pair', .48], ['retail', 'curtain', .4], ['office', 'grid', .4], ['hospital', 'ribbon', .48]]) for (const size of [.25, 1]) {
    const [lit, all] = night(tower(type, window, size));
    assert.ok(Math.abs(lit / all - share) < .11, `${type} ${window} ${size}: 켜진 유리 ${(lit / all * 100).toFixed(1)}%`);
  }
  // 밤에 비는 건물은 6%만 켠다.
  for (const [type, window, name] of [['church', 'pair', '시험'], ['culture', 'lattice', '경복궁 근정전'], ['culture', 'pair', '서울역사박물관'], ['house', 'pair', '창덕궁 돈화문']]) {
    const [lit, all] = night(tower(type, window, 1, name));
    assert.ok(lit / all < .12, `${name} ${type}: 켜진 유리 ${(lit / all * 100).toFixed(1)}%`);
  }
  const [lit, all] = night(tower('culture', 'pair', 1, '100주년 기념관')); assert.ok(lit / all > .3, `강의동 ${(lit / all * 100).toFixed(1)}%`);
});
