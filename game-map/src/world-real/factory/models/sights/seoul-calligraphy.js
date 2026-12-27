// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#예술의전당-서울서예박물관)
// 서예박물관. 북동쪽을 향한 광장과 박물관 사이의 단차는 약 3m다.
import { Mason, face } from '../mason.js';
import { letters } from '../letters.js';
import { crate, curtain, deck, parapet, seams } from '../curtain.js';
import { displayFrame, foldedRoof, glassDoors, panel, ribbon, solid, storey } from './parts-large.js';

const base = [
  [-43.2, -2.3], [-43.2, -24.8], [-47.9, -24.9], [-48.1, -29.3], [-56.5, -29.3], [-56.4, -39.1],
  [-6.5, -39.1], [-6.6, -34.6], [51.9, -34.9], [51.9, -11.2], [56.5, -11.2], [56.5, -2],
  [42.2, -1.9], [39.9, -5.3], [33.9, -5.3], [33.7, -1.9], [24.2, -2], [21.9, -5.3],
  [15.9, -5.5], [15.9, -2], [6.1, -2], [3.9, -5.5], [-2.1, -5.7], [-2.2, -2.2], [-18.8, 0],
];
const metal = { rough: .46, metal: .42 }, up = [0, 1, 0];

function vault(m, stone) {
  const n = m.fine ? 36 : 12, rows = [], x = -22.3, r = 8.28;
  const arc = (a, z, d = 0) => [x + (r + d) * Math.sin(a), 19.7 + (5.5 + d) * Math.cos(a), z];
  const inside = (a, z) => [x + 5.46 * Math.sin(a), 19.7 + 3.78 * Math.cos(a), z];
  const outer = [0, 0, 1], back = [0, 0, -1];
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * (i / n - .5), b = a + Math.PI / n;
    rows.push([arc(a, -7.2), arc(a, -33.72)]);
    if (i === n) break;
    const lo = arc(a, -33.72), hi = arc(b, -33.72);
    m.poly([[lo[0], 18.76, -33.72], [hi[0], 18.76, -33.72], hi, lo], stone, back);
    // 앞면 반원은 중앙이 뚫려 있다. 바닥과 아치 안쪽을 뒤쪽 벽까지 잇는다.
    m.poly([arc(a, -7.2), arc(b, -7.2), inside(b, -7.2), inside(a, -7.2)], stone, outer);
    const l = inside(a, -13.71), h = inside(b, -13.71);
    solid(m, [l, h, inside(b, -7.2), inside(a, -7.2)], '#746154', { rough: .64 }, [-Math.sin(a), -Math.cos(a), 0]);
    solid(m, [[x, 19.7, -13.71], l, h], '#312e29', { rough: .77 }, outer);
    if (m.fine) {
      ribbon(m, arc(a, -33.7, .04), arc(a, -7.23, .04), .064, [Math.sin(a), Math.cos(a), 0], '#639083', metal);
      if (i % 2 === 0) {
        ribbon(m, arc(a, -7.17), inside(a, -7.17), .035, outer, '#948571', metal);
        ribbon(m, l, inside(a, -7.22), .028, [-Math.sin(a), -Math.cos(a), 0], '#4d4944', metal);
      }
    }
  }
  foldedRoof(m, rows, '#78a293', metal);
  m.box(-30.58, -14.02, 18.75, 19.7, -33.72, -7.2, stone, 'flrt');
  if (!m.fine) return;
  for (const z of [-7.48, -13.51, -26.23, -33.36]) for (let i = 0; i < n; i++) {
    const a = Math.PI * (i / n - .5);
    ribbon(m, arc(a, z, .06), arc(a + Math.PI / n, z, .06), .13, [Math.sin(a), Math.cos(a), 0], '#76978c', metal);
  }
}

function wings(m, stone, roof) {
  const upper = [[-39.75, -33.47], [-3.65, -33.47], [-3.65, -5.63], [-13.56, -5.63], [-13.56, -7.3], [-31.02, -7.3], [-31.02, -5.63], [-39.75, -5.63]];
  storey(m, upper, 6.95, 18.78, stone, roof);
  for (const [x0, x1] of [[-39.75, -30.43], [-14.17, -3.65]]) {
    m.box(x0, x1, 18.78, 20.75, -33.45, -10.1, roof, 'blrt');
    if (m.fine) parapet(m, x0, x1, -33.45, -5.64, 20.75, 21.14, .34, '#9c9c90');
  }
  const east = [[.13, -33.86], [49.45, -33.86], [49.45, -10.47], [42.36, -10.47], [42.36, -12.34], [31.08, -12.34], [31.08, -10.47], [24.36, -10.47], [24.36, -12.34], [13.08, -12.34], [13.08, -10.47], [6.36, -10.47], [6.36, -12.34], [.13, -12.34]];
  storey(m, east, 6.95, 15.14, stone, roof);
  if (!m.fine) return;
  for (let x = 2.12; x < 49.4; x += 2.03) {
    ribbon(m, [x, 15.17, -33.8], [x, 15.17, -12.42], .04, up, '#8c8c82', metal);
  }
  crate(m, -32.65, -31.14, 20.76, 21.29, -32.35, -27.84, '#b5b4a6');
  crate(m, -12.94, -8.48, 20.76, 21.52, -32.92, -31.43, '#7b7b73');
  for (let i = 0; i < 3; i++) crate(m, .44, 4.76, 15.14, 16.48, -33.08 + i * 2.28, -31.51 + i * 2.28, '#aaa998');
}

const glass = { rough: .18, metal: .19, glow: -.23 };
const tint = ['#4f6e81', '#325971', '#647d94', '#445f7d'];

// 굽은 돌벽 위에 유리창 두 줄이 같은 곡률로 놓인다.
function gallery(m, stone) {
  const n = m.fine ? 42 : 14;
  const sky = ['#6391bd', '#648bb4', '#769cc1', '#597da2'];
  const at = (i, y, d = 0) => {
    const a = (i / n - .5) * 1.12;
    return [-22.3 + (16.19 + d) * Math.sin(a), y, -19.11 + (16.19 + d) * Math.cos(a) + 1.42 * (Math.cos(a * 2.805) - 1)];
  };
  const layers = [[6.91, 8.74, 1], [8.74, 11.46, 0], [11.46, 13.23, 1], [13.23, 15.47, 0], [15.47, 17.48, 1], [17.48, 19.83, 0]];
  for (let i = 0; i < n; i++) {
    const normal = [Math.sin((i / n - .5) * 1.12), 0, 1];
    const quad = (l, h, d) => [at(i, l, d), at(i + 1, l, d), at(i + 1, h, d), at(i, h, d)];
    for (const [low, high, window] of layers) {
      if (window) {
        solid(m, quad(low, high, -.21), (low < 7 ? tint : sky)[Math.floor(i * 14 / n) % 4], glass, normal);
        if (m.fine && (i === 20 || i === 21) && low > 7) {
          solid(m, quad(low, high, -.17), '#acc2c3', { ...glass, glow: -.51 }, normal);
        }
        if (m.fine && i % 3 === 0) {
          ribbon(m, at(i, low, -.14), at(i, high, -.14), .062, normal, '#202a34', metal);
          for (const y of [low + .19, high - .5]) {
            const p = at(i + .45, y, -.15), b = at(i + .58, y, -.15);
            ribbon(m, p, b, .082, normal, '#e6f1ff', { metal: .27, glow: -.72 });
          }
        }
      } else {
        m.poly(quad(low, high, 0), stone, normal);
        for (const y of [low, high]) {
          const d = y === 19.83 || y === 8.74 ? -4.6 : -.24;
          m.poly([at(i, y), at(i + 1, y), at(i + 1, y, d), at(i, y, d)], stone, [0, y === low ? -1 : 1, 0]);
        }
        if (m.fine) {
          ribbon(m, at(i, low, .026), at(i, high, .026), .028, normal, '#9f907a', metal);
          for (const y of [low + .03, (low + high) * .5, high - .04]) ribbon(m, at(i, y, .03), at(i + 1, y, .03), .028, normal, '#918475', metal);
        }
      }
    }
  }
}

function hall(m, stone, roof) {
  const front = face(0, 0, 0, 1);
  const seam = '#b2a48e', frame = '#29404a';
  for (const [x0, x1] of [[-39.75, -30.43], [-14.17, -3.65]]) {
    m.box(x0, x1, 6.7, 20.77, -10.1, -5.56, stone, 'flrt');
    if (m.fine) {
      seams(m, front, x0, x1, 6.96, 20.72, -5.51, [], { color: seam, bay: 1.26, row: .94 });
      m.box(x0, x1, 20.74, 21.15, -6.08, -5.52, stone, 'flrt');
    }
  }
  displayFrame(m, face(0, -5.56, 0, 1), -39.21, -30.93, 7.03, 20.74, .07, stone);
  displayFrame(m, face(0, -5.56, 0, 1), -13.78, -4.04, 7.03, 20.74, .07, stone);
  const tones = ['#69959b', '#597989', '#477180', '#648383'];
  curtain(m, front, -32.32, 52.31, .13, 7.02, .36, { tones, frame, bay: 1.76, row: 2.36, finish: glass, warped: .014 });
  for (const y of [.38, 5.06, 7]) panel(m, front, -32.42, 52.34, y, y + .13, .54, '#2e4044', metal);
  if (m.fine) {
    for (let i = 0; i < 48; i++) {
      const x = -32.32 + i * 1.763;
      const color = i % 7 < 3 ? '#437583' : i % 5 === 3 ? '#91b9bd' : '#4b7f8b';
      panel(m, front, x + .068, x + 1.69, 4.92, 6.98, .45, color, glass);
      panel(m, front, x + .068, x + 1.69, .68, 1.12, .45, '#385460', glass);
      panel(m, front, x - .033, x + .033, .11, 7.01, .57, '#2a4955', metal);
    }
  }
  // 트인 광장에 면한 낮은 유리 복도 오른쪽은 돌출한 세 칸과 검은 창 세 줄이 번갈아 놓인다.
  for (let k = 0; k < 3; k++) {
    const x = 6.1 + 18.03 * k, b = k === 2 ? 52.09 : x + 9.76;
    curtain(m, front, x - 11.69, x, 6.9, 15.19, -5.06, { tones: tint, frame, bay: 1.54, row: 2.07, finish: glass });
    m.box(x, b, 6.96, 15.24, -12.42, -1.96, stone, 'flrt');
    m.box(x, b, 15.22, 15.51, -10.43, -1.94, roof, 'flrt');
    const side = face(x, 0, -1, 0);
    curtain(m, side, -5.52, -1.97, 7.03, 15.21, .046, { tones: tint, frame, bay: 1.22, row: 2.07, finish: glass });
    if (!m.fine) continue;
    seams(m, front, x, b, 7.06, 15.14, -1.879, [], { color: seam, row: 1.21, bay: 1.19 });
    for (let j = 0; j <= 7; j++) {
      const u = x - j * 1.47;
      panel(m, front, u - .081, u + .081, 7.03, 15.21, -4.74, '#232f34', metal);
    }
  }
  // 유리벽부터 차양 끝까지 5.7m다. 정면의 두 출입문 사이에는 안내대를 둔다.
  const left = -26.49, right = -17.65, frontEdge = 3.34;
  m.box(left, right, -.09, 4.51, .29, frontEdge, roof, 't');
  panel(m, front, left, right, .02, 4.52, frontEdge, '#889d90', glass);
  for (const u of [-25.49, -21.02]) {
    glassDoors(m, front, u, u + 2.43, .03, 3.28, 3.4, 1, { tone: '#53645c', steel: '#c3b298', glow: -.37 });
    panel(m, front, u, u + 2.43, 3.34, 3.68, 3.47, '#9a9384', metal);
  }
  m.box(-22.49, -21.66, .04, 2.39, 3.53, 3.94, roof, 'flrt');
  panel(m, front, -22.49, -21.66, .04, 2.39, 3.98, '#dddcd6', metal);
  for (const x of [left, right]) {
    const s = x < -20 ? -1 : 1, side = face(x, 0, s, 0);
    const a = s < 0 ? .38 : -frontEdge, b = s < 0 ? frontEdge : -.38;
    panel(m, side, a, b, -.02, 4.52, .04, '#60919a', glass);
    if (!m.fine) continue;
    for (const z of [a, a + (b - a) * .48, b]) panel(m, side, z - .047, z + .047, 0, 4.51, .1, '#bfbaac', metal);
    for (const y of [.07, 3.27, 3.64]) panel(m, side, a, b, y, y + .081, .11, '#bcbdad', metal);
  }
  const a = -32.05, b = -12.26, edge = 6.08;
  m.box(a, b, 4.51, 5.52, .12, edge, roof, 'flrtu');
  const end = face(a, 0, -1, 0);
  panel(m, front, a, b, 5.26, 5.57, 6.11, '#353a43', metal);
  panel(m, end, .29, edge, 5.26, 5.57, .051, '#353a43', metal);
  if (!m.fine) return;
  const sign = { thick: .127, gap: .089, finish: { rough: .43, metal: .11, glow: .93 } };
  letters(m, front, 'Calligraphy Art Museum', -31.39, 5.42, 6.27, .625, '#fffaf0', sign);
  letters(m, front, '서예박물관', -16.12, 5.39, 6.27, .601, '#fffff7', sign);
  letters(m, end, '서예박물관', 1.62, 5.39, .143, .695, '#fffff7', sign);
  for (let i = 0; i <= 10; i++) panel(m, front, a + i * 1.974, a + .032 + i * 1.974, 4.51, 5.25, 6.16, '#797871', metal);
  // 차양 아래 흰 격자 안에는 매입등, 왼쪽 끝에는 검은 등 두 개가 달린다.
  for (let u = -31.74; u < -12.46; u += 1.12) {
    deck(m, front, u - .022, u + .022, 4.48, .53, 6.05, '#deddd8', metal, -1);
    for (const z of [1.11, 2.76, 4.35, 5.55]) {
      deck(m, front, u - .11, u + .11, 4.435, z - .128, z + .128, '#fff3d6', { glow: -.93 }, -1);
    }
  }
  for (let z = .79; z < 6; z += 1.12) deck(m, front, a, b, 4.465, z - .02, z + .02, '#e6e5d8', metal, -1);
  for (const u of [-30.98, -28.93]) {
    m.box(u - .038, u + .038, 4.21, 4.51, 4.8, 4.89, stone, 'fblr');
    crate(m, u - .246, u + .246, 4.04, 4.23, 4.58, 5.13, '#262731', metal);
    deck(m, front, u - .242, u + .242, 4.02, 4.61, 5.09, '#25262a', metal, -1);
  }
  for (const x of [left, -25.49, -23.06, -22.07, -21.02, -18.59, right]) {
    panel(m, front, x - .087, x + .087, 0, 4.51, 3.54, '#c4c3ab', metal);
  }
  for (const y of [3.21, 3.67]) panel(m, front, left, right, y, y + .118, 3.52, '#c6c6b2', metal);
  for (const y of [1.71, 1.86, 2.01, 2.18]) panel(m, front, -22.37, -21.89, y, y + .046, 4.02, '#616765', glass);
  seams(m, face(-39.75, 0, -1, 0), -33.36, -5.67, 6.97, 20.63, .04, [], { color: seam, bay: 1.65, row: 1.29 });
  seams(m, front, -43.2, -32.31, .04, 7.03, -1.01, [], { color: seam, bay: 1.45, row: .93 });
}

export function seoulCalligraphy(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-large', '#d4c2b4', .28, .22), roof = m.finish('concrete', '#b3b6ab', .49, .25);
  storey(m, base, -1.14, 6.98, stone, roof);
  wings(m, stone, roof);
  vault(m, stone);
  gallery(m, stone);
  hall(m, stone, roof);
  return m.build('Seoul Arts Center Calligraphy Art Museum');
}
