// 정본: [근대 건물과 관광코스의 곳](../../../../../../design/landmarks/MODERN-CANON.md#배재학당역사박물관)
// 배재학당 동관(1916). 붉은 벽돌 두 층과 반지하, 함석 지붕과 굴뚝 두 쌍.
// 윤곽은 대장 11140000160470, 서쪽 정면은 위키미디어 공용 East hall of Pai Chai school.JPG에서 읽었다.
import { Mason, face } from '../mason.js';
import { letters } from '../letters.js';
import { rearWindows, stairPorch } from './pai-chai-detail-modern.js';
import { belt, column, cover, hipRoof, holesAt, metal, pediment, stairs, wall, walls } from './parts-modern.js';

const W = 24.2, D = 16.8, ring = [[0, 0], [W, 0], [W, -D], [0, -D]];
const roof = '#84838c', white = '#f4f2ec', tin = { rough: .64, metal: .23 };
const c = W / 2, front = face(0, 0, 0, 1);
const over = 1.15, eave = 9.61, rise = 5.09, slope = rise / (D / 2 + over);

function dormers(m, trim, toward) {
  const z = toward > 0 ? -1.25 : -D + 1.25;
  const f = face(toward > 0 ? 0 : W, z, 0, toward), floor = eave + (over + 1.25) * slope;
  for (const [u, w, n] of [[4.22, 3.45, 3], [c, 4.46, 4], [W - 4.22, 3.45, 3]]) {
    const a = u - w / 2, b = u + w / 2;
    const shoulder = 12.57, crown = n === 4 ? 14.03 : 13.73;
    // 큰 지붕의 경사를 따라 지붕창의 마루가 잠기는 곳까지 옆벽과 지붕을 함께 보낸다.
    const end = over - (crown - eave) / slope - .32;
    const back = toward > 0 ? end : -D - end, lo = Math.min(z, back), hi = Math.max(z, back);
    // 창틀 가운데 살은 굵고 창짝의 안쪽 살은 가늘다.
    wall(m, f, a, b, floor - .16, shoulder, trim,
      [{ u0: a + .15, u1: b - .15, y0: floor + .06, y1: 12.36, bars: [n * 2 - 1, 3] }],
      { frame: white, glass: '#acbdd0', depth: .16 });
    if (m.fine) for (let i = 1; i < n; i++) {
      const t = a + .15 + (w - .3) * i / n;
      m.slab(f, t - .09, t + .09, floor, 12.46, -.11, .05, trim, 'flr');
    }
    const x = toward > 0 ? u : W - u;
    m.box(x - w / 2, x + w / 2, floor - .18, shoulder, lo, hi, trim, toward > 0 ? 'blr' : 'flr');
    m.slab(f, a - .05, b + .05, floor - .08, floor + .09, -.12, .12, trim, 'flrtu');
    pediment(m, f, a - .17, b + .17, shoulder, crown - shoulder, trim, { out: .25, thick: .16 });
    hipRoof(m, x - w / 2, x + w / 2, lo, hi, shoulder, crown - shoulder, roof,
      { gable: true, along: 'z', over: .32, material: tin, end: trim });
    if (m.fine) {
      // 두 겹의 함석 덮개와 어두운 처마선.
      const metalTrim = m.finish('metal-roof', '#49464b', .24, .33);
      for (const s of [-1, 1]) {
        const j = u + s * (w / 2 + .4);
        m.band(f, [[j, shoulder + .08], [u, crown + .08]], .39, [[j, shoulder + .17], [u, crown + .17]], .39, metalTrim);
      }
      m.slab(f, a - .38, b + .38, shoulder - .15, shoulder + .024, .2, .36, metalTrim, 'flrtu');
      for (let k = 1; k <= 3; k++) {
        const r = (.5 * w + .11) * (1 - k * .23);
        m.slab(f, u - r, u + r, shoulder + .23 * k - .02, shoulder + .23 * k, .03, .07, trim, 'f');
      }
    }
  }
}

function porch(m, brick, stone, trim) {
  m.box(c - 3.3, c + 3.3, -1.2, 1.1, 0, 2.5, brick, 'flrt');
  m.box(c - 3.33, c + 3.33, 1.06, 1.23, 0, 2.53, stone, 'flrt');
  stairs(m, front, c - 1.13, c + 1.13, -.2, 1.2, 2.5, stone, { n: 6, tread: .29 });
  for (const s of [-1, 1]) {
    const u = c + 1.22 * s;
    m.block([u - .12, u + .12, 2.46, 4.36], -.3, [u - .12, u + .12, 2.46, 2.63], 1.85, stone, 'fblrt');
    m.box(u - .17, u + .17, -.3, .32, 4.09, 4.46, stone);
    m.box(u - .12, u + .12, 1.16, 1.9, 2.25, 2.6, stone);
    m.box(Math.min(u, c + s * 2.42), Math.max(u, c + s * 2.42), 1.65, 1.75, 2.18, 2.34, stone, 'fblrtu');
    if (m.fine) {
      const x = c + s * 3;
      m.box(x - .239, x + .239, 1.2, 1.86, .065, .57, stone);
      column(m, x, .296, 1.86, 4.36, .192, trim, { sides: 12 });
      m.box(x - .096, x + .096, 1.65, 1.766, .426, 2.07, stone, 'fblrtu');
      for (const z of [.659, 1.061, 1.472, 1.877]) m.box(x - .068, x + .068, 1.219, 1.673, z - .063, z + .063, trim, 'fblr');
      for (const a of [1.514, 1.876]) {
        const p = c + s * a;
        m.box(p - .068, p + .068, 1.225, 1.683, 2.183, 2.338, trim, 'fblr');
      }
    }
    for (const dx of [2.34, 3]) {
      const x = c + s * dx;
      m.box(x - .25, x + .25, 1.2, 1.86, 1.94, 2.45, stone);
      column(m, x, 2.2, 1.86, 4.36, .187, trim, { sides: 12 });
    }
  }
  const f = face(0, 2.4, 0, 1), slate = m.finish('metal-roof', '#524949', .18, .28);
  m.box(c - 3.34, c + 3.34, 4.34, 4.77, 0, 2.5, trim, 'flrtu');
  m.box(c - 3.59, c + 3.59, 4.72, 4.94, 0, 2.65, stone, 'flrtu');
  pediment(m, f, c - 3.73, c + 3.73, 4.94, 1.63, trim, { out: .3, thick: .16, inner: stone });
  hipRoof(m, c - 3.6, c + 3.6, -.11, 2.4, 4.94, 1.63, roof, { gable: true, along: 'z', over: .29, end: trim });
  if (!m.fine) return;
  m.slab(f, c - 3.81, c + 3.81, 4.93, 5.01, 0, .34, slate, 'flrtu');
  for (const s of [-1, 1]) {
    m.band(f, [[c + s * 4.02, 5.03], [c, 6.66]], .37, [[c + s * 4.02, 5.13], [c, 6.76]], .37, slate);
    m.slab(f, c + 1.2 * s - .09, c + 1.2 * s + .09, 1.24, 4.25, -2.5, -2.24, trim, 'flr');
  }
  // 박공 중앙의 펼친 책과 아래 나무 현판.
  for (const s of [-1, 1]) m.sheet(f, [[c, 5.42, .19], [c + s * .36, 5.47, .18],
    [c + s * .32, 5.76, .22], [c, 5.69, .31]], trim);
  m.slab(f, c - .34, c + .34, 5.38, 5.48, 0, .17, trim, 'flrtu');
  const sign = m.finish('wood', '#2d2420', .2, .3);
  m.slab(f, c - 1.52, c + 1.52, 3.97, 4.49, -.38, -.08, sign, 'flrtu');
  letters(m, f, '배재학당역사박물관', c - 1.26, 4.04, -.048, .26, '#efe8d4', { gap: .1 });
}

function roofDetails(m, brick, trim) {
  hipRoof(m, 0, W, -D, 0, eave, rise, roof, { over, gable: true, along: 'x', material: tin });
  if (m.fine) {
    const line = (a, b) => m.parts.bar(m.place(a), m.place(b), .029, '#65626a', { ...metal, sides: 4 });
    for (const [z, s] of [[over, 1], [-D - over, -1]]) {
      for (let x = -.54; x < W + .94; x += .722) {
        const end = Math.max(-.3, Math.min(W + .3, x));
        line([x, eave + .026, z], [end, eave + rise + .026, -D / 2]);
      }
      for (const x of [-over, W + over]) line([x, eave, z], [x, eave + rise, -D / 2]);
      const f = face(s > 0 ? 0 : W, z, 0, s);
      for (const [y, h, w] of [[9.33, .07, .088], [9.45, .12, .045], [9.56, .08, .099]]) {
        m.slab(f, -over, W + over, y, y + h, -.2, w, trim, 'flrtu');
      }
    }
  }
  for (const x of [c - 3, c + 3]) for (const z of [-7.25, -9.55]) {
    m.box(x - .55, x + .55, 12.4, 15.16, z - .55, z + .55, brick);
    m.box(x - .61, x + .61, 14.89, 15.16, z - .59, z + .64, brick, 'fblrtu');
    m.box(x - .52, x + .52, 15.16, 15.65, z - .5, z + .45, m.finish('brick', '#271d19', .3, .35));
    if (m.fine) for (const dx of [-.63, -.2, .2, .63]) m.box(x + dx - .054, x + dx + .054, 15.14, 15.72, z - .61, z + .58, trim, 'fblr');
    m.box(x - .72, x + .72, 15.63, 15.75, z - .7, z + .7, trim, 'fblrtu');
  }
}

function sideDoor(m, f, centre, trim, stone, brick) {
  const half = 1.18;
  m.slab(f, centre - half, centre + half, -.43, 2.11, 0, .58, brick, 'flrt');
  m.slab(f, centre - half, centre + half, 1.95, 2.13, 0, .63, stone, 'flrt');
  if (m.fine) {
    for (let j = 0; j < 3; j++) {
      const y = 2.24 + .96 * j;
      m.slab(f, centre - .67, centre + .67, y, y + .1, -.142, -.032, trim, 'f');
    }
    for (const dx of [-.62, 0, .62]) m.slab(f, centre + dx - .04, centre + dx + .04, 2.25, 5.02, -.152, -.05, trim, 'f');
    m.slab(f, centre - .66, centre + .66, 2.13, 2.59, -.14, -.04, trim, 'f');
  }
  m.slab(f, centre - half, centre + half, 5.16, 5.33, 0, .5, trim, 'flrtu');
  pediment(m, f, centre - half, centre + half, 5.35, .78, trim, { inner: brick, out: .39, thick: .16 });
  for (const s of [-1, 1]) {
    const u = centre + s * .97;
    m.slab(f, u - .18, u + .18, 2.04, 2.6, 0, .41, stone, 'flrt');
    const [x, , z] = m.on(f, u, 0, .24);
    column(m, x, z, 2.58, 5.16, .142, trim, { sides: 10 });
  }
}

// 동쪽은 돌단 위에 화단과 금속 난간이 있다. 대장 외벽의 위치는 바꾸지 않는다.
function garden(m, stone, trim) {
  const edge = [[8.06, -20.96], [24.63, -20.96], [24.63, -12.08], [26.48, -12.08],
    [26.48, -22.81], [14.67, -22.81], [12.4, -22.14], [8.06, -21.33]];
  const plinth = m.finish('stone-large', '#908a81', .45, .43);
  walls(m, edge, -.69, 1.67, plinth);
  m.floor(edge, 1.67, stone);
  belt(m, edge, 1.536, 1.692, .05, trim);
  if (!m.fine) return;
  const rail = (x0, z0, x1, z1) => {
    const n = Math.ceil(Math.hypot(x0 - x1, z0 - z1) / 1.315);
    const tube = (p, q, r) => m.parts.bar(m.place(p), m.place(q), r, '#aaa79f', { ...metal, sides: 5 });
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n;
      tube([x, 1.64, z], [x, 2.589, z], .031);
    }
    for (const y of [1.953, 2.234, 2.567]) tube([x0, y, z0], [x1, y, z1], .024);
  };
  rail(26.33, -12.14, 26.33, -22.663);
  rail(26.33, -22.663, 14.82, -22.663);
  m.box(25.27, 26.25, 1.65, 1.948, -22.54, -12.12, plinth, 'fblrt');
  m.box(14.83, 25.28, 1.65, 1.948, -22.54, -21.68, plinth, 'fblrt');
  const bed = m.finish('stone-rough', '#677044', .42, .41);
  m.box(25.38, 26.17, 1.91, 2.03, -22.42, -12.22, bed);
  m.box(14.94, 25.38, 1.92, 2.03, -22.42, -21.79, bed);
}

function backAndGables(m, brick, trim, stone, band, sash) {
  const back = face(W, -D, 0, -1), short = D / 2;
  const main = { y0: 2.99, y1: 5.11, w: 1.04, bars: [1, 3] };
  const upper = { ...main, y0: 6.89, y1: 8.9 };
  const door = u => ({ u0: u - .65, u1: u + .65, y0: 2.1, y1: 5.07, bars: [0, 2], door: true, pane: 'side-door' });
  const pairs = [1.73, 3.32, 6.17, 7.8, c - .81, c + .81, 16.4, 18.03, 20.88, 22.47];
  const basement = { y0: .34, y1: 1.43, w: 1.04, bars: [1, 1] };
  wall(m, back, 0, W, -1.2, 9.61, brick, [
    ...holesAt(pairs, [main, upper]), ...holesAt(pairs.slice(5), [basement]),
  ], { ...sash, seed: 2 });
  rearWindows(m, back, c, stone, trim, brick);
  garden(m, stone, trim);
  // 양옆 박공 아래로 내려가는 돌계단은 사진에서 보이는 경사와 폭을 쓴다.
  // 박공 벽에도 다락창 두 쌍을 뚫는다. 다락창 뒤 유리가 큰 지붕 안쪽을 가린다.
  for (const f of [face(W, 0, 1, 0), face(0, -D, -1, 0)]) {
    wall(m, f, 0, D, -1.2, 9.61, brick, [
      ...holesAt([1.85, 5.12, 11.68, 14.95], [main, upper]), ...holesAt([short], [upper]), door(short),
      ...holesAt(f.nx > 0 ? [11.68, 14.95] : [5.12], [basement]),
    ], { ...sash, seed: 8 });
    sideDoor(m, f, short, trim, stone, brick);
    stairPorch(m, f, short, stone, trim);
    stairs(m, f, short - 1.1, short + 1.1, -.15, 2.12, .58, stone, { n: 10, tread: .237 });
    for (const u of [short - 1.02, short + 1.02]) {
      const p = (y, w) => [u, y, w];
      for (const s of [-.086, .086]) m.sheet(f, [p(-.29, .52), p(2.38, .52), p(.31, 3.07), p(-.29, 3.07)].map(([x, y, w]) => [x + s, y, w]), stone, [s, 0, 0]);
      m.sheet(f, [[u - .086, 2.38, .52], [u + .086, 2.38, .52], [u + .086, .31, 3.07], [u - .086, .31, 3.07]], stone, [0, 1, 1]);
    }
    if (m.fine) {
      for (const u of [1.85, 5.12, 11.68, 14.95, short]) {
        for (const y of u === short ? [8.9] : [5.11, 8.9]) {
          const curve = (rise, lift) => Array.from({ length: 6 }, (_, k) => [u + (k - 2.5) * .233, y + lift + rise * Math.sin(k * Math.PI / 5)]);
          m.band(f, curve(.069, -.034), .066, curve(.091, .137), .069, band);
        }
      }
    }
    const gable = [[-over, eave], [D + over, eave], [short, eave + rise]];
    const attics = [short - 2.27, short - 1.05, short + 1.05, short + 2.27];
    const holes = attics.map(u => [[u - .43, 10.12], [u + .43, 10.12], [u + .43, 12.25], [u - .43, 12.25]]);
    m.plate(f, gable, holes, 0, brick, { depth: .22 });
    m.leaf(f, [[5.56, 10.04], [11.24, 10.04], [11.24, 12.33], [5.56, 12.33]].map(p => [...p, -.205]), '#bbc1c1', { rough: .14, metal: .3 });
    if (!m.fine) continue;
    const paint = { rough: .63 };
    for (const u of attics) {
      m.leaf(f, [[u - .034, 10.12], [u + .034, 10.12], [u + .034, 12.25], [u - .034, 12.25]].map(p => [...p, -.149]), white, paint);
      for (let j = 1; j < 4; j++) {
        const y = 10.12 + .533 * j;
        m.leaf(f, [[u - .43, y - .033], [u + .43, y - .033], [u + .43, y + .033], [u - .43, y + .033]].map(p => [...p, -.14]), white, paint);
      }
    }
    for (const x of [short - 1.66, short + 1.66]) m.slab(f, x - 1.16, x + 1.16, 9.99, 10.12, 0, .126, trim, 'flrtu');
    m.slab(f, -.18, D + .18, 9.27, 9.46, 0, .105, band, 'flrtu');
    for (let u = .18; u < D; u += .22) m.slab(f, u, u + .09, 9.19, 9.36, .068, .19, band, 'flru');
    for (const s of [-1, 1]) {
      const end = s < 0 ? -over : D;
      m.slab(f, end, end + over, 9.29, eave, 0, over, trim, 'flru');
      const u = s < 0 ? -over : D + over;
      const slope = dy => [[u, eave + dy], [short, eave + rise + dy]];
      m.band(f, slope(0), over + .018, slope(-.24), over + .018, trim);
      m.band(f, slope(-.025), over + .06, slope(-.089), over + .08, stone);
      m.band(f, slope(-.18), over + .06, slope(-.23), over + .08, stone);
      m.sheet(f, [[u, eave - .24, 0], [short, eave + rise - .24, 0], [short, eave + rise - .24, over + .02], [u, eave - .24, over + .02]], trim, [0, -1, 0]);
    }
  }
}

export function paiChaiEastHall(lib, place = {}) {
  const m = new Mason(lib, place);
  const brick = m.finish('brick', '#bc7861', .3, .4), stone = m.finish('stone', '#c9c0ad', .3, .4);
  const trim = m.finish('concrete', '#e4dfd2', .2, .3), band = m.finish('brick', '#965943', .3, .4);
  const rows = [{ y0: .34, y1: 1.43, w: 1.04, bars: [1, 1] }, { y0: 2.99, y1: 5.11, w: 1.04, bars: [1, 3] }, { y0: 6.89, y1: 8.9, w: 1.04, bars: [1, 3] }];
  const sash = { frame: white, sill: trim, glass: '#87999e', depth: .171 };
  const middle = [c - 1.62, c, c + 1.62];
  wall(m, front, 0, W, -1.2, 9.3, brick, [
    ...holesAt([1.73, 3.32, 6.17, 7.8, 16.4, 18.03, 20.88, 22.47], rows),
    ...holesAt(middle, [{ y0: 6.72, y1: 8.15, w: .75, arch: .37, bars: [1, 3] }]),
    ...holesAt([c - 1.69, c + 1.69], [{ y0: 2.18, y1: 4.17, w: .81, bars: [1, 3], pane: 'porch' }]),
    { u0: c - 1.06, u1: c + 1.06, y0: 1.21, y1: 4.22, pane: 'porch', door: true, bars: [1, 1] }], { ...sash, seed: 5 });
  if (m.fine) {
    m.leaf(front, [[c - 1.06, 1.25], [c + 1.06, 1.25], [c + 1.06, 4.2], [c - 1.06, 4.2]].map(p => [...p, -.125]), '#454e55', { rough: .32, metal: .21 });
    // 현관 안의 목제 문틀과 창 위 덧살.
    for (const dx of [-.91, 0, .91]) m.slab(front, c + dx - .042, c + dx + .042, 1.19, 3.57, -.14, .011, trim, 'flr');
    m.slab(front, c - 1.08, c + 1.08, 3.47, 3.64, -.13, .04, trim, 'flrtu');
    for (const s of [-1, 1]) m.slab(front, c + s - .047, c + s + .047, 1.24, 4.25, -.13, .04, trim, 'flr');
  }
  backAndGables(m, brick, trim, stone, band, sash);
  belt(m, ring, -1.2, .14, .12, stone);
  belt(m, ring, 1.91, 2.1, .14, stone, e => e.i === 0);
  for (const [a, b] of [[-.14, c - 1.06], [c + 1.06, W + .14]]) {
    m.slab(front, a, b, 1.91, 2.1, 0, .14, stone, 'flrtu');
  }
  belt(m, ring, 5.86, 6.09, .11, band);
  belt(m, ring, 8.99, 9.29, .27, band);
  belt(m, ring, 9.29, eave, over, m.finish('metal-roof', '#595355', .24, .37), e => Math.abs(e.nx) > .7);
  m.slab(front, 0, W, 9.28, 9.61, 0, .07, band, 'f');
  if (m.fine) {
    for (const u of middle) {
      const arc = r => Array.from({ length: 14 }, (_, i) => [u + r * Math.cos(i * Math.PI / 13), 7.83 + r * Math.sin(i * Math.PI / 13)]);
      m.band(front, arc(.53), .11, arc(.68), .13, stone);
      m.slab(front, u - .086, u + .086, 8.35, 8.61, 0, .17, stone, 'flrtu');
    }
    for (let u = .23; u < W - .12; u += .22) m.slab(front, u, u + .09, 5.81, 5.96, .08, .19, band, 'flru');
    for (const x of [.09, 12.93, W - .09]) {
      const down = x > 1 && x < W - 1 ? 6.25 : .11;
      m.parts.bar(m.place([x, down, .28]), m.place([x, 9.4, .28]), .091, '#463c36', { sides: 6, ...metal });
      m.parts.bar(m.place([x, 9.39, .28]), m.place([x, 9.53, 1.2]), .105, '#463c36', { sides: 6, ...metal });
    }
  }
  cover(m, ring, 9.6, '#57514c');
  roofDetails(m, brick, trim);
  dormers(m, trim, 1);
  dormers(m, trim, -1);
  porch(m, brick, stone, trim);
  return m.build('Pai Chai East Hall');
}
