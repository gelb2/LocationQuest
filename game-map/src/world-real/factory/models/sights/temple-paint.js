// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#절-전각의-부재)
// 절 벽의 그림과 살을 면 몇 장으로 옮긴다. temple-hall.js의 칠판(panels) 줄에 mark로 넘긴다.
const paint = { rough: .7, metal: 0 };
const on = (m, f, x0, x1, y0, y1, w) => (u, y, d = 0) => m.on(f, x0 + (x1 - x0) * u, y0 + (y1 - y0) * y, w + d);

/** 벽화의 어림: 뒤의 산, 앞의 풀밭, 앉은 부처와 그 앞의 사람들. hues = [산, 산, 풀밭, 옷, 살빛, 연꽃] */
export const scripture = ([far, near, field, robe, skin, lotus]) => ({ quad }, m, f, x0, x1, y0, y1, w, seed) => {
  const p = on(m, f, x0, x1, y0, y1, w), shift = Math.abs(seed % 3) * .06, k = (y1 - y0) / (x1 - x0), blob = (u, y, a, b, hue, d) => quad(p(u - a * k, y, d), p(u, y - b, d), p(u + a * k, y, d), p(u, y + b, d), hue, paint);
  quad(p(0, 0), p(1, 0), p(1, .42), p(0, .36), field, paint); for (const [a, b, h, hue] of [[0, .34, .92, far], [.26, .66, .8, near], [.6, 1, .95, far]]) quad(p(a, .38, .004), p(b, .38, .004), p(b - .09, h - shift, .004), p(a + .07, h, .004), hue, paint);
  const s = .72 - shift; blob(s, .16, .26, .1, lotus, .008); quad(p(s - .2 * k, .2, .01), p(s + .2 * k, .2, .01), p(s + .09 * k, .62, .01), p(s - .09 * k, .62, .01), robe, paint); blob(s, .7, .12, .13, skin, .012);
  for (const [i, u] of [.22, .33, .44].entries()) { const a = u - shift; quad(p(a - .13 * k, .08, .01), p(a + .13 * k, .08, .01), p(a + .06 * k, .4, .01), p(a - .06 * k, .4, .01), i % 2 ? '#d9cdb4' : robe, paint); blob(a, .45, .07, .07, skin, .012); }
};

/** 유리문의 살: across 세로살 수, down 가로살 수. */
export const bars = (across, down, hue, thick = .022) => ({ quad }, m, f, x0, x1, y0, y1, w) => {
  const line = (a, b, c, d) => quad(m.on(f, a, c, w), m.on(f, b, c, w), m.on(f, b, d, w), m.on(f, a, d, w), hue, paint);
  for (let i = 1; i <= across; i++) { const u = x0 + (x1 - x0) * i / (across + 1); line(u - thick / 2, u + thick / 2, y0, y1); }
  for (let i = 1; i <= down; i++) { const y = y0 + (y1 - y0) * i / (down + 1); line(x0, x1, y - thick / 2, y + thick / 2); }
};

/** 벽 한 장을 채운 신장상의 어림: 투구 쓴 얼굴, 갑옷과 치마, 휘날리는 띠. hues = [옷, 갑옷, 살빛, 띠] */
export const guardian = ([robe, armor, skin, sash]) => ({ quad }, m, f, x0, x1, y0, y1, w, seed) => {
  const p = on(m, f, x0, x1, y0, y1, w), lean = (Math.abs(seed) % 3 - 1) * .06, slab = (a, b, c, d, y, h, hue, k) => quad(p(a, y, k), p(b, y, k), p(d, h, k), p(c, h, k), hue, paint);
  slab(.3, .42, .36, .48, .04, .3, '#33312f', .004); slab(.56, .7, .52, .64, .04, .3, '#33312f', .004); slab(.24, .76, .36, .64, .16, .5, robe, .008); slab(.36, .64, .3 + lean, .7 + lean, .42, .74, armor, .012);
  slab(.4 + lean, .6 + lean, .42 + lean, .58 + lean, .75, .88, skin, .016); slab(.38 + lean, .62 + lean, .46 + lean, .54 + lean, .87, .97, '#8a5a35', .02); slab(.44, .56, .46, .54, .1, .44, sash, .024);
  for (const k of [-1, 1]) { const u = q => .5 + lean / 2 + k * q; for (const [a, b, c, d] of [[.2, .7, .36, .84], [.36, .84, .42, .6], [.42, .6, .3, .4], [.3, .4, .42, .16]]) quad(p(u(a), b, .016), p(u(a + .05), b, .016), p(u(c + .05), d, .016), p(u(c), d, .016), sash, paint); slab(u(.16) - .04, u(.16) + .04, u(.26) - .04, u(.26) + .04, .66, .52, robe, .02); }
};

/** 청록 문 아래 판의 연꽃: 잎 한 장과 분홍 꽃. */
export const lotusLeaf = ({ quad }, m, f, x0, x1, y0, y1, w) => {
  const p = on(m, f, x0, x1, y0, y1, w); quad(p(.45, .3), p(.7, .2), p(.86, .55), p(.55, .8), '#4f8f62', paint); quad(p(.16, .42), p(.32, .26), p(.5, .46), p(.32, .66), '#d99a94', paint); quad(p(.3, .1), p(.34, .1), p(.36, .3), p(.32, .3), '#4f8f62', paint);
};

/** 비스듬히 엇갈린 살 위에 꽃을 얹은 꽃살. */
export const flowers = (bar, hues) => ({ quad }, m, f, x0, x1, y0, y1, w) => {
  const gap = .2, W = x1 - x0, H = y1 - y0, t = .016; for (const k of [1, -1]) for (let s = gap / 2; s < W + H; s += gap) { const a = s < H ? [0, s] : [s - H, H], b = s < W ? [s, 0] : [W, s - W], p = ([x, y], d) => m.on(f, k > 0 ? x0 + x : x1 - x, y0 + y + d, w); quad(p(a, -t), p(b, -t), p(b, t), p(a, t), bar, paint); }
  let n = 0; const g = .055; for (let y = gap, r = 0; y < H - .05; y += gap, r++) for (let x = r % 2 ? gap / 2 : gap; x < W - .04; x += gap) { const p = (a, b) => m.on(f, x0 + x + a, y0 + y + b, w + .012); quad(p(-g, 0), p(0, -g), p(g, 0), p(0, g), hues[n++ % hues.length], paint); }
};
