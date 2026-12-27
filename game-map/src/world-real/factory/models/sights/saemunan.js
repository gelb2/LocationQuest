// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#새문안교회)
// 새문안교회(2019): 서쪽의 십자가탑과 동쪽의 높은 벽을 휘어진 돌벽 하나로 잇고, 그 가운데를 들어 올려 마당으로 연 화강석 건물. 뒤로 13층 교육관과 옥상 마당이 이어진다.
// 원점은 건물의 가운데, 남쪽(새문안로)이 +z다. 평면과 입면은 설계자가 낸 축척 1/400 도면에서 읽고 거리 사진 네 장에서 푼 카메라로 확인했다. 높이 0은 십자가탑 앞 땅이다.
import { Mason, face } from '../mason.js';

/** 휘어진 앞벽의 바깥 선. 십자가탑 옆면에서 시작해 동쪽 끝 모서리에서 끝난다. [x, z] */
const OUT = [[-12.3, 19.69], [-12.14, 18.64], [-11.88, 17.58], [-11.46, 16.53], [-10.88, 15.47], [-9.98, 14.41], [-8.71, 13.36], [-7.23, 12.62], [-5.54, 12.09], [-3.75, 11.88], [-2.27, 11.99], [-.69, 12.3], [1, 12.83], [2.59, 13.57], [4.38, 14.52], [5.86, 15.47], [7.44, 16.63], [9.03, 18], [10.51, 19.59], [11.83, 21.28], [12.62, 22.86], [13.25, 24.23], [14.1, 25.5], [15.26, 26.77], [16.53, 27.82], [18.22, 28.78], [19.48, 29.2], [20.75, 29.51]];
/** 앞벽의 안쪽 선. 동쪽으로 갈수록 벽이 두꺼워진다. */
const IN = [[-12.3, 17.37], [-11.35, 15.47], [-10.08, 13.89], [-8.29, 12.51], [-6.18, 11.4], [-4.07, 11.1], [-2.48, 11.2], [-.37, 11.6], [1.53, 12.2], [3.85, 13.36], [5.97, 14.52], [7.76, 16], [9.45, 17.58], [10.93, 19.17], [12.09, 20.75], [13.04, 22.54], [14.1, 23.92], [15.47, 24.97], [17.27, 25.92], [18.64, 26.35], [20.75, 26.6]];
/** 앞벽 윗선의 높이. [x, y] */
const CREST = [[-11.89, 43.2], [-11.4, 43.2], [-10.9, 42.3], [-9.96, 40.5], [-9.1, 39.1], [-8.1, 37.7], [-7.2, 36.9], [-6.3, 36.2], [-5, 35.5], [-3.5, 35], [-2.2, 34.85], [-.9, 34.95], [1.1, 35.5], [3, 36.5], [4.9, 38], [6.7, 40.7], [7.9, 42.9], [9, 45.6], [10.06, 49.6], [11.06, 53.3], [12, 56.4], [12.8, 58.7], [13.6, 60.4], [14.8, 62.3], [16.5, 64.2], [18.2, 65.6], [20.75, 67]];
/** 마당으로 열린 아치. */
const ARCH = [[-7.16, 5.6], [-6.1, 7.6], [-4.97, 9.4], [-3.63, 11.5], [-2.28, 13.05], [-.9, 13.95], [.4, 14.4], [2.5, 14.75], [4.3, 14.55], [6.7, 13.7], [8, 12.85], [9, 11.85], [10.57, 9.75], [12, 7.25], [13.19, 4.45], [14, 2.4], [14.9, 0]];
/** 앞벽의 작은 창 서른아홉. [x, y, 크기] */
const DOTS = [[-5.14, 20.63, .6], [-3.13, 21.57, .42], [-3.07, 19.04, .42], [-2.8, 26.75, .42], [-2.79, 23.66, .42], [-1.84, 23.05, .42], [-.69, 25.24, .42], [-.36, 20.6, .42], [-.36, 23.77, .6], [.5, 22.03, .25], [1.65, 28.31, .42], [1.66, 26.24, .6], [1.67, 22.15, .42], [1.87, 23.63, .25], [3.16, 21.61, .6], [3.83, 29.83, .42], [3.88, 25.22, .42], [4.95, 27.58, .25], [5.01, 22.24, .6], [5.96, 29.29, .6], [5.96, 31.39, .42], [6.19, 26.84, .42], [6.94, 20.62, .42], [6.95, 34.46, .42], [7.21, 24.69, .6], [7.81, 20.7, .6], [7.86, 29.85, .42], [7.88, 31.39, .42], [8.82, 28.44, .6], [9.6, 36.08, .42], [10.37, 19.16, .25], [10.4, 29.96, .42], [10.47, 34.68, .6], [10.61, 33.06, .42], [11.84, 37.23, .6], [13.13, 33.05, .42], [13.14, 39.19, .42], [13.6, 37.66, .42], [14.31, 40.74, .6]];
/** 앞벽 뒤로 물러나며 겹치는 옥상 두 층의 가장자리. */
const LOW = [[-12.3, 16.53], [-11.56, 14.41], [-9.87, 12.3], [-7.76, 10.82], [-5.65, 9.87], [-3.75, 9.56], [-1.43, 9.77], [1.21, 10.4], [3.64, 12.09]], HIGH = [[-12.3, 12.83], [-11.56, 10.72], [-10.19, 8.82], [-8.08, 7.44], [-5.97, 6.71], [-4.59, 6.6], [-2.48, 7.02], [-.37, 8.08], [1.53, 9.66], [3.54, 12.09], [5.86, 13.67], [8.29, 14.94]];
/** 마당에서 2층으로 오르는 바깥 계단의 바깥 난간벽과 안쪽 난간벽. [x, z, 난간 윗높이] / [x, z, 윗높이, 밑면] */
const STAIR = [[-11.03, 29.94, 3.1], [-11.51, 27.09, 3.6], [-11.56, 25.5, 4], [-11.35, 23.92, 4.6], [-10.82, 21.81, 5.3], [-9.98, 19.69, 5.6], [-9.03, 18.11, 6.2], [-7.76, 16.53, 7.2], [-6.71, 15.47, 8], [-5.76, 14.63, 8.4], [-5.12, 14.1, 8.4], [-4.91, 13.36, 8.4], [-5.12, 12.62, 8.4]], RAIL = [[-3.96, 29.62, 2.7, 0], [-4.49, 28.99, 3, 0], [-5.23, 27.09, 4, 0], [-5.65, 24.45, 5.4, 0], [-5.23, 21.81, 5.7, 0], [-4.38, 19.69, 6.4, 3.2], [-3.22, 18.11, 7.3, 4.8], [-2.16, 17.05, 8, 6], [-.58, 16.21, 8.35, 6.3], [1.53, 15.58, 8.3, 6.3], [3.33, 15.36, 8, 6.3], [5.97, 15.47, 7.5, 6.3], [7.87, 16.1, 7.5, 6.3], [9.77, 17.6, 7.5, 6.3]];

const at = (list, x) => { let i = 1; while (i < list.length - 1 && list[i][0] < x) i++; const [a, b] = [list[i - 1], list[i]], t = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0] || 1))); return a[1] + (b[1] - a[1]) * t; };
const S = [-1, 1], west = -20.75, inner = -12.3, east = 20.75, court = 3.35, front = 38.3, north = -38.1, top = 82.7, high = 67, floor0 = 1.9;

export function saemunanChurch(lib, options) {
  const m = new Mason(lib, options), { fine } = m;
  const stone = m.finish('stone-large', '#dccfbe', .2, .3), stair = m.finish('stone', '#cfc6b9', .3, .4), panel = m.finish('concrete', '#d5cabb', .15, .2), cap = m.finish('concrete', '#bfb9af', .3, .4), deck = m.finish('concrete', '#8d8a84', .4, .5), wood = m.finish('wood', '#a98f72', .3, .3);
  const shine = { rough: .18, metal: .4, glow: .06 }, steel = { rough: .45, metal: .55 }, matte = { rough: .85, metal: 0 }, warm = { rough: .5, metal: 0, glow: .5 };
  const G = face(0, front, 0, 1), W = face(west, 0, -1, 0), E = face(east, 0, 1, 0), N = face(0, north, 0, -1);
  const rect = (a, b, y0, y1) => [[a, y0], [b, y0], [b, y1], [a, y1]], leaf = (f, path, w, color, finish = matte) => m.leaf(f, path.map(([u, y]) => [u, y, w]), color, finish);
  /** 평면의 두 점 사이에 선 벽면. 바깥은 a에서 b로 갈 때 왼쪽(+z 쪽)이다. */
  const span = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [face((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -(b[1] - a[1]) / L, (b[0] - a[0]) / L), L / 2]; };
  /** 유리 한 면과 그 위의 살. cols·rows는 살의 자리(벽면의 u, y). */
  const glaze = (f, u0, u1, y0, y1, w, { color = '#45698a', cols = [], rows = [], bar = '#6c757c', t = .05, bands = [] } = {}) => {
    leaf(f, rect(u0, u1, y0, y1), w, color, shine); for (const [a, b] of bands) leaf(f, rect(u0, u1, a, b), w + .015, '#33506c', shine);
    if (!fine) return; for (const u of cols) leaf(f, rect(u - t, u + t, y0, y1), w + .05, bar, steel); for (const y of rows) leaf(f, rect(u0, u1, y - t, y + t), w + .06, bar, steel);
  };
  const steps = (a, b, pitch) => { const n = Math.max(1, Math.round(Math.abs(b - a) / pitch)); return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); };
  /** 구멍 뚫린 돌벽. holes = [u0, u1, y0, y1], 안쪽에 검푸른 유리를 넣는다. */
  const wall = (f, path, holes, w = 0, { depth = .3, eaves = high, tone = '#3f6b86' } = {}) => {
    m.plate(f, path, fine ? holes.map(([a, b, c, d]) => rect(a, b, c, d)) : [], w, stone, { depth, eaves }); for (const [a, b, c, d] of holes) { leaf(f, rect(a, b, c, d), fine ? w - depth : w + .03, tone, shine); if (fine && b - a > 2.2) for (const u of steps(a, b, 1.3).slice(1, -1)) leaf(f, rect(u - .04, u + .04, c, d), w - depth + .04, '#7d868c', steel); }
  };

  bell(); curved(); arcade(); westSide(); hall(); northSide(); roofs();
  return m.build('새문안교회');

  /** 십자가탑: 앞뒤로 뚫린 전망대 안에 십자가를 매달고, 양옆은 금속 살과 우묵한 돌벽이다. */
  function bell() {
    const u0 = -20.1, u1 = -12.96, y0 = 59, y1 = 80.7, z0 = 18.7, zs = 25.65, zr = 20.65, n = fine ? 10 : 4, bow = t => 1.35 * (1 - (2 * t - 1) ** 2), back = face(0, z0, 0, -1);
    m.plate(G, rect(west, inner, -1, top), [rect(u0, u1, y0, y1)], 0, stone, { eaves: top }); m.plate(back, rect(-inner, -west, 56.8, top), [rect(-u1, -u0, y0, 79.5)], 0, stone, { eaves: top });
    const tube = Array.from({ length: n + 1 }, (_, i) => [front + (z0 - front) * i / n, bow(i / n)]), pane = (x, z, X, Z, ya, yb, hint, finish = panel) => m.poly([[x, ya, z], [X, ya, Z], [X, yb, Z], [x, yb, z]], finish, hint);
    for (let i = 1; i <= n; i++) { const [[z, b], [Z, B]] = [tube[i - 1], tube[i]]; pane(u0 + b, z, u0 + B, Z, y0, y1, [1, 0, 0]); pane(u1 - b, z, u1 - B, Z, y0, y1, [-1, 0, 0]); m.poly([[u0 + b, y0, z], [u1 - b, y0, z], [u1 - B, y0, Z], [u0 + B, y0, Z]], deck, [0, 1, 0]); m.poly([[u0 + b, y1, z], [u1 - b, y1, z], [u1 - B, y1, Z], [u0 + B, y1, Z]], panel, [0, -1, 0]); }
    for (const s of S) {
      const f = face(s < 0 ? west : inner, 0, s, 0), u = z => -s * z, R = (a, b, c, d) => rect(Math.min(u(a), u(b)), Math.max(u(a), u(b)), c, d), d = z => .5 + 1.35 * (1 - (2 * (front - z) / (front - z0) - 1) ** 2) - .65;
      if (s > 0) m.plate(f, R(z0, front, -1, 58.6), fine ? [R(29.5, front - .01, 12.6, 14.5)] : [], 0, stone, { depth: .3, eaves: top });
      m.plate(f, R(z0, zr, 58.6, top), [], 0, stone, { eaves: top }); m.plate(f, R(zr, zs, y1, top), [], 0, stone, { eaves: top });
      // 우묵한 벽: 안쪽 관의 휘어진 겉면이 드러난다.
      m.sheet(f, [[u(zr), 58.6, -d(zr)], [u(zs), 58.6, -d(zs)], [u(zs), y1, -d(zs)], [u(zr), y1, -d(zr)]], stone, [0, 0, 1], { eaves: y1 }); m.sheet(f, [[u(zr), 58.6, -d(zr)], [u(zr), 58.6, 0], [u(zr), y1, 0], [u(zr), y1, -d(zr)]], stone, [-s, 0, 0]);
      m.sheet(f, [[u(zr), 58.6, 0], [u(zs), 58.6, 0], [u(zs), 58.6, -d(zs)], [u(zr), 58.6, -d(zr)]], cap, [0, 1, 0]); m.sheet(f, [[u(zr), y1, 0], [u(zs), y1, 0], [u(zs), y1, -d(zs)], [u(zr), y1, -d(zr)]], stone, [0, -1, 0]);
      // 금속 살 일곱 칸.
      leaf(f, R(zs, front, 58.6, top - .15), .02, '#93a9b5', steel); if (fine) { for (let i = 0; i <= 7; i++) { const z = zs + (front - zs) * i / 7; m.bar(f, u(z + (i ? i === 7 ? -.1 : 0 : .1)), (58.6 + top - .15) / 2, .14, [.2, top - 58.75, .2], '#dbe7ec', steel); } for (let i = 0; i < 40; i++) { const y = 58.75 + i * .6; m.leaf(f, [[u(zs), y, .22], [u(front), y, .22], [u(front), y + .34, .04], [u(zs), y + .34, .04]], '#d3e0e7', steel); } }
      m.sheet(f, [[u(zs), y1, 0], [u(zs), y1, -d(zs)], [u(zs), 58.6, -d(zs)], [u(zs), 58.6, 0]], stone, [s, 0, 0]);
    }
    // 앞면과 옆면을 돌아가는 모서리 창.
    if (fine) { leaf(face(inner, 0, 1, 0), rect(-front + .01, -29.5, 12.6, 14.5), -.28, '#31434a', shine); for (const z of [31.7, 33.9, 38]) m.bar(face(inner, 0, 1, 0), -z, 13.55, -.24, [.07, 1.9, .06], '#8b9296', steel); } else leaf(face(inner, 0, 1, 0), rect(-front, -29.5, 12.6, 14.5), .03, '#31434a', shine);
    leaf(G, rect(-15.6, inner, 12.6, 14.5), .03, '#31434a', shine); if (fine) m.bar(G, -14, 13.55, .05, [.07, 1.9, .06], '#8b9296', steel);
    // 십자가와 뒤로 매단 쇠막대.
    const x = -16.55, z = 37.5, f = face(x, z, 0, 1), light = { rough: .4, metal: .2, glow: .15 }; m.bar(f, 0, 74.3, 0, [.36, 11.4, .36], '#dfe5e4', light); m.bar(f, 0, 77.3, 0, [5.7, .36, .36], '#dfe5e4', light); if (fine) { m.bar(f, 0, 80.35, 0, [.08, .75, .08], '#9aa3a6', steel); m.bar(face(x, z, 1, 0), 1.6, 76.4, 0, [3.2, .22, .22], '#8f989b', steel); }
    ring(west, inner, z0, front, top, top - .5, .45); m.floor([[west + .4, front - .4], [inner - .4, front - .4], [inner - .4, z0 + .4], [west + .4, z0 + .4]], top - .35, cap);
  }

  /** 난간벽: 네모난 지붕 둘레의 안쪽 면과 갓. */
  function ring(x0, x1, z0, z1, y, low, t = .5) {
    for (const [a, b, c, d] of [[x0, x1, z1 - t, z1], [x0, x1, z0, z0 + t], [x0, x0 + t, z0 + t, z1 - t], [x1 - t, x1, z0 + t, z1 - t]]) m.box(a, b, y - .02, y, c, d, cap, 't');
    for (const [f, a, b] of [[face(0, z1 - t, 0, -1), -x1, -x0], [face(0, z0 + t, 0, 1), x0, x1], [face(x0 + t, 0, 1, 0), -z1, -z0], [face(x1 - t, 0, -1, 0), z0, z1]]) m.slab(f, a, b, low, y, 0, 0, cap, 'f', { eaves: null });
  }

  /** 휘어진 앞벽. 윗선과 아치를 따라 세로 띠로 나누고 이웃한 띠의 법선을 이어 둥글게 보인다. */
  function curved() {
    const line = fine ? OUT.flatMap((p, i) => i ? [[(p[0] + OUT[i - 1][0]) / 2, (p[1] + OUT[i - 1][1]) / 2], p] : [p]) : OUT.filter((_, i) => i % 3 === 0 || i === OUT.length - 1), xs = [...ARCH.map(a => a[0]), -11.89].filter(() => fine);
    for (const x of xs) if (!line.some(p => Math.abs(p[0] - x) < .12)) line.push([x, at(OUT, x)]); line.sort((a, b) => a[0] - b[0]);
    const n = line.map((_, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; }), crest = x => x < -11.95 ? 38 : at(CREST, x), open = x => x > ARCH[0][0] && x < ARCH.at(-1)[0];
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]], [f, h] = span(a, b), mid = (a[0] + b[0]) / 2, low = open(mid) ? [at(ARCH, a[0]), at(ARCH, b[0])] : [-1, -1], start = m.wall.position.length, up = [Math.max(crest(a[0]), mid > -11.95 ? 0 : 38), crest(mid < -11.95 ? mid : b[0])]; if (mid > -11.95 && a[0] < -11.95) up[0] = CREST[0][1];
      m.sheet(f, [[-h, low[0], 0], [h, low[1], 0], [h, up[1], 0], [-h, up[0], 0]], stone, [0, 0, 1], { eaves: 45 });
      const { position: p, normal: q } = m.wall, [A] = [m.place([a[0], 0, a[1]])], B = m.place([b[0], 0, b[1]]); for (let k = start; k < p.length; k += 3) { const v = Math.hypot(p[k] - A[0], p[k + 2] - A[2]) < Math.hypot(p[k] - B[0], p[k + 2] - B[2]) ? n[i - 1] : n[i]; q[k] = v[0] * m.cos + v[1] * m.sin; q[k + 1] = 0; q[k + 2] = -v[0] * m.sin + v[1] * m.cos; }
    }
    // 벽 윗면, 옥상에서 보이는 안쪽 면, 동쪽 끝의 옆면.
    const back = x => [x, at(IN, x)], list = line.filter(p => p[0] >= -11.9);
    for (let i = 1; i < list.length; i++) { const [a, b] = [list[i - 1], list[i]], [ya, yb] = [crest(a[0]), crest(b[0])], [A, B] = [back(a[0]), back(b[0])]; m.poly([[a[0], ya, a[1]], [b[0], yb, b[1]], [B[0], yb, B[1]], [A[0], ya, A[1]]], cap, [0, 1, 0]); const foot = b[0] > 11.4 ? 0 : 33; m.poly([[A[0], foot, A[1]], [B[0], foot, B[1]], [B[0], yb, B[1]], [A[0], ya, A[1]]], stone, [A[1] - B[1] ? 1 : 0, 0, -1], { eaves: 60 }); }
    const [px, pz] = [CREST[0][0], at(OUT, CREST[0][0])]; m.poly([[px, 38, pz], [px, 38, back(px)[1]], [px, 43.2, back(px)[1]], [px, 43.2, pz]], stone, [-1, 0, 0]);
    m.plate(E, [[-29.51, -1], [-26.6, -1], [-26.6, 51.76], [-20.8, 51.76], [-20.8, high], [-29.51, high]], [], 0, stone, { eaves: high }); m.box(east - .85, east, 42.1, high, 20.8, 26.6, stone, 'blt', { eaves: high }); if (fine) m.box(east - .85, east, -1, 42.1, 20.8, 26.6, stone, 'bl', { eaves: null });
    // 작은 창 서른아홉.
    if (fine) for (const [x, y, s] of DOTS) { const e = .4, [f] = span([x - e, at(OUT, x - e)], [x + e, at(OUT, x + e)]), p = [x, at(OUT, x)], g = face(p[0], p[1], f.nx, f.nz); m.bar(g, 0, y, .02, [s, s * 1.15, .06], '#4d4a45', matte); leaf(g, rect(-s / 2 + .05, s / 2 - .05, y - s * .5, y + s * .5), .06, '#f1e3c2', warm); }
    // 아치의 두께.
    const deep = 1.05, edge = fine ? ARCH : ARCH.filter((_, i) => i % 3 === 0 || i === ARCH.length - 1), P = ([x, y]) => { const e = .3, [f] = span([x - e, at(OUT, x - e)], [x + e, at(OUT, x + e)]); return [[x, y, at(OUT, x)], [x - f.nx * deep, y, at(OUT, x) - f.nz * deep]]; };
    for (let i = 1; i < edge.length; i++) { const [a, A] = P(edge[i - 1]), [b, B] = P(edge[i]); m.poly([a, b, B, A], stone, [4 - (a[0] + b[0]) / 2, 4 - (a[1] + b[1]) / 2, 0]); }
  }

  /** 아치 안쪽의 유리벽과 문, 마당에서 2층으로 휘어 오르는 돌계단. */
  function arcade() {
    const path = steps(-8, 10.3, fine ? 1.7 : 6).map(x => { const e = .3, [f] = span([x - e, at(OUT, x - e)], [x + e, at(OUT, x + e)]); return [x - f.nx * 1.1, at(OUT, x) - f.nz * 1.1]; }); path.push([11.43, 20.52]);
    for (let i = 1; i < path.length; i++) { const [f, h] = span(path[i - 1], path[i]), door = [3, 4, 5].includes(i); m.slab(f, -h, h, -1, floor0, 0, 0, stair, 'f', { eaves: null }); glaze(f, -h, h, floor0, 16, 0, { color: '#4d5a58', rows: [4.9, 7.1, 9.6, 12.2], bar: '#2f3638', t: .06 }); if (fine) { leaf(f, rect(-h - .06, -h + .06, floor0, 16), .08, '#2f3638', steel); leaf(f, rect(-h, h, 6.4, 7.1), .03, '#5b5148'); if (door) { leaf(f, rect(-h + .1, h - .1, floor0, 4.6), .04, '#8a8276', shine); for (const u of [-h + .1, 0, h - .1]) m.bar(f, u, 3.25, .07, [.1, 2.7, .08], '#c6bba6', steel); } } }
    // 문 앞마당: 남쪽 끝에 낮은 계단, 동쪽은 비탈.
    const far = [[inner, 35.6], [4, 35.6], [18, 29], [15.6, 27.05]], near = OUT.filter(p => p[0] > -12.2 && p[0] < 15.5).toReversed(); m.floor([...far, ...near.map(([x, z]) => [x, z - (x > -7 ? 1 : 0)])], floor0 - .01, deck);
    for (let i = 0; i < (fine ? 7 : 1); i++) { const t = fine ? 7 : 1, z = 35.6 + 2.6 * i / t, y = floor0 * (1 - i / t); m.box(inner, 4, y - floor0 / t, y, z - .01, z + 2.6 / t, stair, 'ft', { eaves: null }); } m.poly([[4, floor0, 35.6], [18, floor0, 29], [18.5, 0, 33.5], [4, 0, 38.2]], deck, [.3, 1, .4]);
    // 계단: 두 난간벽 사이를 부채꼴로 오르는 두 번의 디딤판과 가운데 참.
    const along = (list, t) => { const s = [0]; for (let i = 1; i < list.length; i++) s.push(s[i - 1] + Math.hypot(list[i][0] - list[i - 1][0], list[i][1] - list[i - 1][1])); const d = t * s.at(-1); let i = 1; while (i < s.length - 1 && s[i] < d) i++; const k = (d - s[i - 1]) / (s[i] - s[i - 1]); return list[i - 1].map((v, j) => v + (list[i][j] - v) * k); };
    const outer = STAIR.slice(0, 10), rail = RAIL.slice(1, 8), tread = (a, b, y0, y1, n) => { for (let i = 0; i < n; i++) { const [t, T] = [a + (b - a) * i / n, a + (b - a) * (i + 1) / n], y = y0 + (y1 - y0) * (i + 1) / n, h = (y1 - y0) / n, [p, q, P, Q] = [along(outer, t), along(rail, t), along(outer, T), along(rail, T)]; m.poly([[p[0], y, p[1]], [q[0], y, q[1]], [Q[0], y, Q[1]], [P[0], y, P[1]]], stair, [0, 1, 0]); m.poly([[p[0], y - h, p[1]], [q[0], y - h, q[1]], [q[0], y, q[1]], [p[0], y, p[1]]], stair, [0, .2, 1]); } };
    tread(0, .4, floor0, 4.4, fine ? 13 : 2); tread(.4, .6, 4.4, 4.4, 2); tread(.6, 1, 4.4, 7.1, fine ? 13 : 2);
    // 2층 다리: 난간벽과 유리벽 사이의 바닥.
    const bridge = RAIL.slice(7), deckIn = bridge.map(([x]) => { const e = .3, [f] = span([x - e, at(OUT, x - e)], [x + e, at(OUT, x + e)]); return [Math.min(x - f.nx, 11), at(OUT, x) - f.nz]; }); const last = STAIR[9]; for (const [y, d] of [[7.1, 1], [6.3, -1]]) { for (let i = 1; i < bridge.length; i++) m.poly([[bridge[i - 1][0], y, bridge[i - 1][1]], [bridge[i][0], y, bridge[i][1]], [deckIn[i][0], y, deckIn[i][1]], [deckIn[i - 1][0], y, deckIn[i - 1][1]]], stair, [0, d, 0]); m.poly([[last[0], y, last[1]], [bridge[0][0], y, bridge[0][1]], [deckIn[0][0], y, deckIn[0][1]], [-5.1, y, 12.2]], stair, [0, d, 0]); }
    const parapet = (list, side) => { for (let i = 1; i < list.length; i++) { const [a, b] = [list[i - 1], list[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = [(b[1] - a[1]) / L * side, -(b[0] - a[0]) / L * side], t = .22; for (const [o, d] of [[0, -1], [t, 1]]) m.poly([[a[0] + k[0] * o, a[3] ?? 0, a[1] + k[1] * o], [b[0] + k[0] * o, b[3] ?? 0, b[1] + k[1] * o], [b[0] + k[0] * o, b[2], b[1] + k[1] * o], [a[0] + k[0] * o, a[2], a[1] + k[1] * o]], panel, [k[0] * d, 0, k[1] * d], { eaves: null }); m.poly([[a[0], a[2], a[1]], [b[0], b[2], b[1]], [b[0] + k[0] * t, b[2], b[1] + k[1] * t], [a[0] + k[0] * t, a[2], a[1] + k[1] * t]], panel, [0, 1, 0]); } };
    parapet(STAIR, 1); parapet(RAIL, -1); for (const [list, d] of [[STAIR, -.11], [RAIL, .11]]) { const [x, z, y] = list[0]; m.box(x + d - .11, x + d + .11, 0, y, z - .01, z, panel, 'f', { eaves: null }); }
  }

  /** 서쪽 옆면: 십자가탑의 띠창, 두 덩어리 사이의 세로 유리, 낮은 몸통의 긴 창과 옥상 유리벽. */
  function westSide() {
    const strips = [47.9, 43.3, 38.5, 33.9, 29.4, 24.8].flatMap(y => [[24.05, 31.85, y, y + .95], [34.05, 35.3, y, y + .95]]), slits = [[26.1, 26.8, 17.8, 18.45], [33.75, 34.4, 14.7, 18.5], [29.35, 29.8, 13.85, 16], [28.15, 28.6, 9.5, 12.3], [32.5, 35.2, 11.1, 11.5], [26, 31, 7.1, 7.75], [33.75, 34.4, 7.1, 7.75]];
    wall(W, rect(18.5, front, -1, 58.6), [...strips, ...(fine ? slits : [])], 0, { eaves: top }); if (fine) { m.slab(W, 19.5, 26.6, 0, 3.4, .01, .02, m.finish('concrete', '#2f2d2a', .5, .6), 'f', { eaves: null }); leaf(W, rect(19.5, 26.6, 0, 3.4), .04, '#23211f'); }
    leaf(W, rect(17.4, 18.5, 30.2, 56.4), -.25, '#3f6f86', shine); leaf(W, rect(17.4, 18.5, 14.7, 30.2), -.25, '#37424a', shine); m.slab(W, 17.4, 18.5, -1, 14.7, -.25, -.25, stone, 'f'); m.sheet(W, [[18.5, -1, 0], [18.5, -1, -.25], [18.5, 56.8, -.25], [18.5, 56.8, 0]], stone, [-1, 0, 0]); m.sheet(W, [[17.4, -1, 0], [17.4, -1, -.25], [17.4, 56.8, -.25], [17.4, 56.8, 0]], stone, [1, 0, 0]);
    const slots = Array.from({ length: 7 }, (_, i) => [-23.8 + i * 2.29, -23.05 + i * 2.29, 12.9, 18.4]); wall(W, [[-34.2, -1], [17.4, -1], [17.4, 56.8], [1.05, 56.8], [1.05, 33.1], [-7.9, 33.1], [-7.9, 34.3], [-24.3, 34.3], [-24.3, 40.75], [-34.2, 40.75]], [...slots, [-15.4, -7.7, 30.4, 31.9], [-6.8, 1.05, 30.4, 31.9], ...(fine ? [[-24.3, -20.3, 11.1, 11.75], [-15.4, -7.5, 8.35, 8.95], [-22.3, -21.6, 6.8, 8.6], [-17.4, -16.7, 6.8, 8.6]] : [])], 0, { eaves: 56.8 });
    leaf(W, rect(1.7, 4.2, .4, 3.4), .04, '#4a4f52'); glaze(W, -24.3, -7.9, 34.3, 42.4, 0, { color: '#587c92', cols: steps(-24.3, -7.9, 1.5), rows: [34.3, 38, 37.5, 39.2, 40.6, 42.4] }); glaze(W, -7.9, 1.05, 33.1, 42.9, 0, { color: '#587c92', cols: steps(-7.9, 1.05, 1.5), rows: [34.7, 36.3, 38.5, 40.6, 42.9] });
    // 서쪽 덩어리의 동쪽 유리면. 위 5m는 하늘이 비치는 틀이다.
    const f = face(inner, 0, 1, 0), fins = steps(-17.4, -1.05, 1.63); glaze(f, -17.4, -1.05, 38, 51.9, 0, { color: '#2f6484', rows: [42.1, 45.4, 48.6, 51.9], bands: [[49.9, 51.9]] }); glaze(f, -17.4, -1.05, 51.9, 56.8, 0, { color: '#93b7cb', rows: [54.6, 55.6, 56.75] });
    for (const u of fine ? fins : fins.filter((_, i) => i % 5 === 0)) m.bar(f, u, 47.4, .12, [.13, 18.8, .24], '#c3cdd0', steel); m.slab(face(0, 1.05, 0, -1), -inner, -west, 33, 56.8, 0, 0, stone, 'f'); m.slab(face(0, 17.4, 0, 1), west, inner, 36, 56.8, 0, 0, stone, 'f');
  }

  /** 동쪽의 13층 덩어리: 남·동·서쪽은 유리, 북쪽 끝은 돌. */
  function hall() {
    const F = face(0, 12, 0, 1), c = '#4778a8', lit = '#8fb4c8', x = z => -z, frame = '#b9bfc0';
    glaze(F, court, east, 42.1, 61.6, 0, { color: '#42708b', cols: steps(court, east, 1.58), rows: steps(42.1, 61.6, 1.7), bands: [[46.2, 47.1], [51.2, 52], [56.2, 57]] }); glaze(F, court, east, 61.6, high, 0, { color: lit, cols: steps(court, east, 1.58), rows: [61.6, 63.6, 65.3, high] }); m.box(court, east, high - .5, high, 11.9, 12.15, cap, 'fbt', { eaves: null });
    // 동쪽 면. 유리 칸마다 층 띠를 넣고, 가로로 긴 틀 셋과 세로 틀을 벽보다 내민다.
    const zone = (z0, z1, y0, y1, pitch, rows, color, bands = [], w = 0) => glaze(E, x(z1), x(z0), y0, y1, w, { color, cols: steps(x(z1), x(z0), pitch), rows, bands });
    zone(2.27, 11.94, 3.7, high, 2.42, steps(3.7, high, 1.6), c); zone(-9.6, 2.27, 3.7, high, 2.97, steps(3.7, high, 1.6), '#4273a4');
    zone(-32.5, -9.6, 33, 61.5, 2.29, [36.4, 41, 45.8, 50.7, 53.5, 58.2], c, [[36.4, 37.5], [41, 42.2], [45.8, 46.9], [50.7, 51.8]]); zone(-32.5, -9.6, 61.5, high, 2.29, [61.5, 64.2], lit); zone(-32.5, -9.6, 3.7, 33, 2.29, [27.6, 23.2, 18.8, 14.4, 9.6], c, [[31.5, 33], [26.9, 28.3], [22.3, 23.7], [17.8, 19.2], [10.3, 13.7], [5.6, 6.5]]);
    zone(11.94, 26.6, 33, 51.76, 1.85, [34.4, 36.3, 39.2, 41.5, 43.4, 45.2, 48.3, 50], '#5b8aa4', [[36.4, 37.5]], .15); zone(11.94, 26.6, 22.1, 33, 1.85, [24.6, 27.2, 29.6], c, [[22.1, 23.7], [26.7, 28.3], [31.5, 33]]);
    // 가로 살이 촘촘한 칸.
    if (fine) for (let i = 0; i < 18; i++) m.slab(E, x(2.27), x(-15.7), 33.4 + i * .75, 33.62 + i * .75, .08, .3, m.finish('metal-cassette', '#8c979d', .2, .3), 'ft', { eaves: null }); else leaf(E, rect(x(2.27), x(-15.7), 33, 46.9), .06, '#66808f', steel);
    const bar = (z0, z1, y0, y1, w = .75) => { const [a, b] = [x(z1), x(z0)]; m.slab(E, a, b, y0, y1, 0, w, m.finish('metal-cassette', frame, .2, .25), fine ? 'flrtu' : 'f', { eaves: null }); };
    for (const y of [51.5, 46.65, 37.25, 32.75]) bar(2.27, 26.6, y, y + .5); bar(26.35, 26.85, 32.75, 52); for (const y of [51.5, 46.65, 42.05, 37.25, 32.75]) bar(-32.5, -15.5, y, y + .5); bar(-9.6, 2.27, 51.5, 51.9, .5); bar(-32.7, -32.2, 32.75, 52); bar(-15.95, -15.45, 32.75, 47.1); bar(-15.5, 2.27, 46.65, 47.1); bar(-15.5, 2.27, 32.75, 33.2); for (const z of [2.27, -9.6]) bar(z - .3, z + .3, 3.7, high, .6); bar(11.6, 12.2, 3.7, high, .6); bar(-32.5, 12, high - .45, high, .5);
    // 열린 창 여러 짝.
    if (fine) for (const [z, y] of [[-12, 48.3], [-16, 48.3], [-20.5, 48.3], [-25, 53.2], [-29, 53.2], [-21, 39.5], [-23.5, 39.5], [-27, 34.8], [-2, 44.8], [-2, 40.2], [-2, 30.3], [-2, 25.7], [-14, 25.6], [-18, 25.6], [-28, 30], [-24.5, 30], [16, 29.8], [19, 29.8], [21.5, 25.3]]) m.leaf(E, [[x(z) - .55, y, .55], [x(z) + .55, y, .55], [x(z) + .55, y + .75, .06], [x(z) - .55, y + .75, .06]], '#54707f', shine);
    m.slab(E, x(11.94), x(-32.5), -1, 3.7, 0, 0, stone, 'f'); m.slab(E, x(-32.5), -north, -1, high, 0, .02, stone, 'fl', { eaves: high });
    // 동쪽 벽 끝과 유리 덩어리를 잇는 돌보 셋, 그 아래 옥상 난간 유리.
    for (const y of [64.8, 60.5, 55.4]) m.slab(E, x(20.8), x(11.94), y, y + 1.2, -.9, 0, stone, 'ftu', { eaves: null });
    if (fine) for (const y of [64.8, 60.5, 55.4]) m.slab(face(east - .9, 0, -1, 0), 11.94, 20.8, y, y + 1.2, 0, 0, stone, 'f', { eaves: null });
    // 들어 올린 동쪽 모퉁이의 밑면과 그 안쪽의 둥근 유리 계단실.
    m.poly([[east, 22.1, 26.6], [12.5, 22.1, 21.5], [12.5, 22.1, 11.94], [east, 22.1, 11.94]], cap, [0, -1, 0]); const drum = [[11.43, 20.52], [12.71, 19.49], [14.33, 19.92], [15.87, 19.41], [16.99, 18.38], [17.41, 17.1], [17.16, 15.98], [19.81, 13.93], [19.81, 11.94]];
    glaze(face(0, 11.95, 0, 1), 16, east, -1, 22.1, 0, { color: '#4f6f7e', cols: [17.6, 19.2], rows: [5.4, 8.8, 13.3, 17.7] }); for (let i = 1; i < drum.length; i++) { const [g, h] = span(drum[i - 1], drum[i]); m.slab(g, -h, h, -1, 1.6, 0, 0, stair, 'f', { eaves: null }); glaze(g, -h, h, 1.6, 22.1, 0, { color: '#4f6f7e', cols: [-h], rows: [4.6, 8.8, 13.3, 17.7] }); }
    // 옥상 마당 쪽 서면: 북쪽은 돌벽에 세로 창 셋, 남쪽과 꼭대기는 유리.
    const w = face(court, 0, -1, 0); wall(w, rect(north, -7.9, 33, 56.3), [[-28.75, -28.1, 41.5, 56.1], [-15.85, -15.35, 42.4, 56.1], [-11.45, -10.8, 42.4, 56.1]], 0, { depth: .2 }); m.slab(w, north, -30.9, 56.3, high, 0, 0, stone, 'f');
    glaze(w, -30.9, 12, 56.3, 62, 0, { color: '#46728c', cols: steps(-30.9, 12, 2.26), rows: [56.3, 59.8] }); glaze(w, -30.9, 12, 62, high, 0, { color: lit, cols: steps(-30.9, 12, 2.26), rows: steps(62, high, 1) }); glaze(w, -7.9, 12, 33, 56.3, 0, { color: '#46728c', cols: steps(-7.9, 12, 2.21), rows: [36.4, 38, 41.5, 43.2, 46.8, 48.5, 51.8, 53.5] });
  }

  /** 북쪽: 동쪽 덩어리의 우묵한 큰 창과 긴 세로 창, 윗선이 완만하게 오르는 낮은 벽, 뒷문. */
  function northSide() {
    const big = rect(-11.9, -4.6, 38.9, 64.3), slot = rect(-11.9, -11.15, 6.5, 38.7);
    m.plate(N, rect(-east, -4.6, -1, 38.8), fine ? [slot] : [], 0, stone, { depth: .2, eaves: high }); m.plate(N, rect(-east, -court, 38.8, high), fine ? [big] : [], 0, stone, { depth: .9, eaves: high }); m.sheet(N, [[-4.6, -1, 0], [-4.6, -1, -.45], [-4.6, 38.8, -.45], [-4.6, 38.8, 0]], stone, [1, 0, 0]); m.sheet(N, [[-4.6, 38.8, -.6], [-court, 38.8, -.6], [-court, 38.8, 0], [-4.6, 38.8, 0]], stone, [0, -1, 0]);
    glaze(N, -11.9, -11.15, 6.5, 38.7, fine ? -.2 : .03, { color: '#3f76b4', rows: steps(6.5, 38.7, 2.9) }); glaze(N, -11.9, -4.6, 38.9, 64.3, fine ? -.9 : .03, { color: '#3a6da6', cols: [-10.4, -9.3, -7.95, -6.5, -5.4], rows: [42.7, 45.3, 48, 51.8, 54.4, 58.2, 61.2] });
    const rise = [[3.35, 38.9], [0, 39.3], [-3.7, 40.3], [-7.5, 41.4], [-12, 42], [-16.5, 41.9]], f = face(0, north + .45, 0, -1); m.plate(f, [[-4.6, -1], [16.5, -1], [16.5, 41.9], ...rise.toReversed().slice(1).map(([x, y]) => [-x, y]), [-4.6, 38.9]], fine ? [rect(-3.6, 3.6, 0, 5.2)] : [], 0, stone, { depth: 1.2, eaves: 42 });
    if (fine) { glaze(f, -3.6, 3.6, .9, 5.2, -1.2, { color: '#454f52', cols: [-2.4, -.9, .4, 2, 3.5], rows: [4] }); m.slab(f, -3.6, 3.6, 0, .9, -1.2, -.6, stair, 'ft', { eaves: null }); m.slab(f, -3.6, 3.6, 0, .45, -.6, -.1, stair, 'ft', { eaves: null }); } else leaf(f, rect(-3.6, 3.6, .9, 5.2), .03, '#454f52');
    m.slab(face(-16.5, 0, -1, 0), north + .45, -34.2, -1, 41.9, 0, 0, stone, 'f'); m.slab(face(0, -34.2, 0, -1), 16.5, -west, -1, 40.75, 0, 0, stone, 'f');
    for (let i = 1; i < rise.length; i++) { const [a, b] = [rise[i - 1], rise[i]]; m.poly([[a[0], a[1], north + .45], [b[0], b[1], north + .45], [b[0], b[1], north + .95], [a[0], a[1], north + .95]], cap, [0, 1, 0]); m.poly([[a[0], 37.5, north + .95], [b[0], 37.5, north + .95], [b[0], b[1], north + .95], [a[0], a[1], north + .95]], cap, [0, 0, 1]); }
  }

  /** 옥상: 앞벽 뒤의 두 단 발코니, 옥상 마당, 설비가 놓인 지붕들. */
  function roofs() {
    const green = m.finish('concrete', '#66724f', .5, .6), rail = '#aebfc4', walk = (list, y0, y1, h, under) => { const path = fine ? list : list.filter((_, i) => i % 3 === 0 || i === list.length - 1); for (let i = 1; i < path.length; i++) { const [f, k] = span(path[i - 1], path[i]); m.slab(f, -k, k, y0, y1, 0, 0, panel, 'f', { eaves: null }); if (fine) { leaf(f, rect(-k, k, y1, y1 + h), -.05, '#9db8c6', { rough: .1, metal: .2 }); leaf(f, rect(-k, k, y1 + h - .06, y1 + h), 0, rail, steel); } glaze(f, -k, k, under, y0, -1.1, { color: '#354a52', cols: [-k], bar: '#59666c' }); } };
    walk(LOW, 35.6, 37.5, 1.15, 33); walk(HIGH, 40.35, 42.15, 1, 37.5);
    m.floor([...LOW, ...HIGH.slice(0, 10).toReversed()], 37.48, cap); m.floor([...HIGH.slice(0, 10), [court, 12], [court, -7.8], [inner, -7.8]], 42.13, deck); m.floor([[inner, 1.05], [inner, -7.8], [west, -7.8], [west, 1.05]], 42.13, deck); m.floor([...HIGH.slice(9), [10.93, 19.17], [13.04, 22.54], [15.47, 24.97], [18.64, 26.35], [east, 26.6], [east, 12], [court, 12]], 42.14, deck); if (fine) { m.floor([[-11.9, 10.4], [-8, 6.8], [-4.6, 6], [-.6, 7.6], [2.6, 11.4], [2.6, 3.4], [-11.9, 3.4]], 42.2, green); m.floor([[-11.6, -8.9], [-1, -8.9], [-1, -11.4], [-11.6, -11.4]], 33.4, green); m.floor([[-17.5, -11.4], [-15, -11.4], [-15, -23], [-17.5, -23]], 33.4, green); }
    m.floor([[west, -7.8], [court, -7.8], [court, -24.3], [west, -24.3]], 33, wood); m.slab(face(0, -7.8, 0, -1), -court, -west, 33, 43.7, 0, 0, panel, 'f'); m.slab(face(0, -7.4, 0, 1), west, court, 42.9, 43.7, 0, 0, panel, 'f'); m.box(west, court, 43.68, 43.7, -7.8, -7.4, cap, 't'); glaze(face(0, -7.8, 0, -1), -court, -west, 33.4, 41, .03, { color: '#4c6c79', cols: steps(-court, -west, 2.4), rows: [36] });
    m.slab(face(0, -24.3, 0, 1), west, court, 33, 40.75, 0, 0, panel, 'f'); glaze(face(0, -24.3, 0, 1), west + .5, court - .5, 33.2, 36.6, .03, { color: '#4c6c79', cols: steps(west + .5, court - .5, 2.4) }); m.floor([[west, -24.3], [court, -24.3], [court, north + .95], [-16.5, north + .95], [-16.5, -34.2], [west, -34.2]], 37.5, deck); ring(west, court, -34.2, -24.3, 40.75, 37.5);
    // 남쪽 13층 덩어리와 서쪽 덩어리의 지붕과 설비.
    ring(court, east, north, 12, high, 61.6); m.floor([[court, 12], [east, 12], [east, north + .95], [court, north + .95]], 61.6, deck); ring(west, inner, 1.05, 17.4, 56.8, 52); m.floor([[west, 17.4], [inner, 17.4], [inner, 1.05], [west, 1.05]], 52, deck);
    const unit = '#aab0b1', gear = m.finish('metal-cassette', unit, .3, .4); for (const [a, b, c, d, y, h] of [[4.6, 9, -36, -31, 61.6, 2.4], [10.4, 18.8, -36.4, -33.4, 61.6, 2], [4.4, 7, -29.5, -22, 61.6, 2.2], [4.4, 7.6, -20.5, -12.5, 61.6, 1.8], [-19.6, -14.6, 3, 8.8, 52, 2.6], [-19.4, -16.4, 10.6, 14.6, 52, 2.2], [-19, -11, -33, -26.5, 37.5, 2], [-9.5, -1, -32.5, -26, 37.5, 2.2]]) m.box(a, b, y, y + h, c, d, gear, fine ? 'fblrt' : 't', { eaves: null });
    if (fine) { for (const z of [-26, -18]) { m.box(11, 16, 61.6, 64, z - 2.5, z + 2.5, gear); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, b = a + Math.PI / 5; m.poly([[13.5, 64.03, z], [13.5 + 2 * Math.cos(a), 64.03, z + 2 * Math.sin(a)], [13.5 + 2 * Math.cos(b), 64.03, z + 2 * Math.sin(b)]], m.finish('concrete', '#454a4c', .4, .5), [0, 1, 0]); } } for (const z of [.6, -3.4, -7.4]) m.poly([[4.8, 62.3, z + 1], [14.6, 62.3, z + 1], [14.6, 63.5, z - .9], [4.8, 63.5, z - .9]], m.finish('metal-cassette', '#2e3f57', .1, .2), [0, 1, .4]); }
  }
}
