// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 논현로와 도산대로 교차로. 경사진 두 모서리에 맞춰 유리와 핀을 각각 자른다.
import { CylinderGeometry } from 'three';
import { Mason, front } from '../mason.js';
import { crate } from '../curtain.js';
import { block, glazed, plain, sides, steel, wall } from './parts-hotel.js';
import { coolers, drum, joints, panels, plinth, rect, surface } from './parts-hotel4.js';
import { wordmark } from './parts-hotel4-type.js';

const main = [[0, -8.9], [9.3, 0], [28.55, 0], [38, -9.05], [16.8, -27.8]];
export const footprint = [main];
const outline = depth => {
  const a = 16.8 * (depth - 8.9) / 18.9, b = 38 - 21.2 * (depth - 9.05) / 18.75;
  return [...main.slice(0, 4), [b, -depth], [a, -depth]];
};
const first = outline(18.865), rooms = outline(13.028);
const penthouse = [[.508, -8.414], main[1], main[2], [37.337, -8.414]];
const stop = 78, tip = 84.857, begin = 11.18, pitch = (stop - begin) / 19;
const terrace = stop - pitch, spa = begin + pitch * 4;
const copper = '#b29c8b', louver = '#a59486', night = '#443a35';
const white = '#fbf9f1';
const steelGrey = { metal: .51, rough: .36 };
const lit = { metal: .4, rough: .19, glow: 1.16 };
const windows = ['#5c4740', '#544647', '#604c48', '#66534f', '#433f42', '#584c4a'];
const blue = ['#83b5d0', '#84b6cf', '#85b6d2', '#82b3d1', '#81b3ce'];
const glass = { metal: .41, rough: .17 };
const height = (row, i) => begin + (row + (i % 2 ? .769 : .98)) * pitch;
const base = (f, side, u) => {
  if (!side) return begin;
  const dist = side < 0 ? f.L - u : u;
  return begin - Math.min(1, dist / 9.58) * (begin - 4.923);
};
const top = (f, side, u) => stop + (tip - stop) * (side < 0 ? 1 - u / f.L : side > 0 ? u / f.L : 0);

// 두 세로살 사이에서만 가로대가 지난다. 한 칸씩 가로대의 높이가 어긋난다.
function fins(m, f, count, side) {
  const every = f.L / count, lip = .114;
  const shade = m.finish('metal-cassette', '#4b4140', .24, .3);
  const trim = m.finish('metal-cassette', copper, .21, .28);
  const sill = x => base(f, side, x), edge = x => top(f, side, x);
  const points = (a, b, y, h, w) => [[a, y(a), w], [b, y(b), w], [b, h(b), w], [a, h(a), w]];
  const trimLine = (a, b, fn, d, low, high) => {
    const up = u => fn(u) + d;
    m.sheet(f, points(a, b, fn, up, high), trim);
    if (!m.fine) return;
    m.sheet(f, [[a, fn(a), low], [b, fn(b), low], [b, fn(b), high], [a, fn(a), high]], trim, [0, -1, 0]);
    m.sheet(f, [[a, up(a), low], [b, up(b), low], [b, up(b), high], [a, up(a), high]], trim, [0, 1, 0]);
  };
  const cut = side < 0 ? f.L - 9.58 : 9.58;
  for (const [a, b] of side ? [[0, cut], [cut, f.L]] : [[0, f.L]]) {
    m.sheet(f, points(a, b, sill, edge, -.358), shade);
    trimLine(a, b, sill, .263, -.362, .082);
  }
  trimLine(0, f.L, u => edge(u) - .356, .356, side ? -.384 : 0, .083);
  for (let i = 0; i <= count; i++) {
    const u = i * every, a = Math.max(u - lip, 0), b = Math.min(u + lip, f.L);
    const lo = x => sill(x) + .259, hi = x => edge(x) - .353;
    const w = m.fine ? .036 : .081;
    m.sheet(f, points(a, b, lo, hi, w), trim);
    if (!m.fine || i === count) {
      if (i < count) {
        for (let r = 1; r < 19; r += side ? 2 : 1) {
          const y = height(r, i);
          block(m, f, b, u + every - lip, y, y + .228, -.117, .034, '#a38e7d', steel, 'f');
        }
      }
      if (!m.fine) continue;
    }
    for (const [x, dir] of [[a, -1], [b, 1]]) {
      if (x < .01 || x > f.L - .01) continue;
      m.sheet(f, [[x, lo(x), w], [x, hi(x), w], [x, hi(x), -.36], [x, lo(x), -.36]], trim, [dir, 0, 0]);
    }
    if (i === count) continue;
    const right = u + every - lip;
    const minimum = Math.max(sill(b), sill(right)) + .26;
    const maximum = Math.min(edge(b), edge(right)) - .36;
    for (let k = -1; k < 21; k++) {
      const y = height(k, i);
      if (y < minimum) continue;
      if (y + .246 > maximum) break;
      const pane = Math.max(minimum, y - pitch + .24);
      if (y - pane > .052) {
        const index = (i * 17 + k * 47 + 91) % 37;
        block(m, f, b, right, pane, y, -.347, -.322, windows[index % windows.length],
          { ...glass, glow: index < 5 ? -.91 : -.136 }, 'f');
        if (y - pane > .737) {
          block(m, f, b, right, y - .676, y - .637, -.326, -.287, night, steel, 'f');
        }
      }
      block(m, f, b, right, y, y + .244, -.358, -.052, louver, steelGrey, 'ftu');
    }
  }
}

// 붉은색, 하늘색, 파란색, 노란색이 만나는 표장과 그 옆의 글자.
function mark(m, f, x, y, w, s, stacked, ink = white) {
  const style = { stretch: .927, spacing: .1, thick: .098, depth: .025, edge: night, finish: lit };
  const u = stacked ? x + 1.636 * s : x - .401 * s;
  const v = stacked ? y + 2.295 * s : y + 1.294 * s;
  wordmark(m, f, 'FOUR', u - 2.155 * s, v - .5 * s, w, s, ink, style);
  wordmark(m, f, 'POINTS', stacked ? x : u + 2.894 * s, stacked ? y + .633 * s : v - .5 * s,
    w, s, ink, style);
  wordmark(m, f, 'BY SHERATON', stacked ? x : u + 2.761 * s, y, w, s * .443, ink,
    { ...style, spacing: .16, stretch: 1.012, thick: .139 });
  if (!m.fine) return;
  const colors = ['#26b4bd', '#d94831', '#f8ce24', '#037cad'];
  for (let i = 0; i < 4; i++) {
    const t = i * Math.PI / 2;
    const point = (a, b) => [u + (Math.cos(t) * a - Math.sin(t) * b) * s,
      v + (Math.sin(t) * a + Math.cos(t) * b) * s, w + .029];
    m.leaf(f, [point(.023, .031), point(.313, .063), point(.487, .245),
      point(.568, .543), point(.206, .332)], colors[i], lit);
  }
}

// 논현로 쪽 큰 간판과 같은 표장이 로비 모서리 앞의 좁은 회색 표지석에도 있다.
function signs(m, left, stone) {
  const bronze = m.finish('metal-cassette', '#665b50');
  const back = m.finish('metal-cassette', '#626361');
  for (const y of [76.349, 77.097, 78.223]) {
    m.slab(left, 1.863, 6.862, y, y + .114, -.273, .116, bronze, 'ftu');
  }
  mark(m, left, 4.263, 76.181, .125, .914, true);
  if (m.fine) {
    // 낮은 화단은 표지석 왼쪽에 붙는다.
    const bed = wall([6.28, 1.961], [9.77, 4.478]);
    m.slab(bed, 0, bed.L, -.66, .482, -.676, 0, stone, 'flrt');
    for (let i = 0; i < 14; i++) {
      const x = .174 + i * .299, h = 1.33 + .157 * Math.cos(i * 3.12);
      const z = -.349 + .12 * Math.sin(i * 34), p = v => m.place(m.on(bed, x, v, z));
      // 화단에 묻히는 아래쪽과 잎에 가리는 위쪽은 열어 둔다.
      const leaves = new CylinderGeometry(.396, .194, h - .341, 7, 1, true);
      m.parts.add(leaves, m.matrix(m.on(bed, x, (h + .341) / 2, z)), i % 2 ? '#445829' : '#48632d');
      leaves.dispose();
      m.parts.bar(p(h), p(h + .233), .389, i % 2 ? '#617634' : '#739642', { sides: 7, end: .107 });
    }
  }
  const f = wall([9.756, 4.836], [11.72, 5.054]);
  m.slab(f, 0, f.L, -.559, 3.498, -.47, 0, back, 'flrt');
  plain(m, wall([11.772, 4.587], [9.808, 4.369]), 0, f.L, -.555, 3.498, stone);
  m.slab(f, .017, f.L - .017, -.047, 3.416, 0, .048, m.finish('metal-cassette', '#5a5c5b'), 'flrt');
  mark(m, f, .98, 2.31, .054, .285, true, '#e2e3da');
  wordmark(m, f, 'SEOUL GANGNAM', .98, 1.699, .054, .117, '#e0e0d8',
    { depth: .019, spacing: .147, stretch: .977, thick: .103, far: 0 });
  if (m.fine) m.leaf(f, [[.852, 1.696, .073], [.879, 1.723, .073], [.876, 1.701, .073],
    [.857, 1.677, .073]], white, steel);
}

// 1, 2층 유리 사이에 짧은 쇠붙이로 고정한 사각형 유리를 끼운다.
function atrium(m, f, side, columns) {
  const gap = f.L / columns, deck = 4.923;
  const frame = m.finish('metal-cassette', '#373a38');
  const threshold = x => side === 1 ? .921 : side === -1 ? -.48 + x * .705 / f.L : .225 + x * .696 / f.L;
  const lin = (p, q) => [[p, threshold(p), -.124], [q, threshold(q), -.124]];
  const glassPlane = (a, b) => {
    const y = u => base(f, side, u);
    m.sheet(f, [[a, deck, -.106], [b, deck, -.106], [b, y(b), -.106], [a, y(a), -.106]], frame);
  };
  if (!side) glassPlane(0, f.L);
  else if (side > 0) m.sheet(f, [[0, deck, -.106], [9.58, deck, -.106], [0, begin, -.106]], frame);
  else m.sheet(f, [[f.L - 9.58, deck, -.106], [f.L, deck, -.106], [f.L, begin, -.106]], frame);
  if (side !== 1) {
    for (let i = 0; i < columns; i++) {
      const a = gap * i, b = a + gap;
      m.sheet(f, [[a, -1.39, 0], [b, -1.39, 0], [b, threshold(b), 0], [a, threshold(a), 0]], frame);
      m.sheet(f, [...lin(a, b), [b, deck, -.124], [a, deck, -.124]], frame);
      m.sheet(f, [[a, threshold(a), 0], [b, threshold(b), 0],
        [b, threshold(b), -.128], [a, threshold(a), -.128]], frame, [0, 1, 0]);
      const trim = m.fine ? .024 : .002;
      for (let j = 0; j < (m.fine ? 3 : 1); j++) {
        const p = u => threshold(u) + j * (deck - threshold(u)) / 3 + trim;
        const q = u => m.fine ? threshold(u) + (j + 1) * (deck - threshold(u)) / 3 - trim : deck;
        const l = a + trim, r = b - trim;
        m.leaf(f, [[l, p(l), -.092], [r, p(r), -.092], [r, q(r), -.092], [l, q(l), -.092]],
          side ? '#38545d' : ['#536a75', '#526975', '#516c76'][(i + j) % 3], { ...glass, glow: i % 3 ? -.21 : -.62 });
      }
    }
  }
  const cut = (u, h) => !side ? u : side < 0
    ? Math.max(u, f.L - 9.58 + (h - deck) / (begin - deck) * 9.58)
    : Math.min(u, (begin - h) / (begin - deck) * 9.58);
  const widths = side === 1 ? [0, 2.313, 4.626, 6.939, 9.252, 9.58] :
    Array.from({ length: columns + 1 }, (_, j) => gap * j);
  for (let i = 1; i < widths.length; i++) {
    const a = widths[i - 1] + .019, b = widths[i] - .019;
    for (let j = 0; j < 3; j++) {
      const y = deck + (begin - deck) * j / 3 + .021;
      let h = deck + (begin - deck) * (j + 1) / 3 - .021;
      h = Math.min(h, Math.max(base(f, side, a), base(f, side, b)) - .011);
      if (h - y < .045) continue;
      const uv = (u, v) => [cut(u, v), v, -.079];
      const polygon = [uv(a, y), uv(b, y)];
      if (side > 0 && base(f, side, b) > y && base(f, side, b) < h) polygon.push(uv(b, base(f, side, b)));
      polygon.push(uv(b, h), uv(a, h));
      if (side < 0 && base(f, side, a) > y && base(f, side, a) < h) polygon.push(uv(a, base(f, side, a)));
      m.leaf(f, polygon, blue[(i + j * 3) % blue.length], glass);
      if (m.fine && base(f, side, a) > y && (j || !side) && (side >= 0 || i < widths.length - 1)) {
        block(m, f, a - .089, a + .056, y - .096, y + .048, -.08, .017, '#cdccc5', steel, 'flr');
      }
    }
  }
}

function drive(m, f, stone) {
  const y = .921, top = 4.923, bottom = 4.594;
  const dark = m.finish('concrete', '#292732'), trim = m.finish('metal-cassette', '#d5ccbf');
  const at = (u, v, w) => m.place(m.on(f, u, v, w));
  const plane = -2.28;
  m.slab(f, 0, f.L, -1.397, .65, -4.4, -.004, dark, 'f');
  m.slab(f, 0, 5.94, .654, y, -2.51, 1.1, stone, 'flrt');
  m.slab(f, 6.036, f.L, .42, .831, -6.11, .963, dark, 'flt');
  m.slab(f, 0, f.L, bottom, top, -6.19, .071, trim, 'flrtu');
  // 왼쪽 기둥은 유리 끝에 감긴다. 두꺼운 뒤쪽 벽은 회전문 너머로 물러난다.
  m.slab(f, -.129, .359, .71, bottom, -.377, .096, trim, 'flr');
  m.slab(f, .416, 5.41, y, bottom, -2.653, plane, stone, 'fl');
  glazed(m, f, .397, 3.991, y, bottom, { rows: 1, cols: 4, spandrel: .18,
    plane: plane + .031, tones: ['#495968', '#4b5c69', '#4d5d68'], line: .109, frame: night });
  m.slab(f, .351, .408, y, bottom, plane, -.017, dark, 'r');
  m.slab(f, 4.066, 5.41, y, bottom, -2.653, -1.997, stone, 'flr');
  drum(m, f, 2.333, y, -.959, 1.415, 2.693, { color: '#4d4948', glass: '#374743',
    count: 4, opening: .748, crown: .3 });
  glazed(m, f, .425, 4.069, y + 2.712, bottom, { cols: 3, rows: 1, plane: -.535,
    tones: ['#4d606a', '#4e5d65'], frame: '#434449', line: .082, spandrel: 0 });
  if (m.fine) {
    const atDoor = (u, v, w) => m.place(m.on(f, u, v, w));
    for (const u of [.948, 3.721]) {
      m.parts.bar(atDoor(u, y, -.587), atDoor(u, bottom, -.587), .043, '#392e2b', { sides: 7 });
    }
    for (let i = 0; i < 5; i++) {
      const u = .477 + .828 * i;
      block(m, f, u, u + .041, y + 2.33, bottom, -.588, -.509, '#3e3535', steel, 'fr');
    }
    m.slab(f, .391, 4.076, 3.172, 3.236, -.626, -.448, trim, 'flrtu');
    block(m, f, .372, 4.118, 4.49, bottom, -.7, -.526, '#524d48', steel, 'fu');
  }
  const post = 5.772;
  m.parts.bar(at(post, .736, -.139), at(post, bottom, -.139), .481, '#777172',
    { metal: .68, rough: .28, sides: m.fine ? 20 : 8 });
  m.slab(f, 5.419, f.L, .783, bottom, -6.329, -6.074, dark, 'fl');
  m.slab(f, 5.42, 5.738, .751, bottom, -6.183, -2.211, stone, 'flr');
  m.slab(f, f.L - .41, f.L, .42, bottom, -6.329, 0, stone, 'flr');
  if (m.fine) {
    for (let i = 0; i < 7; i++) {
      const u = 6.513 + i * .911;
      block(m, f, u - .415, u, .807, .918, -5.995, -5.493, '#ca8e33', steel);
      block(m, f, u, u + .415, .807, .918, -5.995, -5.493, '#393338', steel);
    }
    for (let i = 0; i < 4; i++) {
      const v = 1.315 + .814 * i;
      block(m, f, 4.102, 5.358, v, v + .024, -1.998, -1.982, '#837b70', steel, 'f');
      block(m, f, .379, 5.793, 4.551, 4.595, -.73 * i, .024 - .73 * i, '#857968', steel, 'u');
    }
    for (let i = 0; i < 8; i++) {
      const u = .659 + i * .734;
      block(m, f, u, u + .032, 4.509, 4.589, -2.98, -.07, '#9f988c', steel, 'u');
    }
    block(m, f, 5.603, 6.002, 2.184, 2.612, .279, .36, '#68605e', steel, 'flrtu');
    wordmark(m, f, '203', 5.798, 2.235, .372, .134, white, { thick: .151, depth: .019 });
    block(m, f, .007, .318, 2.322, 2.692, .096, .124, '#aaa59f', steel, 'flrtu');
    block(m, f, 1.533, 5.341, 4.874, 4.99, -.122, -.017, '#5f5b55', steel, 'ft');
    for (const u of [1.733, 2.643, 3.695, 4.455, 5.12]) {
      block(m, f, u, u + .047, 4.964, 5.317, -.138, .045, night, steel, 'fr');
    }
  }
  if (!m.fine) block(m, f, 1.433, 5.271, 4.91, 5.16, -.123, .091, night, steel, 'f');
  mark(m, f, 3.372, 4.66, .108, .413, false);
}

function terraces(m, stone) {
  const faces = sides(main), cap = m.finish('concrete', '#908f89');
  const at = (ring, base, end) => {
    const walls = sides(ring);
    for (let i = 3; i < walls.length; i++) {
      const f = walls[i];
      plain(m, f, 0, f.L, base, end, stone);
      if (m.fine) joints(m, f, base, end, Math.max(1, Math.round((end - base) / pitch)),
        Math.round(f.L / 1.33), '#706864', { depth: .026 });
    }
  };
  // 3층과 7층, 21층에서 바뀌는 뒤쪽 깊이는 대장의 층별 면적과 맞춘다.
  for (const f of faces.slice(3)) plain(m, f, 0, f.L, -1.39, begin, stone);
  surface(m, [main[4], first[5], first[4]], begin, cap);
  at(first, begin, spa);
  surface(m, [first[5], rooms[5], rooms[4], first[4]], spa, cap);
  at(rooms, spa, terrace);
  surface(m, [rooms[5], main[0], penthouse[0], penthouse[3], main[3], rooms[4]], terrace, cap);
  const rear = sides(penthouse)[3];
  plain(m, rear, 0, rear.L, terrace, stop, stone);
  surface(m, penthouse, stop, cap);
  const topDeck = rect(10.16, 26.13, -14.05, -9.9);
  plinth(m, topDeck, terrace, 77.63, stone, null);
  panels(m, 10.16, 26.13, -14.05, -9.9, 77.63, 11, 3, '#3d4b4d', '#777e7d');
  panels(m, 5.25, 31.45, -8.24, -7.18, stop + .19, 18, 1, '#56635e', '#777e7d', .055, .19);
  crate(m, 5.85, 31.45, terrace, stop + .23, -9.83, -8.61, '#bdbab0');
  coolers(m, 8.1, 29.7, -6.95, -3.95, stop, 1.85, 9);
  coolers(m, 10.1, 27.25, -3.83, -.9, stop, 1.85, 7);
}

// 꼭대기의 비스듬한 격자는 안이 비었다. 두 거리 쪽에 보이는 세로 핀을 끝까지 잇는다.
function trellis(m) {
  const mat = m.finish('metal-cassette', '#877769', .17, .26);
  const p = (a, t, lift = 0) => {
    const x0 = 9.3 * (1 - t), x1 = 28.55 + 9.45 * t;
    return [x0 + (x1 - x0) * a, stop + (tip - stop) * t + lift, -(8.9 + .15 * a) * t];
  };
  const beam = (a, b, lo, high, level, deep) => {
    const ua = p(a, lo, level), ub = p(b, lo, level), va = p(a, high, level), vb = p(b, high, level);
    m.poly([ua, ub, vb, va], mat, [0, 1, 1]);
    if (!m.fine) return;
    m.poly([p(a, lo, deep), p(b, lo, deep), ub, ua], mat, [0, 0, 1]);
    if (a > 0) m.poly([p(a, lo, deep), ua, va, p(a, high, deep)], mat, [-1, 0, 0]);
    if (b < 1) m.poly([p(b, lo, deep), ub, vb, p(b, high, deep)], mat, [1, 0, 0]);
  };
  const n = m.fine ? 32 : 18;
  for (let i = 0; i <= n; i++) {
    const half = i % 2 ? .0029 : .0043;
    beam(Math.max(0, i / n - half), Math.min(1, i / n + half), 0, 1, .023, -.228);
  }
  for (let i = 1; i <= 5; i++) beam(0, 1, i / 5 - .022, i / 5, -.06, -.236);
}

export function fourPointsGangnam(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('metal-cassette', '#938d86', .29, .27);
  const [left, middle, right] = sides(main);
  for (const [f, n, side] of [[left, 12, -1], [middle, 16, 0], [right, 12, 1]]) {
    fins(m, f, n, side);
    atrium(m, f, side, side ? 6 : 8);
  }
  drive(m, right, stone);
  signs(m, left, stone);
  terraces(m, stone);
  trellis(m);
  return m.build('포포인츠 바이 쉐라톤 서울 강남');
}
