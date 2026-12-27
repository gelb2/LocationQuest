// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 아주 작은 불길이 읽는 그림. flames.js 의 불길 식을 나이와 열마다 로딩 때 한 번 구워, 그릴 때는 잡음을 셈하지 않고 이 그림만 한 번 읽는다.
import * as T from 'three';

/** 가로는 나이, 세로는 열과 결이다. `heats` 는 게임이 쓰는 열이고 1 을 넘는 것은 포구의 섬광이다. `seeds` 는 스물네 결의 평균과 밝기와 덮는 몫이 가장 가까운 두 결이다. */
export const sheet = { ages: 16, wide: 16, tall: 8, heats: [0, .36, .5, .9, 1, 1.9, 2], seeds: [.6463, .95] };
const { ages, wide, tall, heats, seeds } = sheet, kinds = seeds.length, rows = heats.length * kinds;
const clamp = value => Math.max(0, Math.min(1, value)), soft = (low, high, value) => { const t = clamp((value - low) / (high - low)); return t * t * (3 - 2 * t); };

/** 작게 그릴 때 GPU 가 읽는 단계처럼 여덟 칸씩 평균한 잡음. */
function dull({ data, width }) {
  const side = width / 8, out = new Float32Array(side * side * 2);
  for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) { const to = ((y >> 3) * side + (x >> 3)) * 2, from = (y * width + x) * 4; out[to] += data[from] / 255 / 64; out[to + 1] += data[from + 2] / 255 / 64; }
  const read = [0, 0];
  return (u, v) => {
    const x = u * side - .5, y = v * side - .5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
    read[0] = read[1] = 0;
    for (let q = 0; q < 2; q++) for (let p = 0; p < 2; p++) { const share = (p ? a : 1 - a) * (q ? b : 1 - b), at = (((j + q) % side + side) % side * side + ((i + p) % side + side) % side) * 2; read[0] += out[at] * share; read[1] += out[at + 1] * share; }
    return read;
  };
}

const bands = [{ low: .02, high: .16, color: [.62, .07, .012] }, { low: .14, high: .38, color: [2.3, .62, .07] }, { low: .36, high: .66, color: [3.3, 1.75, .42] }, { low: .68, high: .95, color: [3.9, 3.1, 1.9] }], tone = [0, 0, 0, 0];
/** 불길 한 점: 그을음을 뺀 색에 덮는 몫을 곱한 것과 덮는 몫. flames.js 의 `flame` 과 같은 식이다. */
function pointOf(noise, x, y, seed, age, given) {
  const flash = given > 1.01 ? 1 : 0, heat = given - flash, [coarse, fine] = noise(x * .85 - age * 1.6 + seed, y * .42 + seed * 3.7);
  const body = Math.max(x, 0) ** .42 * Math.max(1 - x, 0) ** .72 * 1.62;
  const edge = heat < .01 ? body * (.3 + 1.25 * coarse) - Math.abs(y + (fine - .5) * 1.1 * x) - (1 - fine) * (.18 + .75 * x) - age * .3
    : body * (.42 + 1.05 * coarse) - Math.abs(y + (fine - .5) * .5 * x) - soft(.3, 1, x) * (1 - fine) * .62 - age * .34;
  const hot = clamp((edge * 1.9 + (1 - x) * .32) * (1 - Math.min(1, age * 2.1)) * heat), cold = heat > .01 ? 1 - soft(.03, .22, hot) : 0;
  let a = soft(0, .13 + .5 * cold + (heat > .01 ? 0 : .16), edge) * (1 - soft(.72, 1, age)) * (1 - .55 * cold * soft(.25, .8, age));
  if (a <= 0) return tone.fill(0);
  if (flash) a *= soft(.36, .6, hot);
  tone[0] = tone[1] = tone[2] = 0; tone[3] = a;
  for (const { low, high, color } of bands) { const share = soft(low, high, hot); for (let k = 0; k < 3; k++) tone[k] += (color[k] - tone[k]) * share; }
  for (let k = 0; k < 3; k++) tone[k] *= a;
  return tone;
}

/** `noise` 는 flames.js 의 잡음 그림이다. */
export function flameSheet(noise, given = seeds) {
  const width = ages * wide, height = rows * tall, data = new Uint16Array(width * height * 4), read = dull(noise.image);
  for (let row = 0; row < rows; row++) for (let age = 0; age < ages; age++) for (let y = 0; y < tall; y++) for (let x = 0; x < wide; x++) {
    const point = pointOf(read, (x + .5) / wide, (y + .5) / tall * 2 - 1, given[row % kinds], (age + .5) / ages, heats[Math.floor(row / kinds)]), at = ((row * tall + y) * width + age * wide + x) * 4;
    for (let k = 0; k < 4; k++) data[at + k] = T.DataUtils.toHalfFloat(point[k]);
  }
  const texture = new T.DataTexture(data, width, height, T.RGBAFormat, T.HalfFloatType);
  texture.minFilter = texture.magFilter = T.LinearFilter; texture.needsUpdate = true;
  return texture;
}

/** 정점은 `sheetCell` 로 칸을 고르고 화소는 `flamePicture` 로 한 번 읽는다. 결과는 덮는 몫을 곱한 색이다. */
export const sheetCellGlsl = `vec2 sheetCell(float age, float seed, float heat) {
    float row = ${heats.slice(1).map((heat, i) => `step(${((heat + heats[i]) / 2).toFixed(3)}, heat)`).join(' + ')};
    return vec2(floor(clamp(age, 0., .999) * ${ages}.), row * ${kinds}. + floor(fract(seed * 9.7) * ${kinds}.));
  }`;
export const flamePictureGlsl = `uniform sampler2D sheet;
  vec4 flamePicture(vec2 at, vec2 cell, vec3 soot) {
    vec2 inside = clamp(vec2(at.x, at.y * .5 + .5), vec2(${.5 / wide}, ${.5 / tall}), vec2(${1 - .5 / wide}, ${1 - .5 / tall}));
    vec4 fire = texture2D(sheet, (cell + inside) / vec2(${ages}., ${rows}.));
    // 색이 없는 몫은 그을음이나 흙이다.
    return vec4(fire.rgb + soot * max(0., fire.a - fire.r / ${bands[0].color[0]}), fire.a);
  }`;
