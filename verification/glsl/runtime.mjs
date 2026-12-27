// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 옮긴 셰이더가 부르는 내장 함수. 벡터는 배열, 행렬은 열 차례로 편 배열이다.
import { DataUtils } from 'three';

const each = (a, b, run) => Array.isArray(a) ? a.map((value, i) => run(value, Array.isArray(b) ? b[i] : b)) : Array.isArray(b) ? b.map(value => run(a, value)) : run(a, b);
const every = (a, run) => Array.isArray(a) ? a.map(run) : run(a), clamp = (value, low, high) => Math.min(Math.max(value, low), high);
const soft = (low, high, value) => { const t = clamp((value - low) / (high - low), 0, 1); return t * t * (3 - 2 * t); };
const flat = list => list.flat(), dot = (a, b) => Array.isArray(a) ? a.reduce((sum, value, i) => sum + value * b[i], 0) : a * b, length = a => Math.sqrt(dot(a, a));
export const gone = Symbol('discard');

export const runtime = {
  gone, dot, length,
  equal: (a, b) => Array.isArray(a) ? a.every((value, i) => value === b[i]) : a === b, copy: a => a.slice(),
  add: (a, b) => each(a, b, (x, y) => x + y), sub: (a, b) => each(a, b, (x, y) => x - y), mul: (a, b) => each(a, b, (x, y) => x * y), div: (a, b) => each(a, b, (x, y) => x / y),
  matvec: (m, v) => v.map((_, i) => v.reduce((sum, value, k) => sum + m[k * v.length + i] * value, 0)), vecmat: (v, m) => v.map((_, i) => v.reduce((sum, value, k) => sum + m[i * v.length + k] * value, 0)),
  matmat: (a, b) => { const n = Math.sqrt(a.length); return a.map((_, at) => { const c = Math.floor(at / n), r = at % n; let sum = 0; for (let k = 0; k < n; k++) sum += a[k * n + r] * b[c * n + k]; return sum; }); },
  vec: (n, whole, ...list) => { const out = flat(list).map(Number).map(value => whole ? Math.trunc(value) : value); return out.length === 1 ? Array(n).fill(out[0]) : out.slice(0, n); },
  mat: (n, ...list) => flat(list), shrink: (m, n) => { const from = Math.sqrt(m.length); return Array.from({ length: n * n }, (_, i) => m[Math.floor(i / n) * from + i % n]); },
  column: (m, i) => { const n = Math.sqrt(m.length); return m.slice(i * n, i * n + n); },
  pick: (a, picks) => picks.map(i => a[i]), put: (a, picks, value) => { picks.forEach((i, k) => { a[i] = value[k]; }); return value; },
  blank: type => /vec/.test(type) ? Array(Number(type.at(-1))).fill(0) : type.startsWith('mat') ? Array(Number(type.at(-1)) ** 2).fill(0) : type === 'bool' ? false : 0,
  ...Object.fromEntries('sin cos tan exp log log2 sqrt abs floor sign ceil'.split(' ').map(name => [name, a => every(a, Math[name])])), fract: a => every(a, value => value - Math.floor(value)),
  atan: (a, b) => b === undefined ? every(a, Math.atan) : each(a, b, Math.atan2), pow: (a, b) => each(a, b, Math.pow), min: (a, b) => each(a, b, Math.min), max: (a, b) => each(a, b, Math.max), mod: (a, b) => each(a, b, (x, y) => x - y * Math.floor(x / y)),
  clamp: (a, low, high) => Array.isArray(a) ? a.map((value, i) => clamp(value, low[i] ?? low, high[i] ?? high)) : clamp(a, low, high),
  mix: (a, b, t) => Array.isArray(a) ? a.map((value, i) => { const share = Array.isArray(t) ? t[i] : t; return value * (1 - share) + b[i] * share; }) : a * (1 - t) + b * t,
  step: (edge, a) => each(edge, a, (low, value) => value < low ? 0 : 1), smoothstep: (low, high, a) => Array.isArray(a) ? a.map((value, i) => soft(low[i] ?? low, high[i] ?? high, value)) : soft(low, high, a),
  normalize: a => { const size = length(a); return Array.isArray(a) ? a.map(value => value / size) : Math.sign(a); }, distance: (a, b) => length(a.map((value, i) => value - b[i])),
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], any: a => a.some(Boolean), all: a => a.every(Boolean),
  lessThan: (a, b) => a.map((value, i) => value < b[i]), greaterThan: (a, b) => a.map((value, i) => value > b[i]),
};

/** 읽을 그림. three 의 DataTexture 에서 줄여 읽는 단계를 기기처럼 네 칸 평균으로 만든다. */
export function pictureOf(texture) {
  const { data, width, height } = texture.image, value = data instanceof Uint16Array ? i => DataUtils.fromHalfFloat(data[i]) : data instanceof Float32Array ? i => data[i] : i => data[i] / 255, repeat = texture.wrapS === 1000, parts = data.length / width / height;
  const levels = [{ width, height, data: Float32Array.from({ length: width * height * 4 }, (_, i) => i % 4 < parts ? value((i >> 2) * parts + i % 4) : i % 4 === 3 ? 1 : 0) }];
  while (texture.generateMipmaps && (levels.at(-1).width > 1 || levels.at(-1).height > 1)) {
    const from = levels.at(-1), w = Math.max(1, from.width >> 1), h = Math.max(1, from.height >> 1), next = new Float32Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) {
      const x1 = Math.min(from.width - 1, 2 * x + 1), y1 = Math.min(from.height - 1, 2 * y + 1), spot = (p, q) => from.data[(q * from.width + p) * 4 + k];
      next[(y * w + x) * 4 + k] = (spot(2 * x, 2 * y) + spot(x1, 2 * y) + spot(2 * x, y1) + spot(x1, y1)) / 4;
    }
    levels.push({ width: w, height: h, data: next });
  }
  const around = (value, most) => repeat ? (value % most + most) % most : clamp(value, 0, most - 1);
  function level({ width: w, height: h, data: from }, u, v) {
    const x = u * w - .5, y = v * h - .5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, out = [0, 0, 0, 0];
    for (let q = 0; q < 2; q++) for (let p = 0; p < 2; p++) { const share = (p ? a : 1 - a) * (q ? b : 1 - b), to = (around(j + q, h) * w + around(i + p, w)) * 4; for (let k = 0; k < 4; k++) out[k] += from[to + k] * share; }
    return out;
  }
  return {
    width, height,
    sample([u, v], lod) { const on = clamp(lod, 0, levels.length - 1), low = Math.floor(on), high = Math.min(levels.length - 1, low + 1); return runtime.mix(level(levels[low], u, v), level(levels[high], u, v), on - low); },
    fetch([x, y]) { if (x < 0 || y < 0 || x >= width || y >= height) throw new RangeError(`그림 밖을 읽습니다: ${x}, ${y}`); return [...levels[0].data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)]; },
  };
}
