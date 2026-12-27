// 정본: [서울 건물의 벽과 창](../../design/TERRAIN-DATA-CANON.md)
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLibrary } from './world-real/factory/index.js';
import { classes, landmark } from './world-real/factory/models/landmark.js';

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

test('전용 모형은 종류의 기본 창보다 외벽 자료의 창을, 자료의 창보다 사진의 창을 먼저 쓴다', () => {
  const shape = (type, window, more = {}) => Array.from(landmark(lib, { args: { type, name: '시험', facing: 180, seed: 5, skin: { finish: 'stone', wall: '#a7a59f', trim: '#8b8983', frame: '#33393b', window }, ...more }, building: { ring, height: 30, floors: 8 } }).parts.attributes.position.array).join();
  for (const type of Object.keys(classes)) {
    const seen = new Set(['pair', 'ribbon', 'grid', 'tall', 'curtain'].map(window => shape(type, window))).size;
    if (type === 'exit' || type === 'hanok' || type === 'church') assert.equal(seen, 1, `${type}은 모양이 정해져 있다`);
    else assert.equal(seen, 5, `${type}이 자료의 창 다섯 가지 가운데 ${seen}가지만 다르게 냈다`);
  }
  // 이름과 살창으로 가린 전각은 종류의 창을 지킨다.
  for (const name of ['창덕궁 돈화문', '화계사 대웅전']) assert.equal(shape('house', 'pair', { name, facing: 180 }).length, shape('house', undefined, { name }).length);
  // 사진의 창은 자료의 창을 이긴다. 사진의 창이 자료와 같은 종류이면 자료만 있을 때와 모양이 같다.
  assert.equal(shape('school', 'grid', { look: { window: { kind: 'punch' } } }), shape('school', 'punch'));
  assert.equal(shape('church', 'grid', { look: { window: { kind: 'punch' } } }) === shape('church', 'grid'), false);
});

test('자료의 창이 많아져도 전용 모형의 삼각형은 기본 창일 때보다 크게 늘지 않는다', () => {
  const triangles = (type, window, floors) => landmark(lib, { args: { type, name: '시험', facing: 180, seed: 5, skin: { finish: 'stone', wall: '#a7a59f', trim: '#8b8983', frame: '#33393b', window } }, building: { ring, height: floors * 3.6, floors } }).triangles;
  for (const type of ['school', 'university', 'culture', 'civic', 'kids']) for (const window of ['pair', 'grid', 'curtain', 'tall', 'ribbon']) for (const floors of [5, 12]) {
    const now = triangles(type, window, floors), usual = triangles(type, undefined, floors);
    assert.ok(now < usual * 1.3, `${type} ${window} ${floors}층: ${now}개, 기본 창 ${usual}개`);
  }
});

test('창 하나가 거의 들어갈 자리가 빈 좁은 벽면은 간격을 15%까지 좁혀 창을 하나 더 넣는다', () => {
  const tower = Object.create(classes.apartment.prototype); Object.assign(tower, { win: { bay: 3.9, width: 3.4, sill: .55, head: .35 }, kind: 'balcony' });
  for (let L = 2.3; L < 40; L += .05) {
    const list = tower.windows({ L }, 0, 3), plain = Math.floor((L - 1.4) / 3.9 + 1e-6), more = list.length - Math.max(1, plain);
    if (!plain) { assert.equal(list.length, 1); continue; }
    assert.ok(more === 0 || more === 1); assert.ok(list[0][0] > .4 && L - list.at(-1)[1] > .4, `벽 ${L.toFixed(2)}m: 끝에서 ${list[0][0].toFixed(2)}m`);
    if (more) assert.ok(list[0][1] - list[0][0] >= 3.4 * .85 - 1e-9 && L - plain * 3.9 > L * .35);
    else assert.ok(L - plain * 3.9 <= L * .35 || (L - 1.4) / 3.9 - plain < .7);
  }
  // 창을 자료에서 받지 않은 건물은 종류의 간격을 지킨다.
  delete tower.kind; assert.equal(tower.windows({ L: 9.1 }, 0, 3).length, Math.floor((9.1 - 2 * tower.margin()) / 3.9));
});
