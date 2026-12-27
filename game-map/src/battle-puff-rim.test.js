import test from 'node:test';
import assert from 'node:assert/strict';
import { atlas, billowPixels } from './battle/billows.js';
import { corners, levels, rims, rimShape, rimValues, steps } from './battle/puff-rim.js';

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

test('꼭짓점 표는 두 단계의 여덟모를 모두 감싸고 칸 밖으로 나가지 않는다', () => {
  const { far } = rims(billowPixels(128)), table = corners(far), wide = cells * 8;
  assert.ok(table.every(at => Math.abs(at) <= .5 + 1e-6));
  for (let l = 0; l < levels - 1; l++) for (let s = 0; s < steps.length; s++) for (let c = 0; c < cells; c++) {
    const corner = k => { const at = ((l * steps.length + s) * wide + c * 8 + k % 8) * 2; return [table[at], table[at + 1]]; };
    // 두 단계의 한계 안에 있는 점은 어느 변에서도 바깥이 아니다.
    const reach = ways.map((_, k) => Math.max(far[((l * steps.length + s) * cells + c) * 8 + k], far[(((l + 1) * steps.length + s) * cells + c) * 8 + k]));
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) {
      const p = [(i + .5) / 12 - .5, (j + .5) / 12 - .5];
      if (ways.some((way, k) => p[0] * way[0] + p[1] * way[1] > reach[k])) continue;
      for (let k = 0; k < 8; k++) { const [ax, ay] = corner(k), [bx, by] = corner(k + 1); assert.ok((bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax) >= -1e-6, `단계 ${l} 문턱 ${s} 칸 ${c}`); }
    }
  }
});

test('그림이 없는 자리와 네모로 그리는 불티는 칸 전체를 그린다', () => {
  const { rim, cellSide } = rimValues(new Uint8Array(4));
  assert.equal(rim.value.image.data.length, levels * steps.length * cells * 8 * 2);
  assert.ok(rim.value.image.data.every(at => Math.abs(at) === .5) && cellSide.value === 1);
  const made = {}, geometry = rimShape({ setAttribute: (name, value) => { made[name] = value; }, setIndex: value => { made.index = value; } });
  assert.ok(geometry);
  // 겹친 점을 빼면 네모 하나를 삼각형 둘로 덮는다.
  let covered = 0;
  for (let i = 0; i < made.index.length; i += 3) { const [a, b, c] = made.index.slice(i, i + 3).map(v => [made.position.getX(v), made.position.getY(v)]); covered += ((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2; }
  assert.equal(covered, 1);
});
