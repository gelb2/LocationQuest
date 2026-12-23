// 정본: [60프레임](../../../../design/BATTLE-CANON.md#60프레임)
// 불투명한 색 그림을 ASTC 4×4(텍셀 1바이트, RGBA8 의 1/4)로 담는다. 블록 형식은 하나만 쓴다:
// 칸 하나, 끝 색 두 개는 RGB 8비트 그대로(CEM 8), 텍셀마다 여덟 단계 가운데 하나(3비트). 형식: Khronos Data Format, ASTC.

const levels = [0, 9, 18, 27, 37, 46, 55, 64];
// 0~64 의 자리에서 가장 가까운 단계.
const nearest = Uint8Array.from({ length: 65 }, (_, at) => levels.reduce((best, level, index) => Math.abs(level - at) < Math.abs(levels[best] - at) ? index : best, 0));
const linear = Float32Array.from({ length: 256 }, (_, value) => value <= 10.31 ? value / 255 / 12.92 : ((value / 255 + .055) / 1.055) ** 2.4);
const encoded = Uint8Array.from({ length: 4096 }, (_, at) => Math.round(255 * (at / 4095 <= .0031308 ? at / 4095 * 12.92 : 1.055 * (at / 4095) ** (1 / 2.4) - .055)));

const texels = new Float64Array(48), weights = new Uint8Array(16), ends = new Float64Array(6);

/** Puts each texel on the nearest of the eight steps between the two ends. */
function assign() {
  const r = ends[3] - ends[0], g = ends[4] - ends[1], b = ends[5] - ends[2], length = r * r + g * g + b * b;
  for (let i = 0; i < 16; i++) {
    const at = length ? ((texels[i * 3] - ends[0]) * r + (texels[i * 3 + 1] - ends[1]) * g + (texels[i * 3 + 2] - ends[2]) * b) * 64 / length : 0;
    weights[i] = nearest[at <= 0 ? 0 : at >= 64 ? 64 : Math.round(at)];
  }
}

const clamp = value => value <= 0 ? 0 : value >= 255 ? 255 : Math.round(value);

/** The ends along the axis the block's colours spread over, then fitted to the steps the texels took. */
function fit() {
  let mr = 0, mg = 0, mb = 0;
  for (let i = 0; i < 48; i += 3) { mr += texels[i]; mg += texels[i + 1]; mb += texels[i + 2]; }
  mr /= 16; mg /= 16; mb /= 16;
  let rr = 0, rg = 0, rb = 0, gg = 0, gb = 0, bb = 0;
  for (let i = 0; i < 48; i += 3) {
    const r = texels[i] - mr, g = texels[i + 1] - mg, b = texels[i + 2] - mb;
    rr += r * r; rg += r * g; rb += r * b; gg += g * g; gb += g * b; bb += b * b;
  }
  let x = rr >= gg && rr >= bb ? rr : rg, y = rr >= gg && rr >= bb ? rg : gg >= bb ? gg : gb, z = rr >= gg && rr >= bb ? rb : gg >= bb ? gb : bb;
  if (!(rr >= gg && rr >= bb) && !(gg >= bb)) { x = rb; y = gb; }
  for (let turn = 0; turn < 4; turn++) {
    const u = rr * x + rg * y + rb * z, v = rg * x + gg * y + gb * z, w = rb * x + gb * y + bb * z, size = Math.max(Math.abs(u), Math.abs(v), Math.abs(w));
    if (!size) break;
    x = u / size; y = v / size; z = w / size;
  }
  const length = Math.hypot(x, y, z) || 1;
  x /= length; y /= length; z /= length;
  let low = 0, high = 0;
  for (let i = 0; i < 48; i += 3) {
    const at = (texels[i] - mr) * x + (texels[i + 1] - mg) * y + (texels[i + 2] - mb) * z;
    if (at < low) low = at; else if (at > high) high = at;
  }
  ends[0] = clamp(mr + x * low); ends[1] = clamp(mg + y * low); ends[2] = clamp(mb + z * low);
  ends[3] = clamp(mr + x * high); ends[4] = clamp(mg + y * high); ends[5] = clamp(mb + z * high);
  assign();
  // Least squares for the two ends under these steps.
  let aa = 0, ab = 0, cc = 0, p = 0, q = 0, s = 0, t = 0, u = 0, v = 0;
  for (let i = 0; i < 16; i++) {
    const far = levels[weights[i]] / 64, near = 1 - far, r = texels[i * 3], g = texels[i * 3 + 1], b = texels[i * 3 + 2];
    aa += near * near; ab += near * far; cc += far * far;
    p += near * r; q += near * g; s += near * b; t += far * r; u += far * g; v += far * b;
  }
  const det = aa * cc - ab * ab;
  if (det < 1e-6) return;
  ends[0] = clamp((cc * p - ab * t) / det); ends[1] = clamp((cc * q - ab * u) / det); ends[2] = clamp((cc * s - ab * v) / det);
  ends[3] = clamp((aa * t - ab * p) / det); ends[4] = clamp((aa * u - ab * q) / det); ends[5] = clamp((aa * v - ab * s) / det);
  assign();
}

function write(out, at) {
  // 두 번째 끝의 합이 작으면 형식이 파랑을 섞어 읽으므로 두 끝을 바꿔 적는다.
  const swap = ends[3] + ends[4] + ends[5] < ends[0] + ends[1] + ends[2];
  // 블록 방식 0x53(4×4 칸, 0~7), 조각 하나, 끝 색 방식 8. 17비트.
  out[at] = 0x53;
  out[at + 1] = 0;
  out[at + 2] = 1;
  // R0 R1 G0 G1 B0 B1 를 17번째 비트부터 8비트씩.
  for (let i = 0; i < 6; i++) {
    const value = ends[(swap ? 1 - i % 2 : i % 2) * 3 + (i >> 1)], byte = at + 2 + i;
    out[byte] |= value << 1 & 255;
    out[byte + 1] |= value >> 7;
  }
  // 가중치는 마지막 비트부터 거꾸로 쌓는다.
  for (let i = 0; i < 16; i++) {
    const weight = swap ? 7 - weights[i] : weights[i];
    for (let j = 0; j < 3; j++) {
      const bit = 127 - (i * 3 + j);
      if (weight >> j & 1) out[at + (bit >> 3)] |= 1 << (bit & 7);
    }
  }
}

/** 불투명한 한 블록. `rgba` 는 텍셀 열여섯 개의 네 칸이다. */
export function opaqueBlock(rgba, out, at) {
  for (let i = 0; i < 16; i++) for (let c = 0; c < 3; c++) texels[i * 3 + c] = rgba[i * 4 + c];
  fit();
  write(out, at);
}

/** One level of an opaque picture as ASTC 4×4 blocks, its rows in the order given. */
export function astcBlocks(rgba, width, height) {
  const across = Math.ceil(width / 4), down = Math.ceil(height / 4), out = new Uint8Array(across * down * 16);
  for (let row = 0; row < down; row++) {
    for (let column = 0; column < across; column++) {
      for (let y = 0; y < 4; y++) {
        const line = Math.min(height - 1, row * 4 + y) * width;
        for (let x = 0; x < 4; x++) {
          const from = (line + Math.min(width - 1, column * 4 + x)) * 4, to = (y * 4 + x) * 3;
          texels[to] = rgba[from]; texels[to + 1] = rgba[from + 1]; texels[to + 2] = rgba[from + 2];
        }
      }
      // 한 색 블록은 두 끝이 같다. 계산을 건너뛰어도 블록이 같다.
      let flat = true;
      for (let i = 3; flat && i < 48; i++) flat = texels[i] === texels[i - 3];
      if (flat) { for (let c = 0; c < 6; c++) ends[c] = texels[c]; weights.fill(0); } else fit();
      write(out, (row * across + column) * 16);
    }
  }
  return out;
}

/** Half the size, the colours averaged in linear light as the GPU does for an sRGB picture. */
function halve(rgba, width, height) {
  const w = Math.max(1, width >> 1), h = Math.max(1, height >> 1), out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const top = y * 2 * width, bottom = Math.min(height - 1, y * 2 + 1) * width;
    for (let x = 0; x < w; x++) {
      const left = x * 2, right = Math.min(width - 1, x * 2 + 1), to = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const sum = linear[rgba[(top + left) * 4 + c]] + linear[rgba[(top + right) * 4 + c]] + linear[rgba[(bottom + left) * 4 + c]] + linear[rgba[(bottom + right) * 4 + c]];
        out[to + c] = encoded[Math.round(sum / 4 * 4095)];
      }
      out[to + 3] = 255;
    }
  }
  return out;
}

/** Every level of an opaque sRGB picture, down to one texel, as ASTC 4×4. */
export function astcPicture(rgba, width, height) {
  const mipmaps = [];
  for (let picture = rgba, w = width, h = height; ; picture = halve(picture, w, h), w = Math.max(1, w >> 1), h = Math.max(1, h >> 1)) {
    mipmaps.push({ data: astcBlocks(picture, w, h), width: w, height: h });
    if (w === 1 && h === 1) return { width, height, mipmaps };
  }
}
