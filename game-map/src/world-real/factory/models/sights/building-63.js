// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#63빌딩)
// 긴 면은 한강 쪽의 좁은 면에서 보면 지면 가까이에서 바깥으로 휜다.
import { Mason, face } from '../mason.js';
import { chillers, crate, curtain, parapet, roomGlow } from '../curtain.js';
import { letters } from '../letters.js';
import { curvedRing, glassDoors, panel as pane, solid, tube } from './parts-large.js';

const axis = -13, left = -28.95, right = 26.1, crown = 249.6;
const halfDepth = y => 12.95 + 6.55 * Math.max(0, 1 - y / 173) ** 2.2;
const gold = { rough: .187, metal: .48 }, bronze = { rough: .32, metal: .57 };
const recessed = '#342f30', goldEdge = '#c09865';

// 앞뒤 두 면의 경사 유리. 같은 층의 위아래 유리와 중간 띠가 모서리를 공유한다.
function tower(m) {
  // 사진 두 장에서 하층은 짙은 호박색, 위층은 옅은 금빛이다. 하늘은 기존 환경 반사로 비친다.
  const tones = [
    ['#785843', '#896958', '#80614c', '#986e4c'],
    ['#906d5a', '#977258', '#996e58', '#a67d65'],
    ['#bd987c', '#b58d6c', '#cbab95', '#bc9076'],
    ['#efd0a4', '#f0ce9f', '#f3dab7', '#eec893'],
    ['#fbe1b4', '#f9d79c', '#fbdeb9', '#f7dba5'],
    ['#f8e1c2', '#f7ded0', '#f8e3c4', '#efdfc6'],
  ];
  const tint = (floor, i, side) => {
    const k = Math.min(5, Math.floor(floor / 10));
    return tones[k][m.fine ? (i * 79 + floor * 23 + i * floor * 7 + side + 15) % 4 : 0];
  };
  const wing = (side, x0, x1, a, b, color, finish, proud = 0) => {
    const z = y => axis + side * (halfDepth(y) + proud);
    solid(m, [[x0, a, z(a)], [x1, a, z(a)], [x1, b, z(b)], [x0, b, z(b)]], color, finish, [0, 0, side]);
  };
  for (const side of [-1, 1]) {
    const f = face(side === 1 ? right : left, axis, side, 0);
    const end = (sign, a, b, color, finish, i, n) => {
      const u = (k, y) => sign * (3.92 + k / n * (halfDepth(y) - 3.92));
      m.leaf(f, [[u(i, a), a, 0], [u(i + 1, a), a, 0], [u(i + 1, b), b, 0], [u(i, b), b, 0]], color, finish);
    };
    const bays = m.fine ? 36 : 1, narrow = m.fine ? 5 : 1;
    for (let floor = 0; floor < 60; floor++) {
      const a = crown * floor / 60, b = crown * (floor + 1) / 60;
      const seam = b - (m.fine ? .29 : 1.1);
      const mechanical = [20, 21, 36, 37, 56].includes(floor);
      for (let i = 0; i < bays; i++) {
        const x0 = left + (right - left) * i / bays, x1 = left + (right - left) * (i + 1) / bays;
        const seed = ((i >> 1) * 37 + floor * 43 + (i >> 1) * floor * 71 + side * 5 + 101) % 101;
        const tone = floor === 56 ? '#779ba5' : floor < 3 ? ['#7e665a', '#534a48', '#786454', '#5f5751'][(floor * 7 + 3 * i) % 4] : tint(floor, i, side);
        wing(side, x0, x1, a, seam, tone, { ...gold, metal: .58 - .285 * floor / 60, glow: m.fine ? roomGlow('glass', seed / 101) : -.12 });
      }
      wing(side, left, right, seam, b, mechanical ? '#50322a' : '#775637', bronze);
      if (m.fine) {
        const mid = (a + b) / 2;
        wing(side, left, right, mid - .058, mid + .058, '#473837', bronze, .057);
      }
      for (const sign of [-1, 1]) {
        const joint = mechanical ? b - (floor === 56 ? 2.81 : 1.9) : seam;
        for (let i = 0; i < narrow; i++) end(sign, a, joint, tint(floor, i, sign), gold, i, narrow);
        end(sign, joint, b, mechanical ? '#251f21' : '#835938', bronze, 0, 1);
      }
    }
    // 측면 가운데 푸른 유리 세로 홈과 양쪽 금빛 기둥.
    pane(m, f, -3.93, 3.93, 0, crown, 0, '#23313d', { rough: .12, metal: .48 });
    for (const s of [-1, 1]) {
      const u = s * 3.43;
      crate(m, (side > 0 ? right : left) - (side > 0 ? 0 : 1.58), (side > 0 ? right : left) + (side > 0 ? 1.58 : 0), 0, crown, axis + u - .53, axis + u + .53, goldEdge, bronze);
    }
    if (m.fine) {
      for (let i = 1; i < bays; i++) {
        const x = left + (right - left) * i / bays;
        for (let j = 0; j < 6; j++) wing(side, x - .06, x + .06, j * crown / 6, (j + 1) * crown / 6, '#78543d', bronze, .078);
      }
      for (let j = 1; j < 60; j++) pane(m, f, -3.1, 3.1, j * crown / 60, j * crown / 60 + .17, .03, '#474b4e', bronze);
      for (const sign of [-1, 1]) for (let i = 1; i < narrow; i++) for (let j = 0; j < 9; j++) {
        const a = j * crown / 9, b = (j + 1) * crown / 9, u = y => sign * (3.92 + i * (halfDepth(y) - 3.92) / narrow);
        m.leaf(f, [[u(a) - .06, a, .05], [u(a) + .06, a, .05], [u(b) + .06, b, .05], [u(b) - .06, b, .05]], '#45362b', bronze);
      }
    }
  }
}

function sign(m, side) {
  const f = face(-1.4, axis + side * halfDepth(crown), 0, side);
  pane(m, f, -22, 22, 239, 248.8, .12, recessed, bronze);
  if (!m.fine) {
    pane(m, f, -15, -9.4, 240.9, 246.6, .31, '#ed711e', { glow: .8 });
    return;
  }
  // 한화생명 표지의 크기가 다른 고리 세 개.
  for (const [u, h, r] of [[-11.2, 243.7, 2.68], [-12.5, 244.3, 2.36], [-10.7, 244.75, 2.39]]) {
    for (let i = 0; i < 20; i++) {
      const point = (j, d) => [u + d * Math.cos(j * Math.PI / 10), h + d * Math.sin(j * Math.PI / 10), .42 + (h - 243) * .05];
      m.leaf(f, [point(i, r), point(i + 1, r), point(i + 1, r - .51), point(i, r - .51)], '#fe7114', { rough: .36, metal: .13, glow: 1.2 });
    }
  }
  letters(m, f, '한화생명', -6.85, 241.18, .44, 5.1, '#fff6e5', { thick: .125, gap: .11 });
}

function lobby(m, side, stone) {
  const f = face(-1.5, axis + side * (side === 1 ? 29 : 28.6), 0, side);
  const metal = m.finish('metal-cassette', '#88704e', .15, .23);
  m.slab(f, -8.55, 8.55, 4.68, 5.2, -11.72, .85, metal, 'flrtu');
  for (const x of [-8.1, 8.1]) m.slab(f, x - .45, x + .45, 0, 4.68, -11.72, 0, stone, 'flr');
  // 먼 남동쪽 현관은 같은 색으로 맞닿은 두 유리 칸을 한 면으로 그린다.
  const bay = !m.fine && side === 1 ? 15.3 : 1.53;
  curtain(m, f, -7.65, 7.65, 0, 4.68, -2, { tones: ['#443c36', '#536773'], bay, row: 2.34, line: .08, frame: '#c3a575', finish: { ...gold, glow: -.47 } });
  if (m.fine) for (const u of [-5.1, -1.7, 1.7, 5.1]) {
    m.slab(f, u - .18, u + .18, 0, 4.69, -.48, -.05, metal, 'flr');
    pane(m, f, u - .62, u + .62, 3.99, 4.23, -1.76, '#ffe8af', { glow: 1 });
  }
}

// 2026년에 바뀐 별관. 반경 80cm인 오목한 유리 뒤의 흰 확산판은 먼 거리에도 이어진다.
function lightBand(m, f, u0, u1, y0, y1, w, count, tone = '#d4d6d4') {
  const panel = (u, y, depth) => m.on(f, u, y, depth);
  const glass = { rough: .43, metal: .19, glow: .64 };
  pane(m, f, u0, u1, y0, y1, w + .05, tone, glass);
  const levels = y1 - y0 < 6 ? 1 : 3;
  for (let i = 0; i <= levels; i++) {
    const h = y0 + i * (y1 - y0) / levels;
    pane(m, f, u0, u1, h - .059, h + .059, w + .54, '#8b8f93', bronze);
  }
  if (!m.fine) return;
  const step = (u1 - u0) / count, r = .8;
  for (let i = 0; i < count; i++) {
    const point = (j, y) => {
      const half = step * (.25 * j - .5);
      return panel(u0 + step * (i + .5) + half, y, w + .89 - Math.sqrt(r * r - half * half));
    };
    for (let j = 0; j < 4; j++) {
      const points = [point(j, y0), point(j + 1, y0), point(j + 1, y1), point(j, y1)];
      solid(m, points, j === 0 || j === 3 ? '#b2bdc2' : tone, glass, [f.nx, 0, f.nz]);
    }
  }
}

// 이름 왼쪽에 짧은 세로선 네 개와 그보다 높은 두 줄이 있다.
function gallerySign(m, f, u, y, k) {
  if (!m.fine) return;
  const ink = '#363946', finish = { rough: .41, metal: .12, glow: 22 };
  letters(m, f, 'Centre Pompidou', u, y, .87, .923 * k, ink, { thick: .131, gap: .025, finish });
  letters(m, f, 'Hanwha', u, y - 1.26 * k, .87, 1.11 * k, ink, { thick: .117, gap: .012, finish });
  for (let i = 0; i < 6; i++) {
    const x = u + (.351 * i - 2.22) * k;
    pane(m, f, x, x + .192 * k, y, y + k * (i < 4 ? .47 : 2.04), .87, ink, finish);
  }
}

// 북서쪽 출입구. 높은 전시실 모서리에서 광장 가장자리까지 유리벽이 낮아진다.
function entrance(m, marble) {
  const f = face(0, -90.5, 0, -1), low = -22.9, high = 39.7;
  curtain(m, f, low, high, 0, 2.475, -1.1, { tones: ['#8d8072', '#6a6257', '#998c7b'], frame: '#6b685f', bay: 2.14, row: 2.475, line: .074, finish: { rough: .22, metal: .34, glow: -.58 } });
  for (const x of [-22.56, -14.9, 1.37, 12.2, 29.93, 38.79]) m.slab(f, x, x + .78, 0, 2.475, -1.6, -.61, marble, 'flr');
  m.slab(f, low, high, 2.475, 6.18, -1.16, -.12, marble, 'flrtu');
  lightBand(m, f, low, high, 2.46, 6.21, .16, 46);
  gallerySign(m, f, -16.57, 4.12, .93);
  if (!m.fine) return;
  glassDoors(m, f, -22, -16.39, .04, 2.31, -.57, 3, { steel: '#443f3a', glow: -.38 });
  glassDoors(m, f, 13.88, 19.61, .04, 2.31, -.57, 3, { steel: '#443f3a', glow: -.38 });
  m.slab(f, low, high, 5.93, 6.27, -5.63, -5.28, marble, 'flrtu');
  for (let i = 0; i <= 25; i++) {
    const x = low + .12 + i * (high - low - .51) / 25;
    m.slab(f, x, x + .28, 5.78, 6.24, -5.31, -1.03, marble, 'flrtu');
  }
}

// 지도에 남은 둥근 시설 자리. 개관 사진에서 보이는 원형 유리와 비스듬한 돌길 사이의 잔디를 놓는다.
function lightCourt(m, marble) {
  const garden = m.finish('concrete', '#6c7e4b', .54, .13);
  const beds = [
    [[-36, -84], [-16, -82], [-22, -75], [-31, -72]],
    [[-34, -65], [-22, -69], [-16, -68], [-18, -61], [-33, -53]],
    [[-8, -85], [19, -83], [13, -76], [6, -76]],
    [[-10, -78], [1, -76], [1, -67], [-11, -64], [-15, -70]],
    [[9, -69], [19, -74], [21, -51], [15, -54]],
    [[-32, -49], [-13, -61], [-3, -57], [-16, -48]],
    [[2, -61], [9, -64], [14, -51], [9, -46]],
    [[-8, -52], [2, -55], [6, -46], [-5, -45]],
  ];
  m.box(-37.3, 22.9, -.37, .13, -90.46, -40.25, marble);
  for (const bed of beds) m.floor(m.fine ? curvedRing(bed, 18) : bed, .23, garden);
  const count = m.fine ? 28 : 8;
  const around = r => Array.from({ length: count }, (_, i) => [-4.21 + r * Math.sin(i * 2 * Math.PI / count), -71.16 + r * Math.cos(i * 2 * Math.PI / count)]);
  m.floor(around(4.56), .32, marble);
  const circle = around(2.63).map(([x, z]) => [x, .56, z]);
  tube(m, -4.21, -71.16, 2.82, 2.63, .32, .56, '#a4a9a3', bronze, count);
  solid(m, circle, '#8faac1', { rough: .18, metal: .41, glow: -.27 }, [0, 1, 0]);
  if (m.fine) m.box(-69.95, -28.97, -.3, .08, -95.48, -90.56, marble);
}

function annex(m, stone) {
  const wall = m.finish('metal-cassette', '#4a4945', .26, .28), top = m.finish('concrete', '#999288', .38, .23);
  const marble = m.finish('metal-cassette', '#eeece3', .16, .15);
  const blocks = [[-67.8, -39.7, -90.5, -62], [-70, -39.7, -62, -43.4], [-70, -37.1, -43.4, 56.6]];
  for (const [x0, x1, z0, z1] of blocks) {
    m.box(x0, x1, 0, 20.36, z0, z1, wall, 'fblr');
    m.box(x0 - .12, x1 + .12, 19.99, 20.36, z0 === -90.5 ? z0 - .08 : z0, z1 === 56.6 ? z1 + .08 : z1, top, 'fblrtu');
    const f = face(x1, 0, 1, 0), back = face(x0, 0, -1, 0), n = Math.ceil((z1 - z0) / 1.375);
    const gardenSide = z0 < -43.4;
    const y1 = gardenSide ? 15.13 : 5.13;
    curtain(m, f, -z1, -z0, .1, y1, .08, { tones: ['#5b6461', '#37464b', '#516063'], frame: '#b2bdbf', line: .095, bay: 1.83, row: 2.51, floor: 5.01, slab: '#b5baba', finish: { rough: .17, metal: .29, glow: -.45 } });
    lightBand(m, f, -z1, -z0, y1, 20.33, .17, n);
    lightBand(m, back, z0, z1, 5.13, 20.33, .12, n);
    if (z0 === -90.5) {
      const end = face(0, z0, 0, -1);
      lightBand(m, end, -x1, -x0, 3.73, 20.32, .13, 21);
      lightBand(m, f, 80.42, 90.5, 0, 15.12, .22, 8);
      curtain(m, end, 49.03, 55.4, 0, 3.73, .09, { tones: ['#60605f', '#676566'], frame: '#d2c9bc', bay: 1.62, row: 3.73, finish: { ...gold, glow: -.47 } });
    } else if (z1 === 56.6) {
      const end = face(0, z1, 0, 1);
      lightBand(m, end, x0, x1, 5.13, 20.33, .13, 24);
      gallerySign(m, end, -48.48, 17.21, 1);
    }
  }
  entrance(m, marble);
  lightCourt(m, marble);
  m.box(-28.66, -10.06, 4.63, 5.14, -40.16, -33.51, wall, 'flrtu');
  // 별관의 북서쪽에 모여 있는 옥상 설비와 그 옆의 작은 채광창.
  crate(m, -62.6, -44.2, 20.36, 20.5, -86.9, -43.75, '#555a58');
  crate(m, -56.7, -40.41, 20.36, 20.81, -15.3, -7.72, '#335a60', { rough: .18, metal: .32 });
  if (m.fine) {
    for (const z of [-81.26, -70.38, -60.5]) {
      for (const x of [-60, -53.87, -47.74]) chillers(m, x - 2.55, x + 2.55, z - 2.91, z + 2.91, 20.5, 1.73, 5.7);
    }
    for (const z of [-52.6, -46.5]) chillers(m, -61.79, -45.27, z, z + 3.78, 20.5, 1.32, 3.96);
    parapet(m, -66.83, -41.28, -89, -40.15, 20.36, 20.84, .46, '#d3cbb9');
    parapet(m, -68.61, -38.82, -37.55, 54.71, 20.36, 20.89, .43, '#d1bb9c');
    for (const x of [-61, -51.76]) crate(m, x - .58, x + .58, 20.36, 20.82, -4.32, 53.7, '#847c72');
  }
  m.box(-37.3, left, 0, 17, -28, 3.2, wall);
  lobby(m, -1, stone);
}

export function building63(lib, place = {}) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#99826d', .22, .25);
  // 남동쪽 현관은 본관과 조각 번호가 다르다. 대조용 전체 구도에서는 두 건물을 함께 세운다.
  const unit = place.args?.unit;
  if (unit === 'lobby') {
    lobby(m, 1, stone);
    return m.build('63 Building lobby');
  }
  tower(m);
  for (const side of [1, -1]) sign(m, side);
  m.box(left, right, crown - .04, crown, -25.95, -.05, stone, 't');
  crate(m, -15, 13, crown, crown + 1.6, -21, -5, '#9b988e');
  if (m.fine) {
    parapet(m, left + .13, right - .13, -25.78, -.22, crown, crown + .89, .27, '#a49780');
    const h = crown + 1.68;
    for (let i = 0; i < 48; i++) {
      const p = (j, r) => [-1.6 + Math.cos(j * Math.PI / 24) * r, h, axis + Math.sin(j * Math.PI / 24) * r];
      solid(m, [p(i, 6.6), p(i + 1, 6.6), p(i + 1, 6.14), p(i, 6.14)], '#e0dfcf', { rough: .77 }, [0, 1, 0]);
    }
    for (const x of [-3.68, -.28]) crate(m, x, x + .71, h - .08, h, -16.25, -9.75, '#e5e3d4');
    crate(m, -2.97, -.28, h - .08, h, -13.37, -12.63, '#e5e3d4');
    for (const x of [-24.38, 21.27]) for (const z of [-23.16, -5.5]) chillers(m, x - 3.57, x + 3.57, z, z + 2.4, crown, 1.23);
  }
  const pedestal = crown + 1.6, segment = (274 - pedestal) / 7;
  m.box(13.43, 16.57, crown, pedestal, axis - 1.56, axis + 1.56, stone, 'fblrt');
  for (let i = 0; i < 7; i++) {
    const y = pedestal + i * segment;
    tube(m, 15, axis, 1.3 - .17 * i, 1.13 - .17 * i, y, y + segment, i % 2 ? '#f3eee1' : '#ac3330', { rough: .44, metal: .38 }, m.fine ? 12 : 4);
  }
  annex(m, stone);
  if (!unit) lobby(m, 1, stone);
  return m.build('63 Building');
}
