// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#대법원청사)
// 중앙의 본관, 남북으로 뻗은 서관·동관과 북쪽 법정동의 옥상을 따로 잇는다.
import { Mason, face } from '../mason.js';
import { letters } from '../letters.js';
import { chillers, crate, curtain, parapet, seams } from '../curtain.js';
import { curvedRing, drum, glassDoors, panel, perimeter, recesses, ribbon, roofWell, solid, storey, windowBays } from './parts-large.js';

const west = [
  [-42.74, -48.17], [-42.74, -15.31], [-40.18, -13.9], [-41.77, -11.86], [-52.64, -11.86],
  [-65.08, 0], [-67.92, -3.13], [-67.92, -56.72], [-65.68, -56.72], [-65.68, -62.34],
  [-67.92, -62.34], [-67.92, -115.83], [-65.1, -118.96], [-52.7, -107.01], [-41.62, -107.01],
  [-40.14, -105.14], [-42.74, -103.58], [-42.74, -71.1],
];
const north = [
  [-22.3, -71.1], [-22.51, -123.02], [-20.76, -123.02], [-20.44, -121.17], [-12, -121.17],
  [-12, -133.14], [0, -131.89], [12, -133.14], [12, -121.17], [20.44, -121.17],
  [20.76, -123.02], [22.51, -123.02], [22.3, -71.1],
];
const lawnPath = [
  [[-58, -47], [-65, -43], [-66, -36], [-63, -32], [-54, -31], [-52, -35], [-52, -41]],
  [[-61, -31], [-48, -37], [-48, -20], [-51, -15], [-65, -21]],
  [[-58, -103], [-48, -96], [-53, -82], [-58, -77], [-66, -89], [-63, -99]],
];
const up = [0, 1, 0], gravel = { rough: .86 }, steel = { metal: .57, rough: .37 };
const sideTop = 19.37, top = 68.59;

function eastSkylight(m, stone) {
  const mid = [57.98, 24.54, -59.5];
  const corners = [[51.29, -53.68], [64.67, -53.68], [64.67, -65.32], [51.29, -65.32]];
  m.box(49.23, 65.61, sideTop, 22.86, -66.29, -52.71, stone);
  m.box(47.06, 50.33, sideTop, 22.03, -66.53, -52.47, stone);
  const frame = { metal: .48, rough: .41 };
  for (let i = 0; i < 4; i++) {
    const at = ([x, z]) => [x, 22.91, z];
    const a = at(corners[i]), b = at(corners[(i + 1) % 4]);
    solid(m, [a, b, mid], ['#41606a', '#425c64', '#334855', '#334d58'][i], { rough: .21, metal: .32 }, up);
    if (!m.fine) continue;
    const c = (p, t) => p.map((v, j) => mid[j] + (v - mid[j]) * t + (j === 1 ? .035 : 0));
    const seam = (p, q, w) => ribbon(m, p, q, w, up, '#748d90', frame);
    seam(c(a, 1), c(a, 0), .15);
    for (let k = 1; k <= 6; k++) seam(c(a, k / 6), c(b, k / 6), .082);
    for (let k = 1; k <= 5; k++) {
      const pos = a.map((v, j) => v + (b[j] - v) * k / 6);
      seam(c(pos, 1), c(pos, Math.abs(k - 3) / 6), .07);
    }
  }
}

function gardens(m, side, path, stone, moss) {
  storey(m, path, -1.49, sideTop, stone, moss);
  const border = m.finish('stone-large', '#b3af9b', .44, .52);
  const y = sideTop + .061;
  perimeter(path, (f, width, k) => {
    if (k === 17) return;
    const w = Math.min(width, .61);
    m.slab(f, 0, width, sideTop, y + .61, -w, 0, border, m.fine ? 'ft' : 'f');
    if (m.fine) m.sheet(f, [[0, y, -w], [width, y, -w], [width, y + .61, -w], [0, y + .61, -w]], border, [0, 0, -1]);
  });
  // 가운데 안마당과 유리 덮개. 동관은 앞뒤에 다른 안마당을 둔다.
  const x = side * 59.5, z = -59.72;
  if (side > 0) eastSkylight(m, stone);
  else roofWell(m, x, z, sideTop, 12, 12.6, 1.3, border, '#435e51');
  if (!m.fine) return;
  const center = (px, pz, h) => [x + px, y + h, z + pz];
  if (side < 0) for (let j = 0; j < 5; j++) {
    const h = -5.65 + j * 2.82;
    ribbon(m, center(h, -5.98, 1.04), center(h, 5.98, 1.04), .12, up, '#727d79', steel);
    ribbon(m, center(-5.65, h, 1.04), center(5.65, h, 1.04), .12, up, '#828988', steel);
  }
  for (const line of lawnPath) {
    const loop = curvedRing(line, 24);
    const point = ([u, v]) => [-u * side, y, v];
    for (let i = 0; i < loop.length; i++) {
      ribbon(m, point(loop[i]), point(loop[(i + 1) % loop.length]), side < 0 ? 1.19 : .88, up, side < 0 ? '#d9ceaf' : '#848c76', gravel);
    }
  }
  for (const z of [-72, -48]) {
    const a = side * 56;
    ribbon(m, [a, y, z], [a - side * 1.7, y, z + (z < -49 ? -7 : 3.4)], 1.28, up, '#c6b9a4', gravel);
  }
  for (const [a, b, d] of [[45.13, -17, -50], [45.13, -70, -103.77], [66.74, -2.96, -54.6], [66.74, -64.05, -115.27]]) {
    const x = side * a;
    const n = Math.floor((b - d) / 1.46);
    for (let i = 0; i < n; i++) {
      const z = b - (b - d) * (i + .5) / n, r = .61 + (i % 8) * .043;
      const point = (j, h) => [x + Math.sin(j * Math.PI / 2) * r, h, z + Math.cos(j * Math.PI / 2) * r];
      for (let k = 0; k < 4; k++) m.poly([point(k, y - .11), point(k + 1, y - .11), [x, y + r, z]], moss, up, { shade: .62 + .34 * (i % 3) / 2 });
    }
  }
}

function roofs(m, stone, cap) {
  const edge = m.finish('concrete', '#acae9d', .31, .22);
  const green = m.finish('metal-roof', '#92b799', .27, .26);
  storey(m, north, 0, 17.27, stone, green);
  m.box(-11.7, 11.7, 17.27, 21.08, -131.7, -104.8, stone, 'fblr');
  m.box(-11.82, 11.82, 21.08, 21.33, -131.9, -104.76, green);
  m.box(-9.62, 9.62, 17.27, 17.61, -105.05, -71.06, cap);
  for (const side of [-1, 1]) {
    const x = side * 15.68;
    roofWell(m, side * 21.36, -58.45, 81, 4.9, 7.76, .66, stone, '#293434');
    if (!m.fine) continue;
    parapet(m, x - 12.43, x + 12.43, -69.4, -54.12, 80.84, 81.43, .27, '#b0b9ac');
    chillers(m, x - 7.7, x + 5.86, -68.65, -65.47, 81, 1.26, 3.56);
    chillers(m, side * 6.81 - 3.26, side * 6.81 + 3.26, -64.67, -55.93, 81, 1.16, 3.6);
    for (let i = 0; i < 3; i++) crate(m, side * 25.42 - .47, side * 25.42 + .47, 81, 81.55, -65.3 + i * 3, -62.74 + i * 3, '#b2bbac');
  }
  if (!m.fine) return;
  for (let i = 0; i < 10; i++) {
    const z = -102.6 + 3.19 * i;
    m.box(-9.64, 9.64, 17.61, 17.96, z, z + .68, edge);
  }
  parapet(m, -32.83, 32.83, -70.89, -54.29, top, top + .88, .42, '#c6c8c2');
  parapet(m, -11.24, 11.24, -131.4, -105.27, 21.33, 21.98, .45, '#b6bcac');
  crate(m, -11.1, 9.5, 21.33, 22.62, -128.72, -125.58, '#67736d');
  for (let k = 0; k < 12; k++) crate(m, -10.72 + k * 1.62, -9.36 + k * 1.62, 22.62, 22.79, -128.41, -125.81, '#586861');
}

const row = (a, b, n, h) => Array.from({ length: n }, (_, i) => [a + b * i, a + b * i + h]);
const pane = ['#364652', '#4a5257', '#414f59', '#545c5d'];
const settings = { pier: 1.042, depth: .44, tones: pane, rail: .83, mullions: 0, frame: '#232e32', lit: .28 };
const levels = [[.68, 3.69], [5.09, 8.18], [9.26, 12.19], [13.89, 16.96]];
const lower = row(20.42, 4.27, 7, 2.89);
const higher = row(52.1, 4.23, 3, 2.89);

function centre(m, stone, cap) {
  // 넓은 연결동 위로 본관은 양쪽에서 10m씩 물러난다.
  m.box(-42.74, 42.74, -1.57, sideTop, -71.1, -48.17, stone, 'fbt');
  m.box(-32.83, 32.83, sideTop, top, -70.89, -54.29, stone, 'fblrt');
  m.box(-22.96, 22.96, sideTop, 50.6, -54.3, -49.51, stone, 'flrt');
  m.box(-22.99, 22.99, 50.45, 50.85, -54.3, -49.42, cap, 'flrt');
  const f = face(0, -49.51, 0, 1);
  const upper = face(0, -54.29, 0, 1);
  // 정면의 가운데 열여섯 칸과 두 칸씩 남는 양옆, 그 위로 스물두 칸이 세 층을 잇는다.
  windowBays(m, f, -20.96, 20.96, sideTop, 50.42, .54, stone, lower, 16, settings);
  windowBays(m, upper, -28.82, 28.82, 50.73, 65.32, .54, stone, higher, 22, { ...settings, seed: 302 });
  for (const side of [-1, 1]) {
    const x = side * 26.2;
    windowBays(m, upper, x - 2.62, x + 2.62, sideTop, 50.7, .54, stone, lower, 2, { ...settings, seed: 163 });
    const centre = side * 15.68, topWall = face(centre, -54.12, 0, 1);
    m.box(centre - 12.43, centre + 12.43, 65.17, 80.76, -69.4, -54.12, stone, 'fblr');
    m.box(centre - 12.54, centre + 12.54, 80.76, 81, -69.52, -54, cap);
    // 두 층 높이의 어두운 유리 앞에 여덟 칸씩 길게 선 돌살.
    windowBays(m, topWall, -10.52, 10.52, 65.38, 80.67, .71, stone, [[66.28, 74.75]], 8, {
      ...settings, rail: .49, seed: 824, pier: .93, depth: .61, frame: '#989c9a', line: .12,
    });
    for (let i = 0; i <= 8; i++) {
      const u = (i - 4) * 2.63;
      m.slab(topWall, u - .35, u + .35, 66.24, 76.67, .54, 1.43, stone, m.fine ? 'flrtu' : 'f');
      if (m.fine) m.slab(topWall, u - .23, u + .23, 76.19, 76.63, 1.41, 1.61, cap, 'flrtu');
    }
    if (!m.fine) continue;
    for (const [wall, width, a, b] of [[upper, 32.81, 19.47, top], [f, 22.97, 19.47, 50.4], [topWall, 12.43, 65.18, 80.64]]) {
      for (const z of [width - .47, width - 1.09]) panel(m, wall, z * side - .026, z * side + .026, a, b, .051, '#c0bbae', steel);
      for (let y = a + 1.35; y < b; y += 1.35) {
        const x = side * (width - .74);
        panel(m, wall, x - .733, x + .733, y, y + .029, .063, '#b2ab9a', steel);
      }
    }
  }
  curtain(m, upper, -3.3, 3.3, 65.68, 69.03, .23, { tones: pane, frame: '#2e3639', bay: 1.03, row: 1.73 });
  m.box(-3.39, 3.39, 68.94, 75.93, -66.98, -54.05, stone, 'fblrtu');
  m.box(-3.39, 3.39, 75.93, 76.16, -67.01, -53.98, cap);
  // 덮개 앞에서 끊기는 긴 층 띠와 새겨진 줄눈.
  if (m.fine) {
    for (const y of [19.88, 50.3, 64.99]) {
      const behind = y > 50.51, half = behind ? 29.3 : 22.04;
      m.slab(behind ? upper : f, -half, half, y, y + .23, .51, .82, cap, 'ftu');
    }
    seams(m, upper, -3.1, 3.1, 69.21, 75.86, .38, [], { bay: 1.51, row: 1.11, color: '#b8b3aa' });
  }
}

function wings(m, stone, cap) {
  const f = face(0, -48.17, 0, 1);
  windowBays(m, f, -39.36, 39.36, 8.69, 18.51, .6, stone, levels.slice(2), 32, { ...settings, seed: 274, depth: .48 });
  m.slab(f, -42.74, 42.74, 18.31, sideTop, .01, .68, stone, m.fine ? 'ftu' : 'f');
  for (const s of [-1, 1]) {
    const core = s * 34.03;
    const outside = face(s * 42.74, -31.74, -s, 0);
    windowBays(m, outside, -15.94, 15.94, 8.84, 18.43, .59, stone, levels.slice(2), 13, { ...settings, seed: 182, depth: .48 });
    windowBays(m, outside, -15.94, 15.94, -.12, 8.84, .57, stone, levels.slice(0, 2), 6, { ...settings, seed: 192, depth: .44, mullions: 2, pier: 1.11 });
    const screen = face(core, -48.17, 0, 1);
    curtain(m, screen, -4.83, 4.83, .28, 8.42, .17, { tones: ['#1c303d', '#233643', '#293b3d'], bay: 1.64, row: 2.11, frame: '#6e7879', line: .134, lit: .04 });
    for (const side of [-1, 1]) m.slab(screen, side * 4.86 - .38, side * 4.86 + .38, -.09, 8.71, .16, 1.86, stone, 'flr');
    m.slab(screen, -5.24, 5.24, 8.19, 8.73, .02, 1.86, stone, 'flrtu');
    const slit = (x, low, y) => {
      panel(m, f, x - .52, x + .52, low, y, .106, pane[0], { metal: .28, rough: .27, glow: -.22 });
      if (m.fine) {
        panel(m, f, x - .52, x + .52, y - .53, y - .46, .17, '#202b32', steel);
        m.slab(f, x - .61, x + .61, low - .18, low, 0, .21, cap, 'ftu');
      }
    };
    for (const [lo, hi] of levels) {
      slit(41.26 * s, lo, hi);
      if (lo < 9) for (const u of [23.51, 26.14]) slit(s * u, lo, hi);
    }
    // 동서관 양 끝의 직각 벽과 사선 벽은 돌을 엇갈려 쌓아 그늘을 만든다.
    const point = ([x, z]) => [-s * x, z];
    perimeter(west.map(point), (wall, width, k) => {
      if (![3, 4, 12, 13].includes(k)) return;
      for (let j = 0; j < 4; j++) {
        const [lo, hi] = levels[j];
        panel(m, wall, .01, width - .01, lo, hi, .081, '#b4aca0', gravel);
        if (m.fine) {
          for (let step = 0; step < 5; step++) {
            const y = lo + (hi - lo) * step / 5;
            const gap = step % 2 ? .21 : .06;
            for (let u = gap; u < width - .36; u += .749) {
              const w = .17 + .057 * Math.cos(5.17 * u + j);
              panel(m, wall, u, Math.min(width, u + .67), y + .06, y + .5, w, step % 2 ? '#d7d2c6' : '#cac7be', gravel);
            }
          }
        }
        if (k === 3 || k === 13) {
          const u = (s < 0) === (k === 3) ? width * .31 : width * .69;
          panel(m, wall, u - .34, u + .35, lo, hi, .33, '#323940', steel);
        }
      }
    });
  }
}

// 서울연구원의 동쪽 상공 사진에서 동관 바깥 벽은 아래층이 한 줄 더 보인다.
function outer(m, stone, cap) {
  const rows = [...lower, ...higher];
  const side = face(32.83, -62.54, 1, 0);
  recesses(m, side, -6.44, 6.44, rows, 5, .63, stone, { clear: 1.59, tones: pane });
  recesses(m, face(28.11, -62.51, 1, 0), -3.73, 3.73, [[68.74, 75.14]], 3, .53, stone, { clear: 1.49, tones: pane, rail: .68 });
  const edge = face(67.92, 0, 1, 0);
  m.slab(edge, 3.13, 115.83, -5.29, 1.16, -.66, 0, stone, 'flr');
  for (const [a, b] of [[6.61, 55.36], [63.54, 112.28]]) {
    recesses(m, edge, a, b, [[4.57, 7.46], [9.29, 12.17], [13.95, 16.92]], 20, .62, stone, { clear: 1.54, seed: 375, tones: pane });
    recesses(m, edge, a, b, [[-4.71, -1.52], [-.14, 2.95]], 7, .61, stone, { clear: 5.62, seed: 237, panes: 3, tones: pane, rail: 0 });
    if (m.fine) {
      for (const y of [3.55, 8.04, 12.8, 17.62]) m.slab(edge, a, b, y, y + .24, .03, .32, cap, 'ftu');
    }
  }
  const door = face(65.68, -59.53, 1, 0);
  curtain(m, door, -2.76, 2.76, -4.71, 8.26, .19, {
    bay: 1.38, row: 2.16, tones: ['#24363e', '#454d50', '#29363a'], frame: '#667470', line: .127, lit: .18,
  });
  glassDoors(m, door, -2.52, 2.52, -4.61, 3.62, .54, 2);
  m.slab(door, -3.96, 3.96, -.34, .51, .03, 9.31, stone, 'flrtu');
  solid(m, [[65.99, .55, -56.04], [65.99, .55, -63.02], [74.54, .55, -63.02], [74.54, .55, -56.04]], '#456d61', gravel, up);
  for (const u of [-3.25, 3.25]) m.slab(door, u - .33, u + .33, -4.78, -.22, 8.24, 8.92, stone, 'flr');
  if (!m.fine) return;
  parapet(m, 65.92, 74.99, -63.48, -55.57, .51, .84, .37, '#d2cbbd');
  for (const [a, b] of [[6.61, 55.36], [63.54, 112.28]]) {
    for (let i = 0; i <= 7; i++) {
      const u = a + (b - a) * i / 7;
      m.slab(edge, u - .53, u + .53, -5.08, 3.64, .54, .96, stone, 'flrt');
    }
    for (const y of [-1.24, 3.25, 8.11, 12.78, 17.58]) m.slab(edge, a, b, y, y + .28, .25, .82, cap, 'ftu');
    for (const y of [5.43, 10.12, 14.74]) panel(m, edge, a, b, y, y + .126, .34, '#627175', steel);
  }
}

// 별도 윤곽 4042541. 정면은 가운데로 물러나고 유리 차양만 길 쪽으로 나온다.
function portal(m, stone, cap) {
  const f = face(0, -48.17, 0, 1), glass = { rough: .24, metal: .34, glow: -.27 };
  curtain(m, f, -11.83, 11.83, .15, 8.86, .2, { tones: pane, frame: '#a5ab9f', bay: 1.64, row: 2.07, finish: glass });
  glassDoors(m, f, -4.14, 4.14, .07, 3.17, .42, 4, { steel: '#899898', tone: '#25383e' });
  for (const side of [-1, 1]) {
    const cx = side * 7.48;
    for (const y of [1.19, 4.35]) panel(m, f, cx - .98, cx + .98, y, y + 1.73, .58, '#192830', glass);
    const angle = .306 * side;
    const arch = face(0, -40.87, -Math.sin(angle), Math.cos(angle)), a = side < 0;
    const step = (x, w, y0, y1) => {
      m.slab(arch, a ? -w : x, a ? -x : w, y0, y1, -1.34, 0, stone, 'flrtu');
      m.sheet(arch, [[x * side, y0, -1.34], [w * side, y0, -1.34], [w * side, y1, -1.34], [x * side, y1, -1.34]], stone, [0, 0, -1]);
    };
    for (const [x, w] of [[4.16, 6.17], [8.97, 15.64]]) step(x, w, -.11, 6.71);
    step(0, 15.64, 6.71, 10.81);
    m.slab(arch, a ? -15.69 : 0, a ? 0 : 15.69, 10.78, 10.95, -1.51, .07, cap, 'flrt');
    if (m.fine) {
      seams(m, arch, a ? -15.57 : .06, a ? -.06 : 15.57, 6.75, 10.71, .038, [], { row: 1.05, bay: 1.12, color: '#b4afa3', line: .024 });
      seams(m, arch, a ? -15.57 : 9.03, a ? -9.03 : 15.57, .12, 6.72, .041, [], { row: 1.06, bay: 1.12, color: '#b4afa3', line: .024 });
      for (const [text, x] of [[a ? '자  유' : '정  의', a ? -9.53 : 6.33], [a ? '평' : '등', a ? -1.79 : .66]]) {
        letters(m, arch, text, x, 8.26, .175, 1.08, '#8a8174', { thick: .107, gap: .077, finish: { metal: .3, rough: .46 } });
      }
    }
  }
  m.box(-3.37, 3.37, 4.25, 4.56, -47.86, -30.81, cap, 'flru');
  const shade = (x, z) => [x, 4.6, z];
  solid(m, [shade(-3.37, -47.86), shade(3.37, -47.86), shade(3.37, -30.81), shade(-3.37, -30.81)], '#59868a', glass, up);
  panel(m, face(0, -30.81, 0, 1), -3.37, 3.37, 4.27, 4.64, .07, '#c6cdbe', steel);
  if (!m.fine) return;
  for (let i = 0; i <= 4; i++) {
    const x = -3.33 + i * 1.665;
    ribbon(m, [x, 4.66, -47.88], [x, 4.66, -30.81], .13, up, '#daded4', steel);
    m.box(x - .085, x + .085, 4.08, 4.29, -47.74, -30.87, cap, 'ulr');
  }
  for (let j = 0; j <= 11; j++) {
    const z = -47.8 + j * 1.54;
    ribbon(m, [-3.37, 4.7, z], [3.37, 4.7, z], .09, up, '#c2cbc5', steel);
  }
}

// 중앙 정원의 청동 조형물. 세로 잎과 안 반원을 서로 직각이 되도록 놓는다.
function sculpture(m, stone, hedge) {
  const z = -.93, bronze = { rough: .44, metal: .62 };
  const at = (a, r, h) => [Math.sin(a) * r, h, z + Math.cos(a) * r];
  const n = m.fine ? 40 : 12;
  const disc = (r, y) => Array.from({ length: n }, (_, i) => at(i * Math.PI * 2 / n, r, y)).map(([x, , a]) => [x, a]);
  drum(m, 0, z, 4.78, 4.78, -1.11, .15, hedge, n);
  m.floor(disc(4.78, .15), .15, hedge);
  m.floor(disc(3.66, .17), .17, stone);
  const sides = m.fine ? 18 : 7;
  for (const [s, h, w, y0] of [[1, 3.32, 3, .78], [-1, 6.94, 2.91, .19]]) {
    const u = (a, d, t) => {
      const x = Math.sin(a) * w * d, y = y0 + h * (1 - Math.cos(a) * d);
      return s > 0 ? [x, y, z + t] : [t, y, z + x];
    };
    for (let i = 0; i < sides; i++) {
      const a = Math.PI * (i / sides - .5), b = a + Math.PI / sides;
      for (const sign of [-1, 1]) {
        const normal = s > 0 ? [0, 0, sign] : [sign, 0, 0];
        const t = sign * .25;
        solid(m, [u(a, 1, t), u(b, 1, t), u(b, .67, t), u(a, .67, t)], '#393338', bronze, normal);
        const out = [Math.sin(a) * (s > 0 ? 1 : 0), -Math.cos(a), Math.sin(a) * (s > 0 ? 0 : 1)];
        const d = sign > 0 ? 1 : .67;
        solid(m, [u(a, d, -.25), u(b, d, -.25), u(b, d, .25), u(a, d, .25)], sign > 0 ? '#2c282b' : '#5b4e4c', bronze, out.map(v => v * sign));
      }
    }
  }
  solid(m, [[-3, 4.1, z], [0, 4.35, z - .4], [3, 4.1, z], [0, 4.35, z + .4]], '#675852', bronze, up);
}

export function supremeCourt(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-large', '#d9d2c3', .36, .29), cap = m.finish('concrete', '#a3aba3', .17, .43);
  const moss = m.finish('stone-rough', '#5e724e', .62, .58);
  for (const side of [-1, 1]) gardens(m, side, west.map(([x, z]) => [-side * x, z]), stone, moss);
  centre(m, stone, cap);
  wings(m, stone, cap);
  roofs(m, stone, cap);
  outer(m, stone, cap);
  portal(m, stone, cap);
  sculpture(m, stone, moss);
  return m.build('Supreme Court of Korea');
}
