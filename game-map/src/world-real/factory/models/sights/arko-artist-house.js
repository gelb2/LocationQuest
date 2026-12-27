// 정본: [구 서울대학교 본관, 예술가의집](../../../../../../design/landmarks/MODERN-CANON.md#구-서울대학교-본관-예술가의집)
// 동숭길 3. 마로니에공원에서 북쪽 현관을 보면 동쪽 날개가 왼쪽이다.
import { Mason, face, front } from '../mason.js';
import { belt, cover, drum, edges, holesAt, metal, opening, painted, sheet, wall, wing } from './parts-modern.js';
import { letters } from '../letters.js';
import { drain, ends, garden, ramps, side } from './arko-garden-modern.js';
import { flag } from './flags-modern.js';

const centre = 20.74;
const east = [[5.2, -8.89], [.03, -8.89], [0, -18.33], [5.2, -18.23]];
const eastEnd = [[0, -18.33], [0, -22.96], [6.57, -22.98], [6.59, -18.2]];
const left = [[14.58, -8.89], [5.2, -8.89], [5.2, -18.23], [14.58, -18.05]];
const central = [[14.58, -18.05], [27, -17.81], [27, -4.52], [14.58, -4.52]];
const corner = (i, r = 1.65) => [32.44 + r * Math.cos(i * Math.PI / 16), -6.04 + r * Math.sin(i * Math.PI / 16)];
const bend = [[27, -4.52], [27, -17.81], [34.09, -17.67], ...Array.from({ length: 9 }, (_, i) => corner(i))];
const right = [[34.09, -17.67], [43.07, -17.5], [43.07, -7.81], [34.09, -7.78]];
const west = [[43.07, -8.79], [43.07, -17.5], [39.89, -17.56], [39.87, -24.05], [49.01, -23.9], [48.71, -8.18]];
const width = 4.34;
const arc = face(centre, 0, 0, 1), entry = face(centre, -4.52, 0, 1);
const frame = '#343435', glass = '#697e83';

// 바깥쪽 고리부터 안으로 들어가며 폭과 깊이가 줄어든다. 양끝 다리도 아치와 한 줄로 잇는다.
function reveals(m, f, u, bottom, spring, radius, courses, s, w = 0) {
  const n = m.fine ? 18 : 6;
  const path = r => [
    [u - r, bottom], ...Array.from({ length: n + 1 }, (_, i) => {
      const a = Math.PI * i / n;
      return [u - r * Math.cos(a), spring + r * Math.sin(a)];
    }), [u + r, bottom],
  ];
  let r = radius, depth = w;
  for (const [i, [t, d]] of courses.entries()) {
    const base = path(r), out = path(r + t);
    m.band(f, base, depth, out, depth, i % 2 ? s.tile : s.russet);
    m.edge(f, out, depth, depth + d, s.brown, false);
    if (m.fine && i === courses.length - 1) {
      for (let j = 1; j <= n; j++) {
        const t = j / n * Math.PI;
        const line = a => [u - Math.cos(t) * a, spring + Math.sin(t) * a];
        const a = line(r), b = line(r + courses[i][0]);
        const shift = ([x, y]) => [x + .012 * Math.sin(t), y + .012 * Math.cos(t)];
        m.band(f, [a, b], depth + .009, [shift(a), shift(b)], depth + .009, s.brown);
      }
    }
    r += t;
    depth += d;
  }
}

// 세로 창살을 따라 살짝 꺾인 유리는 벽돌 모서리 곡선을 따라간다.
function cornerPanel(m, e, s, h) {
  const { f, length, i, nx, nz } = e, j = i - 3, inset = m.fine ? 1.465 : 1.571;
  const at = (k, y, r) => {
    const [x, z] = corner(k, r);
    return [x, y, z];
  };
  for (const [a, b] of [[-1.67, 3.45], [5.95, 7.08], [9.44, h]]) m.slab(f, 0, length, a, b, -.01, 0, s.tile, 'f');
  for (const [bottom, top] of [[3.45, 5.95], [7.08, 9.44]]) {
    const p = (y, r) => [at(j, y, r), at(j + 1, y, r)];
    // 양끝 유리를 한 칸 더 구부려 기둥 뒤로 넣는다.
    const pane = k => {
      const path = y => [at(k, y, inset), at(k + 1, y, inset)];
      sheet(m, [...path(bottom), ...path(top).reverse()], glass, { rough: .14, metal: .3, glow: -.03 }, [nx, 0, nz]);
    };
    pane(j);
    if (j === 2 || j === 5) pane(j === 2 ? 1 : 6);
    for (const y of [bottom, top]) m.poly([...p(y), ...p(y, inset).reverse()], s.russet, [0, y === bottom ? 1 : -1, 0]);
    if (j === 2 || j === 5) {
      const k = j === 2 ? j : j + 1, side = j === 2 ? 1 : -1;
      m.poly([at(k, bottom), at(k, top), at(k, top, inset), at(k, bottom, inset)], s.tile, [-nz * side, 0, nx * side]);
    }
    if (!m.fine) continue;
    if (j !== 2) {
      const [x, z] = corner(j, inset + .012);
      m.bar(front, x, (bottom + top) * .5, z, [.048, top - bottom, .048], frame, metal);
    }
    const y = bottom + 1.13;
    sheet(m, [...p(y, inset + .018), ...p(y + .067, inset + .018).reverse()], frame, metal, [nx, 0, nz]);
  }
}

function frontRanges(m, s) {
  for (const [ring, y] of [[east, 11.81], [left, 11.95], [bend, 11.82], [right, 11.83]]) {
    for (const e of edges(ring)) {
      const { f, nz, nx, length, i } = e;
      if (nz < -.98) {
        garden(m, e, y, s);
        continue;
      }
      if ((ring === east && nx < -.98) || (ring === right && nx > .98)) {
        side(m, e, y, s, ring === east);
        continue;
      }
      if (ring === bend && i >= 3 && i < 11) {
        if (i >= 5 && i <= 8) cornerPanel(m, e, s, y);
        else wall(m, f, 0, length, -1.67, y, s.tile);
        continue;
      }
      if (nz < .5) {
        wall(m, f, 0, length, -1.67, y, s.tile);
        continue;
      }
      const flat = ring === bend, eastSide = ring === left || ring === east;
      const centres = flat ? i === bend.length - 1 ? [1.03, 2.42, 3.81] : [] :
        ring === east ? [3.23] : ring === left ? [2.55, 4.83, 7.11] : [2.15, 4.82, 7.13];
      const a = flat ? .42 : .57, h = eastSide ? 10.14 : flat ? 9.58 : 9.98;
      const holes = holesAt(centres, [{ w: 2 * a, y0: 3.45, y1: ring === east ? 5.65 : 5.95, arch: ring === east ? .57 : 0, bars: [0, 1] },
        { w: 2 * a, y0: 7.08, y1: h, arch: flat ? 0 : a, bars: [0, 1] }]);
      if (eastSide) holes.push(...holesAt(centres, [{ w: 1.19, y0: .62, y1: 2.14, bars: [0, 1] }]));
      if (flat) holes.push(...holesAt([2.42, 3.81], [{ w: .79, y0: .78, y1: 2.13, arch: .39, bars: [0, 1] }]));
      if (ring === right) {
        holes.push(...holesAt(centres.slice(0, 2), [{ w: 1.32, y0: .49, y1: 2.29, bars: [0, 1] }]));
        holes.push({ u0: 6.08, u1: 8.02, y0: .17, y1: 2.31, door: true, pane: 'west', bars: [3, 0] });
        m.slab(f, -.18, 11.99, 2.417, 2.76, -1, 1.56, s.curb, 'flrtu');
        if (m.fine) {
          for (const u of [3.53, 5.84, 8.39]) m.slab(f, u - .194, u + .194, -.31, 2.417, -.06, .46, s.tile, 'flr');
          m.slab(f, 5.77, 8.53, -.4, .178, -.15, .91, s.russet, 'flrt');
          drain(m, f, .23, 11.37, 2.74);
          drain(m, f, 8.45, 11.4, 2.74);
        }
      }
      wall(m, f, 0, length, -1.67, y, s.tile, holes, { glass, frame, depth: .22 });
      m.slab(f, 0, length, 2.71, 2.93, 0, .13, s.russet, m.fine ? 'flrtu' : 'f');
      if (!m.fine) continue;
      for (const x of centres) {
        if (!flat) reveals(m, f, x, 7.08, h - a, a, [[.155, .016]], s, .026);
        else m.slab(f, x - .5, x + .5, h, h + .14, 0, .05, s.russet, 'flt');
        for (const bottom of [3.45, 7.08]) m.slab(f, x - a - .07, x + a + .07, bottom - .11, bottom + .018, -.2, .078, s.brown, 'flrt');
      }
      if (length > 5 && !flat) {
        for (const x of [length * .07, length * .5]) m.slab(f, x - .09, x + .09, h + .58, h + .68, 0, .022, s.brown, 'f');
      }
    }
    if (ring === bend && m.fine) belt(m, ring, 6.67, 6.81, .073, s.russet);
    cover(m, ring, y, '#b0b2ae');
    // 중앙동의 높은 벽과 맞닿는 변에는 난간 안쪽 벽이 필요 없다.
    const joins = e => (ring === bend && e.i === 0) || (ring === left && e.i === 3);
    belt(m, ring, y - .08, y + .21, .083, s.curb, undefined, y, joins);
  }
}

function centreBay(m, s) {
  for (const e of edges(central)) {
    const { f, nz, nx, length } = e;
    if (nz > .7) continue;
    if (nz < -.9) {
      garden(m, e, 12.28, s);
      continue;
    }
    const holes = nx < -.97 ? [{ u0: 10.64, u1: 11.92, y0: 5.21, y1: 10.35, arch: .64, bars: [0, 2] }] : [];
    wall(m, f, 0, length, -1.67, 12.28, s.tile, holes, { glass, frame, trim: s.russet });
  }
  const top = [-2.92, 0, 2.92];
  const holes = holesAt(top, [{ y0: 7.25, y1: 10.22, arch: .57, w: 1.14, bars: [0, 1] }]);
  holes.push({ u0: -1.23, u1: 1.23, y0: 2.26, y1: 5.84, arch: 1.23, bars: [3, 0], door: true });
  wall(m, entry, -6.16, 6.26, -1.67, 12.28, s.tile, holes, { glass, frame, depth: .25 });
  cover(m, central, 12.28, '#bebab2');
  belt(m, central, 12.18, 12.53, .125, s.curb, undefined, 12.28);
  wing(m, [[18.58, -6.19], [25.35, -6.19], [25.35, -9.35], [18.58, -9.35]], 12.27, 13, s.tile, '#afaca4', { cap: s.curb, lip: .08 });
  if (!m.fine) return;
  for (const u of top) {
    reveals(m, entry, u, 7.25, 9.65, .57, [[.137, .031], [.121, .035], [.18, .027], [.42, .021]], s, .018);
    m.slab(entry, u - .76, u + .76, 7.15, 7.25, -.25, .09, s.russet, 'flrtu');
  }
  for (const u of [-1.22, -.81, .81, 1.22]) m.bar(entry, u, 3.41, -.132, [.045, 2.28, .11], '#b5ae92', metal);
  m.bar(entry, 0, 2.334, -.124, [2.45, .13, .116], '#9d9577', metal);
  m.bar(entry, 0, 3.39, -.134, [.05, 2.18, .106], '#aba286', metal);
  m.bar(entry, 0, 4.46, -.11, [2.49, .17, .15], '#aea58d', metal);
  for (const side of [-1, 1]) {
    m.bar(entry, side * 1.56, 3.9, .058, [.48, .27, .11], '#4b3930', metal);
    for (const i of [1, 2]) m.bar(entry, side * i * .59, 4.9, -.17, [.032, i === 1 ? 1.26 : .37, .048], '#a9a692', metal);
  }
}

// 현관 안에서 옆이 보이도록 세 면을 따로 뚫는다.
function porch(m, s) {
  const h = 7.94, base = 2.03;
  for (const side of [0, -1, 1]) {
    const f = side ? face(centre + side * width, -2.26, side, 0) : arc;
    const half = side ? 2.26 : width, r = side ? 1.39 : 1.82, y = side ? 4.5 : 4.29;
    const depth = .45, high = y + r;
    m.plate(f, opening(-half, half, -1.72, h), [opening(-r, r, base, high, r, m.fine ? 18 : 6)], 0, s.tile, { back: true, depth, eaves: h });
    m.slab(f, -half, half, -1.73, 1.98, -.03, .058, s.brown, 'flrt');
    const courses = side ? [[.092, .039], [.124, .041], [.169, .042]] : [[.11, .065], [.14, .054], [.17, .06], [.57, .037]];
    if (m.fine) reveals(m, f, 0, base, y, r, courses, s, .017);
    for (const t of [-1, 1]) {
      const c = (half + r) / 2 * t, size = (half - r) / 2;
      m.slab(f, c - size, c + size, 2.26, 2.47, 0, .268, s.curb, 'flrtu');
    }
    m.slab(f, -half, half, h - .03, 8.22, -.1, .2, s.curb, 'flrtu');
  }
  // 세 아치의 문턱은 이미 두께 45cm의 석재로 닫혀 있다.
  m.box(centre - width + .45, centre + width - .45, -1.72, base, -4.52, -.45, s.curb, 't');
  m.box(centre - width, centre + width, 6.86, h, -4.52, 0, s.plaster, 'u');
  m.box(centre - width, centre + width, h, 8.22, -4.52, 0, s.curb, 't');
  m.slab(entry, -1.96, 1.96, base, 2.26, 0, .56, s.curb, 'flrt');
  if (m.fine) m.bar(arc, 0, 6.79, -2.36, [.5, .092, .36], '#eae5d4', painted);
}

function stoneBowls(m, s) {
  const count = m.fine ? 8 : 2;
  for (let j = 0; j < count; j++) {
    const f = j / (count - 1), r = j === count - 1 ? 2.1 : 1.81;
    m.slab(arc, -r, r, -1.74, 2.03 - 1.77 * f, 0, .34 + f * 2.8, s.curb, 'flrt');
  }
  for (const side of [-1, 1]) {
    const u = side * 2.38;
    m.box(centre + u - .49, centre + u + .49, -1.7, 1.8, -.07, 2.68, s.brown, 'flr');
    m.box(centre + u - .58, centre + u + .58, 1.8, 2.05, -.07, 2.79, s.curb, 'flrtu');
    m.box(centre + u - .43, centre + u + .43, 2.05, 2.077, .5, 1.52, s.stone);
    if (!m.fine) continue;
    const x = centre + u, z = 1.01;
    const shape = [[.264, 2.077], [.362, 2.14], [.418, 2.33], [.366, 2.54], [.324, 2.574], [.281, 2.574], [.247, 2.39]];
    for (let i = 1; i < shape.length; i++) {
      const [p, a] = shape[i - 1], [q, b] = shape[i];
      if (i < 5) drum(m, x, z, p, q, a, b, s.stone, { cap: false });
      else {
        const at = (j, r, y) => [x + r * Math.cos(j * Math.PI / 8), y, z + r * Math.sin(j * Math.PI / 8)];
        for (let j = 0; j < 16; j++) {
          m.poly([at(j, p, a), at(j + 1, p, a), at(j + 1, q, b), at(j, q, b)], s.stone, [-Math.cos(j * Math.PI / 8), .6, -Math.sin(j * Math.PI / 8)]);
        }
      }
    }
    drum(m, x, z, .25, .25, 2.364, 2.402, s.brown, { sides: 16 });
  }
}

function lights(m, s) {
  for (const side of [-1, 1]) {
    const x = centre + side * 3.47, z = 16.93;
    m.box(x - .41, x + .41, -1.64, 1.29, z - .42, z + .42, s.russet);
    m.block([x - .4, x + .4, z - .41, z + .41], 1.29, [x - .28, x + .28, z - .28, z + .28], 1.52, s.russet, 'flrbt');
    m.bar(front, x, 1.6, z, [.092, .16, .092], '#383734', metal);
    m.bar(front, x, 1.07, z + .452, [.52, .546, .059], '#473e35', metal);
    if (side === -1) {
      const gold = '#d5b878';
      letters(m, front, '한국문화예술위원회', x - .199, 1.015, z + .491, .041, gold, { gap: .067, finish: metal });
      for (const [u, y, rx, ry] of [[-.169, 1.122, .031, .028], [-.092, 1.153, .049, .041],
        [-.022, 1.166, .041, .068], [.047, 1.204, .024, .03], [.127, 1.141, .064, .026]]) {
        m.leaf(front, Array.from({ length: 14 }, (_, i) => {
          const t = Math.PI * i / 7;
          return [x + u + rx * Math.cos(t), y + ry * Math.sin(t), z + .491];
        }), gold, metal);
      }
    }
    for (let j = -3; j < 3; j++) {
      const y = i => 1.937 + i * .091, radius = i => .205 * Math.sqrt(1 - i * i / 9);
      drum(m, x, z, radius(j), radius(j + 1), y(j), y(j + 1), null, { sides: 10, color: '#ebe7d6', material: { rough: .21, glow: .85 }, cap: false });
    }
  }
}

// 사진에서 늘어진 세 깃발. 가운데 태극기만 문양을 식별할 수 있다.
function poles(m) {
  for (const i of [-1, 0, 1]) {
    const x = i * 1.35, h = i ? 11.36 : 12.07;
    m.bar(arc, x, (h + 8.12) / 2, -.42, [.046, h - 8.12, .046], '#d2d2c5', metal);
    drum(m, centre + x, -.42, .064, .045, h, h + .081, null, { color: '#a48c63', material: metal, sides: 8 });
    const paint = (points, color, finish) => {
      const path = points.map(([u, y, w]) => [x - .154 + y * .57 - u * .22, h - .759 - u * .98 - y * .125, -.403 + w]);
      m.leaf(arc, path, color, finish);
      m.leaf(face(centre, -.84, 0, -1), path.map(([a, b, c]) => [-a, b, -.84 - c]), color, finish);
    };
    paint(opening(-.68, .68, -.31, .61).map(p => [...p, 0]), '#e7e6dc', painted);
    if (!i) flag({ fine: true, leaf: (f, points, color, finish) => paint(points.map(([a, b]) => [a, b, .014]), color, finish) },
      arc, 0, .15, 0, .86, '#252b2b', { raised: '#bb2d38', inset: '#265384' });
  }
  m.bar(arc, 0, 8.34, -.38, [2.76, .11, .12], '#cfcdaa', metal);
}

export function arkoArtistHouse(lib, place) {
  const m = new Mason(lib, place);
  const s = {
    asphalt: m.finish('concrete', '#747375', .46, .42),
    tile: m.finish('brick', '#aa8367', .39, .48), curb: m.finish('stone', '#aba49b', .36, .42),
    brown: m.finish('brick', '#674233', .44, .51), russet: m.finish('brick', '#936346', .43, .46),
    stone: m.finish('stone-rough', '#c1bca7', .46, .52), plaster: m.finish('stucco', '#cdc3ae', .37, .51),
  };
  frontRanges(m, s);
  centreBay(m, s);
  ends(m, eastEnd, west, s);
  ramps(m, s);
  porch(m, s);
  stoneBowls(m, s);
  if (m.fine) {
    poles(m);
    lights(m, s);
    for (const [x, z, y] of [[.72, -8.81, 11.39], [6.29, -8.81, 11.64], [14.29, -8.8, 11.27], [27.22, -4.36, 11.43]]) {
      m.bar(front, x, y / 2, z, [.084, y, .084], '#935941', metal);
      m.bar(front, x, y, z, [.23, .24, .23], '#86533e', metal);
    }
  }
  return m.build('arko-artist-house');
}
