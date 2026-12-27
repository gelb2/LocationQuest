// 정본: [근대 건물과 관광코스의 곳](../../../../../../design/landmarks/MODERN-CANON.md#서울시립미술관-서소문본관)
// 서울시립미술관 서소문본관(옛 대법원 청사, 1928년의 정면을 남기고 2002년 새로 지음). 갈색 타일 3층, 가운데 솟은 아치창 넷, 세 아치 돌 현관.
// 윤곽은 대장 11140000034050, 정면(북)은 위키미디어 공용 Seoul Museum of Art (2014).jpg. 뒤쪽 새 건물은 항공 사진의 평지붕만 근거이고 벽은 사진 없음.
import { Mason, face } from '../mason.js';
import { letters } from '../letters.js';
import { voussoirs } from './relief-modern.js';
import { balusters, belt, column, cover, edges, holesAt, opening, skylight, stairs, wall, walls, wing } from './parts-modern.js';

// 옛 정면 뒤의 유리 지붕과 전시동은 항공 사진에서 경계가 갈리는 곳마다 나누었다.
const old = [[4.7, -9.5], [67.7, -9.5], [67.7, -15.6], [4.7, -15.6]];
const east = [[0, -7.8], [4.7, -8.25], [4.7, -15.6], [29, -15.6], [29, -52], [26.36, -52], [26.4, -48.6], [6.5, -48.2], [7, -24.6], [6, -18.1], [2, -17.6], [2, -15.8], [0, -15.7]];
const core = [[29, -15.6], [45.1, -15.6], [45.1, -55.6], [29, -54.85]];
const west = [[45.1, -15.6], [67.7, -15.6], [67, -50.16], [45.1, -49.5]];
const annex = [[78.65, -14.7], [102.9, -15.6], [102.8, -18.5], [104, -18.7], [104, -26.4], [102.7, -26.4], [102.65, -31.5], [84.55, -28.9], [84.4, -32.4], [76.2, -32.2], [76.3, -27.55], [78.5, -27.55]];
const link = [[67.5, -20.6], [78.6, -20.8], [78.6, -27.6], [74.3, -27.6], [74.3, -26], [67.36, -26.3]];

const c = 38.3, front = face(0, -9.5, 0, 1);
const arc = (x, y, r, n = 16) => Array.from({ length: n + 1 },
  (_, j) => [x + r * Math.cos(Math.PI * j / n), y + r * Math.sin(Math.PI * j / n)]);

// 각 아치의 안쪽, 물매, 바깥 줄눈을 따라 돌과 그림자를 잇는다.
function moulding(m, f, x, y, r, stone, rim) {
  const path = k => arc(x, y, r + k);
  for (const [a, b, wa, wb, finish] of [
    [0, .08, .013, .16, rim], [.08, .15, .16, .21, stone],
    [.15, .24, .21, .08, rim], [.24, .36, .08, .145, stone], [.36, .4, .145, .02, rim],
  ]) m.band(f, path(a), wa, path(b), wb, finish);
}

// 가는 둥근 창을 한 줄 놓은 듯한 돌 처마.
function frieze(m, f, a, b, y, n, material, recess) {
  const width = (b - a) / n, r = width * .4;
  m.slab(f, a, b, y + r, y + r + .21, 0, .24, material, 'flrtu');
  if (!m.fine) return;
  for (let i = 0; i < n; i++) {
    const u = a + width * (i + .5);
    m.sheet(f, opening(u - r, u + r, y - .06, y + r, r, 6).map(p => [...p, .035]), recess);
    m.band(f, arc(u, y, r, 6), .17, arc(u, y, r + .08, 6), .16, material);
    m.slab(f, u - r - .051, u - r + .016, y - .135, y, 0, .14, material, 'flru');
  }
}

function formerCourt(m, tile, dark, stone, trim) {
  const sash = { frame: '#38342e', glass: '#78878c', depth: .189 };
  const rows = [{ y0: 1.18, y1: 4, w: .88, arch: .44, bars: [1, 2] },
    { y0: 5.73, y1: 8.51, w: .92, bars: [1, 2] }, { y0: 10.33, y1: 13.13, w: .94, bars: [1, 2] }];
  for (const [a, b, first, gap] of [[4.7, 30.7, 8.96, 4.62], [45.9, 67.7, 47.14, 4.32]]) {
    const centres = Array.from({ length: 5 }, (_, k) => first + gap * k).flatMap(u => [u, u + 1.78]);
    wall(m, front, a, b, -1, 15.2, tile, holesAt(centres, rows), { ...sash, seed: a });
    if (m.fine) for (const u of centres) {
      m.band(front, arc(u, 3.56, .45, 8), .14, arc(u, 3.56, .62, 8), .05, dark);
      m.slab(front, u - .49, u + .49, 1.07, 1.19, 0, .12, stone, 'flrtu');
    }
    frieze(m, front, a, b, 14.87, Math.round((b - a) / .46), tile, dark);
  }
  walls(m, old, -1, 15.2, tile, { skip: e => e.nz > .9 });
  belt(m, old, -1, .8, .18, stone);
  belt(m, old, 5.01, 5.19, .12, dark);
  belt(m, old, 14.44, 14.58, .17, dark);
  belt(m, old, 15.2, 15.88, .32, trim, undefined, 15.2, e => e.i === 3);
  // 중앙부 4개 아치와 하단 네모창은 수직으로 맞춘다.
  const f = face(0, -8.8, 0, 1);
  const centres = [-3.6, -1.2, 1.2, 3.6].map(v => c + v);
  wall(m, f, 30.7, 45.9, -1, 18.6, tile, holesAt(centres, [
    { y0: 7.19, y1: 9.49, w: 1.48, bars: [1, 2] },
    { y0: 11.57, y1: 15.46, w: 1.49, arch: .745, bars: [3, 5] },
  ]), { ...sash, depth: .31, glass: '#b4c4c7', seed: 4 });
  for (const x of [30.7, 45.9]) {
    const s = x < c ? -1 : 1;
    m.poly([[x, -1, -9.5], [x, -1, -8.8], [x, 15.2, -8.8], [x, 15.2, -9.5]], tile, [s, 0, 0]);
    m.slab(f, x - .11, x + .11, 7.4, 16.36, -.75, .12, dark, 'flrt');
    m.slab(f, x - .53, x + .53, 15.89, 16.53, -.75, .22, trim, 'flrtu');
  }
  m.box(30.7, 45.9, 15.2, 18.6, -15.6, -8.8, tile, 'blr');
  cover(m, [[30.7, -15.6], [45.9, -15.6], [45.9, -8.8], [30.7, -8.8]], 18.6, '#64645c');
  if (m.fine) {
    for (const x of centres) {
      moulding(m, f, x, 14.715, .745, trim, stone);
      const cap = (a, b, y, h) => [[x - a, y], [x + a, y], [x + b, y + h], [x - b, y + h]];
      m.plate(f, cap(.104, .166, 15.36, .55), [], .31, trim, { rim: .32 });
      for (const s of [-1, 1]) {
        const u = x + s * .68;
        m.slab(f, u - .068, u + .068, 11.57, 14.71, -.26, -.087, dark, 'flr');
        m.slab(f, u - .147, u + .147, 11.04, 11.44, -.012, .44, stone, 'flru');
        m.slab(f, u - .203, u + .203, 11.31, 11.44, .11, .51, trim, 'flrtu');
      }
      m.slab(f, x - .98, x + .98, 11.36, 11.59, 0, .52, dark, 'flrtu');
      balusters(m, f, x - .86, x + .86, 11.16, .28, stone, { pitch: .27, w0: .19, w1: .48 });
      m.slab(f, x - .92, x + .92, 9.49, 9.61, 0, .24, stone, 'flrtu');
      for (let j = 1; j <= 6; j++) {
        const a = Math.PI * j / 7;
        m.parts.bar(m.place(m.on(f, x, 14.67, -.23)), m.place(m.on(f, x + .72 * Math.cos(a), 14.71 + .72 * Math.sin(a), -.23)), .047, '#282722', { sides: 4 });
      }
    }
    for (const u of [-4.8, -2.4, 0, 2.4, 4.8].map(v => c + v)) {
      for (const d of [-.138, .138]) column(m, u + d, -8.64, 11.58, 14.72, .12, trim, { sides: 8 });
      m.slab(f, u - .31, u + .31, 14.26, 14.53, 0, .38, stone, 'flrtu');
    }
  }
  m.slab(f, 31.69, 44.91, 17.31, 17.42, 0, .27, trim, 'flrtu');
  frieze(m, f, 31.6, 45, 17.79, 26, tile, dark);
  m.slab(f, 31.5, 45.1, 18.46, 18.8, -.3, .39, trim, 'flrtu');
  cover(m, old, 15.25, '#7d8079');
}

// 건물을 정면에서 봤을 때 오른쪽의 경사로는 광장 쪽으로 휘어 내려간다.
function westRamp(m, stone, darker) {
  const steps = m.fine ? 14 : 3;
  const at = (t, v, lift = 0) => {
    const a = .57 * t;
    return [46.064 + Math.sin(a) * (16.62 - v), .487 - t * .642 + lift, -4.62 + 16.62 - Math.cos(a) * (16.62 - v)];
  };
  const low = pt => [pt[0], -1.02, pt[2]];
  for (let j = 0; j < steps; j++) {
    const t = j / steps, q = (j + 1) / steps;
    m.poly([at(t, -2.104), at(q, -2.104), at(q, 2.104), at(t, 2.104)], stone, [0, 1, 0]);
    for (const sign of [-1, 1]) {
      const a = 2.104 * sign, b = 2.373 * sign;
      const p = at(t, b, .165), r = at(q, b, .165);
      m.poly([p, r, low(r), low(p)], stone, [0, 0, sign]);
      m.poly([p, r, at(q, a, .165), at(t, a, .165)], stone, [0, 1, 0]);
      if (m.fine) m.poly([at(q, a), at(t, a), at(t, a, .165), at(q, a, .165)], darker, [0, 0, -sign]);
    }
    if (m.fine && j > 0) {
      m.poly([at(t, -2, .012), at(t, 2, .012), at(t + .002, 2, .012), at(t + .002, -2, .012)], darker, [0, 1, 0]);
    }
  }
}

function entrance(m, stone, trim, white, dark) {
  const f = face(0, 0, 0, 1), doors = [34.1, 38.3, 42.5], spring = 3.12;
  const frontWall = [[30.5, -.8], [46.1, -.8], [46.1, 7.31], [30.5, 7.31]];
  const openings = doors.map(x => opening(x - 1.67, x + 1.67, .48, spring + 1.67, 1.67, m.fine ? 16 : 6));
  m.plate(f, frontWall, openings, 0, stone, { depth: 1.42, rim: 1.42, back: true });
  // 옆 아치 두 곳은 서로 마주 본다. 유리문을 안쪽에 두어 동서로 통하는 길을 남긴다.
  for (const s of [-1, 1]) {
    const side = face(c + s * 7.8, -4.62, s, 0);
    const a = s < 0 ? -4.21 : -3.2, b = s < 0 ? 3.2 : 4.21;
    m.plate(side, [[a, -.8], [b, -.8], [b, 7.31], [a, 7.31]],
      [opening(-2.09, 2.09, .48, spring + 2.09, 2.09, m.fine ? 16 : 6)], 0, stone, { depth: 1.12, back: true });
    frieze(m, side, a - (s > 0 ? 1.42 : 0), b + (s < 0 ? 1.42 : 0), 6.78, 20, white, dark);
    m.slab(side, a - (s > 0 ? 1.42 : 0), b + (s < 0 ? 1.42 : 0), 7.18, 7.4, 0, .26, trim, 'flrtu');
    m.box(c + s * 7.8 - .74, c + s * 7.8 + .74, -.48, 1.01, -.02, 3.67, white);
    if (m.fine) {
      moulding(m, side, 0, spring, 2.09, trim, white);
      voussoirs(m, side, 0, spring, .003, 2.21, 2.21, .137, .204, white, { stones: 29, joint: .018, key: .094 });
      for (const k of [-2.39, -2.17, 2.17, 2.39]) {
        const [x, , z] = m.on(side, k, 0, .055);
        column(m, x, z, .48, spring, .105, white, { sides: 9 });
      }
    }
  }
  const inner = face(0, -7.56, 0, 1);
  wall(m, inner, 31.61, 44.99, .24, 6.8, white, holesAt(doors, [
    { y0: .5, y1: 4.76, w: 3.55, door: true, bars: [3, 1] },
  ]), { depth: .19, glass: '#64736e', frame: '#ae976f' });
  if (m.fine) for (const x of doors) {
    for (const dx of [-1.63, -.78, .78, 1.63]) {
      m.slab(inner, x + dx - .05, x + dx + .05, .5, 4.74, -.19, -.021, dark, 'flr');
    }
    m.slab(inner, x - 1.77, x + 1.77, 3.26, 3.39, -.18, .043, stone, 'flru');
  }
  m.box(30.5, 46.1, -.78, .485, -8.8, -.01, stone, 't');
  m.box(31.6, 45, 6.77, 7.28, -8.84, -1.38, white, 'fu');
  stairs(m, face(c - 7.8, -4.62, -1, 0), -2.12, 2.12, -.18, .49, 0, stone, { n: 3, tread: .36 });
  westRamp(m, stone, trim);
  if (m.fine) for (const u of doors) {
    moulding(m, f, u, spring, 1.67, trim, white);
    voussoirs(m, f, u, spring, .004, 1.763, 1.763, .141, .211, white, { stones: 23, joint: .023, key: .097 });
    const detail = a => arc(u, spring, 1.928 + a, 21);
    m.band(f, detail(0), .144, detail(.037), .148, trim, { shade: .56 });
    for (const s of [-1, 1]) {
      for (const k of [1.74, 1.97]) column(m, u + k * s, .045, .48, spring, .095, white, { sides: 9 });
      const v = u + 1.85 * s;
      m.slab(f, v - .21, v + .21, 2.83, 3.07, 0, .18, white, 'flrtu');
      for (const [y, w, d] of [[.506, .216, .17], [.637, .189, .159], [2.734, .193, .173], [3.04, .23, .205]]) {
        m.slab(f, v - w, v + w, y, y + .094, -.01, d, trim, 'flrtu');
      }
    }
  }
  frieze(m, f, 30.49, 46.11, 6.78, 35, white, dark);
  m.slab(f, 30.23, 46.37, 7.18, 7.4, -.68, .3, trim, 'flrtu');
  m.box(30.5, 46.1, 7.27, 7.39, -8.83, -.52, stone);
  if (m.fine) {
    const backing = m.finish('metal-cassette', '#635f54', .28, .31);
    m.slab(f, 30.81, 40.91, 7.38, 7.843, -.33, .06, backing, 'flrtu');
    m.sheet(f, [[30.81, 7.38, -.33], [40.91, 7.38, -.33], [40.91, 7.843, -.33], [30.81, 7.843, -.33]], backing, [0, 0, -1]);
    letters(m, f, '서울시립미술관  SEOUL MUSEUM OF ART', 30.953, 7.441, .094, .342, '#fefcf1', { gap: .195, thick: .124 });
  }
  stairs(m, f, 31.52, 45.08, -.18, .49, 0, stone, { n: 3, tread: .36, bottom: -.42 });
}

// 동쪽 승강탑. 옛 벽과 맞닿는 곳을 빼고 바깥에서 보이는 두 면에 유리와 격자를 잇는다.
function liftTower(m, modern, trim) {
  const tower = east.slice(0, 3).concat([east.at(-1)]);
  wing(m, tower, 14.98, 17.52, modern, '#758186', { cap: trim, lip: .1 });
  for (const { i, f, length } of edges(tower)) {
    if (i !== 0 && i !== 3) continue;
    const n = i === 0 ? 3 : 5, frame = '#b2b7b2';
    m.leaf(f, [[0, .14], [length, .14], [length, 17.49], [0, 17.49]].map(p => [...p, .14]),
      '#6c909d', { rough: .14, metal: .3 });
    for (let j = 0; j <= n; j++) {
      const u = j * length / n;
      m.slab(f, u - .057, u + .057, 0, 17.52, .09, .24, trim, m.fine ? 'flr' : 'f');
      if (m.fine) m.bar(f, u, 17.94, .18, [.05, .86, .05], frame);
    }
    for (let j = 0; j <= 16; j++) {
      if (!m.fine && j % 4 !== 0) continue;
      const y = .16 + 1.08 * j, t = j % 4 ? .043 : .095;
      m.slab(f, 0, length, y - t, y + t, .11, .225, modern, m.fine ? 'ftu' : 'f');
    }
    if (m.fine) m.bar(f, length / 2, 18.33, .18, [length, .058, .058], frame);
  }
  m.box(.96, 3.81, 17.5, 19.35, -13.75, -10.41, trim);
  m.box(.53, 4.21, 19.31, 19.55, -14.04, -9.78, modern, 'fblrtu');
}

export function seoulMuseumOfArt(lib, place = {}) {
  const m = new Mason(lib, place);
  const tile = m.finish('brick', '#aa8366', .3, .35), dark = m.finish('brick', '#8c6b54', .3, .35), stone = m.finish('stone-large', '#cfc8b9', .25, .35), trim = m.finish('concrete', '#d8cfbd', .25, .3), white = m.finish('stone', '#c4bcab', .3, .4), modern = m.finish('stone-large', '#bfb7a6', .2, .3);
  formerCourt(m, tile, dark, stone, trim);
  entrance(m, stone, trim, white, dark);
  // 옥상 글자는 전시동의 돌 턱 위에 건다.
  if (m.fine) {
    const f = face(0, -15.66, 0, 1);
    m.box(46.22, 55.69, 16.5, 17.96, -15.94, -15.47, modern);
    letters(m, f, '서울시립미술관', 46.49, 16.87, .24, .53, '#555452', { gap: .12 });
    letters(m, f, 'SeMA', 51.46, 16.87, .25, 1, '#5c5a54', { finish: { rough: .4, metal: .5 } });
  }
  // 유리 채광부, 가운데 전시동과 양옆 동. 확인하지 못한 벽에는 창을 뚫지 않는다.
  // 서쪽 채광창의 뒷면은 전시동 벽과 난간이 높이 16.85m까지 가린다.
  for (const [a, b, abuts] of [[6, 30.7, false], [45.9, 67.65, true]]) {
    skylight(m, a, b, -15.6, -10.1, 15.2, 15.67, modern, { nx: Math.round((b - a) / 2), nz: 3, slope: 1.15, color: '#506471', abuts });
  }
  wing(m, core, -1, 18.93, modern, '#a9a99d', { cap: white });
  wing(m, west, -1, 16.55, modern, '#487863', { cap: white, abuts: e => e.i === 3 });
  wing(m, east, -2, 15, modern, '#77725f', { cap: white, abuts: e => e.i === 3 });
  liftTower(m, modern, white);
  wing(m, link, -1, 9.1, modern, '#566264');
  wing(m, annex, -1, 9.35, modern, '#636754', { cap: white });
  // 서쪽의 네모난 두 돌출부, 가운데의 채광 유리와 남쪽 돌출부.
  m.box(52, 59, 16.52, 17.38, -26.6, -19.4, trim);
  m.box(52.6, 58.4, 17.36, 17.44, -26, -20, m.finish('concrete', '#507359'));
  m.block([55, 60.8, -41.2, -35.6], 16.5, [57.3, 58.4, -39, -38], 18.4, white, 'fblrt');
  skylight(m, 31.6, 44.1, -25.9, -16.6, 18.9, 19.45, white, { nx: 6, nz: 3, slope: .99, color: '#708481' });
  skylight(m, 31.2, 44.8, -46.3, -39.4, 18.9, 19.39, white, { nx: 7, nz: 6, color: '#455963' });
  m.box(29.1, 45, 18.88, 20.44, -54.9, -46.7, modern);
  skylight(m, 67.6, 78.5, -25.85, -20.9, 9.06, 9.52, white, { nx: 6, nz: 2, slope: .6 });
  m.box(76.3, 84.4, 9.31, 10.45, -32.1, -25.3, modern);
  // 동쪽 지붕의 밝은 테두리와 안쪽의 어두운 평탄부.
  m.box(7.5, 25.8, 14.99, 15.44, -46.25, -25.8, white);
  m.box(9.1, 24.8, 15.43, 15.55, -44.9, -27.5, m.finish('concrete', '#494b43'));
  m.box(20, 29, 14.98, 16.09, -23.9, -15.7, white);
  return m.build('Seoul Museum of Art');
}
