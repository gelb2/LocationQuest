// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#건국대학교병원)
// 능동로 쪽에서 병동을 바라본 좌표. 오른쪽 차량 통로를 따라 낮은 유리 현관이 있다.
import { Mason, face } from '../mason.js';
import { letters } from '../letters.js';
import { chillers, curtain, parapet } from '../curtain.js';
import { glassDoors, panel, roofWell, solid, strut } from './parts-large.js';

const front = face(0, -53.7, 0, 1), back = face(0, -81.4, 0, -1);
const east = face(0, 0, 1, 0), south = face(0, 0, 0, 1), north = face(0, 0, 0, -1);
const white = '#dadbd7', frame = '#213a44', dark = '#626770';
const metal = { rough: .45, metal: .37 }, stone = { rough: .72, metal: .14 };
const sign = { rough: .41, metal: .46, glow: .46 }, navy = '#17467b';
const tones = ['#81b6ca', '#75aab9', '#79adc2', '#74a9c4'];
const blue = ['#5d92a2', '#5b8fa1', '#6a9aae', '#78aabe'];
const stair = ['#7eabbd', '#8ab1c2', '#739fb8', '#82acbf'];
const rows = [[1.22, 4.02], [6.64, 9.48], [12.06, 14.72], [17.53, 19.97], [21.98, 24.1],
  ...Array.from({ length: 7 }, (_, i) => [25.92 + i * 3.582, 27.74 + i * 3.582]), [51.12, 53.18]];

// 가운데의 세로 유리와 13층 위쪽 어두운 창 띠는 병동 양쪽에서 보인다.
function glazing(m, f, a, b, y, h, w, palette, bay = 1.39, row = 1.54, seed = 1) {
  curtain(m, f, a, b, y, h, w, {
    bay, row, tones: palette, line: .065, frame: palette === tones ? '#658999' : palette === blue || palette === stair ? '#578ba1' : '#356979', seed, rooms: 'glass', backed: true,
  });
}

function mark(m, f, x, y, w, r) {
  const n = m.fine ? 24 : 9;
  for (const s of [-1, 1]) {
    const at = (i, d) => {
      const t = i * 2 * Math.PI / n, a = Math.cos(t) * d, b = Math.sin(t) * d * .47;
      return [x + (a - s * b) * .89, y + (s * a + b) * .89, w + s * .037];
    };
    for (let i = 0; i < n; i++) m.leaf(f, [at(i, r), at(i, r * .76), at(i + 1, r * .76), at(i + 1, r)], s > 0 ? '#168989' : navy, sign);
  }
}

function wards(m, f, start, end, y, h, w, index) {
  const n = Math.round((end - start) / 1.29), step = (end - start) / n;
  const top = index === 12;
  panel(m, f, start, end, y, h, w, top ? '#474c51' : '#56869a', metal);
  if (m.fine) {
    for (let i = 0; i < n; i++) {
      const u = start + step * i, seed = (index * 71 + i * 1231 + n * 313) % 101;
      const finish = { rough: .23, metal: .28, glow: top ? -.084 : seed < 7 ? -.88 : seed < 21 ? -.32 : -.07 };
      const tint = top ? ['#727576', '#32393d', '#717b83', '#434b54'] : tones;
      panel(m, f, u + .043, u + step - .041, y + .026, h - .026, w + .037, tint[seed % 4], finish);
      if (!top && i % 2 === 0) {
        panel(m, f, u + .042, u + step - .04, y, y + .46, w + .071, seed % 17 < 3 ? '#253a3c' : '#5a8094', metal);
        panel(m, f, u + .036, u + step - .04, y + .46, y + .506, w + .089, frame, metal);
      }
    }
    panel(m, f, start, end, y - .12, y - .024, w + .07, '#b5c2c2', metal);
  }
}

function longFace(m, f, side, whiteTile) {
  const a = side > 0 ? -38.3 : -36.84, b = side > 0 ? 36.84 : 38.3;
  m.slab(f, -14, 14, 15.43, 56.71, .03, .63, whiteTile);
  glazing(m, f, -7.34, 7.34, 15.46, 50.13, .68, blue, 1.21, 1.79, 13);
  for (const [i, [y, h]] of rows.entries()) {
    if (i < 3) {
      if (side > 0) {
        wards(m, f, 30.77, b, y, h, .08, i);
        wards(m, f, -38.21, -26.12, y, h, .08, i);
      } else {
        wards(m, f, a, -30.77, y, h, .08, i);
        wards(m, f, 25.51, 38.21, y, h, .08, i);
      }
      continue;
    }
    for (const [l, u] of [[a, -14], [14, b]]) wards(m, f, l, u, y, h, .08, i);
    if (i === 12) wards(m, f, -14, 14, y, h, .68, i);
    else {
      for (const [l, u] of [[-14, -7.34], [7.34, 14]]) wards(m, f, l, u, y, h, .68, i);
      for (const [l, u] of [[-14.12, -7.15], [7.15, 14.12]]) {
        m.slab(f, l, u, y - .36, y - .09, .59, 1.04, whiteTile, m.fine ? 'frltu' : 'f');
      }
      panel(m, f, -7.34, 7.34, y - .27, y - .02, .79, '#417387', metal);
    }
  }
  if (m.fine) {
    for (const u of [-14.12, 14.12]) panel(m, f, u - .12, u + .12, 15.53, 56.69, .157, dark, metal);
    for (let x = -36.52; x < 38; x += 2.42) panel(m, f, x, x + .022, 16, 56.7, Math.abs(x) < 14 ? .66 : .038, '#b1b4b2', stone);
    m.slab(f, -18.28, 14.97, 49.77, 50.17, .06, 1.24, whiteTile);
  }
  mark(m, f, -15.44, 54.12, 1.29, 2.25);
  if (m.fine) letters(m, f, '건국대학교병원', -12.64, 52.87, 1.19, 2.95, navy, { thick: .178, gap: .226, finish: sign });
}

function tower(m, tile, cap) {
  m.box(-38.3, 38.3, 15.43, 56.7, -81.4, -53.7, tile, 'fblru');
  m.box(-38.3, 14.93, -1.4, 15.43, -81.4, -53.7, tile, 'fblr');
  m.box(30.71, 38.3, -1.4, 15.43, -81.4, -53.7, tile, 'fblr');
  for (const f of [front, back]) longFace(m, f, f === front ? 1 : -1, tile);
  for (const [y, h] of rows) {
    for (const f of [front, back]) {
      const u = f === front ? 36.84 : -38.3;
      panel(m, f, u, u + 1.46, y, h, .077, dark, stone);
    }
    for (const [a, b] of [[53.7, 60.03], [74.27, 81.4]]) panel(m, east, a, b, y, h, 38.36, dark, stone);
  }
  glazing(m, east, 60.09, 74.19, .16, 49.17, 38.51, stair, 1.27, 1.72);
  wards(m, east, 53.7, 81.4, 51.12, 53.18, 38.47, 12);
  mark(m, east, 67.14, 54.12, 38.92, 2.52);
  for (const u of [60.05, 74.27]) m.slab(east, u - .48, u + .48, .12, 50.01, 38.29, 38.95, tile);
  for (const [i, [y]] of rows.entries()) {
    if (i !== 12) panel(m, east, 60.17, 74.1, y - .35, y + .11, 38.67, '#243944', metal);
    if (!m.fine || i === 12) continue;
    for (const d of [-.43, -.27]) panel(m, east, 60.62, 73.81, y + d, y + d + .069, 38.87, '#93aeb0', metal);
    for (let j = 0; j < 19; j++) {
      const u = 60.71 + .717 * j;
      panel(m, east, u, u + .091, y - .46, y + 1.06, 38.79, '#53686e', metal);
    }
  }
  for (const u of [57.71, 68.11, 77.53]) {
    m.box(18.81, 20.28, -.46, 15.45, -u - .78, -u + .78, tile, 'fblr');
    if (m.fine) {
      panel(m, east, u - 1.23, u + 1.23, .21, 11.61, 14.99, '#345563', metal);
      solid(m, [[22.03, 15.37, -u], [27.34, 15.37, -u], [27.34, 15.37, -u - .25], [22.03, 15.37, -u - .25]], '#fff4d1', { ...sign, glow: .86 }, [0, -1, 0]);
    }
  }
  m.box(-38.3, 38.3, 56.14, 56.68, -81.4, -53.7, cap, 't');
  m.box(-29.1, 23.78, 56.66, 59.27, -64.28, -55.41, tile);
  m.box(-11.86, 4.25, 56.64, 59.86, -66.45, -63.87, tile);
  if (m.fine) {
    parapet(m, -38.2, 38.2, -81.31, -53.8, 56.68, 57, .21, white);
    for (const x of [-30, 15]) chillers(m, x, x + 13.44, -70.89, -67.65, 56.68, 1.71, 2.76);
    roofWell(m, -33.16, -60.81, 56.68, 4.51, 6.17, 1.67, tile);
    for (let d = 56.1; d < 63; d += 1.64) panel(m, east, d, d + 1.37, 57.02, 58.89, 23.86, '#909b9d', metal);
  }
}

function lobby(m, tile, cap) {
  const u0 = 5.33, u1 = 22.04;
  // 옛 차양 아래 핀과 비스듬한 버팀대. 유리 제일 안쪽 면과 문을 다른 깊이에 놓는다.
  m.box(-38.3, 14.77, -1.43, 17.94, -53.71, -5.35, tile, 'fblr');
  m.box(-38.3, -24.47, -1.4, 21.68, -53.71, -1.26, tile, 'flrt');
  m.box(-24.58, 14.8, 17.93, 26.61, -45.73, -5.35, tile);
  m.box(-24.07, 14.78, 26.54, 29.72, -27.34, -5.36, cap);
  m.box(-24.47, 14.78, 17.72, 18, -53.7, -45.72, cap, 't');
  // 층 안쪽 유리를 층별로 나눈다. 낱창이 사라지는 거리에도 짙은 유리 띠가 남는다.
  const floorGlass = ['#538091', '#4b7886', '#467580', '#477184'];
  for (const [i, [lo, hi]] of [[.08, 5.09], [5.09, 8.41], [8.41, 12.03], [12.03, 17.97]].entries()) {
    const faceGlass = i % 2 ? floorGlass : blue;
    glazing(m, south, -24.45, 14.9, lo, hi, -5.22, faceGlass, 1.14, 1.3);
    glazing(m, east, u0, u1, lo, hi, 14.96, faceGlass, 1.17, 1.23);
  }
  glazing(m, south, -24.45, 14.92, 18, 26.65, -5.22, tones, 1.02, 1.41);
  glazing(m, east, u0, 45.75, 18, 26.65, 14.94, tones, 1.17, 1.43);
  glazing(m, south, -24.04, 14.87, 26.64, 29.72, -5.24, blue, 1.05, 3.25);
  glazing(m, east, u0, 27.32, 26.64, 29.72, 14.92, blue, 1.14, 3.2);
  glazing(m, north, -14.91, 24.44, 18.71, 26.59, 45.8, tones, 1.16, 1.74);
  glazing(m, east, 31.45, 53.68, .09, 15.43, 14.92, ['#63808b', '#69858e', '#557785'], 1.37, 2.49);
  glazing(m, east, 22.04, 31.44, .06, 5.14, 14.89, tones);
  m.slab(east, u1, 31.46, 5.14, 17.18, 14.64, 15.13, tile, 'flrtu');
  m.slab(east, 31.46, 53.67, 15.43, 17.18, 14.66, 15.12, tile);
  panel(m, east, u1, 37.55, 17.24, 18.38, 15.21, '#314044', metal);
  glassDoors(m, east, 39.15, 51.64, .04, 3.04, 15.04, 5, { glow: -.56 });
  m.slab(east, 36.82, 53.24, 4.16, 4.51, 14.82, 20.06, cap, 'flrtu');
  m.slab(east, 36.56, 53.45, 4.23, 4.56, 19.91, 20.33, tile, 'flrtu');
  mark(m, east, 23.39, 12.21, 15.42, 1.15);
  if (m.fine) {
    letters(m, east, '건국대학교병원', 24.67, 11.88, 15.45, .759, navy, { gap: .14, thick: .17, finish: sign });
    letters(m, east, 'KONKUK UNIVERSITY MEDICAL CENTER', 24.73, 11.48, 15.44, .237, navy, { gap: .09, finish: sign });
    for (const y of [5.09, 8.41, 8.89, 12.03, 12.94, 17.43]) {
      m.slab(east, 5.22, 22.03, y, y + .122, 14.94, 15.54, cap, 'frtu');
      m.slab(south, -24.47, 15.54, y, y + .122, -5.24, -4.74, cap, 'ftu');
    }
    for (let i = 0; i < 6; i++) {
      const y = 26.83 + i * .541;
      panel(m, east, u0, 21.78, y, y + .184, 15.06, frame, metal);
      panel(m, south, 10.18, 14.95, y, y + .18, -5.12, frame, metal);
    }
    for (let d = 31.65; d < 53.34; d += 2.153) {
      m.slab(east, d, d + .13, .12, 15.49, 14.93, 15.25, tile, 'flr');
    }
    for (let i = 0; i <= 4; i++) {
      const z = -37.29 - i * 3.82;
      strut(m, [15.11, 10.06, z], [20.02, 4.47, z], .23, '#d1d8ce', metal);
      strut(m, [15.11, 10.06, z], [15.11, 4.47, z + 1.78], .108, '#bccecf', metal);
      strut(m, [14.87, 4.6, z], [20.02, 4.6, z], .141, white, metal);
      if (i < 4) solid(m, [[15.08, 4.15, z], [19.94, 4.15, z], [19.94, 4.15, z - .12], [15.08, 4.15, z - .12]], '#ffebca', { ...sign, glow: 1.12 }, [0, -1, 0]);
    }
    for (let y = 17.42; y < 18.33; y += .21) panel(m, east, 22.29, 37.44, y, y + .065, 15.26, dark, metal);
    for (let i = 0; i < 6; i++) {
      const x = -36.47 + i * 1.97;
      panel(m, south, x, x + .72, 4.96, 15.39, -1.16, '#3c5d6c', metal);
      panel(m, south, x, x + .72, 17.93, 19.43, -1.16, '#5c7485', metal);
    }
    chillers(m, -35.82, -27.53, -23.43, -18.25, 21.68, 1.18, 2.37);
    parapet(m, -24.05, 14.72, -27.3, -5.38, 29.71, 30.06, .21, '#6f8086');
  }
}

// 북쪽 출입구 왼편 유리 상자는 사선 차양 밑에서 한 층 내려온다.
function rear(m, tile, cap) {
  m.box(-25.39, 14.57, -1.28, 17.16, -99.73, -81.36, tile);
  m.box(-38.27, -25.31, -.63, 6.28, -112.71, -81.39, cap);
  m.box(-38.29, -31.09, -.74, 4.93, -132.08, -112.68, cap);
  m.box(3.01, 14.75, 4.07, 16.74, -100.11, -91.48, tile);
  glazing(m, north, -14.82, -2.88, 4.09, 16.81, 100.19, blue, 1.06, 1.25);
  glazing(m, east, 91.45, 100.17, 4.09, 16.81, 14.87, blue, 1.1, 1.28);
  m.slab(north, -15.03, -2.79, 16.8, 17.24, 91.5, 101.11, tile, 'frltu');
  for (const y of [7.41, 12.03]) panel(m, north, -14.81, -2.89, y, y + .94, 100.34, '#2d4a54', metal);
  for (let i = 0; i < 11; i++) {
    const u = -2.11 + 2.29 * i;
    for (const [y, h] of [[.81, 8.42], [10.08, 12.51], [13.81, 16.17]]) {
      panel(m, north, u, u + 1.04, y, h, 99.82, '#4a6471', { ...metal, glow: -.27 });
      if (m.fine) {
        m.slab(north, u - .17, u + .09, y, h, 99.77, 100.06, tile, 'frl');
        panel(m, north, u + .46, u + .52, y, h, 99.97, '#25343c', metal);
      }
    }
  }
  glassDoors(m, north, -9.55, -1.28, .07, 3.12, 100.05, 4);
  m.slab(north, -10.1, -.54, 3.47, 3.81, 99.63, 101.87, cap, 'frltu');
  if (m.fine) {
    for (let d = 6.39; d < 14.37; d += 1.64) m.slab(north, -d - .13, -d, 0, 4.08, 99.7, 100.68, tile);
    for (const y of [4.16, 8.72, 12.03, 13.23]) {
      m.slab(north, -14.86, -2.75, y, y + .18, 100.18, 100.64, cap, 'ftu');
      m.slab(east, 91.51, 100.63, y, y + .18, 14.78, 15.16, cap, 'ftu');
    }
    for (let z = -108.1; z < -87; z += 4.17) roofWell(m, -31.71, z, 6.28, 6.16, 3.22, .81, cap);
    for (const x of [-24.02, -8.62]) chillers(m, x, x + 11.73, -98.87, -95.93, 17.14, 1.37, 2.76);
  }
}

export function konkukHospital(lib, place = {}) {
  const m = new Mason(lib, place);
  const tile = m.finish('stone-large', '#d8d9d7', .254, .315);
  const roof = m.finish('concrete', '#9aa9a7', .23, .25);
  tower(m, tile, roof);
  lobby(m, tile, roof);
  rear(m, tile, roof);
  return m.build('Konkuk University Medical Center');
}
