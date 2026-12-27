// 정본: [원각사지 십층석탑](../../../../../../design/landmarks/MODERN-CANON.md#원각사지-십층석탑)
// 십 층 모두를 쌓되, 아래 3층은 기단과 같이 네 방향으로 내민 평면이다.
import { Mason, face } from '../mason.js';
import { glassCase } from './wongaksa-glass-modern.js';
import { relief } from './wongaksa-relief-modern.js';
import { cornice, gable, lotus } from './wongaksa-stone-modern.js';

const x0 = 4.56, z0 = -4.55;

function outline(r, stepped) {
  const w = r * .56;
  const base = stepped ? [[-w, r], [w, r], [w, w]] : [[-r, r]];
  return [[1, 0], [0, 1], [-1, 0], [0, -1]].flatMap(([c, s]) => base.map(([x, z]) => [x0 + x * c + z * s, z0 + z * c - x * s]));
}

// 수평 띠와 비스듬히 내민 돌을 같은 모서리에서 잇는다.
function stack(m, steps, stepped, { floor = false } = {}) {
  let low;
  for (const [height, radius, finish] of steps) {
    const path = outline(radius, stepped);
    const high = path.map(([x, z]) => [x, height, z]);
    if (low) for (let i = 0; i < high.length; i++) {
      const a = low[i], b = low[(i + 1) % low.length], c = high[(i + 1) % high.length], d = high[i];
      const out = [a[2] - b[2], 0, b[0] - a[0]];
      const q = out[0] * (a[0] - d[0]) + out[2] * (a[2] - d[2]);
      m.poly([a, b, c, d], finish, [out[0], q * 2, out[2]], { eaves: height });
    }
    low = high;
  }
  if (floor) m.floor(low.map(([x, , z]) => [x, z]), steps.at(-1)[0], steps.at(-1)[2]);
}

function rail(m, f, w, y, h, depth, stone, n) {
  for (const v of [0, h * .69]) m.slab(f, -w, w, y + v, y + v + h * .18, -.013, depth, stone, 'flrtu');
  for (let j = 0; j <= n; j++) {
    const x = w * (2 * j / n - 1), r = j === 0 || j === n ? .033 : .021;
    m.slab(f, x - r, x + r, y, y + h, 0, depth + .021, stone, 'flrt');
  }
}

function details(m, f, w, y, h, trim, stone) {
  const dot = (u, y, z) => m.place(m.on(f, u, y, z));
  rail(m, f, w * .96, y + h * .04, h * .18, .03, stone, 4);
  for (const x of [-w * .92, w * .92]) {
    m.parts.bar(dot(x, y + h * .2, 0), dot(x, y + h * .62, 0), .051, '#a9a18e', { sides: 6, rough: .84 });
  }
  for (let i = -2; i <= 2; i++) {
    const u = i * w * .4;
    m.sheet(f, [[u - .037, y + h * .6, 0], [u + .037, y + h * .6, 0], [u + .092, y + h * .725, .124], [u - .092, y + h * .725, .124]], stone);
    m.slab(f, u - .077, u + .077, y + h * .64, y + h * .683, 0, .094, trim, 'flrtu');
  }
}

// 굄대 아래에서 올려다봐도 안쪽이 보이지 않도록 亞자 부분을 세 직사각형으로 나눈다.
function closeBottom(m, y, r, stepped, finish) {
  const w = stepped ? r * .56 : r;
  const strip = (a, b, d) => m.poly([[a, -d], [b, -d], [b, d], [a, d]].map(([x, z]) => [x0 + x, y, z0 + z]), finish, [0, -1, 0]);
  strip(-w, w, r);
  if (stepped) {
    strip(-r, -w, w);
    strip(w, r, w);
  }
}

function tower(m) {
  const stone = m.finish('stone', '#c9c2ae', .43, .41);
  const trim = m.finish('stone', '#e0d9c0', .35, .39);
  const dark = m.finish('stone', '#898271', .47, .55);
  const base = .066, step = .512;
  for (let i = 0; i < 3; i++) {
    const r = 2.03 - i * .18, y = base + i * step;
    const courses = m.fine ? [
      [y, r, stone], [y + .07, r, trim], [y + .14, r - .12, stone], [y + .18, r - .12, dark],
      [y + .18, r - .21, trim], [y + .53, r - .21, stone], [y + .61, r - .064, dark], [y + .69, r - .064, trim],
    ] : [[y, r - .15], [y + .55, r - .15, stone], [y + .69, r, trim]];
    stack(m, courses.map(([v, w, finish]) => [y + (v - y) * step / .69, w, finish]), true, { floor: true });
    if (m.fine) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const f = face(x0 + a * (r - .21), z0 + b * (r - .21), a, b);
      if (i === 1) {
        const border = face(x0 + a * (r - .116), z0 + b * (r - .116), a, b);
        lotus(m, border, (r - .14) * .54, y + .09, 1, stone, trim);
        lotus(m, f, (r - .21) * .54, y + .395, -1, stone, trim);
      }
      if (i === 2) {
        const top = face(x0 + a * (r - .095), z0 + b * (r - .095), a, b);
        rail(m, top, (r - .073) * .53, y + step - .004, .198, .047, trim, 6);
      }
    }
  }
  let y = base + 3 * step;
  const heights = [1.36, 1.296, 1.265, 1.094, 1.032, .987, .936, .89, .832, .736];
  for (let i = 0; i < heights.length; i++) {
    const h = heights[i], r = i < 3 ? 1.43 - i * .107 : .687 - (i - 3) * .045;
    const extend = i < 3 ? .237 : .185;
    const double = i === 2;
    const stepped = i < 3;
    closeBottom(m, y, r + .065, stepped, dark);
    const hip = h * (double ? .747 : 1);
    stack(m, [
      [y, r + .065], [y + h * .075, r + .065, trim], [y + h * .12, r, stone],
      [y + hip * .586, r, stone], [y + hip * .765, r - .011, dark],
      [y + h * .88, r - .062, stone], [y + h, r - .062, trim],
    ], stepped, { floor: true });
    cornice(m, outline, r, stepped, y, hip, extend, trim, stone, dark);
    if (double) cornice(m, outline, r - .062, true, y + h * .439, h * .558, extend * .81, trim, stone, dark);
    if (m.fine) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const f = face(x0 + a * r, z0 + b * r, a, b);
      const w = r * (stepped ? .56 : 1);
      details(m, f, w, y, hip, trim, stone);
      if (stepped) relief(m, f, w, y, hip, trim, stone, dark);
      gable(m, f, w, y, hip, extend, dark, trim);
      if (double) gable(m, face(x0 + a * (r - .062), z0 + b * (r - .062), a, b), w, y + h * .439, h * .558, extend * .81, dark, trim);
    }
    if (i === heights.length - 1) {
      // 상륜부가 사라진 자리에 십자로 만나는 마루만 남았다.
      for (const [nx, nz] of [[0, 1], [1, 0]]) {
        const f = face(x0, z0, nx, nz);
        const end = .455, top = y + h + (nx ? .036 : .03);
        m.slab(f, -end, end, y + h - .045, top, -.041, .041, trim, 'flrt');
        m.sheet(f, [[-end, y + h - .045, -.041], [end, y + h - .045, -.041], [end, top, -.041], [-end, top, -.041]], trim, [0, 0, -1]);
      }
    }
    y += h;
  }
}

export function wongaksaPagoda(lib, place = {}) {
  const m = new Mason(lib, place);
  const deck = m.finish('stone-large', '#888478', .33, .49);
  m.box(.023, 9.097, -1.89, .066, -9.087, -.013, deck);
  tower(m);
  glassCase(m, x0, z0);
  return m.build('Ten-storey stone pagoda at Wongaksa');
}
