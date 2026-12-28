// 정본: [기기별 그림 크기](../../../design/RENDERING-STRATEGY-CANON.md#기기별-그림-크기)
// 알파나 서로 다른 값 네 칸을 담은 그림을 ASTC 4×4(텍셀 1바이트)로 담는다. 블록마다 두 형식 가운데 오차가 작은 것을 쓴다. 끝 색은 RGBA 두 개(CEM 12)다.
// 하나: 가중치 한 벌, 네 단계, 끝 색 8비트. 둘: 가중치 두 벌, 네 단계, 끝 색 48단계이고 한 칸(`apart`)이 따로 움직인다. 형식: Khronos Data Format, ASTC.
import { astcBlocks, opaqueBlock } from '../../../game-mode/src/enemies/factory/astc.js';

const steps = [0, 21, 43, 64];

// 끝 색 48단계: 아래 4비트와 삼진수 한 자리.
const wide48 = Uint8Array.from({ length: 48 }, (_, value) => {
  const bits = value & 15, trit = value >> 4, a = bits & 1 ? 511 : 0, high = bits >> 1, b = high << 6 | high;
  const t = trit * 22 + b ^ a;
  return a & 128 | t >> 2;
});
const near48 = Uint8Array.from({ length: 256 }, (_, value) => wide48.reduce((best, each, at) => Math.abs(each - value) < Math.abs(wide48[best] - value) ? at : best, 0));

/** 삼진수 다섯 자리를 담는 8비트의 뜻. */
function trits(t) {
  let c, t3, t4;
  if ((t >> 2 & 7) === 7) { c = t >> 5 << 2 | t & 3; t3 = t4 = 2; }
  else { c = t & 31; if ((t >> 5 & 3) === 3) { t4 = 2; t3 = t >> 7; } else { t4 = t >> 7; t3 = t >> 5 & 3; } }
  if ((c & 3) === 3) return [c >> 3 & 1 ? 2 : c >> 2 & 1, c >> 4 & 1, 2, t3, t4];
  if ((c >> 2 & 3) === 3) return [c & 3, 2, 2, t3, t4];
  return [c >> 1 & 1 ? 2 : c & 1, c >> 2 & 3, c >> 4 & 1, t3, t4];
}
const tritCode = new Uint8Array(243).fill(255), key = ([a, b, c, d, e]) => a + 3 * (b + 3 * (c + 3 * (d + 3 * e)));
// 마지막 묶음은 세 자리뿐이라 위 세 비트가 0인 코드가 있어야 한다. 작은 코드를 먼저 쓴다.
for (let t = 0; t < 256; t++) { const digits = trits(t); if (Math.max(...digits) < 3 && tritCode[key(digits)] === 255) tritCode[key(digits)] = t; }

const texel = new Float64Array(64), mean = new Float64Array(4), axis = new Float64Array(4), cov = new Float64Array(16), next = new Float64Array(4);
const one = { error: 0, ends: new Uint8Array(8), weights: new Uint8Array(16), second: new Uint8Array(16), apart: -1 };
const two = { error: 0, ends: new Uint8Array(8), weights: new Uint8Array(16), second: new Uint8Array(16), apart: 3 };
const low = new Float64Array(4), high = new Float64Array(4);
const clamp = value => value <= 0 ? 0 : value >= 255 ? 255 : Math.round(value);

/** `use` 에 든 칸의 색이 퍼진 축을 따라 두 끝을 잡는다. */
function line(use) {
  cov.fill(0);
  for (const c of use) { let sum = 0; for (let i = 0; i < 16; i++) sum += texel[i * 4 + c]; mean[c] = sum / 16; }
  for (const a of use) for (const b of use) if (b >= a) {
    let sum = 0;
    for (let i = 0; i < 16; i++) sum += (texel[i * 4 + a] - mean[a]) * (texel[i * 4 + b] - mean[b]);
    cov[a * 4 + b] = cov[b * 4 + a] = sum;
  }
  let widest = use[0];
  for (const c of use) if (cov[c * 5] > cov[widest * 5]) widest = c;
  for (const c of use) axis[c] = cov[widest * 4 + c];
  for (let turn = 0; turn < 4; turn++) {
    let size = 0;
    for (const a of use) { let sum = 0; for (const b of use) sum += cov[a * 4 + b] * axis[b]; next[a] = sum; size = Math.max(size, Math.abs(sum)); }
    if (!size) break;
    for (const c of use) axis[c] = next[c] / size;
  }
  let length = 0, from = 0, to = 0;
  for (const c of use) length += axis[c] * axis[c];
  length = Math.sqrt(length) || 1;
  for (const c of use) axis[c] /= length;
  for (let i = 0; i < 16; i++) {
    let at = 0;
    for (const c of use) at += (texel[i * 4 + c] - mean[c]) * axis[c];
    if (at < from) from = at; else if (at > to) to = at;
  }
  for (const c of use) { low[c] = mean[c] + axis[c] * from; high[c] = mean[c] + axis[c] * to; }
}

/** 텍셀마다 가까운 단계를 고르고 제곱 오차를 돌려준다. */
function assign(use, ends, weights) {
  let error = 0, length = 0;
  for (const c of use) length += (ends[4 + c] - ends[c]) ** 2;
  for (let i = 0; i < 16; i++) {
    let at = 0;
    if (length) { for (const c of use) at += (texel[i * 4 + c] - ends[c]) * (ends[4 + c] - ends[c]); at = at / length * 64; }
    const step = at < 10.5 ? 0 : at < 32 ? 1 : at < 53.5 ? 2 : 3, part = steps[step] / 64;
    weights[i] = step;
    for (const c of use) error += (texel[i * 4 + c] - ends[c] - part * (ends[4 + c] - ends[c])) ** 2;
  }
  return error;
}

/** 고른 단계에 맞춰 두 끝을 최소제곱으로 다시 잡는다. */
function refit(use, weights) {
  let aa = 0, ab = 0, bb = 0;
  for (let i = 0; i < 16; i++) { const far = steps[weights[i]] / 64, near = 1 - far; aa += near * near; ab += near * far; bb += far * far; }
  const det = aa * bb - ab * ab;
  if (det < 1e-6) return false;
  for (const c of use) {
    let p = 0, q = 0;
    for (let i = 0; i < 16; i++) { const far = steps[weights[i]] / 64, value = texel[i * 4 + c]; p += (1 - far) * value; q += far * value; }
    low[c] = (bb * p - ab * q) / det; high[c] = (aa * q - ab * p) / det;
  }
  return true;
}

const trial = new Uint8Array(8), trialWeights = new Uint8Array(16);
function plane(use, into, weights, round) {
  line(use);
  for (const c of use) { into[c] = round(low[c]); into[4 + c] = round(high[c]); }
  let error = assign(use, into, weights);
  if (error && refit(use, weights)) {
    for (const c of use) { trial[c] = round(low[c]); trial[4 + c] = round(high[c]); }
    const again = assign(use, trial, trialWeights);
    if (again < error) { error = again; weights.set(trialWeights); for (const c of use) { into[c] = trial[c]; into[4 + c] = trial[4 + c]; } }
  }
  return error;
}
const all = [0, 1, 2, 3], others = all.map(apart => all.filter(c => c !== apart)), only = all.map(c => [c]);
const round48 = value => wide48[near48[clamp(value)]];

const put = (out, at, bit, value, count) => { for (let i = 0; i < count; i++) if (value >> i & 1) out[at + (bit + i >> 3)] |= 1 << (bit + i & 7); };
const ordered = new Uint8Array(8);
function write(out, at, { ends, weights, second, apart }) {
  // 두 번째 끝의 합이 작으면 형식이 파랑을 섞어 읽으므로 두 끝을 바꿔 적는다.
  const swap = ends[4] + ends[5] + ends[6] < ends[0] + ends[1] + ends[2], both = apart >= 0;
  put(out, at, 0, both ? 0x442 : 0x42, 11);
  put(out, at, 13, 12, 4);
  for (let c = 0; c < 4; c++) { ordered[c * 2] = ends[swap ? 4 + c : c]; ordered[c * 2 + 1] = ends[swap ? c : 4 + c]; }
  if (both) {
    let bit = 17;
    const q = Array.from(ordered, value => near48[value]);
    for (let from = 0; from < 8; from += 5) {
      const code = tritCode[key([0, 1, 2, 3, 4].map(i => from + i < 8 ? q[from + i] >> 4 : 0))];
      for (let i = 0, taken = 0; i < 5 && from + i < 8; i++) {
        const count = [2, 2, 1, 2, 1][i];
        put(out, at, bit, q[from + i] & 15, 4);
        put(out, at, bit + 4, code >> taken, count);
        bit += 4 + count;
        taken += count;
      }
    }
    put(out, at, 62, apart, 2);
  } else for (let i = 0; i < 8; i++) put(out, at, 17 + i * 8, ordered[i], 8);
  // 가중치는 마지막 비트부터 거꾸로 쌓는다. 두 벌이면 텍셀마다 번갈아 놓는다.
  let bit = 127;
  const weigh = weight => { const value = swap ? 3 - weight : weight; for (let j = 0; j < 2; j++, bit--) if (value >> j & 1) out[at + (bit >> 3)] |= 1 << (bit & 7); };
  for (let i = 0; i < 16; i++) { weigh(weights[i]); if (both) weigh(second[i]); }
}

const alphaOnly = [3];
function solid() {
  for (let i = 3; i < 64; i += 4) if (texel[i] !== 255) return false;
  return true;
}

/** One level as ASTC 4×4 blocks. `apart` lists the channels that may move on their own: alpha for a picture, all four for a picture of separate values. */
export function astcRgbaBlocks(rgba, width, height, apart = alphaOnly) {
  const across = Math.ceil(width / 4), down = Math.ceil(height / 4), out = new Uint8Array(across * down * 16);
  for (let row = 0; row < down; row++) for (let column = 0; column < across; column++) {
    let same = true;
    for (let y = 0; y < 4; y++) {
      const line = Math.min(height - 1, row * 4 + y) * width;
      for (let x = 0; x < 4; x++) {
        const from = (line + Math.min(width - 1, column * 4 + x)) * 4, to = (y * 4 + x) * 4;
        for (let c = 0; c < 4; c++) { texel[to + c] = rgba[from + c]; if (texel[to + c] !== texel[c]) same = false; }
      }
    }
    const at = (row * across + column) * 16;
    if (same) {
      for (let c = 0; c < 4; c++) one.ends[c] = one.ends[4 + c] = texel[c];
      one.weights.fill(0);
      write(out, at, one);
      continue;
    }
    // 알파만 따로 움직이는 그림의 불투명한 블록은 색 단계가 여덟인 형식이 더 곱고 빠르다.
    if (apart === alphaOnly && solid()) { opaqueBlock(texel, out, at); continue; }
    one.error = plane(all, one.ends, one.weights, clamp);
    let best = one;
    if (one.error > 16) for (const c of apart) {
      const error = plane(others[c], trialEnds, trialFirst, round48) + plane(only[c], trialEnds, trialSecond, round48);
      if (error >= best.error) continue;
      two.error = error; two.apart = c;
      two.ends.set(trialEnds); two.weights.set(trialFirst); two.second.set(trialSecond);
      best = two;
    }
    write(out, at, best);
  }
  return out;
}
const trialEnds = new Uint8Array(8), trialFirst = new Uint8Array(16), trialSecond = new Uint8Array(16);

const linear = Float32Array.from({ length: 256 }, (_, value) => value <= 10.31 ? value / 255 / 12.92 : ((value / 255 + .055) / 1.055) ** 2.4);
const encoded = Uint8Array.from({ length: 4096 }, (_, at) => Math.round(255 * (at / 4095 <= .0031308 ? at / 4095 * 12.92 : 1.055 * (at / 4095) ** (1 / 2.4) - .055)));
/** Half the size, averaged as the GPU averages: sRGB colours in linear light, everything else as it is. */
export function halfPicture(rgba, width, height, srgb) {
  const w = Math.max(1, width >> 1), h = Math.max(1, height >> 1), out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const left = Math.min(width - 1, x * 2), right = Math.min(width - 1, x * 2 + 1), top = Math.min(height - 1, y * 2) * width, bottom = Math.min(height - 1, y * 2 + 1) * width, to = (y * w + x) * 4;
    const a = (top + left) * 4, b = (top + right) * 4, c = (bottom + left) * 4, d = (bottom + right) * 4;
    for (let k = 0; k < 4; k++) out[to + k] = srgb && k < 3
      ? encoded[Math.round((linear[rgba[a + k]] + linear[rgba[b + k]] + linear[rgba[c + k]] + linear[rgba[d + k]]) / 4 * 4095)]
      : rgba[a + k] + rgba[b + k] + rgba[c + k] + rgba[d + k] + 2 >> 2;
  }
  return out;
}

const drawn = 115; // 알파가 이보다 옅은 텍셀은 임포스터가 그리지 않는다(cards/paint.js 의 0.45).
/** Fills in lines thinner than one texel (gun barrels, rotor blades) so that they stay drawn when the picture shrinks. A line keeps its length and becomes one texel wide. The edges of solid shapes stay as they are. */
export function keepThin(rgba, width, height) {
  const alpha = new Uint8Array((width + 2) * (height + 2)), wide = width + 2;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) alpha[(y + 1) * wide + x + 1] = rgba[(y * width + x) * 4 + 3];
  /** `along` 은 줄이 뻗는 쪽, `over` 는 줄을 가로지르는 쪽의 걸음이다. */
  function line(at, along, over) {
    const own = alpha[at], left = alpha[at - over], right = alpha[at + over], back = alpha[at - along], ahead = alpha[at + along];
    if (left >= drawn || right >= drawn || own <= left || own < right || !(back || ahead)) return false;
    if (back && ahead) return true;
    // 줄의 끝. 반 넘게 찬 텍셀까지만 줄로 본다. 두꺼운 것의 가장자리에 붙은 텍셀은 줄이 아니다.
    const near = back ? at - along : at + along, most = Math.max(alpha[near], alpha[near - over], alpha[near + over]);
    return alpha[near - over] < drawn && alpha[near + over] < drawn && own * 2 >= most;
  }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const at = (y + 1) * wide + x + 1, own = alpha[at];
    if (own && own < 255 && (line(at, 1, wide) || line(at, wide, 1))) rgba[(y * width + x) * 4 + 3] = 255;
  }
  return rgba;
}

const facings = new Float64Array(12);
/** `halfPicture` for a picture whose first two channels hold x and y of a normal. Four normals become the mean of those that face the same way as the middle one: their dot product is above `same`. */
export function halfFacing(rgba, width, height, same) {
  const w = Math.max(1, width >> 1), h = Math.max(1, height >> 1), out = halfPicture(rgba, width, height);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let mx = 0, my = 0, mz = 0, best = -Infinity, chosen = 0, sx = 0, sy = 0, sz = 0;
    for (let i = 0; i < 4; i++) {
      const at = (Math.min(height - 1, y * 2 + (i >> 1)) * width + Math.min(width - 1, x * 2 + (i & 1))) * 4, nx = rgba[at] / 127.5 - 1, ny = rgba[at + 1] / 127.5 - 1, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      facings[i * 3] = nx; facings[i * 3 + 1] = ny; facings[i * 3 + 2] = nz;
      mx += nx; my += ny; mz += nz;
    }
    const near = i => facings[i * 3] * mx + facings[i * 3 + 1] * my + facings[i * 3 + 2] * mz;
    for (let i = 0; i < 4; i++) { const close = near(i); if (close > best) { best = close; chosen = i; } }
    mx = facings[chosen * 3]; my = facings[chosen * 3 + 1]; mz = facings[chosen * 3 + 2];
    for (let i = 0; i < 4; i++) if (i === chosen || near(i) > same) { sx += facings[i * 3]; sy += facings[i * 3 + 1]; sz += facings[i * 3 + 2]; }
    const long = Math.hypot(sx, sy, sz) || 1, to = (y * w + x) * 4;
    out[to] = Math.round((sx / long + 1) * 127.5); out[to + 1] = Math.round((sy / long + 1) * 127.5);
  }
  return out;
}

/** Every level down to one texel. An opaque picture takes the finer eight-step blocks. `separate` lists the channels that may move on their own, `thin` keeps thin lines (`keepThin`) on every smaller level, `facing` halves normals (`halfFacing`). */
export function astcLevels(rgba, width, height, { srgb = false, alpha = false, separate, thin = false, facing } = {}) {
  const mipmaps = [];
  for (let picture = rgba, w = width, h = height; ; picture = facing ? halfFacing(picture, w, h, facing) : halfPicture(picture, w, h, srgb), w = Math.max(1, w >> 1), h = Math.max(1, h >> 1)) {
    if (thin) keepThin(picture, w, h);
    mipmaps.push({ data: alpha || separate ? astcRgbaBlocks(picture, w, h, separate || undefined) : astcBlocks(picture, w, h), width: w, height: h });
    if (w === 1 && h === 1) return { width, height, mipmaps };
  }
}
