// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#예술의전당-한가람디자인미술관)
// 도로 쪽 긴 대각선과 반대쪽의 짧은 톱니. 광장 끝에서 보면 삼각형이다.
import { Mason, face } from '../mason.js';
import { curtain, deck, seams } from '../curtain.js';
import { displayFrame, gableWindow, glassDoors, panel, perimeter, ribbon, storey, strut } from './parts-large.js';

const outline = [
  [13.63, -65.39], [19.96, -58.93], [24.32, -62.61], [27.78, -59], [23.71, -55.02], [27.04, -51.65],
  [20.63, -45.21], [26.93, -39.13], [20.41, -32.71], [26.43, -26.32], [19.91, -20.03], [32.5, -7.14],
  [25.09, 0], [22.05, -3.02], [18.92, -.1], [15.63, -3.13], [12.62, -.19], [9.31, -3.21], [6.23, -.22],
  [2.91, -3.38], [-.31, -.33], [-3.49, -3.48], [-6.51, -.56], [-9.78, -3.64], [-12.87, -.63],
  [-16.23, -3.81], [-19.3, -.76], [-22.53, -4.09], [-25.53, -1.16], [-32.47, -8.33],
  [-29.31, -11.46], [-32.24, -14.76], [-29.08, -17.72], [-32.47, -21.24],
];
const finish = { rough: .4, metal: .46 }, light = '#d6d5c5';

function roof(m, stone, cover, trim) {
  // 큰 지붕 안에서 한 단 낮아지는 두 면. 뒤쪽 긴 벽과 직각인 돌출부가 둘 있다.
  const lower = [[4.29, -56.41], [13.63, -65.39], [19.96, -58.93], [24.32, -62.61], [27.78, -59], [23.71, -55.02], [27.04, -51.65], [20.63, -45.21], [26.93, -39.13], [20.41, -32.71]];
  const lowerB = [[20.41, -32.71], [26.43, -26.32], [19.91, -20.03], [13.84, -26.44]];
  const high = [[4.29, -56.41], [20.41, -32.71], [13.84, -26.44], ...outline.slice(10)];
  // 자료원 창 위까지 막힌 석벽을 두면 600m에서 유리 뒤의 돌이 보인다.
  // high의 네 번째 변은 아래층의 11번째 변과 같다.
  m.floor(high, 12.28, cover);
  perimeter(high, (f, width, i) => {
    if (i < 3 || i === high.length - 1) m.slab(f, 0, width, 5.64, 12.28, 0, 0, stone, 'f');
  });
  // 현관 옆 게시 벽은 앞쪽 4.5m만 낮다.
  const step = [...lower.slice(0, 7), [23.67, -42.07], [17.18, -35.74], lower[9]];
  storey(m, lower, 5.64, 5.83, stone, cover);
  storey(m, step, 5.83, 10.76, stone, cover);
  m.floor(lowerB, 11.14, cover);
  perimeter(lowerB, (f, width, i) => {
    if (i > 1) m.slab(f, 0, width, 5.64, 11.14, 0, 0, stone, 'f');
  });
  if (!m.fine) {
    perimeter(high, (f, width, i) => {
      if (i < 3 || i === high.length - 1) panel(m, f, 0, width, 10.98, 12.6, .041, light, finish);
    });
    return;
  }
  for (const [path, y] of [[high, 12.28], [step, 10.76], [lowerB, 11.14]]) {
    perimeter(path, (f, width) => {
      m.slab(f, 0, width, y, y + .56, -.24, 0, trim, 'ft');
      m.sheet(f, [[0, y, -.24], [width, y, -.24], [width, y + .56, -.24], [0, y + .56, -.24]], trim, [0, 0, -1]);
      panel(m, f, 0, width, y + .39, y + .56, .024, light, finish);
    });
  }
  // 옥상 장치는 지도의 북서쪽 긴 벽을 따라 한 줄로 선다.
  const d = Math.hypot(46.1, 44.15), f = face(-32.47, -21.24, 44.15 / d, 46.1 / d);
  for (let i = 0; i < 9; i++) {
    const u = 7.85 + i * 3.44;
    m.slab(f, u - .74, u + .74, 12.28, 12.98, 2.83, 4.21, trim, 'flrt');
    m.sheet(f, [[u - .74, 12.28, 2.83], [u + .74, 12.28, 2.83], [u + .74, 12.98, 2.83], [u - .74, 12.98, 2.83]], trim, [0, 0, -1]);
    deck(m, f, u - .59, u + .59, 13.02, 2.95, 4.1, '#6a7670');
  }
  for (const u of [46.91, 55.94]) {
    for (const w of [7.2, 10.08]) m.slab(f, u, u + 3.58, 10.76, 13.02, w - .15, w + .15, stone, 'flrt');
    for (const x of [u, u + 3.24]) m.slab(f, x, x + .34, 10.76, 13.02, 7.35, 9.93, stone, 'flrt');
    deck(m, f, u + .34, u + 3.24, 11.46, 7.35, 9.93, '#414e4b');
  }
}

const tint = ['#526e7d', '#678190', '#73909f', '#81979a', '#61747b'];
const joint = '#35474c';

function windows(m, f, width, top, id) {
  const glass = { rough: .24, metal: .12, glow: -.24 };
  const archive = id >= 11;
  const split = archive ? 4.12 : 4.92;
  const low = archive ? 3.08 : .37;
  const base = { bay: 1.14, row: 2.3, tones: tint, frame: joint, finish: glass, rooms: 'window', seed: 811 + id };
  panel(m, f, 0, width, low, top, 0, '#849ea2', glass);
  if (m.fine) {
    curtain(m, f, 0, width, low, split, .104, { ...base, tones: ['#496068', '#3f565e', '#475e5b'], bay: 1.49 });
    curtain(m, f, 0, width, split, top - 1.03, .092, { ...base, row: archive ? 3.17 : 2.61, warped: .024 });
    curtain(m, f, 0, width, top - 1.03, top, .092, { ...base, row: .94, seed: 279 + id });
    for (const x of [0, width]) panel(m, f, x - .073, x + .073, low, top, .16, '#444d4c', finish);
    for (const y of [split + .21, top - .78, top - 3.32]) panel(m, f, 0, width, y - .071, y + .061, .18, joint, finish);
  }
  for (const y of [split, top - 1.15, top - .17]) panel(m, f, 0, width, y - .087, y + .09, .221, joint, finish);
}

function entrance(m, stone, trim) {
  const r = Math.SQRT1_2, f = face(0, 0, r, -r);
  const point = (u, y, w) => [(w - u) * r, y, -(w + u) * r];
  // 광장에서 들어가는 두 겹 출입문, 유리 차양과 양쪽을 들어 올리는 봉.
  glassDoors(m, f, .36, 8.94, .37, 3.2, 37.98, 4, { tone: '#3a5151', steel: '#a8b5ae' });
  m.slab(f, .04, 9.06, .18, .37, 37.48, 41.12, trim, 'flrt');
  m.slab(f, -.27, 9.23, 3.62, 3.85, 37.51, 41.23, trim, 'lrtu');
  for (const u of [.13, 8.83]) {
    m.slab(f, u - .13, u + .13, .26, 3.64, 37.84, 38.46, trim, 'flr');
    panel(m, f, u - .12, u + .12, .31, 3.58, 38.48, '#c2d2cd', finish);
  }
  deck(m, f, -.28, 9.24, 3.88, 37.46, 41.27, '#8bb4b6', finish);
  panel(m, f, -.27, 9.23, 3.54, 3.98, 41.26, '#82969b', finish);
  glassDoors(m, f, -6.35, -.44, .37, 3.46, 28.64, 3, { tone: '#38515a', steel: '#96a29d' });
  panel(m, f, -8.88, -.2, 3.86, 4.83, 28.59, '#a3bdbf', { rough: .24, metal: .17, glow: .15 });
  // 위 유리창은 전시장 끝에서 뒤로 물린다.
  m.slab(f, -.22, 13.03, 10.76, 14.09, 24.14, 31.38, stone, 'flrt');
  curtain(m, f, -.23, 8.62, 11.16, 14.08, 31.52, { tones: tint, line: .104, frame: joint, bay: 1.06, row: 1.19 });
  const side = face(-.17, .17, r, r);
  curtain(m, side, 24.24, 31.38, 11.2, 14.09, .17, { tones: tint, line: .098, frame: joint, bay: 1.06, row: 1.19 });
  // 두 개의 돌 탑은 옥상 광고판 뒤와 현관 옆에 따로 선다.
  for (const [a, b, lo, hi, near, far] of [
    [11.32, 15.8, 5.42, 11.82, 41.28, 45.89],
    [11.77, 16.28, 8.84, 15.63, 32.24, 36.8],
    [8.54, 13.13, -.03, 5.89, 37.21, 46.95],
  ]) {
    m.slab(f, a, b, lo, hi, near, far, stone, 'flrt');
    m.sheet(f, [[a, lo, near], [b, lo, near], [b, hi, near], [a, hi, near]], stone, [0, 0, -1]);
    panel(m, f, a, b, hi - .3, hi - .18, far + .041, '#afa396', finish);
    if (m.fine) seams(m, f, a, b, lo, hi - .14, far + .023, [], { bay: 1.27, row: 1.1, color: '#b5ab9b', line: .033 });
  }
  // 세로로 긴 틀 둘과 현관 위의 젖빛 유리, 안쪽으로 난 낮은 안내 창.
  displayFrame(m, f, 11.87, 15.29, 6.11, 11.36, 45.97, trim);
  displayFrame(m, f, 12.07, 15.97, 10.36, 15.1, 36.88, trim);
  displayFrame(m, f, 9.01, 12.72, .87, 5.38, 47.02, trim);
  panel(m, f, -.12, 8.83, 3.57, 4.97, 37.94, '#b8d0ce', { ...finish, metal: .15, glow: .09 });
  panel(m, f, 8.01, 8.66, 1.19, 2.67, 38.19, '#c5d7d8', finish);
  if (!m.fine) return;
  // 두 겹 문 사이에서 보이는 낮은 안내 기둥과 차양에 비치는 빛.
  m.slab(f, .15, .76, .26, 2.19, 41.99, 42.33, trim, 'flrt');
  panel(m, f, .12, .79, .36, 2.19, 42.37, '#d3dddb', finish);
  for (const y of [1.77, 1.89, 2.01]) panel(m, f, .23, .65, y, y + .042, 42.41, '#6b7776', finish);
  for (const y of [3.54, 3.95]) panel(m, f, -.27, 9.23, y, y + .083, 41.4, '#d3d9d5', finish);
  for (let j = 0; j < 7; j++) {
    const x = .74 + j * 1.14;
    panel(m, f, x - .23, x + .23, 3.21, 3.31, 38.21, '#bac4aa', { rough: .41, glow: 1.33 });
    panel(m, f, x - .093, x + .093, 4.44, 4.58, 38.17, '#566260', finish);
  }
  for (let j = 0; j <= 8; j++) {
    const x = -.01 + 1.09 * j;
    panel(m, f, x - .038, x + .038, 3.54, 4.99, 38.01, '#647777', finish);
    panel(m, f, x - .121, x + .121, 4.43, 4.61, 38.05, '#47514e', finish);
  }
  for (const y of [1.16, 1.22]) panel(m, f, .37, 8.29, y, y + .041, 38.17, '#c2a94c', finish);
  for (let i = 0; i < 22; i++) {
    const a = -.23 + i * .427;
    ribbon(m, point(a, 3.57, 41.34), point(a + .211, 3.95, 41.34), .062, [r, 0, -r], '#dfddd2', finish);
    ribbon(m, point(a + .211, 3.95, 41.34), point(a + .421, 3.57, 41.34), .062, [r, 0, -r], '#dfddd2', finish);
  }
  for (const u of [2.09, 6.89]) {
    for (const s of [-1, 1]) strut(m, point(u, 4.91, 38.04), point(u + 1.28 * s, 4.09, 41.19), .072, '#acb5b3', finish);
  }
  for (const u of [.76, 3.12, 5.69, 8.08]) {
    strut(m, point(u, 4.71, 37.82), point(u, 3.94, 41.2), .044, '#c7cdc6', finish);
    deck(m, f, u - .062, u + .062, 3.91, 37.47, 41.27, light, finish);
  }
  for (const v of [.35, 9.03]) panel(m, f, v - .1, v + .1, .31, 3.68, 38.15, '#939994', finish);
}

function facades(m, stone, trim) {
  perimeter(outline, (f, width, i) => {
    if (i === 10 || i === 9 || i === 8 || (i >= 11 && i <= 32)) {
      windows(m, f, width, i >= 10 ? 12.78 : 11.66, i);
    } else if (i === 33) {
      // 바깥 도로에서는 창 아래를 한 단 낮은 석벽이 감싼다.
      m.slab(f, 3.14, 59.13, -2.2, 9.16, -.17, 2.75, stone, 'flrt');
      m.slab(f, 3.1, 59.18, 8.87, 9.41, .16, 2.81, trim, 'flrtu');
      for (let j = 0; j < 4; j++) gableWindow(m, f, 23.75 + 9.02 * j, stone, trim, 9.47);
      if (m.fine) seams(m, f, 3.14, 59.13, .02, 8.87, 2.78, [], { row: 1.23, bay: 1.7, color: '#aea598' });
    } else if (m.fine) seams(m, f, .02, width - .02, -.14, i === 6 || i === 7 ? 5.8 : 8.5, .043, [], { bay: 1.44, row: .98 });
  });
  entrance(m, stone, trim);
}

export function hangaramDesign(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-large', '#dfd3bd', .14, .22), cover = m.finish('concrete', '#b3b8b5', .21, .27);
  const trim = m.finish('stone-large', '#c2b9aa', .15, .28);
  m.floor(outline, 5.64, cover);
  perimeter(outline, (f, width, i) => {
    const sill = i < 8 || i === 33 ? 5.64 : i < 11 ? .37 : 3.08;
    m.slab(f, 0, width, -2.54, sill, 0, 0, stone, 'f');
  });
  roof(m, stone, cover, trim);
  facades(m, stone, trim);
  return m.build('Hangaram Design Museum');
}
