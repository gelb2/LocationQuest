// 정본: [기기별 그림 크기](../../../design/RENDERING-STRATEGY-CANON.md#기기별-그림-크기)
// 한 칸짜리 그림(간판 글자, 한강 가림 그림)을 EAC R11(텍셀 반 바이트)로 담는다. 블록 8바이트: 바탕값, 배수와 표 번호, 텍셀마다 3비트. 형식: Khronos Data Format, ETC2.

const tables = [
  [-3, -6, -9, -15, 2, 5, 8, 14], [-3, -7, -10, -13, 2, 6, 9, 12], [-2, -5, -8, -13, 1, 4, 7, 12], [-2, -4, -6, -13, 1, 3, 5, 12],
  [-3, -6, -8, -12, 2, 5, 7, 11], [-3, -7, -9, -11, 2, 6, 8, 10], [-4, -7, -8, -11, 3, 6, 7, 10], [-3, -5, -8, -11, 2, 4, 7, 10],
  [-2, -6, -8, -10, 1, 5, 7, 9], [-2, -5, -8, -10, 1, 4, 7, 9], [-2, -4, -8, -10, 1, 3, 7, 9], [-2, -5, -7, -10, 1, 4, 6, 9],
  [-3, -4, -7, -10, 2, 3, 6, 9], [-1, -2, -3, -10, 0, 1, 2, 9], [-4, -6, -8, -9, 3, 5, 7, 8], [-3, -5, -7, -9, 2, 4, 6, 8],
];
const texel = new Float64Array(16), chosen = new Uint8Array(16), kept = new Uint8Array(16), values = new Float64Array(8);
const clamp = value => value < 0 ? 0 : value > 2047 ? 2047 : value;

/** One level of a one-byte picture as EAC R11 blocks, its rows in the order given. */
export function eacBlocks(bytes, width, height) {
  const across = Math.ceil(width / 4), down = Math.ceil(height / 4), out = new Uint8Array(across * down * 8);
  for (let row = 0; row < down; row++) for (let column = 0; column < across; column++) {
    let low = 255, high = 0;
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
      const value = bytes[Math.min(height - 1, row * 4 + y) * width + Math.min(width - 1, column * 4 + x)];
      // 텍셀은 세로로 센다.
      texel[x * 4 + y] = value * 2047 / 255;
      if (value < low) low = value;
      if (value > high) high = value;
    }
    const at = (row * across + column) * 8;
    let base = low, multiplier = 1, table = 13, best = Infinity;
    if (low === high) {
      // 배수 0 은 표의 값을 11비트 눈금 그대로 더한다. 0 과 255 는 양 끝값에 가장 가까운 자리를 쓴다.
      multiplier = 0;
      const want = low * 2047 / 255 - (low * 8 + 4);
      table = 2;
      let near = 0;
      for (let i = 0; i < 8; i++) if (Math.abs(tables[2][i] - want) < Math.abs(tables[2][near] - want)) near = i;
      kept.fill(near);
    } else for (let t = 0; t < 16 && best; t++) {
      const table_ = tables[t], bottom = table_[3], top = table_[7], ideal = (high - low) / (top - bottom);
      for (let m = Math.max(1, Math.floor(ideal)); m <= Math.min(15, Math.floor(ideal) + 1); m++) {
        // 두 끝값이 표의 양 끝에 오는 바탕값.
        const middle = Math.round(((low - bottom * m) + (high - top * m)) / 2), b = middle < 0 ? 0 : middle > 255 ? 255 : middle;
        for (let i = 0; i < 8; i++) values[i] = clamp(b * 8 + 4 + table_[i] * m * 8);
        let error = 0;
        for (let i = 0; i < 16 && error < best; i++) {
          let near = 0, off = Infinity;
          for (let j = 0; j < 8; j++) { const each = Math.abs(values[j] - texel[i]); if (each < off) { off = each; near = j; } }
          chosen[i] = near;
          error += off * off;
        }
        if (error < best) { best = error; base = b; multiplier = m; table = t; kept.set(chosen); }
      }
    }
    out[at] = base;
    out[at + 1] = multiplier << 4 | table;
    for (let i = 0; i < 16; i++) for (let j = 0; j < 3; j++) if (kept[i] >> 2 - j & 1) { const bit = i * 3 + j; out[at + 2 + (bit >> 3)] |= 128 >> (bit & 7); }
  }
  return out;
}

/** Every level down to one texel, or only the first. */
export function eacLevels(bytes, width, height, mips = true) {
  const mipmaps = [];
  for (let picture = bytes, w = width, h = height; ;) {
    mipmaps.push({ data: eacBlocks(picture, w, h), width: w, height: h });
    if (!mips || w === 1 && h === 1) return { width, height, mipmaps };
    const nw = Math.max(1, w >> 1), nh = Math.max(1, h >> 1), half = new Uint8Array(nw * nh);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      const left = Math.min(w - 1, x * 2), right = Math.min(w - 1, x * 2 + 1), top = Math.min(h - 1, y * 2) * w, bottom = Math.min(h - 1, y * 2 + 1) * w;
      half[y * nw + x] = picture[top + left] + picture[top + right] + picture[bottom + left] + picture[bottom + right] + 2 >> 2;
    }
    picture = half; w = nw; h = nh;
  }
}
