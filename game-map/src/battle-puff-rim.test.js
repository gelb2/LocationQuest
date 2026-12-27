import test from 'node:test';
import assert from 'node:assert/strict';
import { atlas, billowPixels } from './battle/billows.js';
import { levels, rims, rimShape, rimValues, steps } from './battle/puff-rim.js';

const cells = atlas.across * atlas.down, half = Math.SQRT1_2;
const ways = [[1, 0], [half, half], [0, 1], [-half, half], [-1, 0], [-half, -half], [0, -1], [half, -half]];

for (const side of [128, 192, 256]) test(`${side}화소 구름 그림의 보이는 화소는 모두 여덟모 안에 있다`, () => {
  const pixels = billowPixels(side), { far } = rims(pixels), wide = side * atlas.across;
  for (let c = 0; c < cells; c++) for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const value = pixels[((Math.floor(c / atlas.across) * side + y) * wide + c % atlas.across * side + x) * 4 + 3] / 255;
    for (let s = 0; s < steps.length && value >= steps[s]; s++) for (let k = 0; k < 8; k++) {
      const out = ((x + .5) / side - .5) * ways[k][0] + ((y + .5) / side - .5) * ways[k][1];
      assert.ok(out <= far[(s * cells + c) * 8 + k] + 1e-6, `칸 ${c} 문턱 ${steps[s]} 방향 ${k}: ${out}`);
    }
  }
  // 여덟모의 넓이: 문턱이 오르면 줄고, 가장 낮은 문턱에서도 칸의 3분의 2를 넘지 않는다.
  const area = (s, l = 0) => { let sum = 0; for (let c = 0; c < cells; c++) { const d = k => far[((l * steps.length + s) * cells + c) * 8 + k % 8]; let box = Math.min(1, d(0) + d(4)) * Math.min(1, d(2) + d(6)); for (const k of [1, 3, 5, 7]) box -= Math.max(0, Math.min(.5, d(k - 1)) + Math.min(.5, d(k + 1)) - d(k) / half) ** 2 / 2; sum += box; } return sum / cells; };
  const areas = steps.map((_, s) => area(s));
  for (let s = 1; s < steps.length; s++) assert.ok(areas[s] < areas[s - 1]);
  assert.ok(areas[0] < 2 / 3, areas.join());
  // 네 단계를 줄여 읽는 초고도에서도 칸의 5분의 4를 넘지 않는다.
  assert.ok(area(0, 4) < .8, area(0, 4));
});

test('그림이 없는 자리와 네모로 그리는 불티는 칸 전체를 그린다', () => {
  const { rim, cellSide } = rimValues(new Uint8Array(4));
  assert.equal(rim.value.image.data.length, levels * steps.length * cells * 8);
  assert.ok(rim.value.image.data.every(far => far === 1) && cellSide.value === 1);
  const made = {}, geometry = rimShape({ setAttribute: (name, value) => { made[name] = value; }, setIndex: value => { made.index = value; } });
  assert.ok(geometry);
  // 겹친 점을 빼면 네모 하나를 삼각형 둘로 덮는다.
  let covered = 0;
  for (let i = 0; i < made.index.length; i += 3) { const [a, b, c] = made.index.slice(i, i + 3).map(v => [made.position.getX(v), made.position.getY(v)]); covered += ((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2; }
  assert.equal(covered, 1);
});
