// 정본: [궁궐과 한옥 전용 모형](../../design/landmarks/PALACES-CANON.md#경복궁)
// 경복궁 근정전 좌우 행각의 모서리와 층이 지는 자리, 덕수궁 함녕전 행각의 서쪽 복도.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildLibrary } from './world-real/factory/index.js';
import { models } from './world-real/factory/models/index.js';
import { PAINT } from './world-real/factory/models/sights/parts-palace.js';

const lib = buildLibrary({ size: 16 }), built = new Map();
const model = (id, fine = true) => { const key = id + fine; if (!built.has(key)) built.set(key, models[id](lib, { fine })); return built.get(key); };
const triangles = (geometry, keep) => {
  const at = geometry.attributes.position.array, index = geometry.index.array, out = [];
  for (let i = 0; i < index.length; i += 3) if (keep(index[i])) out.push([0, 1, 2].map(k => [0, 1, 2].map(j => at[index[i + k] * 3 + j])));
  return out;
};
const roofs = new Map();
/** (x, z) 바로 위 기와 면의 가장 높은 자리. */
function roofY(id, fine, x, z) {
  if (!roofs.has(id + fine)) { const { wall } = model(id, fine), slot = wall.attributes.slot.array; roofs.set(id + fine, triangles(wall, i => slot[i * 4] === lib.layerOf['roof-tile'])); }
  let top = -Infinity;
  for (const [a, b, c] of roofs.get(id + fine)) {
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, w = 1 - u - v;
    if (u >= -1e-6 && v >= -1e-6 && w >= -1e-6) top = Math.max(top, u * a[1] + v * b[1] + w * c[1]);
  }
  return top;
}
const unit = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };

const runs = {
  'gb-geunjeong-west': { main: [[-8.02, 88.9], [-54.8, 88.9], [-54.6, -40.9], [-4.27, -40.8]], second: [[-49.6, -45.5], [-49.6, -79.2], [-4.81, -79.1]], loft: { z: 39.9, out: x => x < -62, offset: .416 }, inner: 1 },
  'gb-geunjeong-east': { main: [[7.32, 88.9], [52.5, 89], [53.4, -40.8], [5.07, -40.8]], second: [[50.4, -45.4], [50.9, -79.1], [7.21, -79]], loft: { z: 39.7, out: x => x > 61, offset: .357 }, inner: -1 },
};

for (const [id, { main, second, loft, inner }] of Object.entries(runs)) {
  test(`${id}: 모서리에서 만나는 두 지붕의 높이가 같다`, () => {
    for (const fine of [true, false]) for (const [nodes, half, count] of [[main, 5.28, 2], [second, 3.6, 1]]) for (let j = 1; j <= count; j++) {
      const a = unit(nodes[j - 1], nodes[j]), b = unit(nodes[j], nodes[j + 1]), normal = [-a[1] - b[1], a[0] + b[0]];
      const k = 1 / (1 + a[0] * b[0] + a[1] * b[1]);
      for (const part of [-.7, -.3, .3, .7]) {
        const p = [nodes[j][0] + normal[0] * k * part * half, nodes[j][1] + normal[1] * k * part * half];
        const before = roofY(id, fine, p[0] - a[0] * .1, p[1] - a[1] * .1), after = roofY(id, fine, p[0] + b[0] * .1, p[1] + b[1] * .1);
        assert.ok(Math.abs(before - after) < .03, `${fine ? '가까운' : '먼'} 모형 모서리 ${j} ${part}: ${before.toFixed(3)} / ${after.toFixed(3)}`);
      }
    }
  });

  test(`${id}: 층이 지는 자리는 한 장의 박공이 두 지붕 사이를 막는다`, () => {
    const eave = new THREE.Color(PAINT.eave), half = 5.28;
    for (const fine of [true, false]) {
      const dir = unit(main[1], main[2]), side = [-dir[1], dir[0]], length = Math.hypot(main[2][0] - main[1][0], main[2][1] - main[1][1]);
      const local = (s, u) => [main[1][0] + dir[0] * s + side[0] * u, main[1][1] + dir[1] * s + side[1] * u];
      const { parts } = model(id, fine), colour = parts.attributes.color.array;
      const painted = triangles(parts, i => Math.abs(colour[i * 3] - eave.r) + Math.abs(colour[i * 3 + 1] - eave.g) + Math.abs(colour[i * 3 + 2] - eave.b) < 1e-3)
        .map(t => t.map(([x, y, z]) => { const dx = x - main[1][0], dz = z - main[1][1]; return [dx * dir[0] + dz * dir[1], dx * side[0] + dz * side[1], y]; }));
      // 안뜰 쪽 지붕을 따라 걸으며 층이 지는 자리를 찾는다.
      const cuts = [];
      let last = roofY(id, fine, ...local(6, inner * half * .5));
      for (let s = 6.05; s < length - 6; s += .05) {
        const now = roofY(id, fine, ...local(s, inner * half * .5));
        if (Math.abs(now - last) > .1) cuts.push({ s: s - .025, step: Math.abs(now - last) });
        last = now;
      }
      assert.equal(cuts.length, 3, cuts.map(c => c.s.toFixed(2)).join(' '));
      for (const { s, step } of cuts) {
        const z = local(s, 0)[1];
        assert.ok(step <= .8, `단차 ${step}`);
        assert.ok(Math.abs(z - loft.z) > 6, `누 지붕 안에서 층이 진다: ${z}`);
        const plate = painted.filter(t => t.every(p => Math.abs(p[0] - t[0][0]) < 1e-4) && Math.abs(t[0][0] - s) < .08 && t.every(p => Math.abs(p[1]) <= half + .01));
        assert.equal(new Set(plate.map(t => t[0][0].toFixed(3))).size, 1, '박공은 한 평면에만 있다');
        const at = plate[0][0][0];
        for (const sign of [-1, 1]) for (let k = 0; k < 8; k++) {
          const u = sign * half * (k + .43) / 8, heights = [-.02, .02].map(d => roofY(id, fine, ...local(at + d, u))), low = Math.min(...heights), high = Math.max(...heights);
          const spans = plate.flatMap(t => {
            const hits = [];
            for (let i = 0; i < 3; i++) { const [, a, ya] = t[i], [, b, yb] = t[(i + 1) % 3]; if ((a - u) * (b - u) <= 0 && a !== b) hits.push(ya + (yb - ya) * (u - a) / (b - a)); }
            return hits.length > 1 ? [[Math.min(...hits), Math.max(...hits)]] : [];
          }).filter(([a, b]) => b - a > 1e-6).sort((a, b) => a[0] - b[0]);
          let reach = low;
          for (const [i, [from, to]] of spans.entries()) {
            assert.ok(from - reach <= .05, `틈 ${(from - reach).toFixed(3)}m (s ${at.toFixed(2)}, u ${u.toFixed(2)})`);
            if (i) assert.ok(spans[i - 1][1] - from <= .01, '같은 평면의 박공이 겹친다');
            reach = Math.max(reach, to);
          }
          assert.ok(high - reach <= .05, `위 틈 ${(high - reach).toFixed(3)}m (s ${at.toFixed(2)}, u ${u.toFixed(2)})`);
        }
      }
    }
  });

  test(`${id}: 누 지붕은 밑을 지나는 행각 층과 같은 높이 차를 지킨다`, () => {
    const { wall } = model(id), slot = wall.attributes.slot.array;
    let top = -Infinity;
    for (const t of triangles(wall, i => slot[i * 4] === lib.layerOf['roof-tile'])) for (const [x, y, z] of t) if (loft.out(x) && Math.abs(z - loft.z) < 6) top = Math.max(top, y);
    const ridge = roofY(id, true, (main[1][0] + main[2][0]) / 2 + inner * 1, loft.z - 9);
    assert.ok(Math.abs(top - ridge - loft.offset) < .02, `${(top - ridge).toFixed(3)}`);
  });
}

test('함녕전 행각의 서쪽 복도는 세 층이고 옛 남행각 끝을 넘지 않는다', () => {
  const heights = [-25, -34.8, -44.5].map(x => roofY('ds-hamnyeong-gallery', true, x, 31.33));
  assert.ok(heights.every(Number.isFinite) && heights[0] < heights[1] && heights[1] < heights[2], heights.join(' '));
  roofY('ds-hamnyeong-gallery', true, 0, 0);
  assert.equal(roofs.get('ds-hamnyeong-gallerytrue').filter(t => t.some(p => p[0] > -20.06) && t.some(p => p[0] < -20.16)).length, 0);
  assert.ok(model('ds-hamnyeong-gallery', false).triangles <= model('ds-hamnyeong-gallery').triangles / 5);
});
