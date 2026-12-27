// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#국립서울현충원-현충문)
// 북동쪽 참배로에서 현충탑 쪽을 본다. 긴 처마와 양쪽 낮은 지붕의 용마루를 한 축에 맞춘다.
import { Mason, face, front } from '../mason.js';
import { roofShape } from '../../../gate-shapes.js';
import { letters } from '../letters.js';
import { curtain } from '../curtain.js';
import { drum, panel, ribbon, roundedSkin, solid, stairs, strut, tube } from './parts-large.js';

const cz = -8.67, clay = { rough: .76, metal: .05 }, paint = { rough: .67, metal: .08 };
const tile = '#284965', roll = '#446882', lime = '#c6c4b4', white = '#eae8dc', shade = '#c3c0b2';

// 처마에서 추녀와 용마루로 이어지는 기와골. 양쪽 끝은 귀솟음의 곡률을 따른다.
function roof(m) {
  const long = 13.17, wide = 8.67, y = 7.93, rise = 4.28;
  const { ridge, level, front: top, side, reachAt } = roofShape(long, wide, y, { rise, curl: 1.52, ridge: 7.18, gable: true });
  const n = m.fine ? 6 : 4;
  for (const s of [-1, 1]) {
    const turn = ([x, h, z]) => [s * x, h, cz + s * z];
    const out = [0, 0, s], end = [s, 0, 0];
    // 각 면의 안팎에 기와와 서까래를 한 벌씩 둔다.
    function span(point, across, last, width, normal) {
      const len = m.fine ? across : 6, layers = Math.round(last * n);
      const p = (i, j, dh = 0) => turn(point((2 * i / len - 1) * width(j / n), j / n, dh));
      for (let i = 0; i < len; i++) {
        for (let k = 0; k < layers; k++) {
          const strip = dy => [p(i, k, dy), p(i + 1, k, dy), p(i + 1, k + 1, dy), p(i, k + 1, dy)];
          solid(m, strip(0), tile, clay, [0, 1, 0]);
          if (m.fine || k === 0) solid(m, strip(-.31), '#cac7be', paint, [0, -1, 0]);
        }
        const fascia = (a, b, color) => solid(m, [p(i, 0, a), p(i + 1, 0, a), p(i + 1, 0, b), p(i, 0, b)], color, paint, normal);
        fascia(-.19, .035, '#39454b');
        if (!m.fine) {
          fascia(-.41, -.19, white);
          continue;
        }
        fascia(-.26, -.19, '#d9d6cc');
        fascia(-.44, -.26, white);
        fascia(-.5, -.44, shade);
      }
      if (!m.fine) return;
      const count = Math.round(width(0) * 2 / .36);
      for (let i = 0; i < count; i++) {
        const u = (2 * (i + .5) / count - 1) * width(0);
        const maxT = u => Math.abs(u) <= width(last) ? last : .5 * (width(0) - Math.abs(u)) / (width(0) - width(last));
        const stop = maxT(u);
        const at = (t, dy) => turn(point(u, t, dy));
        for (let k = 0; k < layers && k / n < stop; k++) {
          const a = k / n, b = Math.min((k + 1) / n, stop);
          ribbon(m, at(a, .048), at(b, .048), .154, [0, 1, 0], roll, clay);
        }
        const uEnd = at(0, -.115), tip = [uEnd[0] + normal[0] * .042, uEnd[1], uEnd[2] + normal[2] * .042];
        ribbon(m, [tip[0], tip[1] - .068, tip[2]], [tip[0], tip[1] + .11, tip[2]], .145, normal, '#98a2a3', clay);
        ribbon(m, at(0, -.4), at(Math.min(stop, .28), -.44), .16, [0, -1, 0], i % 4 ? white : shade, paint);
        const a = at(.056, -.55), b = at(.056, -.38);
        ribbon(m, a, b, .164, normal, '#eeebe1', paint);
      }
    }
    span(top, 26, 1, reachAt, out);
    span(side, 16, .5, t => wide * (1 - t), end);
    // 합각 아래의 삼각 벽과 흰 내림마루 두 쪽.
    const recess = p => [p[0] - s * .092, p[1], p[2]];
    const apex = recess(turn([ridge, level(1, 1) + .02, 0]));
    const edgePoint = p => [p[0] + s * .035, p[1], p[2]];
    for (let i = 0; i < 8; i++) {
      const a = (i / 4 - 1) * wide * .5, b = (i / 4 - .75) * wide * .5;
      solid(m, [recess(turn(side(a, .5))), recess(turn(side(b, .5))), apex], '#434648', clay, end);
      if (m.fine) {
        const p = edgePoint(turn(side(a, .5))), q = edgePoint(turn(side(b, .5)));
        ribbon(m, p, q, .16, end, lime, clay);
      }
    }
    for (const j of [-1, 1]) {
      const line = (k, dy) => turn(top(j * reachAt(k / n), k / n, dy));
      if (m.fine) for (let k = n / 2; k < n; k++) {
        const a = turn(top(ridge, k / n, -.26)), b = turn(top(ridge, (k + 1) / n, -.26));
        const flank = p => [p[0] + s * .07, p[1], cz + j * (p[2] - cz)];
        ribbon(m, flank(a), flank(b), .16, end, lime, clay);
      }
      for (let k = 0; k < n; k++) {
        const a = line(k, .04), b = line(k + 1, .04);
        const ha = line(k, .4), hb = line(k + 1, .4);
        solid(m, [a, b, hb, ha], lime, clay, end);
        ribbon(m, ha, hb, .42, [0, 1, 0], '#565c5e', clay);
        if (!m.fine) continue;
        const d = .16 * j * s;
        const shift = p => [p[0] + d, p[1] - .14, p[2]];
        solid(m, [shift(a), shift(b), shift(hb), shift(ha)], '#d3d1c2', clay, end);
      }
    }
  }
  const peak = x => y + rise + .54 + .28 * (Math.abs(x) / ridge) ** 2.3;
  for (let i = 0; i < 12; i++) {
    const a = (i / 6 - 1) * ridge, b = ((i + 1) / 6 - 1) * ridge;
    const p = (x, w) => [x, peak(x), cz + w];
    for (const s of [-1, 1]) {
      const w = s * .22;
      solid(m, [[a, y + rise - .05, cz + w], [b, y + rise - .05, cz + w], p(b, w), p(a, w)], lime, clay, [0, 0, s]);
    }
    solid(m, [p(a, -.27), p(b, -.27), p(b, .27), p(a, .27)], tile, clay, [0, 1, 0]);
  }
}

const ground = .84, iron = { rough: .35, metal: .58 };

// 청기와를 이은 양쪽 행랑. 기와 끝에서 완만하다가 용마루에서 가팔라진다.
function wing(m, s, wall, base) {
  const x = s * 14.56;
  m.box(x - 5.54, x + 5.54, ground, 3.96, cz - 3.49, cz + 3.49, wall);
  const shape = roofShape(7.18, 4.69, 3.91, { rise: 1.98, curl: .37, ridge: 5.06 });
  const n = m.fine ? 5 : 2, c = m.fine ? 14 : 4;
  for (const d of [-1, 1]) {
    const path = (i, j, h = 0) => {
      const [u, y, w] = shape.front(shape.reachAt(j / n) * (2 * i / c - 1), j / n, h);
      return [x + u, y, cz + d * w];
    };
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < c; i++) {
        const a = path(i, j), b = path(i + 1, j);
        solid(m, [a, b, path(i + 1, j + 1), path(i, j + 1)], tile, clay, [0, 1, 0]);
        if (!j) {
          solid(m, [path(i, j, -.25), path(i + 1, j, -.25), b, a], shade, paint, [0, 0, d]);
          if (m.fine) solid(m, [path(i, 0, -.25), path(i + 1, 0, -.25), path(i + 1, 2, -.25), path(i, 2, -.25)], lime, paint, [0, -1, 0]);
        }
      }
      const hip = (t, v) => {
        const [u, y, w] = shape.side(d * shape.ridge * .926 * t * (1 - v), v);
        return [x + s * u, y, cz + w];
      };
      const last = j === n - 1;
      for (let k = 0; k < 4; k++) {
        const a = k / 4, b = a + .25, t = j / n, v = t + 1 / n;
        const pts = [hip(a, t), hip(b, t), hip(b, v)];
        if (!last) pts.push(hip(a, v));
        solid(m, pts, tile, clay, [0, 1, 0]);
      }
    }
    if (!m.fine) continue;
    for (let i = 0; i < 39; i++) {
      const u = (i - 19) * .353, limit = Math.min(1, (7.18 - Math.abs(u)) / 2.12);
      const p = (t, h) => {
        const [, y, z] = shape.front(u, t, h);
        return [x + u, y, cz + d * z];
      };
      for (let j = 0; j < n && j / n < limit; j++) ribbon(m, p(j / n, .048), p(Math.min(limit, (j + 1) / n), .048), .149, [0, 1, 0], roll, clay);
      ribbon(m, p(0, -.3), p(.29, -.32), .19, [0, -1, 0], white, paint);
      if (Math.abs(u) < 5.55) {
        const tip = h => { const [x, y, z] = p(0, h); return [x, y, z + d * .047]; };
        ribbon(m, tip(-.31), tip(-.19), .172, [0, 0, d], '#f6f3e7', paint);
      }
    }
  }
  m.box(x - 5.15, x + 5.15, 5.8, 6.18, cz - .18, cz + .18, wall, 'fblrt');
  if (m.fine) {
    for (let j = 0; j < 8; j++) {
      const pos = (k, v) => [x + s * (k * 1.26 + .03), 6.23 + v + .13 * (k / 4) ** 2, cz];
      ribbon(m, pos(j - 4, 0), pos(j - 3, 0), .44, [0, 1, 0], roll, clay);
    }
  }
  const f = face(x, cz + 3.49, 0, 1);
  for (const u of [-3.62, 0, 3.62]) {
    m.slab(f, u - 1.66, u + 1.66, ground, 1.89, -.05, .08, base, 'flrt');
    panel(m, f, u - 1.64, u + 1.64, ground + .04, 1.83, .13, '#454650', paint);
    m.slab(f, u - 1.37, u + 1.37, 2, 3.14, 0, .09, base, 'flrt');
    curtain(m, f, u - 1.27, u + 1.27, 2.11, 3.06, .13, { bay: .62, row: 1.2, line: .08, frame: '#493730', tones: ['#3e677c', '#5d7781', '#485c6c'], finish: { metal: .23, rough: .22, glow: -.29 } });
    if (!m.fine) continue;
    for (let v = -1.58; v < 1.58; v += .31) {
      for (const sign of [-1, 1]) {
        const a = Math.max(-1.63, v - .5), b = Math.min(1.63, v + .5);
        ribbon(m, m.on(f, u + a, 1.39 + sign * (a - v) * .82, .17), m.on(f, u + b, 1.39 + sign * (b - v) * .82, .17), .033, [0, 0, 1], '#b6af9f', paint);
      }
    }
    for (const k of [-1, 1]) m.slab(f, u + k * 1.81 - .105, u + k * 1.81 + .105, ground, 3.92, .01, .22, wall, 'flr');
  }
}

function brackets(m, f, length, n, wall, band) {
  m.slab(f, -length - .42, length + .42, 5.96, 6.43, -.32, .35, band, 'frlu');
  m.slab(f, -length - .53, length + .53, 6.39, 6.65, -.57, .59, wall, 'frlu');
  m.slab(f, -length - .62, length + .62, 6.65, 8.94, -.28, .24, wall, 'f');
  if (!m.fine) {
    m.slab(f, -length - .64, length + .64, 6.97, 7.54, .24, 1.28, wall, 'frlu');
    return;
  }
  // 아래의 주두에서 위로 갈수록 바깥으로 뻗어나온다.
  for (let i = 0; i < n; i++) {
    const u = (i / (n - 1) * 2 - 1) * length;
    const q = .58 * (Math.abs(u) / length) ** 4;
    m.slab(f, u - .22, u + .22, 6.62, 6.84, .21, .72, band, 'flru');
    for (let j = 0; j < 3; j++) {
      const w = .69 + .61 * j, h = 6.76 + .26 * j + q * j / 3;
      m.slab(f, u - .17, u + .17, h, h + .23, .18, w + .52, wall, 'flru');
      const d = .34 + j * .135;
      m.slab(f, u - d, u + d, h + .19, h + .31, w - .22, w + .11, band, 'flru');
      for (const s of [-1, 1]) {
        const x = u + (d - .07) * s;
        m.slab(f, x - .089, x + .089, h + .31, h + .44, w - .21, w + .18, wall, 'flr');
      }
      const p = (y, z) => m.on(f, u, y, z);
      ribbon(m, p(h + .08, w + .52), p(h + .31, w + .66), .27, [f.nx, -.55, f.nz], '#e7e4d8', paint);
    }
  }
  for (const [y, w] of [[6.81, .75], [7.13, 1.42], [7.53, 2.05]]) m.slab(f, -length - .42, length + .42, y, y + .14, w - .25, w + .04, band, 'fu');
}

// 추녀의 작은 잡상은 마루의 경사를 따라 일곱 자리씩 선다.
function ornaments(m) {
  if (!m.fine) return;
  const blue = '#263b47', shape = roofShape(13.17, 8.67, 7.93, { rise: 4.28, curl: 1.52, ridge: 7.18, gable: true });
  for (const s of [-1, 1]) {
    for (const j of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const t = .035 + .057 * i, [x, y, z] = shape.front(shape.reachAt(t), t);
        const p = (d, h) => [s * (x + d), y + h, cz + j * (z + d * .73)];
        strut(m, p(-.065, .421), p(.019, .57), .088, blue, clay);
        strut(m, p(.018, .55), p(.004, i ? .692 : .807), .065, blue, clay);
        if (i === 0) strut(m, p(.01, .795), p(.137, .831), .042, blue, clay);
      }
    }
    strut(m, [s * 6.98, 12.92, cz], [s * 7.24, 13.34, cz], .189, blue, clay);
    strut(m, [s * 7.16, 13.26, cz], [s * 7.33, 13.31, cz], .12, blue, clay);
  }
}

// 석호는 오른쪽 앞에서 찍은 사진을 따라 어깨가 등보다 높고, 벌린 턱이 참배로를 향한다.
function tiger(m, s, path) {
  const x = s * 20.61, z = .79;
  const stone = '#c1c0bd', granite = { rough: .87, metal: .018 };
  const p = (u, h, v) => {
    // 몸통은 앞으로 향하고 목부터 안쪽으로 꺾인다.
    const bend = Math.min(1, Math.max(0, (v - .34) * 1.49)) * Math.min(1, h * 1.18);
    const t = u - bend * .57;
    return [x + s * (.244 + .995 * t - .099 * v), 1.64 + h * 1.121, z + .201 + .099 * t + .962 * v];
  };
  m.box(x - 1.05, x + 1.05, .2, 1.64, z - 1.23, z + 1.23, path, 'fblrt');
  const mass = (n, rings, cap, color = stone) => {
    const shape = rings.map(([u, h, v, a, b]) => Array.from({ length: n }, (_, j) => {
      const phase = j * Math.PI * 2 / n;
      return p(u + a * Math.sin(phase), h, v + b * Math.cos(phase));
    }));
    roundedSkin(m, shape, color, granite, cap && p(...cap));
  };
  if (!m.fine) {
    mass(7, [[0, 0, 0, .53, 1.05], [0, .73, .01, .47, .77], [0, 1.13, .39, .41, .66]], [0, 1.44, .24]);
    return;
  }
  m.box(x - 1.073, x + 1.073, 1.44, 1.51, z - 1.24, z + 1.24, path, 'fblr');
  for (const y of [.54, .88, 1.21]) panel(m, front, x - 1.05, x + 1.05, y, y + .034, z + 1.24, '#8c8a88', granite);
  // 뒷다리를 굽히고 허리를 낮췄다. 앞다리의 두툼한 윗마디가 견갑골까지 이어진다.
  mass(10, [[0, .04, -.53, .41, .48], [0, .49, -.3, .44, .69],
    [0, .79, -.04, .43, .63], [0, 1.12, .18, .41, .52], [0, 1.42, .16, .32, .28]], [0, 1.49, .15]);
  for (const d of [-1, 1]) {
    mass(7, [[d * .32, 0, -.56, .21, .42], [d * .32, .36, -.63, .24, .34],
      [d * .25, .6, -.52, .22, .28]], [d * .23, .71, -.47]);
    mass(8, [[d * .432, 0, .49, .17, .184], [d * .398, .47, .371, .135, .17],
      [d * .361, .82, .245, .205, .221], [d * .339, 1.17, .196, .189, .219],
      [d * .276, 1.34, .18, .15, .188]], [d * .16, 1.429, .21]);
    for (const [u, v, w] of [[.43, .57, 1], [.41, -.47, .79]]) {
      mass(8, [[d * u, 0, v, .191, .241 * w], [d * u, .131, v, .175, .252 * w]], [d * u, .22, v - .06]);
      for (const a of [-.11, 0, .11]) mass(6, [[d * u + a, 0, v + .195 * w, .069, .084], [d * u + a, .081, v + .181 * w, .059, .089]], [d * u + a, .124, v + .154 * w], '#d1cfc7');
    }
  }
  // 목 옆의 두 줄과 귀, 미간, 윗입술, 입 안의 그늘을 따로 깎았다.
  mass(9, [[-.13, .72, .575, .134, .223], [-.12, 1.008, .604, .29, .431],
    [-.12, 1.243, .536, .274, .493], [-.14, 1.327, .759, .217, .238]], [-.16, 1.356, .796]);
  for (const d of [-1, 1]) {
    const u = -.135 + d * .2;
    mass(6, [[u, 1.223, .72, .093, .109], [u, 1.343, .73, .083, .087]], [u + d * .047, 1.443, .73]);
    for (const v of [.76, .67]) {
      ribbon(m, p(u, 1.19, v), p(d * .335, 1.35, v - .47), .056, [s * d, .52, d * .8], '#d4d2c7', granite);
    }
    const a = -.181 + d * .202;
    mass(6, [[a, 1.121, .905, .085, .091]], [a, 1.193, 1.001], '#55524a');
    mass(6, [[a, 1.19, .92, .113, .087]], [a + d * .02, 1.251, .947]);
  }
  mass(8, [[-.22, .79, .895, .103, .12], [-.223, .845, .96, .16, .149]], [-.228, .91, .955]);
  mass(8, [[-.221, .865, .952, .132, .117], [-.23, 1.003, 1.027, .128, .104]], [-.22, 1.042, .957], '#55504b');
  mass(8, [[-.229, .974, 1.033, .182, .173], [-.229, 1.066, 1.047, .184, .192]], [-.191, 1.169, .99]);
  mass(6, [[-.263, 1.043, 1.204, .093, .071]], [-.239, 1.13, 1.13], '#9a9894');
  for (const v of [-.105, .105]) {
    mass(5, [[-.237 + v, .9, 1.123, .013, .014], [-.237 + v, .991, 1.13, .035, .041]], [-.237 + v, 1.03, 1.13], '#e2ded2');
  }
}

function pots(m, s) {
  if (!m.fine) return;
  for (const x of [12.45 * s, 15.01 * s, 17.67 * s]) {
    const z = .71;
    for (const [r, b, y, h] of [[.34, .22, .84, .98], [.22, .46, .98, 1.24], [.46, .53, 1.24, 1.49], [.54, .54, 1.49, 1.56]]) {
      tube(m, x, z, r, b, y, h, '#a76944', clay, 9);
    }
    const rim = (r, y) => Array.from({ length: 9 }, (_, i) => [x + r * Math.sin(i * 2 * Math.PI / 9), y, z + r * Math.cos(i * 2 * Math.PI / 9)]);
    roundedSkin(m, [rim(.48, 1.54), rim(.62, 1.66), rim(.33, 1.94)], '#4d653b', clay, [x, 2.02, z]);
    for (let i = 0; i < 9; i++) {
      const a = i * 2 * Math.PI / 9, y = 1.78 + (i % 3) * .08;
      const face = t => [x + .64 * Math.sin(a + t), y, z + .64 * Math.cos(a + t)];
      solid(m, [face(-.21), face(.21), [x + .44 * Math.sin(a), y + .21, z + .44 * Math.cos(a)]], i % 3 ? '#be5165' : '#e27776', clay, [Math.sin(a), 1, Math.cos(a)]);
    }
  }
}

function plaque(m) {
  const f = face(0, -3.66, 0, 1);
  panel(m, f, -1.61, 1.61, 6.47, 7.67, .04, '#1c2027', paint);
  if (!m.fine) {
    for (const u of [-.82, 0, .82]) panel(m, f, u - .185, u + .2, 6.83, 7.29, .092, '#d1d2c8', paint);
    return;
  }
  for (const y of [6.43, 7.69]) panel(m, f, -1.71, 1.71, y - .074, y + .057, .087, '#28242b', paint);
  for (const sign of [-1, 1]) {
    const x = sign * 1.56;
    panel(m, f, x - .057, x + .057, 6.22, 7.75, .118, '#211d25', paint);
    strut(m, [x, 7.47, -5.32], [x, 7.52, -3.59], .072, '#3d3838', paint);
  }
  letters(m, f, '현충문', -1.213, 6.73, .17, .69, '#fff5dc', { thick: .11, gap: .25, finish: { glow: .5, rough: .49 } });
}

export function hyeonchungGate(lib, place = {}) {
  const m = new Mason(lib, place);
  const wall = m.finish('concrete', '#f5f3ed', .11, .09);
  const band = m.finish('stone-large', '#dbd9ce', .17, .13);
  const base = m.finish('stone-large', '#717078', .14, .29);
  const path = m.finish('stone-large', '#bbb7b1', .34, .29);
  m.box(-22.42, 22.42, -.76, ground, -15.71, 1.41, path, 'fblrt');
  stairs(m, -22.42, 22.42, 1.41, 2.36, ground, path, 5);
  const a = -5.4, b = cz * 2 - a;
  for (const s of [-1, 1]) {
    wing(m, s, wall, base);
    tiger(m, s, path);
    pots(m, s);
    const x = s * 8.74;
    for (const z of [a, b]) {
      for (const j of [x, .5 * x]) {
        const r = j === x ? .419 : .356;
        drum(m, j, z, r + .037, r + .027, ground - .06, 1.12, base, m.fine ? 16 : 5);
        drum(m, j, z, r, r - .036, 1.12, 6.45, wall, m.fine ? 16 : 6);
        if (m.fine) {
          drum(m, j, z, r + .055, r + .081, 6.25, 6.56, band, 16);
          m.box(j - .46, j + .46, 6.44, 6.73, z - .46, z + .46, wall);
        }
      }
    }
    // 통로의 옆 벽에는 낮은 격자 벽돌과 손잡이 옆 출입문이 있다.
    m.box(x - .27, x + .27, ground, 6.33, b, a, wall, 'fblr');
    const side = face(x, cz, -s, 0);
    panel(m, side, -3.24, 3.24, ground, 2.93, .331, '#53555d', paint);
    panel(m, side, -1.16, .07, ground, 3.26, .386, '#282b30', paint);
    if (m.fine) {
      for (let h = .96; h < 2.9; h += .18) panel(m, side, .16, 3.22, h, h + .036, .37, '#92918f', paint);
      panel(m, side, -.12, -.064, 1.26, 2.33, .417, '#c5b8ac', iron);
      const u = x / 2 + .26 * s, w = a + 1.28;
      tube(m, u, w, .62, .62, ground, 2.89, '#526971', { ...iron, glow: -.32 }, 16);
      tube(m, u, w, .65, .65, 2.89, 3.16, '#8c9392', iron, 16);
      drum(m, u, w, .64, .64, 3.16, 3.22, band, 16);
      for (const d of [-.52, .52]) panel(m, front, u + d - .031, u + d + .031, ground, 2.94, w + .4, '#d2d8d9', iron);
    }
    brackets(m, face(x, cz, s, 0), 3.27, 5, wall, band);
    brackets(m, face(0, cz + s * 3.27, 0, s), 8.74, 13, wall, band);
  }
  m.box(-8.83, 8.83, 6.51, 6.92, b, a, band, 'u');
  if (m.fine) {
    for (let i = -5; i <= 5; i++) m.box(i * 1.46 - .107, i * 1.46 + .107, 6.38, 6.54, b, a, wall, 'lru');
  }
  plaque(m);
  roof(m);
  ornaments(m);
  return m.build('Hyeonchungmun');
}
