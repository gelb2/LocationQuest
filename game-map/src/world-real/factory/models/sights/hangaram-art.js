// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#예술의전당-한가람미술관)
// 북동쪽 모서리에서 직각으로 만난 전시실과 광장으로 내려오는 지붕들.
import { Mason, face } from '../mason.js';
import { crate, curtain, parapet, seams } from '../curtain.js';
import { displayFrame, gableWindow, glassDoors, panel, perimeter, ribbon, roofWell, storey } from './parts-large.js';

const outline = [
  [-38.25, -81.75], [34.8, -81.75], [34.8, -77.22], [39.27, -77.22], [39.27, -72.75], [43.83, -72.75],
  [43.83, 0], [24.91, 0], [24.91, -8.67], [15.86, -8.67], [15.86, -17.68], [6.78, -17.68],
  [6.78, -44.62], [-20.34, -44.62], [-20.34, -53.63], [-29.41, -53.63], [-29.41, -62.69],
  [-38.04, -62.69], [-38.04, -67.6], [-43.84, -67.6], [-43.84, -72.71], [-38.25, -72.71],
];
// 광장 왼쪽 돌 난간 한 칸은 낮은 층에서 끝난다.
const upper = [...outline.slice(0, 13), [-11.26, -44.62], [-11.26, -53.63], [-20.34, -53.63], [-20.34, -62.69], ...outline.slice(17)];
const setBack = [...outline.slice(0, 11), [15.86, -26.68], [6.78, -26.68],
  [6.78, -49.16], [-11.26, -49.16], [-11.26, -62.69], ...outline.slice(17)];
// 옥상에서는 긴 두 동이 하나로 이어진다. 가장 바깥 칸은 한 단씩 낮다.
const high = [
  [-20.34, -81.75], [34.8, -81.75], [34.8, -77.22], [39.27, -77.22], [39.27, -72.75], [43.83, -72.75],
  [43.83, -17.68], [24.91, -17.68], [24.91, -26.68], [22.17, -26.68], [22.17, -57.89],
  [6.78, -57.89], [6.78, -62.69], [-20.34, -62.69],
];
const trim = { rough: .43, metal: .48 };

function roof(m, stone, cover, curb) {
  storey(m, high, 16.54, 22.54, stone, cover);
  for (const p of [setBack, high]) {
    const y = p === high ? 22.54 : 16.54;
    perimeter(p, (f, width) => {
      if (!m.fine) return;
      // 높은 전시실 벽이 이어지는 곳에서는 그 벽 바깥의 턱만 남긴다.
      const rim = p === setBack ? .083 : 0;
      m.slab(f, 0, width, y, y + .73, -.31, rim, curb, 'ft');
      m.sheet(f, [[0, y, -.31], [width, y, -.31], [width, y + .73, -.31], [0, y + .73, -.31]], curb, [0, 0, -1]);
      panel(m, f, 0, width, y - .22, y + .06, rim + .04, '#848e88', trim);
    });
  }
  // 짧은 변의 개구부 두 쌍은 서로 직각으로 놓인다.
  for (const k of [0, 1]) {
    roofWell(m, 34.16, -5.42 - k * 9.04, 16.54, 5.55, 4.72, 2.84, curb);
    roofWell(m, -34.13 + k * 9.06, -72.42, 16.54, 4.44, 5.44, 2.88, curb);
    if (!m.fine) continue;
    m.box(31.47, 36.83, 17.63, 19.36, -5.58 - k * 9.04, -5.31 - k * 9.04, curb);
    m.box(-34.28 + k * 9.06, -33.98 + k * 9.06, 17.63, 19.36, -75.01, -69.86, curb);
  }
  if (!m.fine) return;
  // 광장 벽에서 물러난 외곽선과 뒤쪽 고리 모양 장치들.
  for (let k = 0; k < 16; k++) {
    const u = -15.94 + 3.71 * k;
    const [x, z] = k < 9 ? [u, -77.83] : [39.72, -60.41 + 3.64 * (k - 9)];
    roofWell(m, x, z, 22.54, 1.64, 1.72, .65, curb, '#6f7773');
  }
  for (const x of [7.43, 16.53, 34.52]) crate(m, x - .41, x + .41, 22.54, 23.16, -81.53, -71.1, '#74817b');
  for (const z of [-62.22, -44.4, -26.21]) crate(m, 38.1, 43.62, 22.54, 23.11, z - .48, z + .48, '#77837d');
  for (const [x0, x1, z0, z1] of [[6.99, 15.51, -35.28, -26.98], [7.02, 15.54, -26.39, -18.02], [16.27, 24.58, -17.51, -9.03], [6.94, 20.41, -53.44, -44.85]]) {
    m.box(x0, x1, 16.54, 16.91, z0, z1, cover);
    parapet(m, x0, x1, z0, z1, 16.91, 17.14, .2, '#9ca39e');
  }
}

const glass = ['#4d636f', '#627888', '#405561', '#5d6d6e'];
const frame = { metal: .42, rough: .33 };

// 도로 쪽과 주차장 쪽은 위쪽 창 아래로 돌벽이 이어진다. 기울어진 삼각 덮개 안에 창을 넣는다.
function street(m, stone, trim) {
  const north = face(0, -81.75, 0, -1), east = face(43.83, 0, 1, 0);
  for (let j = 0; j < 5; j++) {
    gableWindow(m, north, 15.84 - 9.02 * j, stone, trim, 16.67);
    gableWindow(m, east, 22.17 + 9.02 * j, stone, trim, 16.67);
  }
  // 전시 포스터가 바뀌어도 남아 있는 낮은 게시 벽과 출입구.
  m.slab(north, -30.14, 23.14, 1.34, 15.85, -.11, 3.54, stone, 'flrt');
  m.slab(north, -30.21, 23.23, 15.78, 16.17, .09, 3.62, trim, 'flrtu');
  glassDoors(m, east, 34.73, 44.37, -.17, 4.24, .17, 4, { tone: '#19242b', glow: -.09 });
  m.slab(east, 34.31, 44.76, 4.07, 4.55, .04, .72, trim, 'flrtu');
  if (!m.fine) return;
  for (const f of [north, east]) {
    const left = f === north ? -34.8 : 0, right = f === north ? 38.25 : 72.75;
    seams(m, f, left, right, .11, 16.44, .042, [], { bay: 2.26, row: 1.6, color: '#afa392', line: .047 });
    for (let j = left; j < right - 6; j += 9.02) m.slab(f, j + (j === left ? .061 : 0), j + .28, .07, 16.34, -.07, .08, trim, 'flr');
  }
  seams(m, north, -30.1, 23.1, 1.44, 15.77, 3.59, [], { bay: 2.24, row: 1.67, line: .029 });
  m.slab(north, -28.36, -21.23, 16.23, 17.14, .57, 2.86, trim);
  for (let u = -28; u <= -21.5; u += .39) panel(m, north, u, u + .21, 16.32, 17, 2.89, '#4f5654', frame);
}

function cases(m, stone, trim) {
  const clear = { rough: .22, metal: .19, glow: -.15 };
  const northWing = face(0, -44.62, 0, 1), eastWing = face(6.78, 0, -1, 0);
  const glassWall = (f, a, b, l, h, w, count, blue = glass) => {
    curtain(m, f, a, b, l, h, w, { tones: blue, bay: (b - a) / count, row: 2.39, line: .082, frame: '#313d41', rooms: 'window', seed: Math.abs(count * 19 + Math.floor(b)), finish: clear });
    for (let i = 1; i < 4; i++) {
      const y = l + i * (h - l) / 4;
      panel(m, f, a, b, y, y + .135, w + .14, '#3b4145', frame);
    }
    if (!m.fine) return;
    for (let j = 0; j <= count; j++) {
      const x = a + (b - a) * j / count;
      m.slab(f, x - .07, x + .07, l, h, w + .05, w + .221, trim, 'flr');
      panel(m, f, x - .079, x + .079, l, h, w + .25, '#374448', frame);
    }
  };
  glassWall(northWing, -11.26, 6.78, 1.56, 13.08, .16, 18);
  glassWall(eastWing, -44.62, -17.68, 1.19, 13.08, .18, 18);
  glassWall(face(0, -53.63, 0, 1), -20.34, -11.26, 7.53, 13.08, .16, 6);
  glassWall(face(-11.26, 0, -1, 0), -53.63, -49.15, 7.53, 13.08, .16, 3);
  glassWall(eastWing, -49.15, -26.68, 13.08, 16.61, .17, 15);
  glassWall(face(0, -26.68, 0, 1), 6.78, 15.86, 13.04, 16.57, .16, 6);
  // 높은 유리 모서리 앞에 한 층 낮고 반 칸 앞선 유리 모서리가 포개진다.
  m.box(-11.26, 6.78, 16.54, 18.19, -62.68, -49.15, stone, 'flt');
  m.box(-11.26, 6.78, 7.69, 13.27, -44.61, -35.65, stone, 'flt');
  glassWall(face(0, -49.15, 0, 1), -11.26, 6.78, 13.05, 18.21, .17, 12);
  glassWall(face(-11.26, 0, -1, 0), -62.69, -49.15, 13.06, 18.21, .15, 9);
  glassWall(face(0, -35.65, 0, 1), -11.26, 6.78, 8.05, 13.31, .19, 12);
  glassWall(face(-11.26, 0, -1, 0), -49.15, -35.65, 7.18, 13.31, .15, 9);
  glassWall(face(15.86, 0, -1, 0), -17.68, -8.67, 2.94, 16.32, .16, 6);
  // 로비 왼쪽에 나란히 선 돌 탑. 난간 위로 나온 길이가 서로 다르다.
  for (const [u, z, y] of [[-26.34, -57.84, 15.98], [-14.27, -62.74, 22.91]]) {
    m.box(u - 2.24, u + 2.24, 8.68, y, z - 2.24, z + 2.24, stone);
    m.box(u - 2.28, u + 2.28, y - .38, y + .08, z - 2.28, z + 2.28, trim, 'fblrt');
    if (m.fine) {
      displayFrame(m, face(u - 2.24, z, -1, 0), -1.94, 1.94, y - 5.23, y - .68, .05, trim);
      seams(m, face(u, z + 2.24, 0, 1), -2.24, 2.24, 8.85, y - .38, .04, [], { bay: 1.13, row: 1, line: .034 });
      seams(m, face(u - 2.24, z, -1, 0), -2.24, 2.24, 8.85, y - .38, .04, [], { bay: 1.13, row: 1, line: .034 });
    }
  }
  m.box(-28.91, -19.64, 8.72, 12.75, -62.71, -58.15, stone);
  if (!m.fine) return;
  for (const [f, a, b] of [[face(-29.41, 0, -1, 0), -62.69, -53.63], [face(0, -53.63, 0, 1), -29.41, -20.34]]) {
    seams(m, f, a, b, .1, 8.85, .06, [], { bay: 1.51, row: 1.34 });
    displayFrame(m, f, a + .37, b - .39, 2.15, 8.44, .11, trim);
    m.slab(f, a, b, 8.66, 8.97, -.33, .13, trim, 'flrtu');
  }
}

// 낮은 로비가 두 전시동의 안쪽 모서리를 감싼다. 천장 띠와 기둥은 불투명 유리로 마감했다.
function lobby(m, stone, roof) {
  const outline = [[-20.38, -53.62], [-11.26, -53.62], [-11.26, -44.66], [6.84, -44.66],
    [6.84, -35.64], [-11.3, -35.64], [-11.3, -44.5], [-20.38, -44.5]];
  const trim = { metal: .21, rough: .27, glow: .32 };
  const milk = '#ddf3f5';
  storey(m, outline, -1.35, 1.63, stone, roof);
  m.floor(outline, 7.72, roof);
  perimeter(outline, (f, width, i) => {
    if (i < 4) return;
    const main = i === 4 || i === 5;
    const n = Math.round(width / 1.52);
    panel(m, f, 0, width, 1.63, 7.72, .39, milk, trim);
    const inset = i === 7 ? width * .32 : .62, stop = i === 7 ? width * .53 : width - .61;
    panel(m, f, inset, stop, 1.78, 5.43, .45, '#344348', { ...trim, glow: -.21 });
    for (const x of [.52, width - .52]) m.slab(f, x - .43, x + .43, 1.57, 5.47, .407, .48, stone, 'flr');
    if (main) {
      const d = i === 5 ? width * .106 : width * .26;
      glassDoors(m, f, d, width - d, 1.69, 3.43, .54, i === 5 ? 4 : 2, { tone: '#28363c', steel: '#859599', glow: -.32 });
    }
    if (!m.fine) return;
    if (!main) {
      for (const y of [2.16, 2.49]) panel(m, f, .04, width - .04, y, y + .153, .58, '#edf4eb', { ...trim, glow: .19 });
      if (i === 6) panel(m, f, 1.18, width - 1.21, 1.79, 2.09, .578, '#ccdedb', trim);
    }
    for (let j = 0; j <= n; j++) {
      const x = j * width / n;
      panel(m, f, x - .04, x + .04, 1.69, 7.76, .546, '#859c9e', frame);
      for (const h of [5.15, 5.63, 7.31]) {
        panel(m, f, x - .092, x + .092, h, h + .093, .612, '#495652', frame);
        for (const v of [x - .124, x + .124]) panel(m, f, v - .041, v + .041, h - .051, h + .112, .618, '#808987', frame);
      }
      if (j < n && main) {
        const a = x + .14, b = x + width / n - .14;
        panel(m, f, a, b, 4.84, 4.93, .73, '#d7d9bc', { rough: .51, glow: 1.09 });
        panel(m, f, a, b, 2.81, 3.09, .57, '#5e6e70', { ...trim, glow: -.18 });
      }
    }
    if (i === 5) {
      panel(m, f, .85, width - .85, 2.32, 2.41, .772, '#d0ac45', frame);
    }
    for (const h of [1.98, 5.41, 7.72]) panel(m, f, 0, width, h, h + .12, .612, '#5d7476', frame);
  });
  // 도면에서 계단 모양 로비의 끝에 표시한 세 번째 문. 바깥 쇼윈도에는 문고리를 두지 않는다.
  const wing = face(6.78, 0, -1, 0);
  glassDoors(m, wing, -29.13, -24.29, 1.62, 3.41, .57, 2, { tone: '#2c4147', steel: '#88a1a5', glow: -.34 });
  panel(m, wing, -29.23, -24.19, 5.05, 5.47, .59, '#deeeeb', trim);
  const door = face(-11.3, -40.08, -1, 0);
  m.slab(door, -4.24, 4.24, 5.27, 5.66, .61, 3.8, roof, 'lrtu');
  panel(m, door, -4.24, 4.24, 5.27, 5.66, 3.8, '#586964', frame);
  for (const h of [5.25, 5.65]) panel(m, door, -4.26, 4.26, h, h + .081, 3.87, '#dce7e6', trim);
  for (const x of [-4.08, 4.08]) m.slab(door, x - .31, x + .31, 1.43, 5.28, .55, .98, stone, 'flr');
  // 차양 옆에 세운 안내대의 높이는 사진 속 사람과 비슷하다.
  if (m.fine) {
    m.slab(door, -3.91, -3.39, 1.55, 3.47, 3.96, 4.23, stone, 'flrt');
    panel(m, door, -3.94, -3.36, 1.59, 3.5, 4.25, '#ced4d9', trim);
    for (const y of [2.93, 3.06, 3.19, 3.32]) panel(m, door, -3.86, -3.53, y, y + .048, 4.28, '#536768', frame);
  }
  if (!m.fine) return;
  for (let i = 0; i <= 5; i++) {
    const u = (i - 2.5) * 1.67;
    const p = (x, y, w) => m.on(door, x, y, w);
    ribbon(m, p(u, 6.81, .56), p(u, 5.68, 3.8), .103, [-1, 1, 0], '#869697', frame);
    ribbon(m, p(u, 5.25, .49), p(u, 5.25, 3.83), .17, [0, -1, 0], '#738a8c', frame);
    if (i === 5) continue;
    for (let j = 0; j < 4; j++) {
      const a = u + j * .4175;
      ribbon(m, p(a, 5.25, 3.85), p(a + .20875, 5.66, 3.85), .075, [-1, 0, 0], '#d4dcdf', frame);
      ribbon(m, p(a + .20875, 5.66, 3.85), p(a + .4175, 5.25, 3.85), .075, [-1, 0, 0], '#bfc5cd', frame);
    }
  }
  // 차양 위쪽 테라스에는 어두운 금속 난간이 있다.
  for (const j of [4, 5, 6, 7]) {
    const [x, z] = outline[j], [a, b] = outline[(j + 1) % outline.length];
    const n = Math.ceil(Math.hypot(x - a, z - b) / .38);
    for (let i = 0; i < n; i++) {
      const v = t => [x + (a - x) * i / n, t, z + (b - z) * i / n];
      ribbon(m, v(7.72), v(8.68), .066, [z - b, 0, a - x], '#303b3a', frame);
    }
    for (const h of [7.91, 8.68]) ribbon(m, [x, h, z], [a, h, b], .073, [0, 1, 0], '#363838', frame);
  }
}

export function hangaramArt(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-large', '#dfd3bd', .14, .22), cover = m.finish('concrete', '#b3b8b5', .21, .27);
  const trim = m.finish('stone-large', '#c2b9aa', .15, .28);
  storey(m, outline, -3.63, 7.54, stone, cover);
  m.box(-29.41, -20.35, 7.54, 8.86, -62.69, -53.63, stone);
  storey(m, upper, 7.54, 13.04, stone, cover);
  storey(m, setBack, 13.04, 16.54, stone, cover);
  roof(m, stone, cover, trim);
  street(m, stone, trim);
  cases(m, stone, trim);
  lobby(m, stone, cover);
  return m.build('Hangaram Art Museum');
}
