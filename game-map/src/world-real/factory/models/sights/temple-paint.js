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
