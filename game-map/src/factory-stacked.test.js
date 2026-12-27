// 정본: [3D 에셋 생성·적층·조립](../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLibrary } from './world-real/factory/index.js';
import { models } from './world-real/factory/models/index.js';
import { stackedFaces } from '../tools/factory/models/stacked-faces.mjs';

const lib = buildLibrary({ size: 16 }), slab = (y, color, turn = 1) => ({ y, color, turn });
/** 가로 2m, 세로 2m인 판을 높이마다 하나씩 놓은 모형 */
function plates(list) {
  const position = [], color = [], index = [];
  for (const { y, color: hue, turn } of list) { const at = position.length / 3; position.push(0, y, 0, 0, y, 2, 2, y, 2, 2, y, 0); for (let i = 0; i < 4; i++) color.push(...hue); index.push(...(turn > 0 ? [0, 1, 2, 0, 2, 3] : [2, 1, 0, 3, 2, 0]).map(i => at + i)); }
  const empty = { attributes: { position: { array: [] } }, index: { array: [] } };
  return { wall: empty, parts: { attributes: { position: { array: position }, color: { array: color, itemSize: 3 } }, index: { array: index } } };
}

test('색이 다른 두 면이 3mm 안쪽으로 포개지면 앞뒤 방향과 상관없이 찾는다', () => {
  const red = [1, 0, 0], blue = [0, 0, 1];
  assert.equal(stackedFaces(plates([slab(1, red), slab(1, blue)]))[0].area, 4);
  assert.equal(stackedFaces(plates([slab(1, red), slab(1.001, blue, -1)]))[0].area, 4);
  assert.deepEqual(stackedFaces(plates([slab(1, red), slab(1, red)])), []); // 같은 색이면 깜빡여도 보이지 않는다.
  assert.deepEqual(stackedFaces(plates([slab(1, red), slab(1.004, blue)])), []);
});

// 이 시험이 생기기 전에 만든 모형이다. 고친 것은 여기서 지운다.
const before = new Set(['peace-hall', 'kyunghee-medical', 'cheongnyangni-station', 'sky-l65-mall', 'seongbuk-library', 'jungnang-library', 'hamilton-hotel']);
for (const [name, make] of Object.entries(models)) if (name !== 'landmark' && !before.has(name)) test(`전용 모형 ${name}은 색이 다른 두 면을 같은 자리에 포개지 않는다`, () => {
  for (const fine of [true, false]) assert.deepEqual(stackedFaces(make(lib, { fine })).map(({ at, area, faces }) => `${fine ? '가까운' : '먼'} 모형 ${area}㎡, 자리 ${at}, 두 면 ${JSON.stringify(faces.map(face => face.map(p => p.map(v => +v.toFixed(2)))))}`), []);
});
