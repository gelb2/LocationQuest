// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#고려대학교-본관)
// 기숙사 쪽과 광장 쪽에서 용마루로 이어지는 네 경사면, 중앙탑 양옆의 지붕창.
import { Mason, face } from '../mason.js';
import { glassDoors, lancet, panel, pitched, ribbon, solid, stairs, strut } from './parts-large.js';

const eaves = 12.44, peak = 17.54, mid = -10.77;
const glass = { metal: .28, rough: .18, glow: -.078 }, metal = { rough: .46, metal: .43 };

function dormers(m, stone, slate, side) {
  const z = mid + 4.81 * side, f = face(0, z, 0, side);
  const span = (a, b) => side > 0 ? [z + a, z + b] : [z - b, z - a];
  for (const x of [-18.31, -14.12, -9.93, 9.93, 14.12, 18.31]) {
    const l = x - .81, r = x + .81;
    m.slab(f, l, r, 13.18, 14.91, -2.06, 0, stone, 'flr');
    pitched(m, [l - .13, r + .13, ...span(-2.99, .15)], 14.91, 15.88, slate, { across: false, gable: stone });
    backing(m, f, x, 1.12, 13.42, 14.88, .013, stone, -.18);
    panel(m, f, l + .24, r - .24, 13.72, 14.83, .034, '#293539', glass);
    if (!m.fine) continue;
    for (const t of [-.34,.34]) panel(m, f, x + t - .034, x + t + .034, 13.78, 14.83, .07, '#696a66', metal);
    panel(m, f, x - .585, x + .585, 14.34, 14.39, .09, '#7e7b73', metal);
    panel(m, f, x - .042, x + .042, 13.72, 14.83, .08, '#918d7e', metal);
    m.slab(f, l + .1, r - .1, 13.62, 13.78, -.21, .13, stone, 'flrtu');
  }
}

function roofs(m, ashlar) {
  const slate = m.finish('slate', '#4c5660', .49, .07);
  const seam = '#293036';
  pitched(m, [-34.94, 34.94, -16.83, -4.71], eaves, peak, slate, { seam, gable: ashlar });
  for (const x of [-29.2, 29.2]) {
    pitched(m, [x - 5.84, x + 5.84, -21.95, -.08], eaves, peak + .04, slate,
      { across: false, gable: ashlar, seam });
    m.box(x - 5.74, x + 5.74, eaves - .3, eaves, -21.8, -.21, ashlar, 'fblr');
  }
  dormers(m, ashlar, slate, 1);
  // 중앙탑의 밝은 테두리 안에 든 짙은 평지붕.
  const y = 19.48;
  solid(m, [[-4.83, y, -17.79], [4.83, y, -17.79], [4.83, y, -5.51], [-4.83, y, -5.51]], '#606c5b', { rough: .77 }, [0, 1, 0]);
  for (const x of [-5.16, 5.16]) m.box(x - .36, x + .36, y - .04, y + .39, -18.32, -5.04, ashlar);
  for (const z of [-18.06, -5.28]) m.box(-4.8, 4.8, y - .04, y + .39, z - .25, z + .25, ashlar);
  if (!m.fine) return;
  for (const x of [-2.46, 2.28]) ribbon(m, [x, y + .05, -17.8], [x, y + .05, -5.48], .06, [0, 1, 0], '#55564e', metal);
  for (const [x, z, w, d] of [[.72, -15.38, 1.24, 2.15], [-1.94, -13.94, 1.04, 2.75], [.26, -12.64, .62, .68]]) {
    m.box(x - w / 2, x + w / 2, y, y + .67, z - d / 2, z + d / 2, ashlar);
  }
  for (const x of [-29.2, 29.2]) {
    for (const side of [-1, 1]) {
      const y = 12.44;
      for (const z of [-21.967, -.078]) strut(m, [x + side * 5.84, y, z], [x, peak + .12, z], .27, '#bdb9ad', metal);
      const end = Math.sign(x) * 34.99;
      strut(m, [end, y, mid + side * 6.05], [end, peak + .04, mid], .27, '#bdb9ad', metal);
    }
    m.box(x - 5.65, x + 5.65, 12.24, 13.04, -.44, -.1, ashlar);
    m.box(x - 5.65, x + 5.65, 12.24, 13.04, -21.94, -21.59, ashlar);
    for (const dx of [-5.81, 5.81]) strut(m, [x + dx, 12.48, -21.92], [x + dx, 12.48, -.16], .22, '#abafa9', metal);
  }
}

const rail = '#433f39';
const tones = ['#223344', '#243244', '#2b333a', '#323643', '#25303b'];

// 낱유리 뒤에 한 조를 잇는 판을 둔다. 홀창은 돌틀에 20cm쯤 물린다.
function backing(m, f, x, span, lo, hi, w, trim, glow) {
  const h = hi - lo;
  if (h < 1.16) return;
  const wide = Math.max(span, h >= 1.8 ? 1.27 : h > 1.42 ? 1.52 : 1.73);
  const a = x - wide * .5, b = x + wide * .5;
  panel(m, f, a, b, lo, hi, w, '#253341', { ...glass, glow });
  if (span >= wide) return;
  m.slab(f, a, x - span * .5, lo, hi, w - .01, w + .049, trim, 'f');
  m.slab(f, x + span * .5, b, lo, hi, w - .01, w + .049, trim, 'f');
}

function sash(m, f, x, count, width, y0, y1, trim, { w = .47, step = 1.12, glow = -.21 } = {}) {
  const span = (count - 1) * step + width, a = x - span * .5, b = x + span * .5;
  if (y1 - y0 >= 1.16) backing(m, f, x, span, y0, y1, w - .31, trim, glow);
  else if (!m.fine) panel(m, f, a, b, y0, y1, w - .15, '#26303c', { ...glass, glow });
  if (!m.fine) {
    for (let i = 1; i < count; i++) {
      const c = a + width * .5 + (i - .5) * step;
      m.slab(f, c - .09, c + .09, y0, y1, w - .15, w, trim, 'f');
    }
    return;
  }
  const p = w - .25;
  for (let i = 0; i < count; i++) {
    const left = a + i * step, right = left + width;
    const k = Math.abs(Math.round(left * 17 + y0 * 7));
    panel(m, f, left, right, y0, y1, p, tones[k % tones.length], { ...glass, glow: k % 5 ? glow : -.44 });
    for (const u of [left, right, left + width / 2]) {
      panel(m, f, u - .028, u + .028, y0, y1, p + .039, rail, metal);
    }
    for (let j = 0; j <= 5; j++) {
      const v = y0 + (y1 - y0) * (j ? .3 + .14 * j : 0);
      panel(m, f, left, right, v - .028, v + .028, p + .062, rail, metal);
    }
    if (i) m.slab(f, left - step + width, left, y0, y1, p - .06, w, trim, 'flr');
  }
  for (const u of [a - .073, b + .073]) m.slab(f, u - .078, u + .078, y0, y1, p - .07, w, trim, 'flr');
  for (const y of [y0 - .16, y1]) m.slab(f, a - .18, b + .18, y, y + .16, p - .06, w + .054, trim, 'ftu');
}

function quatrefoil(m, f, x, y, r, w) {
  if (!m.fine) return;
  const n = 24;
  const pt = (i, c) => {
    const a = i * 2 * Math.PI / n, u = r * ((.81 + .19 * Math.cos(4 * a)) + c);
    return m.on(f, x + u * Math.cos(a), y + u * Math.sin(a), w - .096 * c);
  };
  for (let j = 0; j < n; j++) {
    solid(m, [pt(j, -.15), pt(j, 0), pt(j + 1, 0), pt(j + 1, -.15)], '#ac9d85', { rough: .83 }, [f.nx, 0, f.nz]);
    solid(m, [m.on(f, x, y, w - .051), pt(j, -.15), pt(j + 1, -.15)], '#837968', { rough: .8 }, [f.nx, 0, f.nz]);
  }
}

function buttress(m, f, x, top, w, stone, trim) {
  const levels = [1.94, 4.76, 8.26, 11.81, top - .41];
  let y = .27;
  for (let i = 0; i < levels.length; i++) {
    const v = levels[i], width = .65 - i * .061, z = w - i * .133;
    if (v <= y) continue;
    m.slab(f, x - width, x + width, y, v, .04, z, stone, m.fine ? 'flr' : 'flrt');
    if (m.fine) m.slab(f, x - width - .06, x + width + .06, v - .24, v, .03, z + .09, trim, 'flrt');
    y = v;
  }
  for (const s of [-1, 1]) {
    m.sheet(f, [[x, top + .06, w - .47], [x + s * .53, top - .39, w - .47], [x, top - .39, w - .47]], trim);
    m.sheet(f, [[x, top + .06, w - .47], [x + s * .53, top - .39, w - .47], [x + s * .53, top - .39, .01], [x, top + .06, .01]], trim, [s, 1, 0]);
  }
}

function towerFace(m, f, wall, trim) {
  // 양쪽 두 칸은 직사각형 창과 아치가 번갈아 선다.
  for (const s of [-1, 1]) {
    const x = 1.87 * s;
    m.slab(f, x - 1.46, x + 1.46, 5.11, 19.48, .03, .17, trim, 'flrt');
    for (const y of [5.44, 12.87]) sash(m, f, x, 2, .882, y, y < 6 ? 7.99 : 14.77, trim, { w: .65, step: 1.07 });
    backing(m, f, x, 1.922, 9.17, 11.28, .29, trim, -.17);
    backing(m, f, x, 1.922, 15.89, 17.28, .29, trim, -.17);
    for (const [a, b] of [[9.17, 11.28], [15.89, 17.28]]) m.slab(f, x - .104, x + .104, a, b, .274, .42, trim, 'f');
    for (const dx of [-.533, .533]) {
      for (const [y, h] of [[9.17, 11.79], [15.89, 17.76]]) {
        lancet(m, f, x + dx, y, .846, h, .391, trim, { n: 5, bars: 4, tone: '#223043', rise: .516 });
      }
      quatrefoil(m, f, x + dx, 12.34, .349, .34);
      quatrefoil(m, f, x + dx, 8.57, .354, .34);
    }
    for (const u of [x - 1.22, x + 1.22]) m.slab(f, u - .086, u + .086, 5.18, 19.48, .13, .67, trim, 'flrt');
    for (const d of [-1, 1]) {
      const u = x + d * 1.116;
      m.sheet(f, [[x, 18.81, .52], [u, 17.77, .51], [u, 17.51, .51], [x, 18.53, .52]], wall);
    }
    buttress(m, f, 5.061 * s, 17.72, 1.4, wall, trim);
    sash(m, f, s * 2.91, 1, .687, 1.59, 3.49, trim, { w: .49 });
    if (m.fine) {
      m.slab(f, x - .34, x + .34, 15.3, 15.45, .15, .53, trim, 'ftu');
      for (const y of [8.79, 12.46, 16.02, 19.59]) m.slab(f, x - 1.55, x + 1.55, y, y + .156, .12, .54, trim, 'ftu');
    }
  }
  m.slab(f, -.44, .44, 5.08, 19.51, .11, .59, trim, 'flr');
  for (const y of [8.95, 15.54, 19.76]) {
    for (const s of [-1, 1]) m.sheet(f, [[0, y, .68], [.57 * s, y - .49, .68], [.39 * s, y - .61, .68], [0, y - .21, .68]], wall);
  }
  m.slab(f, -4.47, 4.47, 4.74, 5.12, .01, .92, trim, 'ftu');
  if (m.fine) for (let j = -11; j <= 11; j++) {
    const x = j * .373;
    m.slab(f, x - .101, x + .101, 4.32, 4.74, .1, .64, trim, 'flru');
  }
  lancet(m, f, 0, .64, 2.37, 4.04, .221, trim, { n: 9, bars: 0, mullion: false,
    rise: 1.72, lip: .277, depth: .73, tone: '#16181b', glow: -.46 });
  glassDoors(m, f, -1.11, 1.11, .65, 2.05, .31, 1, { tone: '#191b1e', steel: '#372f28' });
  stairs(m, -1.43, 1.43, -4.79, 1.43, .64, trim, 5);
}

function rooms(m, trim) {
  const f = face(0, -5.51, 0, 1);
  // 광장 쪽 돌벽 아래의 밤 조명은 층을 따라 위쪽으로 약해진다.
  const wash = (wall, l, r, top) => {
    const n = m.fine ? 12 : 3;
    for (let j = 0; j < n; j++) {
      const lo = top * j / n, hi = top * (j + 1) / n;
      panel(m, wall, l, r, lo, hi, .045, j % 2 ? '#b3ad9f' : '#b2ae9f', {
        rough: .93, metal: .01, glow: 1.86 * Math.max(.025, 1 - j / n) ** .89,
      });
    }
  };
  wash(face(0, -5.08, 0, 1), -5.22, 5.22, 19.52);
  for (const s of [-1, 1]) {
    wash(f, Math.min(s * 5.28, s * 23.66), Math.max(s * 5.28, s * 23.66), 12.2);
    for (const [c, n] of [[7.31, 1], [10, 2], [14.32, 3], [18.48, 2], [21.07, 1]]) {
      const x = c * s;
      for (const y of [1.59, 9.11]) sash(m, f, x, n, .876, y, y + 2.405, trim);
      backing(m, f, x, .883 + (n - 1) * 1.12, 5.36, 7.31, .136, trim, -.2);
      for (let j = 1; j < n; j++) {
        const c = x + (j - n * .5) * 1.12;
        m.slab(f, c - .114, c + .114, 5.36, 7.36, .112, .32, trim, 'f');
      }
      for (let i = 0; i < n; i++) lancet(m, f, x + (i - .5 * (n - 1)) * 1.12, 5.36, .883, 7.87, .223, trim,
        { tone: '#2a3441', n: 4, bars: 4, lip: .127 });
      if (m.fine && n === 3) {
        for (let j = 0; j < 6; j++) quatrefoil(m, f, x + .531 * (j - 2.5), 8.472, .248, .22);
      }
    }
    m.slab(f, Math.min(6 * s, 23.55 * s), Math.max(6 * s, 23.55 * s), 12.11, 12.32, -.05, .71, trim, 'ftu');
    for (const x of [11.32, 18.71]) {
      panel(m, f, s * x - 4.19, s * x + 4.19, .31, .98, .113, '#948471', { rough: .91, glow: -.14 });
    }
    const side = face(5.225 * s, mid, s, 0);
    for (let j = -2; j <= 2; j++) sash(m, side, j * 1.99, 1, .36, 18.37, 18.96, trim, { w: .342 });
    for (const x of [-4.01, 4.01]) sash(m, side, x, 1, .66, 15.25, 17.11, trim);
    const xf = 29.1 * s;
    const end = face(xf, -.39, 0, 1);
    wash(end, -5.54, 5.54, 12.36);
    sash(m, end, 0, 4, .918, 1.52, 3.98, trim, { step: 1.206 });
    sash(m, end, 0, 4, .918, 9.12, 11.58, trim, { step: 1.206 });
    sash(m, end, 0, 3, .592, 13.13, 14.63, trim, { step: .801, w: .769 });
    backing(m, end, 0, 3.12, 5.37, 7.32, .139, trim, -.18);
    for (const u of [-.56, .56]) m.slab(end, u - .112, u + .112, 5.37, 7.38, .106, .33, trim, 'f');
    for (let i = -1; i <= 1; i++) lancet(m, end, i * 1.12, 5.37, .88, 7.88, .232, trim, { bars: 4 });
    for (const u of [-3.42, 3.42]) sash(m, end, u, 1, .701, 5.49, 7.8, trim);
    const outside = face(34.74 * s, -10.77, s, 0);
    for (const y of [1.56, 5.36, 9.1]) {
      sash(m, outside, 0, 3, .88, y, y + 2.38, trim, { step: 1.4 });
      for (const v of [5.08, 8.71, -8.79]) sash(m, outside, s * v, 1, .765, y, y + 2.37, trim);
      sash(m, face(s * 23.66, -2.99, -s, 0), 0, 1, .773, y, y + 2.37, trim);
    }
    for (const y of [5.12, 7.82, 10.53]) sash(m, outside, -4.54 * s, 1, .73, y, y + 1.28, trim);
    sash(m, outside, 0, 3, .563, 13.08, 14.6, trim, { step: .791 });
    if (s > 0) lancet(m, outside, -4.53, .91, 1.29, 3.14, .197, trim, { bars: 1 });
    if (!m.fine) continue;
    for (let i = 0; i < 15; i++) {
      const u = (i - 7) * .32;
      m.slab(end, u - .09, u + .09, 4.43, 4.89, .02, .33, trim, 'flu');
    }
    m.slab(end, -2.47, 2.47, 4.89, 5.03, -.03, .52, trim, 'ftu');
    for (const x of [-9.36, 9.36]) m.slab(outside, x - .161, x + .161, .46, 12.69, .03, .49, trim, 'flr');
    const inner = face(s * 23.66, -2.99, -s, 0);
    for (const frame of [end, outside, inner]) {
      const limit = frame === outside ? 10.33 : frame === inner ? 2.33 : 5.41;
      for (let i = 0; i < 24; i++) {
        const y = .69 + i * .478;
        panel(m, frame, -limit, limit, y, y + .021, .057, '#817669', { rough: .92 });
      }
    }
  }
}

function parapets(m, wall, trim) {
  for (const s of [-1, 1]) {
    for (const f of [face(0, s > 0 ? -5.08 : -18.29, 0, s), face(5.225 * s, -11.685, s, 0)]) {
      const w = f.nx ? 6.61 : 5.22;
      m.slab(f, -w, w, 19.69, 19.91, -.55, .18, trim, 'flrtu');
      m.slab(f, -w, w, 19.89, 21.09, -.44, .01, wall, 'flrt');
      const count = f.nx ? 7 : 6, dx = 2 * w / (count - .33);
      for (let i = 0; i < count; i++) {
        const x = -w + i * dx;
        m.slab(f, x, x + dx * .67, 21.09, 21.68, -.48, .012, wall, 'flrt');
        if (m.fine) m.slab(f, x - .02, x + dx * .67 + .02, 21.59, 21.72, -.51, .088, trim, 'flrt');
      }
    }
  }
  if (m.fine) for (const x of [-1.8, 1.8]) strut(m, [x, 19.48, -6.17], [x, 25.2, -6.17], .069, '#b8b5ab', metal);
}

export function kuMain(lib, place = {}) {
  const m = new Mason(lib, place);
  const wall = m.finish('stone-rough', '#a19b8d', .46, .28), ashlar = m.finish('stone', '#cec9ba', .34, .26);
  m.box(-23.78, 23.78, -.46, eaves, -17.69, -5.51, wall, 'fb');
  m.box(-5.225, 5.225, -.46, 19.48, -18.29, -5.08, wall, 'fblr');
  for (const x of [-29.2, 29.2]) m.box(x - 5.54, x + 5.54, -.46, eaves, -21.61, -.39, wall, 'fblr');
  roofs(m, ashlar);
  towerFace(m, face(0, -5.08, 0, 1), wall, ashlar);
  rooms(m, ashlar);
  parapets(m, wall, ashlar);
  return m.build('Korea University Main Hall');
}
