// 원본: references/Gemini/argos_as_03_standalone_unit_design_reference.html 의 section, buildLoftGeo, buildSlabGeo.
// AS-03 의 동체와 날개를 짓는 함수. 식과 정점의 차례가 원본과 같아 tools/as03-compare.mjs 가 정점마다 견준다.
import * as T from 'three';
import { normalizeWorldUVs } from '../../../game-mode/src/tank/materials.js';

/** 모서리를 둥글린 동체의 단면 하나. */
export function section([z, wide, bottom, top], count = 14, power = .72) {
  const middle = (top + bottom) / 2, tall = (top - bottom) / 2, bend = v => Math.sign(v) * Math.pow(Math.abs(v), power);
  return Array.from({ length: count }, (_, k) => { const a = k / count * Math.PI * 2; return [bend(Math.cos(a)) * wide, middle + bend(Math.sin(a)) * tall, z]; });
}
/** 삼각형의 목록을 도형으로 만든다. 부피가 음수면 안팎이 뒤집힌 것이라 모든 면을 돌려 적는다. */
function solid(pos, tile) {
  let volume = 0;
  for (let o = 0; o < pos.length; o += 9) {
    volume += pos[o] * (pos[o + 4] * pos[o + 8] - pos[o + 5] * pos[o + 7]) + pos[o + 1] * (pos[o + 5] * pos[o + 6] - pos[o + 3] * pos[o + 8]) + pos[o + 2] * (pos[o + 3] * pos[o + 7] - pos[o + 4] * pos[o + 6]);
  }
  if (volume < 0) for (let o = 0; o < pos.length; o += 9) for (let k = 3; k < 6; k++) [pos[o + k], pos[o + k + 3]] = [pos[o + k + 3], pos[o + k]];
  const made = new T.BufferGeometry();
  made.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  made.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  made.computeVertexNormals();
  return normalizeWorldUVs(made, tile);
}
/** 단면들을 차례로 이은 통. 두 끝을 막는다. */
export function loft(rings, tile) {
  const pos = [], wide = rings[0].length;
  for (let r = 1; r < rings.length; r++) for (let i = 0; i < wide; i++) {
    const n = (i + 1) % wide, a = rings[r - 1][i], b = rings[r - 1][n], c = rings[r][n], d = rings[r][i];
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  for (const [ring, flip] of [[rings[0], true], [rings.at(-1), false]]) {
    const middle = [0, 1, 2].map(axis => ring.reduce((sum, point) => sum + point[axis], 0) / wide);
    for (let i = 0; i < wide; i++) { const a = ring[i], b = ring[(i + 1) % wide]; pos.push(...middle, ...flip ? a : b, ...flip ? b : a); }
  }
  return solid(pos, tile);
}
/** 윗면과 아랫면의 꼭짓점으로 만드는 판. 날개와 꼬리날개다. */
export function slab(top, bottom, tile) {
  const pos = [], wide = top.length;
  for (let i = 1; i < wide - 1; i++) pos.push(...top[0], ...top[i], ...top[i + 1], ...bottom[0], ...bottom[i + 1], ...bottom[i]);
  for (let i = 0; i < wide; i++) { const n = (i + 1) % wide; pos.push(...top[i], ...bottom[i], ...bottom[n], ...top[i], ...bottom[n], ...top[n]); }
  return solid(pos, tile);
}
