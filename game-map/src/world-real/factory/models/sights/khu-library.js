// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#경희대학교-중앙도서관과-중앙박물관)
// 중앙도서관. 원형 자료실은 남쪽 동보다 약 4.6m 높은 대지에 있다.
import { Mason, face } from '../mason.js';
import { crate, parapet } from '../curtain.js';
import { drum, glassDoors, lancet, panel, perimeter, pitched, recesses, ribbon, roundedSkin, solid, stairs, storey, tube } from './parts-large.js';

const plan = [
  [-33.24, -76.68], [-9.26, -76.68], [-9.26, -52.94], [-12.84, -52.94], [-12.84, -22.94],
  [-10.21, -20.72], [19.68, -20.72], [19.68, -24.4], [33.15, -24.4], [33.15, -.58], [-20.78, -.58], [-20.78, -1.08], [-32.66, -1.08], [-32.66, -12.94], [-33.24, -12.94],
];
const cx = 9.38, cz = -41.77, tau = Math.PI * 2;
const edge = (r, y, a) => [cx + r * Math.sin(a), y, cz + r * Math.cos(a)];
const metal = { rough: .46, metal: .4 }, coat = { rough: .58, metal: .22 };

function rotunda(m, stone, cap) {
  const n = m.fine ? 64 : 16;
  drum(m, cx, cz, 18.91, 18.91, 0, 18.58, stone, n);
  drum(m, cx, cz, 19.05, 19.05, 18.56, 18.92, cap, n);
  drum(m, cx, cz, 19.05, 16.51, 18.92, 19.1, stone, n);
  // 돔 아래 반원창 열여섯 곳. 바깥 아치가 돔까지 안으로 이어진다.
  const k = m.fine ? 9 : 3;
  const glass = { rough: .28, metal: .38, glow: -.24 };
  for (let i = 0; i < 16; i++) {
    const a = i * tau / 16;
    const f = face(cx, cz, Math.sin(a), Math.cos(a));
    const vault = (j, size = 0, t = 0) => {
      const theta = j * Math.PI / k;
      return [Math.cos(theta) * (2.92 + size - .68 * t), 19.08 + Math.sin(theta) * (1.73 + size + .26 * t), 16.47 - 4.73 * t];
    };
    for (let j = 0; j < k; j++) {
      m.leaf(f, [[0, 19.08, 16.47], vault(j), vault(j + 1)], i % 3 === 1 ? '#445560' : '#35414e', glass);
      m.sheet(f, [vault(j), vault(j, .34), vault(j + 1, .34), vault(j + 1)], stone);
      m.sheet(f, [vault(j, .34), vault(j, .34, 1), vault(j + 1, .34, 1), vault(j + 1, .34)], cap, [0, 1, 0]);
    }
    if (m.fine) {
      for (let j = -2; j <= 2; j++) {
        const u = j * .96, y = 19.08 + 1.73 * Math.sqrt(1 - (u / 2.92) ** 2);
        panel(m, f, u - .052, u + .052, 19.08, y, 16.51, '#5f6668', metal);
      }
      panel(m, f, -2.65, 2.65, 19.68, 19.76, 16.54, '#778284', metal);
    }
  }
  drum(m, cx, cz, 16.51, 12.13, 19.1, 19.07, cap, n);
  tube(m, cx, cz, 12.15, 12.15, 18.86, 21.26, '#859091', metal, n);
  const parallels = m.fine ? 8 : 3;
  const profile = t => [12.15 * Math.cos(t), 21.26 + 6.31 * Math.sin(t)];
  const rings = Array.from({ length: parallels }, (_, i) => {
    const [r, y] = profile(i * Math.PI / (parallels * 2));
    return Array.from({ length: n }, (_, k) => edge(r, y, tau * k / n));
  });
  roundedSkin(m, rings, '#d7e6ed', coat, [cx, 27.57, cz]);
  if (!m.fine) return;
  for (let k = 0; k < 32; k++) for (let i = 0; i < parallels - 1; i++) {
    const p = j => {
      const [r, y] = profile(j * Math.PI / (parallels * 2));
      return edge(r + .03, y + .035, tau * k / 32);
    };
    ribbon(m, p(i), p(i + 1), .05, [Math.sin(tau * k / 32), 1, Math.cos(tau * k / 32)], '#a8bfc7', metal);
  }
}

function roofs(m, stone, cap) {
  storey(m, plan, 0, 16.07, stone, cap);
  perimeter(plan, (f, width) => {
    m.slab(f, 0, width, 15.9, 16.33, -.46, .22, stone, m.fine ? 'ftu' : 'f');
    if (m.fine) m.sheet(f, [[0, 16.07, -.46], [width, 16.07, -.46], [width, 16.33, -.46], [0, 16.33, -.46]], cap, [0, 0, -1]);
  });
  m.box(-32.66, -18.96, 16.07, 27.12, -13.63, -1.08, stone);
  const white = m.finish('metal-roof', '#c3ced2', .23, .2);
  pitched(m, [-33.58, -9.24, -76.51, -66.32], 16.24, 18.56, white, {
    ridge: '#e3e4db', seam: '#b3bec0', pitch: .76, gable: stone,
  });
  pitched(m, [23.09, 33.19, -24.18, -.32], 16.24, 18.56, white, {
    across: false, ridge: '#e3e4db', seam: '#aab6b8', pitch: .76, gable: stone,
  });
  m.box(17.64, 22.94, 16.07, 18.82, -15.79, -8.87, cap);
  for (const f of [face(-33.24, -71.42, -1, 0), face(28.14, -.58, 0, 1)]) {
    panel(m, f, -1.04, 1.04, 16.41, 17.22, .42, '#35363b', metal);
    m.slab(f, -.08, .08, 16.41, 17.31, .36, .54, stone, 'f');
    for (const s of [-1, 1]) {
      const u = s * 4.48;
      m.slab(f, u - .32, u + .32, 2.84, 18.19, -.14, .69, stone, m.fine ? 'flrt' : 'f');
      m.sheet(f, [[u - .33, 18.18, .69], [u + .33, 18.18, .69], [u, 19.46, .24]], stone);
      if (m.fine) for (const h of [7.12, 12.21, 16.04, 18.05]) {
        m.slab(f, u - .48, u + .48, h, h + .25, -.15, .86, stone, 'flrt');
      }
    }
  }
  const end = face(-33.24, -71.42, -1, 0);
  recesses(m, face(28.14, -.58, 0, 1), -.23, 2.54, [[13.85, 15.54]], 2, .54, stone, {
    clear: 1.07, depth: .28, panes: 2, tones: glazing, rail: 0,
  });
  recesses(m, end, -2.27, 2.27, [[8.85, 10.92], [12.54, 14.86]], 3, .56, stone, {
    clear: 1.03, depth: .34, tones: glazing, frame: '#524f45', panes: 2, rail: .58,
  });
  if (!m.fine) return;
  parapet(m, -32.56, -18.93, -13.55, -1.11, 27.12, 27.53, .39, '#bfbaaa');
  crate(m, 17.62, 22.96, 18.82, 19.12, -15.79, -8.86, '#849292');
}


const westX = -32.24, frontZ = -1.48, midX = -26.51, midZ = -7.21;
const west = face(-32.66, midZ, -1, 0), south = face(midX, -1.08, 0, 1);
const ornate = { rough: .41, metal: .36 }, glazing = ['#52606b', '#39434d', '#464e5b', '#353c47'];

function spire(m, x, z, stone, trim) {
  const n = m.fine ? 8 : 6, cap = m.fine ? 8 : 4;
  drum(m, x, z, 1.22, 1.08, .12, 30.51, stone, n);
  const path = [];
  for (let i = 0; i < n; i++) {
    const a = i * tau / n;
    path.push([x + 1.08 * Math.sin(a), z + 1.08 * Math.cos(a)]);
    if (i >= cap) continue;
    const b = (i + .5) * tau / cap, f = face(x, z, Math.sin(b), Math.cos(b));
    m.slab(f, -.215, .215, 30.5, 31.31, .72, 1.09, trim, m.fine ? 'flrtu' : 'ft');
  }
  m.floor(path, 30.51, trim);
  if (!m.fine) return;
  drum(m, x, z, 1.31, 1.31, 2.56, 3.09, trim, 8);
  for (const y of [10.13, 19.49, 27.81]) {
    drum(m, x, z, 1.18, 1.32, y - .23, y, trim, 8);
    drum(m, x, z, 1.32, 1.28, y, y + .22, trim, 8);
    drum(m, x, z, 1.28, 1.06, y + .22, y + .29, stone, 8);
  }
  for (const a of [-Math.PI * .375, Math.PI * .125]) {
    const f = face(x, z, Math.sin(a), Math.cos(a));
    for (const y of [13.47, 22.46]) {
      m.slab(f, -.21, .21, y, y + 1.63, .88, 1.14, trim, 'flrtu');
      panel(m, f, -.143, .143, y + .12, y + 1.49, 1.17, '#6f685c', { rough: .8 });
    }
  }
}

function timepiece(m, f, u, h) {
  const n = m.fine ? 44 : 12;
  const radial = (a, r, w) => [u + r * Math.sin(a), h + r * Math.cos(a), w];
  const ink = '#392e25', chalk = { rough: .81 };
  for (let i = 0; i < n; i++) {
    const a = i * tau / n, b = (i + 1) * tau / n;
    m.leaf(f, [[u, h, .52], radial(a, .942, .52), radial(b, .942, .52)], '#e2d3b4', chalk);
    if (m.fine) m.leaf(f, [radial(a, .93, .53), radial(b, .93, .53), radial(b, 1.014, .57), radial(a, 1.014, .57)], '#8d7a62', ornate);
  }
  const line = (a, r, l, thick, w) => ribbon(m, m.on(f, ...radial(a, r, w)), m.on(f, ...radial(a, l, w)), thick, [f.nx, 0, f.nz], ink, ornate);
  if (m.fine) for (let i = 0; i < 12; i++) line(tau * i / 12, .68, .87, i % 3 ? .075 : .12, .59);
  line(.72, -.11, .78, .097, .61);
  line(3.63, -.13, .54, .134, .627);
}

function plaques(m, trim) {
  if (!m.fine) return;
  // 서쪽 탑에 세로로 새긴 中央圖書館.
  const f = face(westX, -12.94, -1, 0);
  m.slab(f, -.276, .276, 5.5, 7.72, 1, 1.26, trim, 'flrtu');
  const rows = [
    ['23 27 87 83 23','50 59'],
    ['24 27 77 74','05 95','58 55 42 10','55 70 90'],
    ['10 19 99 90 10','58 56','37 39 79 77 37','26 86','31 35 75 71 31','43 44 64 63 43'],
    ['28 88 86 26','17 97','25 85','14 94','59 54','20 23 83 80 20','21 81'],
    ['07 39 56','27 24 44 46 26','25 45','24 20 41','33 51','79 78','57 58 98 97','61 67 87 85 65','63 93 91 61'],
  ];
  rows.forEach((paths, i) => {
    const point = k => m.on(f, (Number(k[0]) - 5) * .035, 7.26 - i * .414 + Number(k[1]) * .035, 1.294);
    for (const path of paths) {
      const pts = path.split(' ').map(point);
      for (let j = 1; j < pts.length; j++) ribbon(m, pts[j - 1], pts[j], .026, [-1, 0, 0], '#45392a', ornate);
    }
  });
}

function clockFace(m, f, stone, trim) {
  const rows = [[8.56, 9.69], [10.22, 12.54], [13.44, 15.61]];
  recesses(m, f, -3.21, 3.21, rows, 6, .47, trim, {
    clear: .91, depth: .28, tones: glazing, frame: '#403633', rail: .58, panes: 2, lit: .41,
  });
  for (let i = 0; i < 6; i++) {
    lancet(m, f, (i - 2.5) * 1.07, 16.14, .904, 18.94, .21, trim, { bars: 3, n: 3, tone: glazing[i % 3] });
  }
  m.slab(f, -4.77, 4.77, 8.04, 8.34, -.06, .73, trim, 'ftu');
  m.slab(f, -3.56, 3.56, 19.43, 19.61, -.06, .48, trim, 'ftu');
  for (const s of [-1, 1]) {
    const x = s * 3.81;
    lancet(m, f, x, 20.72, .75, 24.36, .18, stone, { bars: 5, n: 3 });
    for (const u of [.57, 1.59]) lancet(m, f, u * s, 20.07, .847, 22.02, .18, stone, { bars: 2, n: 3 });
    recesses(m, f, x - .5, x + .5, [[19.41, 20.42]], 1, .32, trim, { clear: .748, depth: .19, tones: glazing, panes: 2, rail: .55 });
    const p = s * 1.65;
    recesses(m, f, p - 1.11, p + 1.11, [[22.67, 24.51]], 2, .38, trim, { clear: .932, depth: .22, tones: glazing, panes: 2, rail: .66 });
    for (const u of [1.94, 3.61]) recesses(m, f, s * u - .54, s * u + .54, [[25.11, 26.26]], 1, .4, trim, { clear: .85, depth: .22, tones: glazing, panes: 2, rail: .58 });
    if (m.fine) {
      for (const u of [1.07, 3.26]) m.slab(f, u * s - .071, u * s + .071, 8.27, 19.97, .08, .66, trim, 'flrt');
      m.slab(f, x - .09, x + .09, 20.77, 23.77, .21, .26, stone, 'f');
    }
  }
  m.slab(f, -5.08, 5.08, 26.99, 27.34, -.34, .43, trim, 'ftu');
  for (let i = -3; i <= 3; i++) m.slab(f, 1.32 * i - .31, 1.32 * i + .31, 27.32, 27.94, -.16, .37, stone, m.fine ? 'flrt' : 'ft');
  timepiece(m, f, 0, 25.73);
  lancet(m, f, 0, 2.61, 3.1, 6.44, .27, trim, { bars: 0, mullion: false, lip: .25, n: 9, rise: 1.81, tone: '#272a2b' });
  glassDoors(m, f, -1.51, 1.51, 2.61, 2.01, .38, 2, { tone: '#20272d', steel: '#cdc8b9' });
  if (!m.fine) return;
  for (const s of [-1, 1]) {
    for (let j = 0; j < 2; j++) {
      const u = (j ? .91 : .25) * s;
      const point = v => m.on(f, u - s * v * (j ? .83 : .87), 4.64 + (j ? 1.73 : 1.34) * (v * 1.53 - v * v * .53), .408);
      for (let k = 0; k < 6; k++) ribbon(m, point(k / 6), point((k + 1) / 6), .051, [f.nx, 0, f.nz], '#dedaca', ornate);
    }
    m.slab(f, s * 1.92 - .132, s * 1.92 + .132, 2.61, 8.04, -.05, .59, trim, 'flr');
    for (let j = 0; j < 3; j++) {
      const u = s * (2.66 + j * .72);
      m.slab(f, u - .36, u + .36, 7.24, 8.08, .02, .54 + (j % 2) * .16, trim, 'flru');
    }
    const x = s * 3.05;
    m.slab(f, x - .53, x + .53, 3.97, 5.81, -.07, .36, trim, 'flrtu');
    m.sheet(f, [[x, 5.73, .39], [x + s * .4, 4.08, .39], [x - s * .27, 4.19, .401], [x - s * .2, 5.3, .51]], stone);
  }
  panel(m, f, -1.42, 1.42, 5.19, 5.27, .42, '#cfc9b9', ornate);
}
function wing(m, f, n, stone, trim, sign = -1) {
  // 끝에서 두 층을 이은 계단실 창이 보인다. 나머지는 위쪽 아치 아래 두 칸씩 나뉜다.
  const pitch = 3.52;
  for (let j = 0; j < n; j++) {
    const x = sign * j * pitch;
    const deep = j === 0 && sign < 0;
    const rows = deep ? [[3.41, 6.22], [7.62, 10.45]] : [[3.51, 5.16], [6.66, 8.23], [9.47, 11.04]];
    recesses(m, f, x - 1.23, x + 1.23, rows, 2, .47, stone, {
      clear: 1.06, depth: .34, tones: glazing, frame: '#403a37', panes: 2, rail: .61, seed: j * 883,
    });
    for (const u of [-.61, .61]) lancet(m, f, x + u, 12.38, 1.04, 14.82, .18, trim, { bars: 2, n: 3, tone: glazing[j % 4] });
    const c = x + sign * pitch * .5;
    m.slab(f, c - .27, c + .27, 2.72, 16.32, -.04, .77, stone, m.fine ? 'flrt' : 'f');
    const apex = [[c - .37, 16.38, .86], [c + .37, 16.38, .86], [c, 16.94, .65]];
    m.sheet(f, apex, trim);
    if (!m.fine) continue;
    for (const s of [-1, 1]) {
      const y = 16.38;
      m.sheet(f, [[c + s * .37, y, .86], [c, 16.94, .65], [c, 16.94, -.19], [c + s * .37, y, -.32]], stone, [s, 1, 0]);
    }
    for (const y of [6.21, 9.31, 12.06, 15.79]) {
      m.slab(f, c - .34, c + .34, y, y + .18, .04, .91, trim, 'flrtu');
    }
    for (const dx of [-.7, .17, 1.04]) m.slab(f, x + dx - .22, x + dx + .22, 16.1, 16.54, -.17, .32, trim, 'flrt');
    if (deep) for (const h of [4.22, 8.47]) panel(m, f, x - 1.21, x + 1.21, h, h + .092, .236, '#332921', ornate);
  }
}

function platform(m, stone, trim) {
  m.box(-34.92, -13.02, -.92, 2.61, -19.96, 1.04, stone);
  stairs(m, -34.92, -13.01, 1.04, 4.99, 2.61, trim, 14);
  for (let i = 0; i < (m.fine ? 14 : 3); i++) {
    const n = m.fine ? 14 : 3, x = -34.92 - 4.99 * i / n;
    m.box(-34.92 - 4.99 * (i + 1) / n, x, -.33, 2.61 * (1 - i / n), -19.98, 1.04 + 4.99 * (i + 1) / n, stone, 'bflt');
    if (m.fine) {
      const h = 2.61 * (1 - i / n), z = 1.04 + 4.99 * (i + 1) / n;
      m.box(-34.92 - 4.99 * (i + 1) / n - .02, x, h - .056, h, -19.98, z + .03, trim, 'fl');
    }
  }
  m.box(-36.5, -34.24, 1.77, 2.96, -5.35, -4.16, stone);
  m.box(-36.61, -34.14, 2.94, 3.16, -5.43, -4.1, trim);
  // 계단 기단 위의 작은 청동 좌상.
  if (!m.fine) return;
  for (let i = 0; i < 4; i++) {
    const y = 2.02 + i * .22;
    m.box(-36.53, -36.39, y, y + .043, -5.34, -4.17, trim, 'l');
  }
  const bronze = { rough: .48, metal: .48 };
  const curve = (y, r, dz, dx) => Array.from({ length: 11 }, (_, k) => {
    const a = tau * k / 11;
    return [-35.03 + dx + .74 * r * Math.sin(a), 3.16 + (y - 3.16) * 1.16, -4.74 + dz + r * Math.cos(a)];
  });
  roundedSkin(m, [[3.16, .31, 0, -.27], [3.48, .29, 0, -.24], [3.65, .32, 0, 0], [3.83, .19, 0, .11],
    [4.08, .26, 0, .09], [4.23, .093, 0, .07], [4.37, .143, 0, .041], [4.49, .122, 0, .07]]
    .map(args => curve(...args)), '#314e47', bronze, [-34.97, 4.75, -4.74]);
  for (const s of [-1, 1]) {
    const z = -4.74 + s * .19;
    ribbon(m, [-34.98, 4.26, z], [-35.17, 4.46, z + s * .15], .109, [-1, .5, 0], '#42615d', bronze);
    ribbon(m, [-35.17, 4.46, z + s * .15], [-35.25, 4.8, z + s * .27], .083, [-1, .5, 0], '#35524c', bronze);
  }
}

function drumWindows(m, stone) {
  // 두 사진에서 아치 아래로 두 칸씩 나뉘는 창이 보인다.
  for (let i = 0; i < 16; i++) {
    const a = i * tau / 16;
    const f = face(cx, cz, Math.sin(a), Math.cos(a));
    const opt = { rough: .29, metal: .32, glow: -.28 };
    for (const s of [-1, 1]) {
      const u = s * 1.07;
      panel(m, f, u - .83, u + .83, 16.34, 18.22, 19.03, '#425260', opt);
      if (!m.fine) continue;
      panel(m, f, u - .053, u + .053, 16.34, 18.22, 19.09, '#64615a', metal);
      panel(m, f, u - .83, u + .83, 17.13, 17.22, 19.09, '#64615a', metal);
      m.slab(f, u - .88, u + .88, 16.22, 16.34, 18.81, 19.12, stone, 'ft');
      panel(m, f, u - .83, u + .83, 13.38, 15.37, 19, '#454857', opt);
    }
    if (m.fine) {
      const edge = face(cx, cz, Math.sin(a + tau / 32), Math.cos(a + tau / 32));
      m.slab(edge, -.23, .23, 12.14, 18.67, 18.78, 19.16, stone, 'flrt');
    }
  }
}

export function khuLibrary(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-large', '#c9bdaa', .51, .42), cap = m.finish('concrete', '#a7a99e', .32, .24);
  const trim = m.finish('stone-large', '#d1c5b1', .49, .26);
  // 두 건물은 서로 다른 조각 번호와 바닥 높이를 사용한다.
  const unit = place.args?.unit;
  if (unit !== 'library') {
    rotunda(m, stone, cap);
    drumWindows(m, trim);
    if (unit === 'rotunda') return m.build('Kyung Hee University Rotunda');
  }
  roofs(m, stone, cap);
  for (const [x, z] of [[westX, frontZ], [westX, -12.94], [-20.78, frontZ]]) spire(m, x, z, stone, trim);
  clockFace(m, west, stone, trim);
  clockFace(m, south, stone, trim);
  plaques(m, trim);
  wing(m, face(-33.24, -14.96, -1, 0), 15, stone, trim);
  wing(m, face(-18.36, -.58, 0, 1), 12, stone, trim, 1);
  platform(m, stone, trim);
  return m.build('Kyung Hee University Central Library');
}
