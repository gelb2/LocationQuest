// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#국립중앙박물관)
// 거울못 쪽에서 본다. 열린마당의 두 벽 사이에 기둥이나 뒷벽을 세우지 않는다.
import { Mason, face, front } from '../mason.js';
import { chillers, crate, curtain, parapet } from '../curtain.js';
import { letters } from '../letters.js';
import { drum, glassDoors, panel, ribbon, solid, stairs, tube } from './parts-large.js';

const court = 6.6, top = 35.62, west = -74.3, east = -14.3;
const steel = { rough: .32, metal: .53 }, clear = { rough: .14, metal: .34, glow: -.36 };
const sea = ['#376370', '#416771', '#427a83', '#396875'];
const screen = (m, f, x0, x1, y0, y1, w, bay, row, glow = -.12) =>
  curtain(m, f, x0, x1, y0, y1, w, { bay, row, tones: sea, frame: '#5e686b', line: .117, finish: { ...clear, glow } });

// 동관의 긴 벽을 파내고 안쪽에 창을 놓는다. 청록 유리 세로창은 벽 밖으로 나온다.
function exhibition(m, stone, coping) {
  const rect = (l, r, a, b) => [[l, a], [r, a], [r, b], [l, b]];
  const slits = Array.from({ length: 7 }, (_, i) => 153 + i * 3.08);
  m.plate(front, rect(east, 203.3, 0, top), [rect(3.4, 13.4, 15.5, 22.5), rect(191.2, 201.22, court, 24.52), ...slits.map(x => rect(x, x + 1.43, 6.6, 20.8))], 0, stone, { depth: 1.61 });
  screen(m, front, 191.2, 201.22, court, 24.52, -1.6, 2, 2.63);
  screen(m, front, 3.4, 13.4, 15.5, 22.5, -1.6, 2.5, 3.5, -.69);
  for (const x of slits) panel(m, front, x, x + 1.43, 6.6, 20.8, -1.6, '#2b4250', clear);
  screen(m, front, 60.6, 65.2, 7, 31, 1.23, 1.55, 2);
  for (const side of [-1, 1]) screen(m, face(62.9 + side * 2.3, 0, side, 0), Math.min(0, -side * 1.23), Math.max(0, -side * 1.23), 7, 31, 0, 1.3, 2);
  m.box(60.54, 65.26, 30.98, 31.19, -.06, 1.27, coping);
  m.box(east, 203.3, 0, top, -15, 0, stone, 'bt');
  m.box(202.7, 203.3, 0, top, -1.98, 0, stone, 'r');
  const end = face(203.3, 0, 1, 0);
  screen(m, end, 1.98, 15, 0, top - 2.23, -.4, 2.3, 2.29);
  m.slab(end, 1.97, 15, top - 2.23, top, -.55, .02, stone, 'ftu');
  m.box(east, 178, 0, top, -64.5, -15, stone, 'brt');
  m.box(12, 155, 0, 31, -81.6, -64.5, stone);
  m.box(83, 131, 0, 27.5, -92.6, -81.6, stone);
  m.box(94, 131, 0, 26, -98.2, -92.6, stone);
  // 동쪽 끝의 단차. 위층 테라스의 폭과 아래층의 폭이 다르다.
  for (const [x, z, y] of [[195, -50, 9.7], [190, -55, 22.65]]) {
    m.box(177.95, x, 0, y, z, -15, stone);
    parapet(m, 178, x, z, -15, y, y + 1.05, .26, '#b5b4ae');
  }
  for (const [x, depth, lo, hi] of [[195, 50, 3, 8.2], [190, 55, 10.77, 22.42], [178, 64.5, 23.7, 29.6]]) {
    screen(m, face(x, 0, 1, 0), 15, depth, lo, hi, .09, 2.3, 2.26);
  }
  if (m.fine) {
    // 긴 벽 위쪽으로 보이는 가는 빗살과 돌 판 사이 줄눈.
    for (let x = 102; x < 151; x += 1.48) m.box(x, x + .35, 33.64, top + .62, -1.6, .26, coping);
    for (let x = 17; x < 152; x += 3.6) {
      if (x > 60 && x < 65.5) continue;
      panel(m, front, x, x + .051, 2, top, .026, '#a7a497', { rough: .84 });
    }
  }
}

function roof(m, stone, coping) {
  // 중앙 통로 위의 긴 천창과 양쪽 금속 테두리.
  const l = 32, r = 166, depth = -33.7;
  m.box(l, r, top, 36.64, depth - 6.6, depth + 6.6, coping);
  const n = m.fine ? 42 : 10;
  for (const sign of [-1, 1]) for (let i = 0; i < n; i++) {
    const x = l + (r - l) * i / n, u = l + (r - l) * (i + 1) / n;
    const a = [x, 36.64, depth + sign * 6.6], b = [u, 36.64, depth + sign * 6.6];
    const c = [u, 39.34, depth], d = [x, 39.34, depth], out = [0, 1, sign * .27];
    solid(m, [a, b, c, d], i % 2 ? '#8aa4ac' : '#7796a3', { rough: .2, metal: .38, glow: -.69 }, out);
    if (m.fine) {
      ribbon(m, [x, a[1] + .07, a[2]], [x, d[1] + .07, depth], .32, out, '#67747c', steel);
      ribbon(m, [x, 38.06, depth + sign * 3.3], [u, 38.06, depth + sign * 3.3], .19, out, '#788895', steel);
    }
  }
  for (const end of [l, r]) m.poly([[end, 36.64, depth - 6.6], [end, 36.64, depth + 6.6], [end, 39.34, depth]], stone, [end === l ? -1 : 1, 0, 0]);
  const x = -1.45, z = -33.5, steps = m.fine ? 64 : 20;
  drum(m, x, z, 24, 24, top, 36.6, coping, steps);
  tube(m, x, z, 22.42, 22.42, top, 43.07, '#81999d', { ...clear, glow: -.74 }, steps);
  drum(m, x, z, 24, 24, 42.25, 43.08, coping, steps);
  const circle = Array.from({ length: steps }, (_, i) => {
    const a = i * Math.PI * 2 / steps, dx = Math.sin(a), dz = Math.cos(a);
    if (m.fine) {
      const at = r => [x + r * dx, z + r * dz];
      const [u, v] = at(22.48);
      ribbon(m, [u, 36.58, v], [u, 42.26, v], i % 6 ? .16 : .63, [dx, 0, dz], '#383e42', steel);
    }
    return [x + 24 * dx, z + 24 * dz];
  });
  m.floor(circle, 43.08, m.finish('metal-roof', '#495556', .17, .23));
  for (const y of [36.6, 42.24]) {
    const ring = circle.map(([a, b]) => [a, y, b]);
    for (let i = 0; i < steps; i++) {
      const a = ring[i], b = ring[(i + 1) % steps], inset = p => [x + (p[0] - x) * .93, y, z + (p[2] - z) * .93];
      solid(m, [a, b, inset(b), inset(a)], '#6a7378', steel, [0, y === 36.6 ? 1 : -1, 0]);
    }
  }
  // 열린마당 위의 짙은 지붕과 동관의 유리 천창 양옆에 놓인 짙은 판.
  m.box(west, 24.3, top, top + .14, -64.5, 0, m.finish('metal-roof', '#626b69'), 'flrbt');
  const dark = m.finish('metal-roof', '#435762', .16, .11);
  const roof = m.finish('concrete', '#898779', .27, .31);
  // 넓은 두 지붕의 어두운 방수층. 서쪽 천창과 동쪽 테라스를 넘지 않는다.
  m.box(24.3, 177.87, top, top + .1, -64.41, -.43, roof);
  m.box(-195.51, -109.1, 33.2, 33.21, -80.2, -27.59, roof);
  m.box(-183.12, -109.12, 26.14, 26.21, -26.98, -7.65, roof);
  if (m.fine) {
    for (const z of [-63.98, -1.48]) {
      m.box(24.3, 178, top, 36.55, z - .34, z + .34, coping);
      m.box(west + .26, 24.3, top + .14, 36.21, z - .27, z + .27, m.finish('metal-roof', '#626b69'));
    }
    for (let j = 1; j < 13; j++) {
      const x = 27.7 + j * 11.32;
      ribbon(m, [x, 35.79, -64], [x, 35.79, -1.44], .091, [0, 1, 0], '#989992', steel);
    }
    for (let j = 0; j < 8; j++) {
      const z = -78.4 + j * 6.81;
      ribbon(m, [-195.5, 33.27, z], [-109.2, 33.27, z], .097, [0, 1, 0], '#9d9e94', steel);
    }
    for (let j = 0; j < 19; j++) {
      const z = -62.44 + j * 3.31;
      ribbon(m, [west + .8, 35.83, z], [24.2, 35.83, z], .114, [0, 1, 0], '#858e91', steel);
    }
    parapet(m, -195.65, -108.72, -80.42, -27.23, 33.2, 34.02, .52, '#c7c9bb');
    for (const z of [-27.22, -59.08]) m.box(-132.3, -109.14, 33.21, 33.78, z - .34, z + .34, stone);
    for (const z of [-48.4, -43.72]) m.box(-148.9, -126.6, 33.21, 33.92, z - .25, z + .25, stone);
  }
  for (const [a, b, d] of [[36.45, 138.22, -19.6], [39.61, 90.42, -59.44], [108, 126, -59.44]]) {
    m.box(a, b, top, 35.99, d, d + 10.62, dark);
    if (m.fine) {
      for (let u = a + 1.25; u < b; u += 1.25) ribbon(m, [u, 36.02, d], [u, 36.02, d + 10.62], .056, [0, 1, 0], '#7c8d90', steel);
      for (let i = 1; i <= 5; i++) ribbon(m, [a, 36.049, d + i * 1.77], [b, 36.049, d + i * 1.77], .06, [0, 1, 0], '#748994', steel);
    }
  }
  // 서관 북쪽의 작은 원형 천창. 낮은 원기둥 위에 유리 삼각판을 방사형으로 놓는다.
  const rads = m.fine ? 32 : 12;
  drum(m, -119.4, -64.76, 8.69, 8.69, 33.2, 34.23, stone, rads);
  for (let i = 0; i < rads; i++) {
    const rim = j => [-119.4 + 8.69 * Math.sin(j * Math.PI * 2 / rads), 34.23, -64.76 + 8.69 * Math.cos(j * Math.PI * 2 / rads)];
    const a = rim(i), b = rim(i + 1), center = [-119.4, 36.62, -64.76];
    solid(m, [a, b, center], '#537782', { ...clear, glow: -.55 }, [0, 1, 0]);
    if (m.fine) {
      a[1] += .06;
      ribbon(m, a, [-119.4, 36.69, -64.76], .12, [0, 1, 0], '#b2b6b2', steel);
    }
  }
  m.box(-167, -132, 33.21, 33.89, -44.38, -36.96, dark);
  if (m.fine) {
    parapet(m, -167.6, -131.3, -45.1, -36.32, 33.21, 34.18, .63, '#cdccc0');
    chillers(m, -164.22, -131.4, -35.94, -31.24, 33.21, 1.74, 3.8);
    chillers(m, -170.29, -160.21, -52.3, -47, 33.21, 1.45, 4.4);
    for (let u = 38.1; u < 162; u += 12.2) m.box(u - .22, u + .22, 36.54, 37.38, depth - 6.86, depth + 6.86, stone);
  }
}

// 거울못 쪽은 곧은 전시동 벽과 약 4° 어긋난다. 긴 유리 뒤에 같은 높이의 석벽을 겹치지 않는다.
function westWing(m, stone, coping) {
  const length = Math.hypot(74.7, 5.21), slope = face(-183.3, -2.32, 5.21 / length, 74.7 / length);
  const path = [[-183.3, -27], [-108.6, -27], [-108.6, -7.53], [-183.3, -2.32]];
  const frontWall = face(0, -27, 0, 1);
  m.box(-196, -108.6, 0, 33.2, -80.7, -27, stone, 'blrt');
  m.box(-196, -108.6, 0, 26.12, -27.12, -27, stone, 'f');
  m.box(-196, -108.6, 31.34, 33.2, -27.18, -27, stone, 'f');
  screen(m, frontWall, -196, -108.6, 26.12, 31.34, 0, 2.81, 5.22, -.24);
  m.box(-203.1, -193.6, 0, 33.2, -73.4, -32.7, stone);
  // 1층 남쪽 벽 위로 정면의 두 층이 앞으로 나온다.
  m.floor(path, 26.14, coping);
  m.slab(slope, 0, length, 0, 8.26, -4.03, -.18, stone, 'f');
  // 거울못 반대편에서도 수평 띠가 창과 겹치지 않도록 그 자리에는 유리를 깔지 않는다.
  for (const [a, b, lower, upper] of [
    [0, length, 8.26, 9.83], [0, 33.2, 9.83, 15.96], [72.1, length, 9.83, 15.96], [0, length, 15.96, 26.14],
  ]) screen(m, slope, a, b, lower, upper, 0, 2.08, 1.81, -.23);
  screen(m, face(-183.3, 0, -1, 0), -27, -2.32, 8.26, 26.14, -.125, 2.06, 1.81, -.23);
  m.box(-183.3, -180, 0, 8.26, -27, -2.32, stone, 'lt');
  m.slab(slope, 33.2, 72.1, 9.83, 15.96, -.74, .67, stone, 'flrtu');
  // 사진에서 왼쪽 끝이 밖으로 보이는 세 개의 흰 띠.
  const left = face(0, -23.39, 0, 1);
  m.box(-203.3, -183.3, 0, 32.81, -33.1, -23.4, stone, 'blrt');
  screen(m, left, -203.3, -183.3, .3, 32.78, .07, 1.92, 2.6);
  for (const y of [15.25, 20.43, 25.75]) m.slab(left, -203.3, -193.83, y, y + 1.8, -.08, .32, stone, 'flrtu');
  m.slab(left, -203.35, -201.62, 0, 33.1, -.09, .39, stone, 'flrt');
  if (!m.fine) return;
  const metal = '#85989a';
  for (let k = 0; k < 36; k++) {
    const a = k * length / 36;
    if (a < 33.2 || a > 72.1) panel(m, slope, a, a + .097, 8.34, 26.29, .28, metal, steel);
    else {
      panel(m, slope, a, a + .097, 8.34, 9.83, .28, metal, steel);
      panel(m, slope, a, a + .097, 15.96, 26.29, .28, metal, steel);
    }
    if ((k < 12 || (k > 18 && k < 24)) && k % 3 !== 0) {
      panel(m, slope, a + .12, a + 1.92, 20.96, 22.35, .16, '#162427', { rough: .2, metal: .32 });
    }
  }
  for (const y of [16.1, 21, 25.98]) panel(m, slope, 0, length, y, y + .17, .35, metal, steel);
  for (let k = 0; k < 18; k++) {
    const u = -195.95 + 4.96 * k;
    m.slab(frontWall, u, u + .17, 26.14, 31.39, 0, .26, stone, 'flrt');
  }
  m.slab(slope, .24, length, 26.11, 26.58, -.36, .1, coping, 'ftu');
  m.slab(frontWall, -195.2, -109.11, 26.11, 26.65, 0, .48, stone, 'ftu');
}

// 도서관 방향 계단을 올라선 자리. 사진 두 장에서 유리 여섯 칸의 모서리와 지붕선을 맞췄다.
function theater(m, stone, shade) {
  const x = -96.2, z = -68, f = face(x, z, 1, 0);
  const y = 12.16, head = y + 15.27, canopy = y + 5.53, panes = [0, 2.19, 4.89, 7.6, 10.3, 13.01, 14.4];
  const dull = m.finish('stone-large', '#b6afa1', .24, .31);
  // 안쪽 벽은 출입문 뒤에 두고 바깥 벽 끝과 처마 사이를 비운다.
  m.box(-108.6, x - .32, 0, head, -83.58, z, stone, 'brt');
  m.slab(f, 14.4, 15.58, y, head + .17, -.35, 1.247, stone, 'flrt');
  m.slab(f, 0, 15.58, 0, y, -.36, 7.83, stone, 'frt');
  const n = m.fine ? 33 : 5;
  for (let i = 0; i < n; i++) {
    const h = y - (y - court) * i / n;
    m.slab(f, 0, 15.58, 0, h, 7.83 + 12 * i / n, 7.83 + 12 * (i + 1) / n, stone, 'frt');
  }
  m.slab(f, 0, 15.58, 0, court, 19.83, 22.48, dull, 'frt');
  m.slab(f, 14.96, 15.61, y, y + .84, 1.247, 7.83, dull, 'flrt');
  m.slab(f, 0, 13.56, canopy, canopy + .414, -.12, 5.73, shade, 'flrtu');
  for (let i = 0; i < 6; i++) {
    const l = panes[i], r = panes[i + 1];
    panel(m, f, l, r, y, canopy, 0, ['#294d65', '#2f5162', '#295063'][i % 3], { ...clear, glow: i % 3 === 2 ? -.29 : -.55 });
    panel(m, f, l, r, canopy, head - 3.2, 0, ['#356281', '#447a92', '#3a6883'][i % 3], { ...clear, glow: i % 3 === 2 ? -1.1 : -.57 });
    panel(m, f, l, r, head - 3.2, head, 0, '#416789', { ...clear, glow: .48 });
    if (m.fine) panel(m, f, l - .04, l + .04, y, head, .068, '#839494', steel);
  }
  for (const u of [2.81, 8.36]) glassDoors(m, f, u, u + 3.98, y, 2.4, .12, 2, { steel: '#c1b499', glow: -.18 });
  if (!m.fine) return;
  for (let i = 0; i < 8; i++) {
    const a = 6.32 + .132 * i;
    const tint = ['#515860', '#6d7379', '#8e9293', '#9da0a0', '#737b7e', '#636b6c', '#515960', '#464e53'];
    panel(m, f, a, a + .133, y, head - 3.04, .046, tint[i], { ...steel, glow: -.16 });
  }
  for (let i = 0; i < 17; i++) {
    const v = head - .927 * i;
    panel(m, f, 0, 14.4, v - .065, v + .05, .099, '#2c414a', steel);
  }
  const text = { thick: .159, gap: .154, finish: { glow: 1.18, rough: .63 } };
  letters(m, f, '극장 용', 10.94, 25.91, .23, .853, '#fff6e4', text);
  letters(m, f, 'THEATER YONG', 8.24, 24.99, .23, .548, '#fff6e4', text);
  const mark = (a, b, c, d) => ribbon(m, m.on(f, a, b, .24), m.on(f, c, d, .24), .178, [1, 0, 0], '#fff8e6', { glow: 1.11 });
  for (const u of [8.34, 8.7, 9.06]) {
    mark(u + 1.31, 27.11, u + .38, 25.67);
    mark(u, 27.11, u + .57, 26.31);
  }
  const bottom = (u, w, h = 0) => m.on(f, u, canopy - .021 - h, w);
  solid(m, [bottom(0, .13), bottom(13.56, .13), bottom(13.56, 5.72), bottom(0, 5.72)], '#a18c7c', { rough: .55, glow: 1.17 }, [0, -1, 0]);
  for (let j = 0; j < 6; j++) {
    const w = .944 * j;
    ribbon(m, bottom(0, w, .021), bottom(13.56, w, .021), .022, [0, -1, 0], '#69716f', steel);
    if (j % 2 === 0) continue;
    for (let k = 0; k < 8; k++) {
      const a = .834 + k * 1.67;
      solid(m, [bottom(a, w, .026), bottom(a + .16, w, .026), bottom(a + .16, w + .16, .026), bottom(a, w + .16, .026)], '#fff1c6', { glow: 4.67 }, [0, -1, 0]);
    }
  }
  for (let i = 1; i < 16; i++) ribbon(m, bottom(i * .847, 0, .043), bottom(i * .847, 5.73, .043), .018, [0, -1, 0], '#606a6d', steel);
}

// 으뜸홀의 원은 열린마당 쪽으로 튀어나온다. 그 아래 유리문은 일자로 선다.
function rotunda(m, stone) {
  const r = 23.32, n = m.fine ? 27 : 9, a = Math.acos((-1.45 - east) / r) / n;
  const half = r * Math.sin(a), w = r * Math.cos(a);
  for (let i = 0; i < n; i++) {
    const theta = (2 * i + 1 - n) * a;
    const f = face(-1.45, -33.5, -Math.cos(theta), Math.sin(theta));
    panel(m, f, -half, half, court, 12.57, w, '#445b63', clear);
    panel(m, f, -half, half, 12.57, 28.5, w, ['#688487', '#587679', '#59767b'][i % 3], { ...clear, glow: i % 4 ? .56 : -.27 });
    if (!m.fine) continue;
    panel(m, f, -half - .05, -half + .05, 12.57, 28.5, w + .051, '#4d5559', steel);
    for (const h of [15.03, 17.54, 20.05, 22.56, 25.07, 27.58]) panel(m, f, -half, half, h, h + .115, w + .076, '#464d4d', steel);
    for (const h of [14.9, 27.75]) panel(m, f, -half - .02, half + .02, h, h + .24, w + .23, '#c0bfb5', steel);
  }
  const entry = face(-26.13, 0, -1, 0);
  m.box(-26.77, east, 10.41, 12.57, -54.17, -19.55, stone, 'flrtu');
  m.box(-26.77, east, court, 10.41, -20.67, -19.55, stone, 'flr');
  m.box(-26.77, east, court, 10.41, -54.17, -41.81, stone, 'blr');
  glassDoors(m, entry, -41.81, -20.67, court, 3.81, 0, 9, { tone: '#294653', steel: '#99abb0', glow: -.56 });
  if (m.fine) {
    letters(m, entry, '상설전시관', -35.9, 11.38, .68, .61, '#393a38', { thick: .13 });
    letters(m, entry, '특별전시실2', -32, 11.38, .68, .61, '#393a38', { thick: .13 });
    panel(m, entry, -32.31, -32.27, 11.13, 12.08, .69, '#4a433f');
  }
}

function plaza(m, stone, shade) {
  m.box(west, east, 0, court, -64.5, 0, stone);
  stairs(m, west, east, 0, 17, court, stone, 36);
  m.box(west, east, 28.5, top, -64.5, 0, stone, 'fbt');
  m.box(west, east, 28.5, 28.6, -64.5, 0, shade, 'u');
  const f = face(east, 0, -1, 0);
  // 천장 안쪽의 반사광과 조명 기구를 분리한다.
  const zones = m.fine ? 14 : 4;
  // 조명이 닿는 안쪽 계단과 양 끝의 옅은 돌마감.
  for (let i = 0; i < (m.fine ? 32 : 2); i++) {
    const n = m.fine ? 32 : 2;
    const a = -53.29 + 11.19 * i / n, b = a + 11.19 / n;
    const y = court + 5.56 * (n - i) / n;
    const p = (x, h, z) => [x, h, z];
    solid(m, [p(-61.8, y + .027, a), p(-26.78, y + .027, a), p(-26.78, y + .027, b), p(-61.8, y + .027, b)], '#d8d3c4', { rough: .7, glow: 1.31 }, [0, 1, 0]);
    panel(m, front, -61.8, -26.78, y - 5.56 / n, y + .027, b + .025, '#d6cbb8', { rough: .7, glow: -.68 });
  }
  solid(m, [[west, court + .038, -.08], [east, court + .038, -.08], [east, court + .038, -42.09], [west, court + .038, -42.09]], '#d6c5a7', { rough: .84, glow: 1.11 }, [0, 1, 0]);
  for (let j = 0; j < zones; j++) {
    const a = -64.49 * j / zones, b = -64.49 * (j + 1) / zones;
    const p = (x, z) => [x, 28.462, z];
    solid(m, [p(west, a), p(east, a), p(east, b), p(west, b)], '#aa7438', { rough: .63, glow: .59 + j * 1.15 / zones }, [0, -1, 0]);
  }
  m.slab(f, -64.5, 0, court, 28.5, -.66, -.65, shade, 'f');
  screen(m, f, -64.5, -52.92, court, 28.5, -.125, 2.9, 3.14, -.59);
  screen(m, f, -14.08, 0, court, 28.5, 0, 2.9, 3.14, -.59);
  rotunda(m, stone);
  // 뒤쪽 통로와 계단. 층별 안내도에서 보이는 두 번째 층까지 오른다.
  m.box(west, -26.78, court, 12.16, -64.5, -53.29, stone, 'brt');
  stairs(m, -61.8, -26.78, -53.29, 11.19, 5.56, stone, 32, court);
  m.box(-26.72, -25.55, 12.16, 28.5, -63.9, -62.5, stone);
  for (const x of [-61.77, -26.81]) {
    ribbon(m, [x, 13.07, -53.29], [x, 7.66, -42.1], .11, [0, 1, 0], '#919590', steel);
    if (m.fine) for (let i = 0; i < 9; i++) {
      const z = -53.29 + 11.19 * i / 8, y = 13.07 - 5.41 * i / 8;
      m.box(x - .06, x + .06, y - 1.14, y, z - .07, z + .07, shade);
    }
  }
  const library = face(west, 0, 1, 0);
  screen(m, library, .88, 57.6, court, 28.5, .12, 2.4, 2.57, -.52);
  glassDoors(m, library, 1.4, 17, court, 3.7, .28, 6);
  m.slab(library, .92, 8.4, 11.63, 12.2, .11, 3.7, shade, 'frltu');
  m.slab(library, 27.74, 57.58, 12.18, 22.64, .17, 3.72, stone, 'frltu');
  if (m.fine) {
    for (let u = -63; u <= -3; u += 6) if (u < -53 || u > -14) m.slab(f, u, u + .36, court, 28.48, .05, .53, shade, 'flr');
    for (let i = 1; i < 60; i++) {
      const x = west + i;
      if (i % 4) m.box(x, x + .065, 28.37, 28.5, -64.49, -.12, shade, 'lru');
    }
    for (let i = 1; i < 15; i++) {
      const x = west + i * 4;
      m.box(x, x + .13, 28.27, 28.51, -64.49, -.12, shade, 'lru');
      for (let z = -5; z > -64; z -= 6) crate(m, x - 1.42, x - .75, 28.13, 28.24, z, z + .35, '#fff3ca', { glow: 4.7 });
    }
  }
}

export function nationalMuseum(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-large', '#d8d2c7', .15, .21), coping = m.finish('metal-roof', '#6b7377', .23, .25);
  const shade = m.finish('metal-cassette', '#4d5258', .2, .18);
  exhibition(m, stone, coping);
  plaza(m, stone, shade);
  // 극장 왼쪽 석벽은 외벽의 위쪽보다 10m 북쪽으로 나온다.
  m.box(-108.6, west, 0, top, -57.6, 0, stone, 'fblt');
  m.box(-108.6, west, 0, 29.23, -68, -57.6, stone, 'blrt');
  m.box(west - 1.1, west, 0, court, -57.6, 0, stone, 'r');
  m.box(west - .3, west, court, 28.5, -57.6, 0, stone, 'r');
  westWing(m, stone, coping);
  theater(m, stone, shade);
  roof(m, stone, coping);
  return m.build('National Museum of Korea');
}
