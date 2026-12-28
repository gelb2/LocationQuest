// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 찍은 필름에서 칸마다 기체가 실제로 차지한 네모만 오려 한 조각의 쪽(page)에 붙인다. 셈만 하고 GPU 는 부르지 않는다.

/** 쪽의 폭. 높이는 `round` 의 배수라 세 단계로 줄여도 압축 블록(4×4)에 맞는다. */
export const pageWidth = 256;
const round = 16, gap = 4;
const even = value => value + (value & 1);

/** `list` 의 칸마다 덮인 네모를 찾는다. `film` 은 세 띠(색, 겉, 깊이)를 위아래로 쌓은 RGBA 이고, `film.at(i)` 는 칸 i 의 색 띠의 왼쪽 아래다. */
export function cropCells(film, list, cell) {
  const { pixels, width } = film;
  return list.map(index => {
    const from = film.at(index), small = film.small(index), [left, low] = from;
    let x0 = cell, y0 = cell, x1 = -1, y1 = -1;
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
      if (!pixels[((low + y) * width + left + x) * 4 + 3]) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    // 깊이 그림은 절반 크기라 자리와 크기를 짝수로 맞춘다. 한 화소씩 넉넉히 두어 가장자리가 잘리지 않게 한다.
    x0 = Math.max(0, x0 - 1) & ~1; y0 = Math.max(0, y0 - 1) & ~1;
    const size = x1 < 0 ? { x: 0, y: 0, w: 2, h: 2 } : { x: x0, y: y0, w: Math.min(cell - x0, even(x1 + 2 - x0)), h: Math.min(cell - y0, even(y1 + 2 - y0)) }, rect = { index, from, small, ...size };
    rect.near = fronts(film, rect);
    return rect;
  });
}
/** 모든 방향을 찍은 필름에서 오른쪽 칸이 왼쪽 칸을 뒤집은 것과 얼마나 다른지 잰다(0~1). 형상과 도장이 모두 같아야 0 에 가깝다. 한 화소 어긋난 것은 같게 보려고 네 화소씩 묶어 견준다. */
export function lopsided({ pixels, width }, { turns, rises }, cell, at) {
  const sum = [0, 0, 0, 0], other = [0, 0, 0, 0];
  let apart = 0, seen = 0;
  for (let row = 0; row < rises; row++) for (let turn = 1; turn < turns / 2; turn++) {
    const [left, low] = at(row * turns + turn), [right, base] = at(row * turns + turns - turn);
    for (let y = 0; y < cell; y += 4) for (let x = 0; x < cell; x += 4) {
      sum.fill(0); other.fill(0);
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const a = ((low + y + j) * width + left + x + i) * 4, b = ((base + y + j) * width + right + cell - 1 - x - i) * 4;
        for (let c = 0; c < 4; c++) { sum[c] += pixels[a + c]; other[c] += pixels[b + c]; }
      }
      const cover = Math.max(sum[3], other[3]);
      if (!cover) continue;
      seen += cover;
      for (let c = 0; c < 4; c++) apart += Math.abs(sum[c] - other[c]) / 4;
    }
  }
  return seen ? apart / seen : 0;
}
/** 네모들을 키가 큰 것부터 선반에 놓는다. 네모마다 `u`, `v` 를 적고 쪽의 높이를 돌려준다. */
export function shelve(rects) {
  let x = 0, y = 0, tall = 0;
  for (const rect of [...rects].sort((a, b) => b.h - a.h || b.w - a.w)) {
    if (x + rect.w > pageWidth) { x = 0; y += tall + gap; tall = 0; }
    rect.u = x; rect.v = y;
    x += rect.w + gap;
    tall = Math.max(tall, rect.h);
  }
  return Math.ceil((y + tall) / round) * round;
}

/** 빈 화소를 이웃한 색으로 채운다. 작게 줄이거나 압축할 때 빈 곳의 색이 가장자리에 섞이지 않는다. `known` 은 채운 화소의 표시다. */
function bleed(data, width, height, known, channels, rest) {
  let edge = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x;
    if (!known[i] && (x && known[i - 1] || x < width - 1 && known[i + 1] || y && known[i - width] || y < height - 1 && known[i + width])) edge.push(i);
  }
  for (let turn = 0; turn < 4 && edge.length; turn++) {
    const next = new Set();
    for (const i of edge) {
      const x = i % width;
      let n = 0;
      for (const c of channels) data[i * 4 + c] = 0;
      const sum = [0, 0, 0, 0];
      for (const j of [x ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) if (known[j] === 1) { n++; for (const c of channels) sum[c] += data[j * 4 + c]; }
      for (const c of channels) data[i * 4 + c] = sum[c] / n;
    }
    for (const i of edge) known[i] = 1;
    for (const i of edge) { const x = i % width; for (const j of [x ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) if (j >= 0 && j < known.length && !known[j]) next.add(j); }
    edge = [...next];
  }
  for (let i = 0; i < known.length; i++) if (!known[i]) for (const c of channels) data[i * 4 + c] = rest[c];
}

/** 필름의 네모를 쪽에 붙인다. 색과 겉은 쪽의 크기, 깊이는 가로세로 절반이다. `relief` 가 아니면 깊이를 만들지 않는다. */
export function layPage({ pixels, width, face }, rects, height, relief = true) {
  const color = new Uint8Array(pageWidth * height * 4), surface = new Uint8Array(pageWidth * height * 4), known = new Uint8Array(pageWidth * height);
  const mean = [0, 0, 0, 0];
  let seen = 0;
  for (const { x, y, w, h, u, v, from: [left, low] } of rects) for (let row = 0; row < h; row++) for (let column = 0; column < w; column++) {
    const at = ((low + y + row) * width + left + x + column) * 4, to = (v + row) * pageWidth + u + column, cover = pixels[at + 3];
    color[to * 4 + 3] = cover;
    if (!cover) continue;
    known[to] = 1; seen++;
    for (let c = 0; c < 3; c++) mean[c] += color[to * 4 + c] = pixels[at + c];
    for (let c = 0; c < 4; c++) surface[to * 4 + c] = pixels[at + face * width * 4 + c];
  }
  for (let c = 0; c < 3; c++) mean[c] = mean[c] / (seen || 1);
  bleed(color, pageWidth, height, known.slice(), [0, 1, 2], mean);
  bleed(surface, pageWidth, height, known, [0, 1, 2, 3], [128, 128, 200, 60]);
  if (!relief) return { color, surface };
  const across = pageWidth / 2, depth = new Uint8Array(across * (height / 2) * 4), found = new Uint8Array(across * (height / 2));
  for (const { x, y, w, h, u, v, small: [left, low], from } of rects) for (let row = 0; row < h / 2; row++) for (let column = 0; column < w / 2; column++) {
    const at = ((low + y / 2 + row) * width + left + x / 2 + column) * 4, to = (v / 2 + row) * across + u / 2 + column, over = ((from[1] + y + row * 2) * width + from[0] + x + column * 2) * 4;
    if (!(pixels[over + 3] || pixels[over + 7] || pixels[over + width * 4 + 3] || pixels[over + width * 4 + 7])) continue;
    found[to] = 1;
    for (let c = 0; c < 4; c++) depth[to * 4 + c] = pixels[at + c];
  }
  // 빈 곳은 가장 먼 깊이다. 기체의 옆을 지나 뒤로 들어가는 줄이 빈 곳에서 멈추지 않는다.
  bleed(depth, across, height / 2, found, [0, 1, 2, 3], [0, 0, 40, 0]);
  return { color, surface, relief: depth };
}

/** 칸의 아래쪽과 위쪽 넷째 몫에서 눈에 가장 가까운 깊이(0~1, .5 가 한가운데)를 잰다. 그림판을 이만큼 앞으로 당겨 바닥이 땅에 묻히지 않게 한다. */
function fronts({ pixels, width }, { x, y, w, h, small: [left, low], from }) {
  const rows = h / 2, near = [.5, .5];
  for (const [end, first, last] of [[0, 0, Math.ceil(rows / 4)], [1, Math.floor(rows * 3 / 4), rows]]) {
    let most = 0;
    for (let row = first; row < last; row++) for (let column = 0; column < w / 2; column++) {
      if (pixels[((from[1] + y + row * 2) * width + from[0] + x + column * 2) * 4 + 3] < 128) continue;
      most = Math.max(most, pixels[((low + y / 2 + row) * width + left + x / 2 + column) * 4]);
    }
    if (most) near[end] = most / 255;
  }
  return near;
}

/** 쪽을 놓을 자리. 폭이 같은 기둥 가운데 들어가는 가장 높은 곳에 쌓는다. 낮은 기둥을 남겨 두어야 나중에 온 큰 쪽이 들어간다. 자리가 없으면 undefined 다. */
export function columns(width, height) {
  const fill = new Uint32Array(width / pageWidth);
  return {
    take(tall) {
      let best = -1;
      for (let i = 0; i < fill.length; i++) if (fill[i] + tall <= height && (best < 0 || fill[i] > fill[best])) best = i;
      if (best < 0) return;
      const y = fill[best];
      fill[best] += tall;
      return { x: best * pageWidth, y };
    },
    /** 채운 몫(0~1). */
    get full() { return fill.reduce((sum, each) => sum + each, 0) / (fill.length * height); },
  };
}
