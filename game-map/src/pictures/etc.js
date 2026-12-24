// 정본: [기기별 그림 크기](../../../design/RENDERING-STRATEGY-CANON.md#기기별-그림-크기)
// 불투명한 사진을 ETC1(텍셀 반 바이트)로 담는다. ETC2 를 읽는 기기가 그대로 읽는다. 빌드에서만 쓴다.
// 블록 8바이트: 반쪽마다 바탕색과 표 번호, 텍셀마다 2비트. 형식: Khronos Data Format, ETC1.
const steps = [[2, 8], [5, 17], [9, 29], [13, 42], [18, 60], [24, 80], [33, 106], [47, 183]];
const clamp = value => value < 0 ? 0 : value > 255 ? 255 : value;

/** 반쪽 여덟 텍셀에 가장 가까운 표와 텍셀마다의 단계. */
function nearest(texels, half, base) {
  let best = { error: Infinity };
  for (let table = 0; table < 8; table++) {
    const [small, large] = steps[table], codes = [];
    let error = 0;
    for (const at of half) {
      let off = Infinity, code = 0;
      for (const [i, step] of [small, large, -small, -large].entries()) {
        const each = (clamp(base[0] + step) - texels[at * 3]) ** 2 + (clamp(base[1] + step) - texels[at * 3 + 1]) ** 2 + (clamp(base[2] + step) - texels[at * 3 + 2]) ** 2;
        if (each < off) { off = each; code = i; }
      }
      codes.push(code);
      error += off;
      if (error >= best.error) break;
    }
    if (error < best.error) best = { error, table, codes };
  }
  return best;
}

// 텍셀 번호는 세로로 센다: x * 4 + y.
const halves = [0, 1].map(flip => [0, 1].map(side => Array.from({ length: 16 }, (_, at) => at).filter(at => (flip ? (at & 3) >> 1 : at >> 3) === side)));

function block(texels, out, to) {
  let best = { error: Infinity };
  for (const flip of [0, 1]) {
    const mean = halves[flip].map(half => [0, 1, 2].map(c => half.reduce((sum, at) => sum + texels[at * 3 + c], 0) / 8));
    const fine = mean.map(color => color.map(value => Math.round(value * 31 / 255))), gap = fine[1].map((value, c) => value - fine[0][c]);
    const near = gap.every(value => value >= -4 && value <= 3);
    const kept = near ? fine : mean.map(color => color.map(value => Math.round(value * 15 / 255)));
    const bases = kept.map(color => color.map(value => near ? value << 3 | value >> 2 : value * 17));
    const made = halves[flip].map((half, side) => nearest(texels, half, bases[side])), error = made[0].error + made[1].error;
    if (error < best.error) best = { error, flip, near, kept, gap, made };
  }
  const { flip, near, kept, gap, made } = best;
  for (let c = 0; c < 3; c++) out[to + c] = near ? kept[0][c] << 3 | gap[c] & 7 : kept[0][c] << 4 | kept[1][c];
  out[to + 3] = made[0].table << 5 | made[1].table << 2 | (near ? 2 : 0) | flip;
  let high = 0, low = 0;
  made.forEach(({ codes }, side) => codes.forEach((code, i) => { const at = halves[flip][side][i]; high |= code >> 1 << at; low |= (code & 1) << at; }));
  out[to + 4] = high >> 8; out[to + 5] = high; out[to + 6] = low >> 8; out[to + 7] = low;
}

/** 한 단계의 RGB 바이트를 블록으로 담는다. 줄의 순서는 받은 그대로다. */
export function etcBlocks(rgb, width, height) {
  const across = Math.ceil(width / 4), down = Math.ceil(height / 4), out = new Uint8Array(across * down * 8), texels = new Uint8Array(48);
  for (let row = 0; row < down; row++) for (let column = 0; column < across; column++) {
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
      const from = (Math.min(height - 1, row * 4 + y) * width + Math.min(width - 1, column * 4 + x)) * 3;
      for (let c = 0; c < 3; c++) texels[(x * 4 + y) * 3 + c] = rgb[from + c];
    }
    block(texels, out, (row * across + column) * 8);
  }
  return out;
}
