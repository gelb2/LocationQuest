// 정본: [신세계 더 헤리티지](../../../../../../design/landmarks/MODERN-CANON.md#신세계-더-헤리티지)
// 옛 조선저축은행. GIS 11140000120100의 사다리꼴 대지와 남쪽 연결부, 북쪽 원판석 다섯을 따로 잰다.
import { Mason } from '../mason.js';
import { letters } from '../letters.js';
import { belt, cover, edges, holesAt, metal, painted, sheet, skylight, wall, wing } from './parts-modern.js';

const ring = [[4.05, -36.78], [8.2, -36.28], [8.16, -35.56], [16.44, -34.25], [16.5, -34.68], [17.1, -35.59], [18.36, -35.4], [18.64, -34.29], [19.3, -34.2], [18.84, -32.16], [34.18, -30.19], [34.64, -32.07], [48.25, -29.9], [48.61, -31.03], [51.44, -30.29], [41.26, 0], [0, -5.04]];
// 옥상의 벽은 옛 은행의 돌 외벽보다 2m가량 물러선다. 남동 모서리는 둥글다.
const attic = [[1.6, -7.25], [33.35, -3.65], [34.45, -12.87], [35.45, -20.46], [47.38, -19.4],
  [50.1, -27], [34.47, -29], [32.16, -11], [16.6, -12.64], [18.63, -30.2], [14.94, -30.76],
  [14.9, -34.7], [5.2, -35.69], [4.36, -26.12], [6.24, -25.51], [5.8, -22.4], [3.91, -22.7]];
const east = [[4.68, -35.34], [14.66, -34.44], [14.29, -28.65], [13.96, -27.48],
  [13.2, -26.24], [12.12, -25.29], [10.88, -24.7], [9.59, -24.47], [4.02, -25.08]];

// 북쪽 사진에서 보이는 유리방. 항공 사진의 남쪽 채광부 위에 검은 틀 여섯 칸을 맞춘다.
function glassRoom(m, white, trim, green) {
  const posts = m.finish('metal-cassette', '#343537', .18, .16);
  const room = [[18.94, -23.12], [32.45, -21.55], [33.26, -28.48], [19.74, -30.05]];
  wing(m, room, 27.06, 32.14, posts, '#667771', { cap: posts, lip: .19 });
  const { f, length } = edges(room)[0];
  m.leaf(f, [[0, 28.14], [length, 28.14], [length, 31.85], [0, 31.85]].map(p => [...p, .085]),
    '#645a4f', { rough: .14, metal: .3, glow: .97 });
  for (let i = 0; i <= 6; i++) {
    const x = length * i / 6;
    m.slab(f, x - .092, x + .092, 27.43, 32.07, .03, .155, posts, 'flr');
    if (m.fine) {
      m.slab(f, x - .06, x + .06, 32.13, 32.2, -6.8, 0, posts, 'flrt');
      m.slab(f, x - .03, x + .03, 28.09, 28.72, .44, .52, trim, 'flrt');
    }
  }
  m.slab(f, 0, length, 28.07, 28.19, 0, .71, trim, 'flrtu');
  m.slab(f, 0, length, 31.79, 32.19, 0, .3, posts, 'flrtu');
  // 화단은 정면 창 앞을 비우고 지붕 뜰의 가장자리를 따라 꺾인다.
  for (const [a, b, d] of [[-.95, .35, 9.2], [12.34, 13.39, 9.19]]) {
    m.slab(f, a, b, 27, 28.76, .64, d, white, 'flrt');
    m.slab(f, a + .03, b - .03, 28.75, 29.51, .7, d - .09, green, 'flrt');
    if (m.fine) for (let k = 0; k < 16; k++) {
      const x = .74 + .52 * k;
      m.slab(f, a + .12, b - .12, 29.46, 29.68 + .17 * Math.cos(7.1 * k), x, x + .52, green, 'flrt');
    }
  }
}

function court(m, white, trim) {
  wing(m, attic, 26.94, 28.87, white, '#d1d1c7', { cap: trim, lip: .25 });
  wing(m, east, 26.95, 29.08, white, '#e5e4d9');
  const paving = m.finish('stone', '#b69b7d', .18, .25);
  const green = m.finish('concrete', '#506345', .23, .33);
  m.box(16.44, 33.1, 26.93, 27.1, -23.37, -10.6, paving);
  m.box(16.6, 20.73, 27.05, 27.49, -21.1, -15.04, green);
  m.box(26.5, 30.84, 27.05, 27.52, -18.7, -11.93, green);
  glassRoom(m, white, trim, green);
  skylight(m, 5.46, 15.76, -21.54, -17.22, 28.83, 29, white, { nx: 5, nz: 3, color: '#283d44' });
  m.box(39.5, 45.3, 28.84, 29.12, -25.8, -22.23, trim);
  if (!m.fine) return;
  // 흰 지붕에 바둑판무늬 네 벌. 지붕과 평행한 칸마다 윗면 두 삼각형만 쓴다.
  for (const x of [7.75, 14.67, 21.6, 28.55]) {
    const z = -10.5 + x * .115;
    const point = (i, j) => [x + i * .88 - j * .1, 28.95, z + j * .88 + i * .1];
    for (let i = -2; i < 2; i++) for (let j = -2; j < 2; j++) {
      sheet(m, [point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1)],
        (i + j) % 2 ? '#efede2' : '#3a4739', metal);
    }
  }
  // 동쪽 격자 앞에 나란한 흰 설비와 서쪽 설비 구획.
  for (const [x, z, w, d] of [[5, -16.75, 5.5, 1.6], [10.84, -16.2, 4.7, 1.62], [35.5, -19.7, 4.9, 1.3], [36, -11.75, 4.2, 1.42], [35.8, -8.95, 3.3, 1.5]]) {
    const bottom = x < 20 ? 28.83 : 26.93;
    m.box(x, x + w, bottom, bottom + (x < 20 ? .27 : 1.04), z, z + d, trim);
  }
}

function medallion(m, f, u, y, stone, relief) {
  const curve = r => Array.from({ length: 25 }, (_, i) => {
    const a = i * Math.PI / 12;
    return [u + Math.cos(a) * r, y + Math.sin(a) * r];
  });
  m.sheet(f, curve(.67).slice(0, -1).map(p => [...p, .21]), relief);
  m.band(f, curve(.64), .29, curve(.79), .16, stone);
  m.band(f, curve(.54), .22, curve(.64), .29, stone);
}

// 기둥 네 개는 벽에 반쯤 묻힌 원기둥이다. 세로 홈은 실제 단면을 파고 상부를 조금 좁힌다.
function fluted(m, f, u, stone, trim) {
  const rings = [[.05, 1.22], [1.12, 1.22], [1.23, 1.1], [1.42, 1.16], [1.58, 1.02],
    [20.93, .91], [21.05, .99], [21.17, .96], [21.39, 1.21], [21.59, 1.23]];
  const n = m.fine ? 36 : 6;
  const point = ([y, r], i, groove) => {
    const a = i * Math.PI / n;
    const q = groove && i % 3 ? r - .061 : r;
    return [u + q * Math.cos(a), y, q * Math.sin(a) - .018];
  };
  for (const j of (m.fine ? [1, 2, 3, 4, 5, 6, 7, 8, 9] : [5])) {
    const [a, b] = m.fine ? [rings[j - 1], rings[j]] : [rings[0], rings.at(-1)];
    for (let i = 0; i < n; i++) {
      const p = (r, k) => point(r, k, m.fine && (r === rings[4] || r === rings[5]));
      const t = Math.PI * (i + .5) / n;
      m.sheet(f, [p(a, i), p(a, i + 1), p(b, i + 1), p(b, i)], j === 5 ? stone : trim,
        [Math.cos(t), (a[1] - b[1]) / (b[0] - a[0]), Math.sin(t)]);
    }
  }
  m.slab(f, u - 1.31, u + 1.31, 21.57, 22.01, 0, 1.35, trim, 'flrtu');
}

function northFace(m, { f, length }, stone, trim, dark) {
  const c = 20.36, pitch = 6.04;
  const middle = [-2, -1, 0, 1, 2].map(k => c + k * pitch);
  const tall = { y0: 1.34, y1: 6.32, w: 3.11, bars: [2, 1] };
  const top = [{ y0: 9.13, y1: 12.16 }, { y0: 13.67, y1: 16.57 }, { y0: 18.41, y1: 21.22 }]
    .map(row => ({ ...row, w: 2.92, bars: [2, 2] }));
  const lights = holesAt(middle, [tall, ...top]);
  const door = lights.find(h => h.y0 === tall.y0 && h.u0 < c && h.u1 > c);
  Object.assign(door, { y0: .045, y1: 6.88, tone: '#425052', door: true, bars: [3, 2] });
  wall(m, f, 0, length, -1.3, 26.98, stone, [...lights, ...holesAt([3.76, 37.81], [
    { y0: 2.31, y1: 6.78, w: 1.08, bars: [0, 1] }, { y0: 9.28, y1: 12.12, w: .98, bars: [0, 2] },
    { y0: 13.9, y1: 16.5, w: .96, bars: [0, 2] }, { y0: 19.14, y1: 20.4, w: 1.17, bars: [0, 0] },
  ])], { depth: .34, frame: '#242729', glass: '#8faab1', rooms: 'glass', sill: m.fine ? trim : undefined, seed: 1935 });
  // 5칸 사이의 붙임기둥. 홈마다 안쪽 벽과 양옆 모서리에 빛이 따로 닿는다.
  for (let i = 0; i <= middle.length; i++) {
    const u = c + (i - 2.5) * pitch;
    if (i && i < middle.length) {
      fluted(m, f, u, stone, trim);
      continue;
    }
    m.slab(f, u - .66, u + .66, .07, 21.81, 0, .19, stone, 'flr');
    if (!m.fine) continue;
    for (const [y0, y1, r, w] of [[.07, 1.13, 1.42, .86], [1.13, 1.54, 1.25, .69], [21.07, 21.42, 1.18, .75], [21.42, 22.14, 1.39, .93]]) {
      m.slab(f, u - r, u + r, y0, y1, 0, w, trim, 'flrtu');
    }
  }
  m.slab(f, c - 1.76, c + 1.76, 6.64, 7.25, 0, .37, trim, 'flrtu');
  if (!m.fine) return;
  const steel = m.finish('metal-cassette', '#303231', .26, .31);
  for (const h of lights) {
    const bars = h.bars[0];
    if (!h.door) {
      m.slab(f, h.u0 - .091, h.u1 + .091, h.y0 - .207, h.y0 - .156, -.29, .182, stone, 'flrtu');
      for (const u of [h.u0, h.u1]) m.slab(f, u - .066, u + .066, h.y0 - .102, h.y1, 0, .059, trim, 'flr');
    } else {
      for (const sign of [-1, 1]) {
        m.slab(f, c + sign * .16 - .031, c + sign * .16 + .031, 1.011, 2.56, -.311, -.128, dark, 'flrtu');
        for (const h of [1.01, 2.37]) m.slab(f, c + sign * .16 - .05, c + sign * .16 + .05, h, h + .127, -.351, -.112, steel, 'flrtu');
      }
    }
    for (let i = 0; i <= bars + 1; i++) {
      const x = h.u0 + i * (h.u1 - h.u0) / (bars + 1);
      m.slab(f, x - .071, x + .071, h.y0, h.y1, -.311, -.193, steel, 'flr');
    }
    for (let i = 0; i <= h.bars[1] + 1; i++) {
      const v = h.y0 + i * (h.y1 - h.y0) / (h.bars[1] + 1);
      m.slab(f, h.u0, h.u1, v - .055, v + .055, -.27, -.19, steel, 'ftu');
    }
  }
  for (const u of middle) {
    medallion(m, f, u, 23.85, trim, dark);
    for (const y of [7.39, 12.89, 17.45]) {
      m.slab(f, u - 1.51, u + 1.51, y - .49, y + .49, 0, .07, trim, 'flrtu');
      m.slab(f, u - 1.35, u + 1.35, y - .37, y + .37, .07, .13, stone, 'flrtu');
    }
    if (u !== c) {
      const edge = (a, y, w) => [u + a, y, w];
      m.sheet(f, [edge(-1.57, 6.31, .03), edge(1.57, 6.31, .03), edge(1.57, 5.65, 1.19), edge(-1.57, 5.65, 1.19)], trim, [0, 1, .53]);
      m.slab(f, u - 1.57, u + 1.57, 5.48, 5.65, 1.13, 1.19, trim, 'flru');
      m.sheet(f, [edge(-1.57, 6.255, .03), edge(1.57, 6.255, .03), edge(1.57, 5.595, 1.19), edge(-1.57, 5.595, 1.19)], stone, [0, -1, -.53]);
      for (const s of [-1, 1]) {
        const a = 1.57 * s;
        m.sheet(f, [edge(a, 6.31, .03), edge(a, 5.65, 1.19), edge(a, 5.59, 1.19), edge(a, 6.25, .03)], stone, [s, 0, 0]);
        m.parts.bar(m.place(m.on(f, u + a, 5.18, -.006)), m.place(m.on(f, u + a, 5.528, 1.143)), .033, '#57574f', { ...metal, sides: 7 });
      }
      for (let k = -2; k <= 2; k++) {
        const a = k * .52;
        m.sheet(f, [edge(a - .014, 6.319, .028), edge(a + .014, 6.319, .028), edge(a + .014, 5.66, 1.19), edge(a - .014, 5.66, 1.19)], stone, [0, 1, .53]);
      }
    }
  }
  letters(m, f, 'SHINSEGAE', .89, 23.61, .11, .806, '#2d2c27', { gap: .137, thick: .134, finish: metal });
  letters(m, f, 'CHANEL', c - 1.05, 6.73, .415, .43, '#39372f', { gap: .14, finish: metal });
}

function southDoor(m, { f, length }, dark, panel) {
  const black = m.finish('metal-cassette', '#191918', .18, .22), c = length / 2;
  const top = 26.98;
  wall(m, f, 0, length, -1.3, top, panel,
    [{ u0: .55, u1: length - .55, y0: .035, y1: 5.52, bars: [6, 0], door: true }],
    { glass: '#1a2122', frame: '#0b0c0d', depth: .75 });
  for (const [u, v] of [[0, .41], [length - .41, length]]) m.slab(f, u, v, 0, top, -.17, 2.02, black, 'flrt');
  // 두 건물 사이에 낀 흰 철판과 이음새 세 칸. 맨 아래는 검은 차양을 길게 뺀다.
  const dx = (length - .88) / 3;
  for (let j = 0; j <= 3; j++) {
    const u = .44 + j * dx;
    m.slab(f, u - .051, u + .051, 5.52, top, 0, .09, black, 'flr');
  }
  for (const y of [5.53, 14.52, 26.7]) m.slab(f, .4, length - .4, y - .076, y + .076, 0, .16, black, 'flrtu');
  for (const u of [c - 4.62, c + 4.62]) {
    for (const w of [.38, 6.31]) {
      m.slab(f, u - .26, u + .26, -.77, 6.67, w - .27, w + .27, black, 'flr');
      m.sheet(f, [[u - .26, -.77], [u + .26, -.77], [u + .26, 6.67], [u - .26, 6.67]].map(p => [...p, w - .27]), black, [0, 0, -1]);
    }
  }
  m.slab(f, c - 5.42, c + 5.42, 6.44, 7.13, -.3, 6.94, black, 'flrtu');
  m.slab(f, c - 5.71, c + 5.71, 6.33, 6.51, -.21, 7.24, black, 'flrtu');
  if (!m.fine) return;
  m.slab(f, c - 3.52, c + 3.52, 7.11, 7.97, 6.67, 6.79, panel, 'flrtu');
  m.sheet(f, [[c - 3.52, 7.11], [c + 3.52, 7.11], [c + 3.52, 7.97], [c - 3.52, 7.97]].map(p => [...p, 6.67]), panel, [0, 0, -1]);
  letters(m, f, 'SHINSEGAE', c - 3.1, 7.15, 6.854, .797, '#141516', { gap: .16, finish: painted });
  for (const y of [9.88, 21.8]) m.slab(f, .44, length - .44, y, y + .039, 0, .034, dark, 'f');
  m.slab(f, c - 2.82, c + 2.82, .05, 4.8, -.67, .38, black, 'flr');
  for (let j = -1; j <= 1; j++) {
    const u = c + j * 1.78;
    m.leaf(f, [[u - .828, .11], [u + .828, .11], [u + .828, 4.59], [u - .828, 4.59]].map(p => [...p, .42]),
      '#222a2c', { rough: .14, metal: .3 });
  }
}

// 개관 야경에 보이는 서쪽 벽. 북쪽에서 남쪽으로 갈수록 대지 경계가 벌어진다.
function westFace(m, { f, length }, stone, trim, dark) {
  const centres = [3.49, 9.52, 15.54, 21.56], pilasters = [4.93, 10.93, 16.92, 22.98];
  const holes = centres.flatMap((u, i) => {
    const slim = i === 0 || i === 3, w = slim ? 1.43 : 2.68;
    const upper = [[9.13, 12.16], [13.67, 16.57], [18.41, 21.22]]
      .map(([y0, y1]) => ({ y0, y1, w, bars: [slim ? 0 : 2, 2] }));
    const foot = i === 1
      ? { y0: .068, y1: 4.7, w: 2.59, door: true, bars: [1, 1] }
      : { y0: 1.22, y1: 5.69, w, bars: [slim ? 0 : 2, 1] };
    return holesAt([u], [foot, ...upper]);
  });
  const small = [[.91, 3.44], [5.29, 8.35], [9.64, 12.74], [14.07, 17.03], [18.8, 20.84]];
  holes.push(...holesAt([26.97, 28.82], small.map(([y0, y1], i) =>
    ({ y0, y1, w: 1, bars: [0, 1], pane: 'rear-' + i }))));
  wall(m, f, 0, length, -1.3, 26.98, stone, holes, { depth: .206, sill: trim, frame: '#3b3530', glass: '#65818b', seed: 1940 });
  for (const u of pilasters) {
    m.slab(f, u - .49, u + .49, .042, 21.86, 0, .35, stone, 'flr');
    if (!m.fine) continue;
    for (const [y, a, h] of [[.054, .635, .54], [.563, .586, .226], [21.28, .571, .266], [21.53, .696, .312]]) {
      m.slab(f, u - a, u + a, y, y + h, .066, a - .074, trim, 'flrtu');
    }
  }
  if (!m.fine) return;
  for (const [i, u] of centres.entries()) {
    const w = (i === 0 || i === 3) ? .699 : 1.278;
    medallion(m, f, u, 23.85, trim, dark);
    for (const [y, h] of [[6.39, 2.08], [12.44, .95]]) {
      m.slab(f, u - w, u + w, y, y + h, 0, .077, dark, 'flrtu');
      m.slab(f, u - w + .087, u + w - .087, y + .081, y + h - .082, .048, .105, stone, 'flrtu');
    }
    for (const h of [5.72, 12.16, 16.57, 21.22]) {
      m.slab(f, u - w - .22, u + w + .22, h, h + .163, -.028, .189, trim, 'flrtu');
    }
  }
  const c = centres[1];
  m.slab(f, c - 1.4, c + 1.4, 4.63, 5.216, -.16, .207, dark, 'flrtu');
  for (const y of [4.28, 4.56]) m.slab(f, c - 1.36, c + 1.36, y, y + .1, -.189, .28, trim, 'flrtu');
  m.slab(f, c - 1.59, c + 1.59, -.29, .153, -.06, .592, trim, 'flrt');
}

function endFace(m, e, stone, trim) {
  const { i, length, f } = e;
  const pair = u => [u - .63, u + .63];
  const starts = i === 16 ? [9, ...pair(16.85), ...pair(22.91), 28.62] : i === 11 ? [6.1, 9.28, 12.43] : pair(3.24);
  const upper = [[7.65, 10.22], [11.99, 14.5], [16.42, 18.88], [20.81, 22.18]];
  const holes = holesAt(starts, upper.map(([y0, y1]) => ({ y0, y1, w: 1, bars: [1, 1] })));
  if (i === 16) {
    holes.push(...holesAt(starts, [{ y0: 1.46, y1: 5.75, w: 1.12, bars: [1, 1] }]));
  } else if (i === 11) {
    holes.push(...holesAt([6.1, 9.28], [{ y0: 1.78, y1: 5.05, w: 1.1, bars: [0, 1] }]));
  } else holes.push({ u0: 5, u1: 7.86, y0: .03, y1: 4.78, door: true, bars: [1, 0] });
  wall(m, f, 0, length, -1.3, 26.98, stone, holes, { depth: i === 16 ? .114 : .23, frame: '#292822', sill: trim, glass: '#647378' });
}

export function shinsegaeHeritage(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-large', '#e0ded5', .2, .24), trim = m.finish('stone', '#e9e5db', .18, .26);
  const dark = m.finish('concrete', '#a29e92', .22, .34), white = m.finish('panel', '#e5e3db', .15, .2);
  for (const e of edges(ring)) {
    if (e.i === 15) northFace(m, e, stone, trim, dark);
    else if (e.i === 9) southDoor(m, e, dark, white);
    else if (e.i === 14) westFace(m, e, stone, trim, dark);
    else if ([16, 11, 2].includes(e.i)) endFace(m, e, stone, trim);
    else m.slab(e.f, 0, e.length, -1.3, 26.98, 0, 0, stone, 'f');
    if (m.fine && e.i !== 9 && e.length > 5) {
      const n = Math.floor(e.length / .56);
      for (let j = 0; j < n; j++) {
        const u = (j + .5) * e.length / n;
        m.slab(e.f, u - .12, u + .12, 25.58, 26.29, 0, .55, trim, 'flru');
      }
    }
  }
  const exceptGate = e => e.i === 9;
  belt(m, ring, -1.3, .04, .12, dark);
  belt(m, ring, 21.84, 22.23, .41, trim, exceptGate);
  belt(m, ring, 22.39, 22.56, .23, trim, exceptGate);
  belt(m, ring, 25.54, 25.75, .41, trim, exceptGate);
  belt(m, ring, 26.26, 26.77, .74, trim, exceptGate);
  belt(m, ring, 26.78, 27.34, .28, stone, exceptGate, 26.98);
  cover(m, ring, 26.98, '#8d9486');
  court(m, white, trim);
  return m.build('Shinsegae The Heritage');
}
