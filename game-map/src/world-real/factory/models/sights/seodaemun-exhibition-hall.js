// 정본: [서대문형무소역사관](../../../../../../design/landmarks/MODERN-CANON.md#서대문형무소역사관)
// 보안과 청사. 앞은 세 연창과 돌 현관, 뒤는 작은 박공 문과 두 날개 사이의 마당이다.
import { Mason, face } from '../mason.js';
import { letters } from '../letters.js';
import { flag } from './flags-modern.js';
import { holesAt, metal, opening, wall } from './parts-modern.js';

const axis = 15.215, front = face(axis, 0, 0, 1), rear = face(axis, -15.8, 0, -1);
const glazing = { depth: .26, glass: '#596264', frame: '#858780' };
const rows = [{ w: 1.02, y0: 2.27, y1: 4.33, bars: [1, 5] }, { w: 1.02, y0: 6.91, y1: 9.1, bars: [1, 5] }];

function cap(m, f, a, b, h, t, stone, w = .19, k = .11) {
  const base = [[a, h], [b, t]], top = [[a, h + k], [b, t + k]];
  m.band(f, base, w, top, w, stone);
  const back = w < .12 ? -.01 : -.45;
  m.sheet(f, [[a, h + k, back], [b, t + k, back], [b, t + k, w], [a, h + k, w]], stone, [0, 1, 0]);
  if (m.fine) m.sheet(f, [[a, h, back], [b, t, back], [b, t + k, back], [a, h + k, back]], stone, [0, 0, -1]);
}

function buttress(m, f, u, h, { brick, stone }) {
  m.slab(f, u - .39, u + .39, -1.6, h - 2.81, -.07, .59, brick, 'flr');
  const a = u - .4, b = u + .4;
  m.sheet(f, [[a, h - 2.81, .62], [b, h - 2.81, .62], [b, h - 2.3, .24], [a, h - 2.3, .24]], stone, [0, 1, 1]);
  for (const v of [a, b]) m.sheet(f, [[v, h - 2.81, .04], [v, h - 2.81, .62], [v, h - 2.3, .24], [v, h - 2.3, .04]], stone, [v - u, 0, 0]);
  m.slab(f, u - .37, u + .37, h - 2.81, h - .12, -.03, .24, brick, 'flrt');
}

// 1층과 2층 사이에 벽기둥을 끊지 않는다. 끝칸의 세 줄은 박공 경사를 따른다.
function outer(m, f, u0, u1, { brick, stone, dark }, high, locations) {
  const holes = holesAt(locations, rows);
  wall(m, f, u0, u1, -1.6, 10.77, brick, holes, glazing);
  const path = [[u0, 10.77], [u1, 10.77], [u1, 11.71], [high, 12.91], [u0, 11.71]];
  m.plate(f, path, [], 0, brick, { rim: .35, back: true });
  cap(m, f, u0, high, 11.71, 12.91, stone);
  cap(m, f, high, u1, 12.91, 11.71, stone);
  buttress(m, f, u0 + .41, 11.82, { brick, stone });
  buttress(m, f, u1 - .41, 11.82, { brick, stone });
  for (let i = 1; i < locations.length; i++) {
    const x = (locations[i - 1] + locations[i]) / 2;
    const y = 12.76 - 1.2 * Math.abs(high - x) / (x < high ? high - u0 : u1 - high);
    m.slab(f, x - .19, x + .19, -1.6, y, 0, .21, brick, 'flrt');
  }
  if (!m.fine) return;
  for (const { u0, u1, y0, y1 } of holes) {
    m.slab(f, u0 - .11, u1 + .11, y1, y1 + .19, 0, .065, dark, 'flrtu');
    m.slab(f, u0, u1, y0 - .08, y0 + .018, -.23, .06, stone, 'flrt');
  }
  for (const dy of [.24, .43, .62]) {
    cap(m, f, u0 + .5, high, 11.86 - dy, 12.91 - dy, dark, .09, .08);
    cap(m, f, high, u1 - .5, 12.91 - dy, 11.86 - dy, dark, .09, .08);
  }
}

// 3개의 구멍을 뒤에서 봐도 하늘이 보인다. 지붕면보다 높은 박공 자체에 앞뒤 면을 준다.
function highGable(m, f, span, peak, { brick, stone, dark }) {
  const openings = [-.94, 0, .94].map(x => opening(x - .18, x + .18, 13.57, x ? 14.87 : 15.02, .14, m.fine ? 6 : 2));
  const peakY = peak - .11;
  m.plate(f, [[-span, 10.77], [span, 10.77], [span, 11.71], [0, peakY], [-span, 11.71]], openings, 0, brick, { depth: .39, back: true, rim: .39 });
  cap(m, f, -span, 0, 11.71, peakY, stone);
  cap(m, f, 0, span, peakY, 11.71, stone);
  if (!m.fine) return;
  const n = f === front ? 6 : 5;
  for (let i = -n; i <= n; i++) {
    const u = i * .94, h = peakY - (peakY - 11.71) * Math.abs(u) / span - .47;
    const y = i === 0 ? 11.13 : Math.abs(i) < 5 ? 10.94 : f === front ? 5.4 : 10.78;
    const p = [[u - .31, y], [u - .31, h - .26], [u, h], [u + .31, h - .26], [u + .31, y]];
    const edge = [[u - .47, y], [u - .47, h - .13], [u, h + .25], [u + .47, h - .13], [u + .47, y]];
    m.band(f, p, .1, edge, .1, brick);
    m.edge(f, [...p].reverse(), 0, .1, dark, false);
  }
}

function arch(m, f, x, spring, r, width, { brick, dark }) {
  const n = m.fine ? 16 : 6;
  const arc = t => Array.from({ length: n + 1 }, (_, i) => [x + Math.cos(i * Math.PI / n) * (r + t), spring + Math.sin(i * Math.PI / n) * (r + t)]);
  m.band(f, arc(0), .08, arc(width), .08, dark);
  if (!m.fine) return;
  m.band(f, arc(.12), .17, arc(width - .07), .17, brick);
  m.edge(f, arc(.12), .08, .17, dark, false);
  m.edge(f, arc(width - .07), .08, .17, dark, false, false);
  for (let i = 0; i <= 4; i++) {
    const a = Math.PI * i / 4;
    m.parts.bar(m.place(m.on(f, x, spring, -.15)), m.place(m.on(f, x + Math.cos(a) * r, spring + Math.sin(a) * r, -.15)), .044, '#9a9e91', { ...metal, sides: 4 });
  }
}

function centre(m, f, s) {
  const main = f === front, a = main ? 6.85 : 5.48, { brick, dark, stone } = s;
  const upper = main ? [-2.86, 0, 2.86] : [0];
  const holes = holesAt(upper, [{ w: 1.84, y0: 6.99, y1: main ? 10.4 : 9.43, arch: .92, bars: [3, 5] }]);
  if (main) holes.push(...holesAt([-4.77, -3.83, -2.89, 2.89, 3.83, 4.77], [{ w: .52, y0: 3.09, y1: 4.83, bars: [0, 6] }]));
  else holes.push(...holesAt([-4.12, -2.58, 2.58, 4.12], [{ w: .92, y0: 2.2, y1: 4.71, bars: [1, 4] }, { w: .92, y0: 6.94, y1: 9.59, arch: .17, bars: [1, 4] }]));
  holes.push({ u0: -.9, u1: .9, y0: main ? 1.31 : .27, y1: main ? 4.45 : 3.13, arch: main ? .62 : 0, bars: [3, 1], door: true });
  if (!main) holes.push({ u0: -.66, u1: .66, y0: 5.33, y1: 6.28, bars: [1, 0] });
  wall(m, f, -a, a, -1.6, 10.77, brick, holes, { ...glazing, frame: '#838478' });
  highGable(m, f, a, main ? 17.25 : 16.89, s);
  for (const x of upper) arch(m, f, x, main ? 9.48 : 8.51, .92, .46, s);
  if (main) {
    if (m.fine) {
      // 세 연창의 굵은 가운데 살, 쌍여닫이문 아랫판과 경첩이 붙은 틀.
      for (const u of upper) {
        m.slab(f, u - .062, u + .062, 6.96, 9.49, -.18, -.092, stone, 'flr');
        m.slab(f, u - .89, u + .89, 9.41, 9.51, -.23, -.08, stone, 'flrtu');
      }
      const paint = m.finish('stucco', '#858a7c', .38, .29);
      m.slab(f, -.898, .898, 1.31, 2.24, -.235, -.13, paint, 'flrt');
      for (let i = -2; i <= 2; i++) {
        const u = i * .43;
        m.slab(f, u - .038, u + .038, 1.31, 3.88, -.18, -.06, paint, 'flr');
      }
      for (const side of [-1, 1]) {
        m.bar(f, .115 * side, 2.6, -.096, [.05, .33, .056], '#997633', metal);
        const u = side * 6.39;
        m.slab(f, u - .388, u + .388, 5.97, 6.22, .54, .623, stone, 'flrtu');
      }
    }
    m.slab(f, -4.08, 4.08, 6.45, 6.79, -.05, .32, dark, 'flrtu');
    m.slab(f, -4.17, 4.17, 6.75, 6.83, -.04, .37, stone, 'flrtu');
    m.slab(f, -1.59, 1.59, -.35, 1.31, 0, .3, stone, 'flrt');
    m.slab(f, -1.56, 1.56, 4.49, 5.41, 0, .12, stone, 'flrtu');
    for (const side of [-1, 1]) {
      const x = side * 1.28;
      m.slab(f, x - .36, x + .36, 1.31, 4.54, 0, .12, stone, 'flrt');
      buttress(m, f, side * 6.39, 11.82, s);
    }
    if (m.fine) for (let i = 0; i < 8; i++) {
      const x = -4 + i;
      m.band(f, [[x, 6], [x + .5, 6.44], [x + 1, 6]], .21, [[x + .1, 6], [x + .5, 6.31], [x + .9, 6]], .21, dark);
    }
  } else {
    for (const x of [-4.87, -3.32, -1.56, 1.56, 3.32, 4.87]) m.slab(f, x - .16, x + .16, -1.6, 10.78, 0, .19, brick, 'flrt');
    m.slab(f, -1.47, 1.47, -1.6, .28, 0, 1.27, stone, 'flrt');
    for (const x of [-1.24, 1.24]) m.slab(f, x - .14, x + .14, .28, 4.01, 0, 1.19, dark, 'flrt');
    m.plate(f, [[-1.55, 3.68], [1.55, 3.68], [1.55, 4.04], [0, 5.05], [-1.55, 4.04]], [], 1.25, brick, { rim: 1.27 });
    cap(m, f, -1.6, 0, 4, 5.04, stone, 1.29);
    cap(m, f, 0, 1.6, 5.04, 4, stone, 1.29);
  }
}

function porch(m, { stone, curb }) {
  const x = axis;
  // 아래쪽 돌계단이 한 단씩 더 넓다.
  const n = m.fine ? 6 : 2;
  for (let i = 0; i < n; i++) {
    const r = i / (n - 1), width = 2.21 + 1.59 * r;
    m.slab(front, -width, width, -1.6, 1.36 - r * 1.14, -.06, 1.82 + 1.49 * r, stone, 'flrt');
  }
  m.slab(front, -3.62, 3.62, 5.1, 5.54, -.03, 2.5, stone, 'flrtu');
  for (const s of [-1, 1]) {
    const k = x + s * 1.67;
    m.box(k - .22, k + .22, 1.34, 5.13, 1.25, 1.64, stone, 'fblr');
    if (!m.fine) continue;
    m.box(k - .266, k + .266, 1.35, 1.52, 1.24, 1.68, curb, 'fblrt');
    m.box(k - .22, k + .22, 4.88, 5.11, 1.19, 2.47, curb, 'fblru');
    const at = (r, y) => m.place([x + s * (2.13 + r * 1.66), y + 1.3 - r * 1.13, 1.75 + r * 1.52]);
    const bar = (a, b, w) => m.parts.bar(a, b, w, '#82322b', { ...metal, sides: 4 });
    bar(at(0, .93), at(1, .93), .067);
    for (let i = 0; i <= 12; i++) bar(at(i / 12, -.25), at(i / 12, .93), i % 6 ? .032 : .057);
  }
  if (!m.fine) return;
  m.slab(front, -3.68, 3.68, 5.51, 5.59, -.03, 2.56, curb, 'flrtu');
  for (const x of [-2.83, -1.24, 0, 1.24, 2.83]) m.slab(front, x - .181, x + .181, 5.086, 5.12, 1.83, 2.12, curb, 'u');
  for (const [x, y, z, color] of [[-1.714, 5.166, 2.522, '#674320'], [-1.735, 5.192, 2.57, '#ffce74']]) {
    letters(m, front, '서대문형무소역사관', x, y, z, .254, color, { gap: .56, thick: .096, finish: metal });
  }
}

function fence(m, side) {
  // 지하창 앞 철제 울타리는 계단에서 끊는다. 깃대는 울타리와 벽 사이에 선다.
  const post = (a, b, w, c = '#672721') => m.parts.bar(m.place(a), m.place(b), w, c, { ...metal, sides: 4 });
  const x0 = axis + side * 4.04, x1 = axis + side * 15.28;
  const at = (r, h) => [x0 + (x1 - x0) * r, h, 1.39];
  for (const y of [.21, 1.38]) post(at(0, y), at(1, y), .067);
  for (let i = 0; i <= 56; i++) {
    const key = i % 8 === 0;
    post(at(i / 56, key ? -.9 : .21), at(i / 56, key ? 1.51 : 1.38), key ? .117 : .048);
  }
  const x = axis + side * 5.37;
  post([x, -.46, 1.12], [x, 9.9, 1.12], .054, '#c0c1b8');
  post([x, 9.86, 1.12], [x, 9.96, 1.12], .078, '#c19d57');
  foldedFlag(m, x, side < 0);
  const pipe = axis + side * 7.04;
  post([pipe, .12, -.51], [pipe, 10.71, -.51], .148, '#473d34');
  for (const centre of [8.3, 11.2, 13.3]) {
    const u = side * centre, f = face(axis, -.66, 0, 1);
    m.leaf(f, [[u - .27, .27, .03], [u + .27, .27, .03], [u + .27, .79, .03], [u - .27, .79, .03]], '#241c18', metal);
    for (const dx of [-.14, 0, .14]) {
      const a = axis + u + dx;
      post([a, .27, -.59], [a, .79, -.59], .036, '#63544a');
    }
  }
}

// 깃대 꼭대기에서 아래로 접힌 천을 따라 태극과 괘의 좌표도 옮긴다.
function foldedFlag(m, x, national) {
  const f = face(x, 1.12, 0, 1), color = national ? '#faf8f1' : '#67bada';
  const point = (s, t, inset = 0) => [
    1.21 * s - (.14 + .25 * s) * t,
    9.78 - 1.39 * s - 1.58 * t + .27 * s * t,
    .034 + .44 * s + .37 * t + .064 * Math.sin(s * 9.7 + t * 2) + inset,
  ];
  const shared = (pts, c) => {
    m.leaf(f, pts, c, { rough: .8 });
    const back = pts.map(([u, y, w]) => [-u, y, -w + .008]);
    m.leaf(face(x, 1.12, 0, -1), back, c, { rough: .8 });
  };
  for (let i = 0; i < 12; i++) for (let j = 0; j < 6; j++) {
    const s = i / 12, t = j / 6;
    shared([point(s, t), point(s + 1 / 12, t), point(s + 1 / 12, t + 1 / 6), point(s, t + 1 / 6)], color);
  }
  if (!national) return;
  const canvas = {
    fine: true,
    leaf: (f, pts, c) => {
      const path = offset => pts.map(([a, b]) => point(.5 + a / 3, .5 - b / 2, offset));
      m.leaf(f, path(.046), c, { rough: .8 });
      m.leaf(face(x, 1.12, 0, -1), path(-.052).map(([u, y, w]) => [-u, y, -w]), c, { rough: .8 });
    },
  };
  flag(canvas, f, 0, 0, 0, 2, '#23242b', { raised: '#c2313a', inset: '#184a96' });
}

// 뒤쪽 경사로는 두 날개 사이 안마당을 마주 본다. 철제 울타리는 출입구 앞에서 끊긴다.
function yard(m, s) {
  const f = rear;
  const at = (u, y, w) => m.place(m.on(f, u, y, w));
  const bar = (a, b, r = .033) => m.parts.bar(at(...a), at(...b), r, '#813630', { ...metal, sides: 5 });
  m.sheet(f, [[-4.8, .025, 1.16], [-1.46, .28, 1.16], [-1.46, .28, .26], [-4.8, .025, .26]], s.curb, [0, 1, 0]);
  m.sheet(f, [[-4.8, -.94, 1.16], [-1.46, -.94, 1.16], [-1.46, .28, 1.16], [-4.8, .025, 1.16]], s.curb);
  for (const w of [.28, 1.14]) {
    for (const y of [.54, .95]) bar([-4.78, .025 + y, w], [-1.46, .28 + y, w], .044);
    for (let i = 0; i < 5; i++) {
      const u = -4.78 + i * .83, y = .025 + i * .06375;
      bar([u, y, w], [u, y + .96, w], .046);
    }
  }
  for (const side of [-1, 1]) {
    const a = 5.14 * side, b = 15.69 * side;
    for (const y of [.2, 1.07]) bar([a, y, 4.06], [b, y, 4.06], .05);
    for (let j = 0; j <= 45; j++) {
      const u = a + (b - a) * j / 45, post = j % 5 === 0;
      bar([u, post ? -.65 : .2, 4.06], [u, post ? 1.22 : 1.07, 4.06], post ? .067 : .031);
    }
  }
  for (const y of [.2, 1.07]) bar([15.69, y, 4.06], [15.69, y, -16.02], .05);
  for (let i = 0; i <= 84; i++) {
    const w = 4.06 - 20.08 * i / 84, post = i % 7 === 0;
    bar([15.69, post ? -.65 : .2, w], [15.69, post ? 1.21 : 1.07, w], post ? .067 : .03);
  }
}

function roofs(m, { brick, dark, stone }) {
  const slate = '#606767';
  // 옆동 두 곳이 가운데보다 뒤로 길다. 골의 두 모서리에 맞춰 앞 지붕도 꺾는다.
  for (const [x0, x1, mid, y, z0, z1] of [[0, 9.735, 4.65, 12.46, -18.72, -.66], [9.735, 20.695, axis, 13.1, -15.8, 0], [20.695, 30.43, 25.8, 12.46, -18.72, -.66]]) {
    for (const edge of [x0, x1]) {
      const a = [edge, 10.77, z0], b = [mid, y, z0], c = [mid, y, z1], d = [edge, 10.77, z1];
      const panel = (p, q, r, t) => m.parts.flat([p, q, r, p, r, t].flatMap(v => m.place(v)), slate, metal);
      if (edge < mid) panel(d, c, b, a);
      else panel(a, b, c, d);
      if (m.fine) {
        for (let i = 1; i < 13; i++) {
          const t = i / 13, at = z => m.place([edge * (1 - t) + mid * t, 10.78 + (y - 10.77) * t, z]);
          m.parts.bar(at(z0 + .28), at(z1 - .23), .04, '#393d40', { ...metal, sides: 3 });
        }
      }
    }
    if (m.fine) m.parts.bar(m.place([mid, y, z0]), m.place([mid, y, z1]), .165, '#303739', { ...metal, sides: 5 });
  }
  for (const x of [9.735, 20.695]) for (const z of [-14.6, -8.11]) {
    m.box(x - .33, x + .33, 10.66, 12.29, z - .52, z + .52, brick);
    m.box(x - .4, x + .4, 12.27, 12.58, z - .58, z + .58, stone);
    if (m.fine) m.box(x - .24, x + .24, 12.58, 12.61, z - .34, z + .34, dark, 't');
  }
}

export function seodaemunExhibitionHall(lib, place = {}) {
  const m = new Mason(lib, place);
  const s = {
    brick: m.finish('brick', '#945745', .55, .53), dark: m.finish('brick', '#7b3e30', .49, .53),
    stone: m.finish('stone', '#c2b29c', .48, .38), curb: m.finish('concrete', '#ae9f8e', .39, .34),
  };
  for (const side of [-1, 1]) {
    const entrySide = face(axis, -.66, 0, 1), backSide = face(axis, -18.72, 0, -1);
    outer(m, entrySide, ...[6.85, axis].map(x => x * side).sort((a, b) => a - b), s, side * 10.57, [7.81, 9.68, 11.55, 13.42].map(v => v * side));
    outer(m, backSide, ...[5.48, axis].map(x => x * side).sort((a, b) => a - b), s, side * 10.57, [7.23, 9.3, 11.37, 13.44].map(v => v * side));
    const x = axis + side * 6.85, k = axis + side * 5.48;
    m.box(x - .04, x + .04, -1.6, 11.74, -.71, 0, s.brick, 'lrt');
    m.box(k - .04, k + .04, -1.6, 10.77, -18.72, -15.78, s.brick, 'lrt');
    m.box(Math.min(x, k), Math.max(x, k), 10.76, 10.77, -.66, 0, s.dark, 't');
    const f = side === -1 ? face(0, -18.72, -1, 0) : face(30.43, -.66, 1, 0);
    const windows = Array.from({ length: 9 }, (_, i) => 1.47 + i * 1.89);
    const holes = holesAt(windows, rows);
    wall(m, f, 0, 18.06, -1.6, 10.77, s.brick, holes, glazing);
    for (const u of [2.41, 10.01, 15.65]) {
      if (m.fine) m.bar(f, u, 5.21, .33, [.118, 10.75, .122], '#463431', metal);
    }
    if (m.fine) for (const {u0, u1, y0, y1} of holes) {
      m.slab(f, u0, u1, y0 - .081, y0 + .018, -.245, .065, s.stone, 'flrt');
      m.slab(f, u0 - .101, u1 + .101, y1, y1 + .21, 0, .053, s.dark, 'flru');
    }
    m.slab(f, 0, 18.06, 10.36, 10.76, 0, .29, s.dark, 'flrtu');
    for (let j = 0; j <= 9; j++) {
      const u = .53 + j * 1.89;
      m.slab(f, u - .17, u + .17, -1.6, 10.42, 0, .22, s.brick, 'flrt');
      if (m.fine) m.slab(f, u - .23, u + .23, 10.01, 10.38, 0, .28, s.dark, 'flrtu');
    }
  }
  if (m.fine) for (const side of [-1, 1]) fence(m, side);
  centre(m, front, s);
  centre(m, rear, s);
  porch(m, s);
  if (m.fine) yard(m, s);
  roofs(m, s);
  return m.build('Seodaemun Prison exhibition hall');
}
