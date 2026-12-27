// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 영중로 15 한 번호에 든 타임스퀘어. 서쪽 업무동 두 개와 영화관 사이에서 중앙 광장으로 이어진다.
// 아트리움은 호 위의 점을 방사형으로 잇고, 반대편 호텔은 거리를 따라 한 번 꺾인다.
import { Mason, front } from '../mason.js';
import { crate, deck } from '../curtain.js';
import { arc, plain, sides, steel } from './parts-hotel.js';
import { awning, coolers, pad, panels, plinth, rect, roof, soffit } from './parts-hotel4.js';

const mall = [
  [0, -55.55], [59.8, -23.2], [63.5, -29.6], [67.85, -27.3], [64.15, -20.35],
  [102.45, 0], [115.3, -24.3], [228.2, -24.3], [228.2, -25.65], [230, -25.95], [230.3, -37.55],
  [227.95, -37.6], [228.15, -43.75], [243.25, -43.5], [243.35, -45.3], [257.8, -45.4],
  [257.85, -41.4], [305.1, -41.7], [304.6, -87.6], [303.15, -91.5], [301.2, -93.9],
  [277.7, -106.35], [271.5, -108.1], [257.05, -107.85], [257.25, -101.95], [241.85, -102.25],
  [242.2, -97.4], [227.55, -97.3], [227.45, -106], [206.6, -106.05], [206.55, -107.25],
  [194.15, -107], [194.15, -106.25], [154, -106.1], [134.55, -102.8], [134.55, -107.4],
  [133.6, -110.7], [137.25, -112.25], [136.25, -114.85], [130.8, -120.1], [125.3, -122.9],
  [120.05, -123.8], [114.15, -123.15], [110.15, -121.65], [109.4, -122.1], [111.6, -126.1],
  [113.1, -140.15], [70.65, -169.2], [59.25, -146.55], [58.15, -147.1], [37.85, -106.95], [29.95, -111.2],
];
const west = [[52.2, -135.3], [44, -139.9], [37, -127.1], [45.6, -122.2]];
const door = [[206.6, -107.2], [206.8, -114.5], [193.6, -114.5], [193.3, -106.3], [194.1, -106.3], [194.1, -107]];
const south = [[86.2, -8.7], [80, -12], [71.3, 4.2], [77.6, 7.5]];
export const footprint = [mall, west, door, south];

const a = [[44.3, -120.4], [84.7, -99.8], [98.05, -126.6], [58.55, -148.4]];
const b = [[63.35, -19.75], [101.65, 0], [115.8, -29.65], [78.9, -48.45]];
const cinema = [[1.2, -55.65], [59.4, -24.65], [83.1, -78.85], [30, -110.05]];
const hotel = [[136.9, -79.65], [165.9, -86.25], [222.45, -86.25], [222.45, -105.78],
  [159.4, -105.78], [131.8, -100.2]];
const store = [[258.5, -42.15], [304.55, -42.15], [303.85, -87.4], [301.1, -93.1],
  [277.6, -105.6], [271.25, -107.25], [258.1, -107.25]];
const podium = 25.4;

// 반원 유리 지붕은 작은 원에서 시작해 바깥 테두리로 내려간다.
function atrium(m) {
  const n = m.fine ? 32 : 12, levels = m.fine ? 8 : 3;
  const point = (i, t, up = 0) => {
    const ang = (102 + 188 * i / n) * Math.PI / 180, r = 5.9 + 26.1 * t;
    return m.place([118 + Math.cos(ang) * r, podium + 2.1 + 9.5 * (1 - t * t) + up, -91.65 + Math.sin(ang) * r]);
  };
  const rings = Array.from({ length: levels + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => point(i, j / levels)));
  m.parts.skin(rings, '#546f75', { rough: .14, metal: .42 });
  m.parts.skin([rings[levels], rings[levels].map(p => [p[0], p[1] - 2.1, p[2]])], '#354952', steel);
  // 끝 두 보는 아래에서도 보인다. 유리 위에 붙은 가는 살은 윗면 두 개로 접어 올린다.
  const ribs = [];
  function pole(p, q, r) {
    if (r > .2) {
      m.parts.bar(p, q, r, '#c1bfb2', { sides: 5, ...steel });
      return;
    }
    const dx = q[0] - p[0], dz = q[2] - p[2], k = r / Math.hypot(dx, dz);
    const move = ([x, y, z], s) => [x + s * dz * k, s ? y : y + r * .68, z - s * dx * k];
    for (const i of [-1, 0]) {
      const a = move(p, i), b = move(q, i), c = move(q, i + 1), d = move(p, i + 1);
      ribs.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  for (const end of [0, n]) {
    if (m.fine) for (let j = 1; j <= levels; j++) pole(point(end, (j - 1) / levels, .09), point(end, j / levels, .09), .245);
    const path = rings.map(row => row[end]);
    const bottom = path.map(p => [p[0], m.at[1] + podium, p[2]]);
    m.parts.skin(end ? [path, bottom] : [bottom, path], '#475559', steel);
  }
  const cap = arc(118, -91.65, 6, 0, -360, m.fine ? 24 : 12).slice(0, -1);
  plinth(m, cap, podium, podium + 11.65, m.finish('metal-cassette', '#657677'));
  if (!m.fine) return;
  for (let j = 1; j <= levels; j++) {
    for (let i = 1; i < n; i++) pole(point(i, (j - 1) / levels, .06), point(i, j / levels, .06), i % 4 ? .065 : .125);
    if (!(j % 2)) for (let i = 0; i < n; i++) pole(point(i, j / levels, .08), point(i + 1, j / levels, .08), j === levels ? .195 : .08);
  }
  m.parts.flat(ribs, '#c1bfb2', steel);
}

function promenade(m, stone) {
  const y = podium + .07, lawn = m.finish('concrete', '#576847');
  const paths = [[123, -34], [131, -52], [140, -55], [215, -54], [215, -34]];
  m.floor(paths, y, lawn);
  const curve = [], path = [];
  for (let i = 0; i <= (m.fine ? 50 : 12); i++) {
    const t = i / (m.fine ? 50 : 12), x = 136 + 76 * t;
    const z = -44 + 3.7 * Math.sin(t * 17.6) - 1.3 * Math.cos(t * 26);
    curve.push(m.place([x, y + .08, z - 1.05]));
    path.push(m.place([x, y + .08, z + 1.05]));
  }
  m.parts.skin([path, curve], '#b0a284', { rough: .9 });
  plinth(m, rect(135.5, 208.5, -63.4, -58), podium, y + .06, m.finish('concrete', '#495b40'));
  const glass = m.finish('metal-cassette', '#4d6468');
  plinth(m, rect(139, 194, -76.3, -65.4), podium, y + 3.55, glass);
  panels(m, 139, 194, -76.3, -65.4, y + 3.61, 28, 4, '#3e555b', '#747c78', .12);
  plinth(m, rect(138, 224, -32.6, -25.1), podium, y + 3.15, stone);
  panels(m, 138, 224, -32.6, -25.1, y + 3.21, 32, 3, '#9ea49f', '#d1cdc2', .17);
  if (!m.fine) return;
  const shades = ['#405434', '#495941', '#68734c', '#767c50'];
  for (let i = 0; i < 16; i++) {
    const x = 139.15 + i * 4.08, z = -59.9 - .62 * Math.cos(i * 8), h = 2.2 + .77 * Math.sin(i);
    m.parts.bar(m.place([x, y, z]), m.place([x, y + h * .55, z]), .17, '#655744', { sides: 5 });
    m.parts.bar(m.place([x, y + h * .45, z]), m.place([x + .25, y + h, z]), 1.42, shades[i % 3], { sides: 7, end: 1.77 });
    m.parts.bar(m.place([x + .25, y + h, z]), m.place([x, y + h + 1.32, z]), 1.77, shades[i % 3 + 1], { sides: 7, end: .49 });
  }
}

function skyline(m, stone) {
  const roofStone = m.finish('concrete', '#a09c88');
  roof(m, a, 93.45, 94.75, stone, roofStone);
  roof(m, b, 76.8, 78.1, stone, roofStone);
  roof(m, cinema, 43.6, 44.95, stone, roofStone);
  roof(m, store, 49.25, 50.5, stone, roofStone);
  roof(m, hotel, 68.6, 69.95, stone, roofStone);
  pad(m, 63.5, -132, 93.45, 14, { base: '#7b9771', turn: .475 });
  const sage = m.finish('concrete', '#7a7858');
  plinth(m, [[48.7, -121.6], [81.3, -105.2], [83.7, -111], [51.5, -127.4]], 93.45, 94.9, sage);
  plinth(m, [[20.5, -77.5], [49.95, -61.5], [58, -77.2], [28.1, -93.1]], 43.6, 46.85, stone, sage);
  plinth(m, [[74, -25], [97.75, -12.6], [104.5, -24.9], [80.3, -36.7]], 76.8, 78.75, stone, sage);
  deck(m, front, 135.8, 157, 68.66, -99, -85.5, '#676953');
  plinth(m, rect(173.4, 190.25, -103.3, -87.4), 68.6, 71.35, stone);
  deck(m, front, 191.4, 220.8, 68.66, -103.3, -87.6, '#627056');
  plinth(m, rect(265.3, 298.8, -71.5, -47.2), 49.25, 51.8, stone, roofStone);
  deck(m, front, 268.1, 290, 49.31, -95.2, -76.7, '#59664b');
  if (!m.fine) return;
  coolers(m, 77.5, 84.7, -127, -114.35, 93.45, 1.85, 3);
  coolers(m, 16.9, 24.3, -80.9, -62.65, 43.6, 2.6, 4);
  for (const x of [274, 286.1]) coolers(m, x, x + 7.65, -69, -49.2, 51.8, 2.06, 4);
  coolers(m, 147.4, 163.5, -99.45, -93.65, 68.6, 2.46, 3);
  for (let i = 0; i < 6; i++) {
    const x = 28.1 + i * 5.65, z = -65.2 + i * 3;
    crate(m, x, x + 4.3, 43.6, 46.75, z, z + 4.4, '#b6b3a5');
  }
}

export function courtyardTimesSquare(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#b9aea0', .3, .37);
  plinth(m, mall, -.65, podium, stone, m.finish('concrete', '#999080'));
  for (const [plan, top] of [[a, 94.75], [b, 78.1], [cinema, 44.95], [hotel, 69.95], [store, 50.5]]) {
    soffit(m, plan, podium, stone);
    for (const f of sides(plan)) plain(m, f, 0, f.L, podium, top, stone);
  }
  awning(m, west, 4.1, 4.6, stone, [[44, -138.6], [38.35, -128.1]], .23);
  awning(m, south, 4.1, 4.6, stone, [[72.6, 3.8], [77, 6.3]], .23);
  awning(m, door, 4.1, 4.6, stone, [[194.5, -113.35], [205.7, -113.35]], .27);
  skyline(m, stone);
  atrium(m);
  promenade(m, stone);
  return m.build('타임스퀘어·코트야드 메리어트 서울·신세계백화점');
}
