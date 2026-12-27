// 정본: [세운전자상가](../../../../../../design/landmarks/MODERN-CANON.md#세운전자상가)
import { metal, sheet, wing } from './parts-modern.js';

// 흰색 덮개는 가운데가 더 높다. 두 면 바깥에 철골을 한 겹 더 두어 그림자가 바닥에 생긴다.
function canopy(m, x, z, length, h, glass, steel) {
  const curb = m.finish('concrete', '#777b73', .43, .54);
  const point = (s, u, v, lift = 0) => [x + u * s + v * .021, h + 1.25 - Math.abs(u) * .24 + lift, z - v];
  const run = (a, b) => m.parts.bar(m.place(a), m.place(b), .076, steel, { sides: 4, ...metal });
  const box = [[x - 4.19, z], [x + 4.19, z], [x + 4.19 + length * .021, z - length], [x - 4.19 + length * .021, z - length]];
  wing(m, box, 26.58, h, curb, '#919184');
  for (const s of [-1, 1]) {
    const p = (u, v) => point(s, u, v, .14);
    sheet(m, [[0, 0], [4.15, 0], [4.15, length], [0, length]].map(a => point(s, ...a)), glass, { rough: .32, metal: .28 });
    for (const end of [0, length]) {
      const front = [point(s, 0, end), point(s, 4.15, end), [x + 4.15 * s + end * .021, h - .06, z - end], [x + end * .021, h - .06, z - end]];
      sheet(m, front, '#7b8780', { rough: .48, metal: .21 }, [0, 0, end ? -1 : 1]);
    }
    sheet(m, [point(s, 4.15, 0), point(s, 4.15, length), [x + 4.15 * s + length * .021, h - .06, z - length], [x + 4.15 * s, h - .06, z]], '#89958b', metal, [s, 0, 0]);
    if (!m.fine) continue;
    for (const u of [4.15, 5.55, 7.2]) run(p(u, 0), p(u, length));
    for (let i = 0; i <= 15; i++) {
      const v = length * i / 15;
      run(p(4.15, v), p(7.2, v));
      run(p(7.2, v), [x + 7.2 * s + v * .021, 26.58, z - v]);
    }
  }
  if (m.fine) {
    run(point(1, 0, -.06, .065), point(1, 0, length + .06, .065));
    for (const v of [.16, length - .16]) for (const s of [-1, 1]) run(point(s, 0, v, .12), point(s, 7.25, v, .12));
  }
}

export function sewoonRoof(m, lower, rim) {
  const boards = m.finish('wood', '#866e56', .36, .33);
  const tile = m.finish('concrete', '#597f69', .32, .38);
  // 북쪽 목재 바닥과 청계천 쪽 녹색 바닥.
  m.floor([[3.5, -32.9], [33.45, -32.8], [32.89, -15.63], [3.43, -16]], 26.69, boards);
  m.floor([[6.42, -107.32], [35.451, -107.21], [35.35, -98.84], [6.53, -98.84]], 19.844, tile);
  for (const [x, z, length] of [[18.04, -28.9, 24.6], [18.98, -60.9, 24.6]]) canopy(m, x, z, length, 27.41, '#bfc7b9', '#e7e7df');
  // 남쪽 옥상에서 색과 크기가 갈리는 네모난 설비들.
  for (const [a, b, c, d, hue] of [[21.94, 25.79, -92.36, -85.6, '#376585'], [27.17, 30.66, -92.22, -85.44, '#b4c1c6'],
    [21.91, 29.77, -95.8, -92.62, '#477c9b'], [25.83, 31.17, -104.83, -98.51, '#8a9ca5']]) {
    const h = c < -99 ? 19.81 : 26.64;
    m.box(a, b, h - .03, h + 1.42, c, d, lower);
    m.box(a - .13, b + .13, h + 1.4, h + 1.6, c - .13, d + .13, m.finish('metal-roof', hue, .36, .38));
  }
  m.floor([[11.11, -60.79], [27.03, -60.82], [26.49, -53.59], [10.73, -53.68]], 26.681, lower);
  // 천창 양옆에는 회색 판과 줄눈이 있고 남쪽 녹색 지붕 안에 ㄷ자 턱이 있다.
  for (const x of [15.52, 25.45]) {
    m.box(x - .09, x + .09, 19.747, 20.23, -106.42, -100.11, rim);
  }
  m.box(15.43, 25.54, 19.747, 20.23, -106.51, -106.33, rim);
  if (!m.fine) return;
  const seam = m.finish('concrete', '#716e65', .28, .3);
  for (const sign of [-1, 1]) {
    const position = (d, w) => 18.55 + d * .022 + w * sign;
    for (let i = 0; i <= 14; i++) {
      const d = i * 3.74, a = position(d, 7.62), b = position(d, 14.01);
      m.floor([[a, -32.93 - d], [b, -32.93 - d], [b, -33.02 - d], [a, -33.02 - d]], 26.68, seam);
    }
  }
  for (const [x, z, w, d] of [[21.94, -93.3, 3.85, 7.7], [27.17, -92.22, 3.49, 6.78], [21.91, -95.8, 7.86, 3.18], [25.83, -104.83, 5.34, 6.32]]) {
    const top = z < -99 ? 21.41 : 28.24;
    for (let v = .26; v < w; v += .58) m.box(x + v, x + v + .05, top - .009, top + .041, z, z + d, lower, 'lrt');
  }
}
