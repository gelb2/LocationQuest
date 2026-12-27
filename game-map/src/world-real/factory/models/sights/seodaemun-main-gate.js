// 정본: [서대문형무소의 담과 망루](../../../../../../design/landmarks/MODERN-CANON.md#서대문형무소의-담과-망루)
import { Mason, face } from '../mason.js';
import { strokesOf } from '../letters.js';
import { metal, opening, sheet, wall } from './parts-modern.js';
import { prisonMaterials } from './prison-modern.js';
import { pier, prisonWall, tower } from './wall-modern.js';

const outer = face(8.15, -.33, 0, 1), inner = face(8.15, -2.94, 0, -1);
const gable = (eave, peak) => [[-4.52, 4.09], [-3.72, eave], [0, peak], [3.72, eave], [4.52, 4.09]];
const streetTop = gable(5.95, 7.4), yardTop = gable(5.77, 7.55);
const dark = '#2e3130';
const rect = (m, f, a, b, y, h, w, color) => m.leaf(f, opening(a, b, y, h).map(p => [...p, w]), color, metal);

// 돌띠를 따라 가운데 글자는 똑바로, 양쪽 글자는 비스듬히 선다.
function inscription(m) {
  const text = '서대문형무소역사관';
  for (let i = 0; i < text.length; i++) {
    const u = (i - 4) * .254, t = Math.asin(u / 1.36), y = 2.55 + .732 * Math.cos(t);
    const a = -Math.atan(.732 * Math.tan(t) / 1.36);
    const point = (i, j) => [u + i * Math.cos(a) - j * Math.sin(a), y + i * Math.sin(a) + j * Math.cos(a), .187];
    for (const line of strokesOf(text[i])) for (let k = 1; k < line.length; k++) {
      const [x0, y0] = line[k - 1], [x1, y1] = line[k], dx = (x1 - x0) * .2, dy = (y1 - y0) * .244;
      const l = .013 / (Math.hypot(dx, dy) || 1), p = dx * l, q = dy * l, x = (x0 - .5) * .2, h = (y0 - .5) * .244;
      m.leaf(outer, [point(x - p + q, h - q - p), point(x + dx + p + q, h + dy + q - p),
        point(x + dx + p - q, h + dy + q + p), point(x - p - q, h - q + p)], '#252522', metal);
    }
  }
}

// 마당에서 보이는 세로 창은 가운데가 더 높다. 창 뒤의 유리 한 장은 세 칸을 함께 받친다.
function upperWindows(m, f, s) {
  const panes = [], depth = m.fine ? .197 : .061;
  for (const j of [-1, 0, 1]) {
    const c = -.28 + j * .69, top = j ? 5.15 : 5.28;
    const outline = opening(c - .166, c + .166, 3.93, top, .121, m.fine ? 6 : 2);
    panes.push(outline);
    m.edge(f, outline, 0, -depth, s.dark, true, true);
    if (!m.fine) continue;
    m.slab(f, c - .2, c + .2, 3.862, 3.948, -.161, .042, s.brick, 'flrt');
    const frame = opening(c - .145, c + .145, 3.951, top - .025, .108, 6);
    m.band(f, outline, -.166, frame, -.166, s.cap);
  }
  m.leaf(f, opening(-1.193, .633, 3.91, 5.32).map(p => [...p, -depth + .008]),
    '#f3ceb0', { rough: .14, metal: .3, glow: .12 });
  return panes;
}

function gateRoof(m, f, s, street, w, holes) {
  const top = street ? streetTop : yardTop;
  const windows = street ? [] : upperWindows(m, f, s);
  const profile = top.map(([x, y]) => [x * .966, y - .171]);
  const body = [[-4.52, -1.5], [4.52, -1.5], [4.52, 4.09], ...profile.slice().reverse(), [-4.52, 4.09]];
  m.plate(f, body, [...holes, ...windows], 0, s.brick, { eaves: 6 });
  for (const h of holes) m.edge(f, h, 0, w + .02, s.brick, true, true);
  m.band(f, top, .088, profile, .088, s.cap);
  m.edge(f, profile, 0, .088, s.cap, false);
  if (!street) return;
  for (let i = 1; i < top.length; i++) {
    const [x, y] = top[i - 1], [u, v] = top[i];
    // 지붕의 앞뒤 모서리를 각각의 박공선에 붙인다.
    m.sheet(f, [[x, y, .088], [u, v, .088], [...yardTop[i], -2.698], [...yardTop[i - 1], -2.698]], s.sill, [(x + u) / 2, 1, 0]);
    if (!m.fine) continue;
    const count = Math.round(Math.hypot(u - x, v - y) / .82);
    for (let j = 1; j < count; j++) {
      const t = j / count, [p, q] = profile[i - 1], [r, h] = profile[i];
      const joint = a => [x + (u - x) * a, y + (v - y) * a], base = a => [p + (r - p) * a, q + (h - q) * a];
      m.band(f, [joint(t - .002), joint(t + .002)], .097, [base(t - .002), base(t + .002)], .097, s.sill);
    }
  }
  m.box(3.63, 12.67, -1.5, 4.09, -2.94, -.33, s.brick, 'lr');
}

function entrance(m, f, s) {
  const n = m.fine ? 18 : 4, street = f === outer;
  const main = opening(-1.19, 1.19, .04, 3.02, .47, n);
  const holes = [main, opening(-3.46, -2.47, .05, 2.04), opening(2.47, 3.46, .05, 2.04)];
  const w = m.fine ? street ? -.59 : -.07 : -.037;
  gateRoof(m, f, s, street, w, holes);
  const arc = main.slice(2);
  const high = arc.map(([x, y]) => [x * 1.28, 2.55 + (y - 2.55) * 2.12]);
  const granite = m.fine ? m.finish('stone', '#cdc8b7', .49, .72) : s.cap;
  m.band(f, arc, .16, high, .16, granite);
  m.edge(f, arc, 0, .16, s.sill, false);
  if (m.fine) {
    m.edge(f, high, 0, .16, granite, false, false);
    for (let k = 2; k < n; k += 2) {
      const [a, b] = arc[k], [c, d] = high[k];
      rectJoint(m, f, a, b, c, d, .007, .167, '#82786f');
    }
  }
  m.leaf(f, main.map(([x, y]) => [x, y, w]), street ? '#8993a0' : '#a3a59f', metal);
  for (const h of holes.slice(1)) {
    const a = h[0][0], b = h[1][0];
    // 마당 오른쪽 문에서 담 밖까지 같은 축으로 관통한다.
    if (street ? a < 0 : a > 0) {
      if (street) m.edge(f, h, w + .02, -2.61 + (m.fine ? .05 : .017), s.dark);
    } else {
      rect(m, f, a, b, .05, 2.04, w, '#82898a');
    }
    if (street) m.slab(f, a - .07, b + .07, 2.03, 2.32, 0, .12, s.cap, m.fine ? 'flrtu' : 'f');
  }
  if (!m.fine) return;
  if (street) {
    m.slab(f, -.71, .71, 4.76, 5.36, 0, .091, s.sill, 'flrtu');
    for (const c of [-.55, 0, .55]) m.slab(f, c - .132, c + .132, 6.07, 6.39, 0, .075, s.cap, 'flrtu');
    m.slab(f, -.23, .23, 3.44, 3.73, -.03, .174, s.cap, 'flrtu');
    inscription(m);
    m.bar(f, 0, 7.32, .4, [.047, .047, .67], '#373731', metal);
    m.bar(f, 0, 7.32, .75, [.4, .102, .19], '#404139', metal);
    for (const sign of [-1, 1]) {
      for (let j = 0; j < 6; j++) {
        const a = 2.43 + j * .194;
        m.slab(f, sign * (a + .09) - .084, sign * (a + .09) + .084, 2.32, 2.63, -.01, .03, s.dark, 'flt');
      }
      const c = sign * 2.98;
      rect(m, f, c - .26, c + .26, 2.09, 2.26, .127, '#46463e');
    }
    for (const sign of [-1, 1]) {
      const u = .598 * sign;
      rect(m, f, u - .014, u + .014, .05, 2.55, w + .022, '#596367');
      rect(m, f, u - .24, u + .24, .95, 1.77, w + .034, '#899092');
    }
  } else {
    for (let i = 1; i <= 5; i++) rect(m, f, -1.19, 1.19, i * .505 - .021, i * .505 + .021, w + .042, '#474944');
    for (const u of [-.94, .94]) rect(m, f, u - .02, u + .02, .05, 2.54, w + .055, '#4a4e4b');
    rect(m, f, -.21, .21, 1.11, 1.48, w + .05, dark);
    for (let k = -2; k <= 2; k++) rect(m, f, k * .079 - .014, k * .079 + .014, 1.11, 1.48, w + .072, '#a0a29a');
    m.slab(f, -3.17, -2.75, 2.08, 2.31, 0, .065, s.cap, 'flrtu');
    // 왼쪽 철문의 보강재와 오른쪽으로 젖힌 두 짝.
    for (const y of [.07, 2.02]) for (const a of [-3.44, -2.49]) {
      rectJoint(m, f, a, y, -2.965, y < 1 ? .64 : 1.47, .016, w + .029, '#454743');
    }
    rect(m, f, -2.981, -2.949, .07, 2.02, w + .03, '#434b4a');
    rect(m, f, -3.44, -2.49, 1.02, 1.061, w + .049, '#434b4a');
    for (const u of [2.499, 3.431]) {
      m.bar(f, u, 1.049, .22, [.054, 1.996, .534], '#818785', metal);
      m.bar(f, u, .987, .45, [.093, .046, .115], '#434743', metal);
    }
  }
  rect(m, f, -.018, .018, .071, 3.01, w + .033, '#474e50');
}

function rectJoint(m, f, a, b, c, d, half, w, color) {
  const scale = half / Math.hypot(c - a, d - b), p = (d - b) * scale, q = (a - c) * scale;
  m.leaf(f, [[a + p, b + q, w], [c + p, d + q, w], [c - p, d - q, w], [a - p, b - q, w]], color, metal);
}

function booth(m, s) {
  const paint = m.finish('concrete', '#b9b7a9', .55, .6);
  const f = face(0, -3.2, 0, -1);
  m.box(-.19, 3.79, -1.55, 4.11, -3.083, -1.52, s.brick, 'blrt');
  wall(m, f, -4.55, -1.44, -1.55, 3.03, paint, [
    { u0: -3.29, u1: -2.49, y0: .09, y1: 2.07, bars: [0, 0], blind: true },
  ], { depth: .11 });
  rect(m, f, -3.29, -2.49, .09, 2.07, -.084, '#68716e');
  m.slab(f, -4.55, -1.44, -1.55, 3.03, -.39, 0, paint, 'lrt');
  // 마당 쪽의 흰 벽은 열린 철문 둘레를 거쳐 망루 아래 문까지 이어진다.
  m.slab(inner, 2.17, 2.47, -1.5, 3.03, -.024, .117, paint, 'flrt');
  m.slab(inner, 3.46, 3.7, -1.5, 3.03, -.024, .117, paint, 'flrt');
  m.slab(inner, 2.47, 3.46, 2.04, 3.03, -.025, .117, paint, 'ftu');
  if (m.fine) {
    m.slab(inner, 2.713, 3.217, 2.128, 2.348, .11, .144, s.cap, 'flrtu');
    for (const y of [.19, 1.02, 1.94]) rect(m, f, -3.29, -2.49, y, y + .025, -.062, '#474944');
    for (let i = 0; i < 5; i++) {
      const u = -3.04 + i * .063;
      rect(m, f, u, u + .035, .31, .46, -.067, dark);
    }
  }
  const wood = m.finish('wood', '#53352b', .36, .53);
  const rear = face(0, -3.98, 0, -1);
  wall(m, rear, .22, 5.22, -1.33, 2.54, wood, [{ u0: .82, u1: 4.48, y0: .94, y1: 2.06, bars: [2, 0] }], { frame: '#352f29', glass: '#374444' });
  m.slab(rear, .22, 5.22, -1.33, 2.54, -2.5, 0, wood, 'lrt');
  const roof = '#38383b';
  for (const d of [-1, 1]) {
    const a = -2.84, z = a + d * 1.37;
    const edge = [[.03, 2.793, a], [-5.39, 2.793, a], [-5.39, 2.48, z], [.03, 2.48, z]];
    sheet(m, edge, roof, metal, [0, 1, d * .23]);
  }
  for (const x of [-.22, -5.22]) {
    m.poly([[x, 2.54, -3.98], [x, 2.54, -1.48], [x, 2.793, -2.84]], wood, [x < -1 ? -1 : 1, 0, 0]);
  }
  m.slab(rear, -.1, 4.82, 2.39, 2.48, -.33, 1.21, paint, 'flrtu');
  if (!m.fine) return;
  m.slab(rear, .68, 4.64, .86, .958, -.2, .34, s.sill, 'flrtu');
  for (const u of [.2, 4.66]) m.bar(rear, u, 1.034, .97, [.048, 2.822, .048], '#565852', metal);
  for (let i = 0; i < 5; i++) {
    const u = -3.04 + i * .063;
    rect(m, f, u, u + .035, 1.68, 1.83, -.067, dark);
  }
}

// 보행로에서 망루 왼쪽에 붙은 둥근 돌 받침.
function ledge(m, s) {
  const loop = (r, y) => {
    const arc = Array.from({ length: 15 }, (_, j) => {
      const a = Math.PI * j / 14;
      return [-2.65 + r * Math.cos(a), y, -.82 + .93 * Math.sin(a)];
    });
    return [[-2.65 + r, y, -1.17], ...arc, [-2.65 - r, y, -1.17]];
  };
  const layers = [loop(2.17, -1.2), loop(2.17, .58), loop(2.27, .635), loop(2.27, .74)];
  for (let l = 1; l < layers.length; l++) {
    const a = layers[l - 1], b = layers[l];
    for (let i = 1; i < a.length; i++) {
      m.poly([a[i - 1], a[i], b[i], b[i - 1]], l === 1 ? s.sill : s.cap, [b[i][0] + 2.65, 0, b[i][2] > -.85 ? 1 : 0]);
    }
  }
  m.floor(layers.at(-1).map(([x, , z]) => [x, z]), .74, s.cap);
}

// 4.13m의 네모난 밑단과 팔각 몸통 사이를 경사진 받침으로 잇는다.
function brackets(m, s) {
  const f = face(1.8, -3.083, 0, -1);
  m.slab(f, -2, 2, 3.82, 4.14, -.04, .118, s.dark, 'flrtu');
  for (const u of [-1.45, 1.45]) {
    const a = u - .44, b = u + .44, side = Math.sign(u);
    m.sheet(f, [[a, 4.13, .11], [b, 4.13, .11], [u, 5.19, -.33]], s.cap, [0, .35, 1]);
    for (const t of [a, b]) {
      m.sheet(f, [[t, 4.13, .11], [t - side * .13, 4.13, -.95], [u, 5.19, -.33]], s.sill, [t - u, .065, -.15]);
    }
  }
  m.slab(f, -.73, -.02, 5.26, 5.83, -.14, -.072, s.sill, 'flrtu');
  for (let k = 0; k < 11; k++) {
    const u = -1.69 + k * .335;
    m.slab(f, u - .094, u + .094, 3.64, 3.82, -.09, .092, s.brick, 'flru');
    m.slab(f, u - .065, u + .065, 3.535, 3.65, -.09, .051, s.dark, 'flru');
  }
}

export function seodaemunMainGate(lib, options) {
  const m = new Mason(lib, options), s = prisonMaterials(m);
  prisonWall(m, [[-47.67, -1.34, 3.77], [-13.38, -1.36, 4], [-11.72, -1.36, 4.94], [-8.06, -1.36, 4.94], [-6.63, -1.36, 4], [-2.46, -1.36, 4.04], [.4, -1.36, 4.04]], s, 3.6);
  prisonWall(m, [[12.54, -1.29, 4], [14.56, -1.23, 4.02], [25.07, -.94, 4.03], [26.86, -.89, 4.89], [30.08, -.8, 4.89], [31.85, -.75, 4.04], [109.58, 1.38, 4.19]], s, 2.51);
  tower(m, 1.49, -1.47, 1.49, 10.17, s, true);
  m.box(-.27, 3.69, -1.5, 4.13, -1.4, .101, s.brick, 'flrt');
  entrance(m, outer, s);
  entrance(m, inner, s);
  for (const side of [-1, 1]) {
    pier(m, outer, side * 1.88, .326, -1.5, 4.84, .471, .29, s, .55);
    pier(m, outer, side * 4.26, .248, -1.5, 4.08, .44, .17, s, .55);
  }
  booth(m, s);
  if (m.fine) {
    ledge(m, s);
    brackets(m, s);
    const plaque = face(2.41, .101, 0, 1);
    const arc = opening(-.64, .64, 1.14, 2.04, .23, 10);
    m.leaf(plaque, arc.map(p => [...p, .033]), '#392e37', metal);
    for (const [y, w] of [[1.32, .53], [1.48, .34], [1.57, .51], [1.72, .23]]) {
      rect(m, plaque, -w, w, y, y + .036, .044, '#e0dbcb');
    }
    m.band(plaque, arc.slice(2), .086, arc.slice(2).map(([u, y]) => [u * 1.14, y + .165]), .086, s.sill);
    m.slab(plaque, -.65, .65, 1.04, 1.14, 0, .092, s.dark, 'flrtu');
  }
  return m.build('seodaemun-main-gate');
}
