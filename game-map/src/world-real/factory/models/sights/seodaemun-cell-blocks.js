// 정본: [서대문형무소역사관](../../../../../../design/landmarks/MODERN-CANON.md#서대문형무소역사관)
// 대장 11410000341000에는 중앙사와 제10·11·12옥사, 세 곳을 잇는 통로가 함께 들어 있다.
import { Mason, face, front } from '../mason.js';
import { belt, cover, edges, holesAt, metal, sheet, wall, wing } from './parts-modern.js';
import { banner, cellWing, doorSteps, prisonMaterials, wingFrame } from './prison-modern.js';

const hub = [[0, -4.05], [.02, -12.4], [3.5, -12.45], [3.61, -16.04], [24.11, -15.72], [27.25, -12.15], [27.3, -5.39], [26.97, -2.93], [24.13, 0], [3.64, -.47], [3.45, -4.07]];
const links = [
  [[17.32, -15.4], [17.44, -23.06], [22.09, -23.01], [22.02, -15.41]],
  [[23.93, -15.46], [29.62, -21.21], [32.89, -17.55], [27.08, -11.86]],
  [[27.01, -10.3], [34.24, -10.22], [34.25, -5.43], [27.09, -5.39]],
];
const fan = [
  { line: [15.18, -59.64, 14.69, -22.97], depth: 9.96, centres: [8.4, 17.6, 26.8], count: 20, eave: 8.38, top: 11.15, vent: 12.17 },
  { line: [35.04, -15.07, 74.46, -53.46], depth: 11.64, centres: [7.2, 16.4, 25.6, 34.8, 44], count: 30, eave: 8.36, top: 11.01, vent: 12.03, reverse: true },
  { line: [34.01, -2.11, 77.97, -1.43], depth: 11.56, centres: [10.5, 19.5, 28.5, 37.5], count: 24, eave: 8.44, top: 10.94, vent: 11.88, reverse: true },
];

// 중앙사 지붕의 짧은 창은 옥사의 긴 환기창과 다르다.
function attic(m, f, x, s) {
  const top = 12.61, a = 11.58;
  const path = [[x - .83, a], [x + .83, a], [x + .79, top - .17], [x + .41, top - .04], [x, top], [x - .41, top - .04], [x - .79, top - .17]];
  m.plate(f, path, [], 0, s.dark, { rim: 3.62 });
  if (!m.fine) return;
  for (const u of [x - .34, x + .34]) {
    m.leaf(f, [[u - .29, a + .11, .05], [u + .29, a + .11, .05], [u + .29, top - .21, .05], [u - .29, top - .21, .05]], '#2c3337', metal);
    for (let i = 1; i < 5; i++) m.slab(f, u - .3, u + .3, a + i * .14, a + i * .14 + .047, .04, .11, s.sill, 'ft');
  }
  m.slab(f, x - .94, x + .94, a - .08, a + .05, -.16, .13, s.sill, 'flrtu');
}

function centre(m, s) {
  const y = 10.68;
  for (const { i, f, length } of edges(hub)) {
    const holes = [];
    if (i === 8) {
      const xs = [1.38, 4.21, 6.91, 9.56, 12.7, 15.5, 18.95];
      holes.push(...holesAt(xs, [{ y0: 5.91, y1: 8.73, w: 1.05, bars: [3, 6] }]));
      holes.push(...holesAt(xs.filter(x => x !== 15.5), [{ y0: 2.08, y1: 4.12, w: 1.05, bars: [3, 4] }]));
      holes.push(...holesAt([14.35, 16.66], [{ y0: 2.08, y1: 4.12, w: .63, bars: [2, 4], pane: 'door' }]));
      holes.push({ u0: 14.87, u1: 16.13, y0: .97, y1: 4.12, pane: 'door', door: true, bars: [2, 4] });
      doorSteps(m, f, 14.59, 16.41, -.18, .98, 5, .34, s.sill);
      m.leaf(f, [[14.86, .98, .05], [16.14, .98, .05], [16.14, 2.58, .05], [14.86, 2.58, .05]], '#b4bdc4', metal);
      m.slab(f, 13.68, 17.32, 4.47, 4.61, -.02, .19, s.dark, 'flrtu');
    }
    if (i === 3) {
      // 10옥사의 서쪽으로 드러난 다섯 쌍은 마당 쪽 문과 같은 줄이 아니다.
      const xs = [8.16, 10.79, 13.39, 16.03, 18.64];
      holes.push(...holesAt(xs, [{ w: .94, y0: 2.07, y1: 4.11, bars: [3, 4] },
        { w: .94, y0: 5.93, y1: 8.88, bars: [2, 6] }]));
    }
    if (i === 1 || i === 9) {
      const u = length / 2;
      holes.push({ u0: u - .78, u1: u + .78, y0: .21, y1: 2.6, arch: .17, door: true, pane: 'annex', bars: [4, 2] });
      holes.push({ u0: u - .42, u1: u + .42, y0: 5.6, y1: 7.55, bars: [2, 4] });
      m.slab(f, u - .81, u + .81, -.62, .22, 0, .413, s.sill, 'flrt');
      m.leaf(f, [[u - .77, .2, -.135], [u + .77, .2, -.135], [u + .77, 2.01, -.135], [u - .77, 2.01, -.135]], '#a4adb0', metal);
    }
    if (i === 7) holes.push(...holesAt([length / 2], [
      { w: .79, y0: 2.08, y1: 3.68 }, { w: 1.1, y0: 5.91, y1: 9.07, bars: [3, 5] },
    ]));
    const annex = i === 0 || i === 1 || i === 9;
    wall(m, f, 0, length, -1.69, annex ? 9.56 : y, s.brick, holes, { depth: .28, glass: '#546062', frame: '#969b96' });
    if (m.fine && (i === 3 || i === 8)) {
      for (const u of i === 8 ? [.29, 11.35, length - .24] : [6.93, 9.39, length - .31]) {
        m.bar(f, u, 5.09, .145, [.12, 10, .14], '#584a40', metal);
      }
      for (const { u0, u1, y0, y1 } of holes) {
        if (y0 > 1.92) m.slab(f, u0 - .04, u1 + .04, y0 - .11, y0 + .018, -.23, .085, s.sill, 'flrt');
        m.slab(f, u0 - .061, u1 + .061, y1, y1 + .12, 0, .031, s.dark, 'flru');
      }
      for (let u = .2; u < length; u += .4) m.slab(f, u - .11, u + .11, 9.66, 9.82, 0, .106, s.dark, 'flru');
    }
  }
  belt(m, hub, 1.86, 2.01, .08, s.dark, e => [1, 8, 9].includes(e.i));
  const core = hub.slice(2, 10);
  belt(m, core, 9.82, 10.11, .16, s.dark);
  cover(m, core, y, '#777879');
  const small = [hub[0], hub[1], hub[2], hub[9]];
  belt(m, small, 9.11, 9.31, .12, s.dark);
  m.poly([[3.5, 9.41, -12.45], [3.45, 9.41, -4.07], [3.45, y, -4.07], [3.5, y, -12.45]], s.brick, [-1, 0, 0]);
  cover(m, small, 9.56, '#767778');
  const high = [2.5, 10.52, -8.26], low = [.75, 10.52, -8.26];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, p = k => k < 2 ? low : high;
    const [x, z] = small[i], [a, b] = small[j];
    sheet(m, [[x, 9.56, z], [a, 9.56, b], p(j), p(i)], '#767778', metal);
  }
  const ridge = [5.53, 13.55, -8.16], tip = [25.81, 13.55, -7.92];
  const eaves = core.map(([x, z]) => [x, y, z]);
  for (let i = 0; i < core.length; i++) {
    const j = (i + 1) % core.length, edge = k => k < 2 || k > 6 ? ridge : tip;
    sheet(m, [eaves[i], eaves[j], edge(j), edge(i)], '#797c7d', metal);
    if (m.fine && (i === 1 || i === 6)) {
      const level = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t + (k === 1 ? .023 : 0));
      for (let k = 1; k < 13; k++) {
        const r = k / 13;
        sheet(m, [level(eaves[i], edge(i), r), level(eaves[j], edge(j), r),
          level(eaves[j], edge(j), r + .009), level(eaves[i], edge(i), r + .009)], '#45484b', metal);
      }
    }
    if (m.fine) m.parts.bar(m.place(eaves[i]), m.place(eaves[j]), .17, '#393937', { ...metal, sides: 4 });
  }
  for (const side of [-1, 1]) {
    const f = face(14, side < 0 ? -13.66 : -2.37, 0, side);
    for (const x of [-6.7, 0, 6.7]) attic(m, f, x, s);
    const edge = side < 0 ? -15.12 : -.96;
    for (const x of side < 0 ? [5.49, 13.3] : [12.19, 20.96]) {
      m.box(x - .31, x + .31, 10.38, 13.16, edge - .46, edge + .46, s.brick);
      m.box(x - .36, x + .36, 13.16, 13.55, edge - .52, edge + .52, s.cap);
      if (m.fine) m.box(x - .214, x + .214, 13.55, 13.57, edge - .32, edge + .32, s.dark, 't');
    }
  }
}

export function seodaemunCellBlocks(lib, place = {}) {
  const m = new Mason(lib, place), s = prisonMaterials(m);
  for (const [i, spec] of fan.entries()) {
    const [a, b, c, d] = spec.line, row = wingFrame(m, ...spec.line);
    // 격벽장 쪽 끝을 기준으로 삼아 언덕 속에 철문이 잠기지 않게 한다.
    row.at[1] += place.args?.levels?.[i] ?? 0;
    cellWing(row, { ...spec, length: Math.hypot(c - a, d - b) }, s);
    if (!spec.reverse) banner(row, front, 17.6, 3.59, 5.69);
  }
  const holes = ({ length }) => length < 6 ? [] : holesAt([length / 2], [{ w: 1.2, y0: 2.22, y1: 3.78, bars: [3, 2] }, { w: 1.2, y0: 5.83, y1: 7.39, bars: [3, 2] }]);
  for (const p of links) wing(m, p, -1.69, 8.97, s.brick, '#494949', { cap: s.dark, lip: .18, holes });
  centre(m, s);
  return m.build('Seodaemun central building and cell blocks');
}
