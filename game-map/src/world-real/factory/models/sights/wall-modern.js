// 정본: [서대문형무소의 담과 망루](../../../../../../design/landmarks/MODERN-CANON.md#서대문형무소의-담과-망루)
import { face } from '../mason.js';
import { belt, edges, metal, opening, sheet } from './parts-modern.js';

const octagon = (x, z, r) => {
  const a = r * Math.tan(Math.PI / 8);
  return [[a, r], [r, a], [r, -a], [a, -r], [-a, -r], [-r, -a], [-r, a], [-a, r]].map(([i, j]) => [x + i, z + j]);
};

export function plinth(m, x, z, radius, s) {
  const ring = octagon(x, z, radius);
  for (const { f, length } of edges(ring)) m.slab(f, 0, length, -1.72, .014, -.1, 0, s.sill, 'f');
  m.floor(ring, .014, s.sill);
}

export function tower(m, x, z, radius, height, s, gate = false) {
  const ring = octagon(x, z, radius), inner = octagon(x, z, radius - (m.fine ? .16 : .042));
  const base = gate ? height - 2.35 : 6.08, top = gate ? height - 1.03 : 7.34;
  const outside = m.finish('brick', gate ? '#d1dcd9' : '#a57761', .87, .61);
  const inside = gate ? m.finish('brick', '#c48c75', .87, .61) : outside;
  const pale = m.finish('brick', gate ? '#e4d2b9' : '#c7a993', .83, .62);
  const white = '#dfdbcd', iron = { rough: .55, metal: .17 };
  for (const { f, length, i, nx, nz } of edges(ring)) {
    // 길 쪽에는 회백색 줄눈과 벽돌이 많고 마당 쪽에는 적갈색이 더 남아 있다.
    const worn = nz < -.1 ? inside : outside;
    // 뒤쪽 망루에는 안마당을 바라보는 세 면에만 긴 창을 연다.
    const wide = !gate && (i === 0 || i === 6 || i === 7);
    const c = length / 2, half = wide ? c - .029 : gate ? .395 : .26;
    const a = c - half, b = c + half;
    const lo = wide ? 5.82 : gate && i === 4 ? base + .56 : base, hi = wide ? 7.85 : top;
    const frame = gate ? white : '#383633';
    m.plate(f, opening(0, length, -1.7, height), [opening(a, b, lo, hi)], 0, worn, { eaves: height, depth: m.fine ? .17 : 0 });
    // 8장을 모서리에서 이어 터치 기기에서도 흰 창틀 안이 뚫리지 않게 한다.
    const pane = j => [inner[i][0], j, inner[i][1]];
    const k = (i + 1) % 8, next = j => [inner[k][0], j, inner[k][1]];
    sheet(m, [pane(base - .5), next(base - .5), next(top + .58), pane(top + .58)], gate ? '#8ca3af' : '#46545a', { rough: .14, metal: .3, glow: -.05 }, [nx, 0, nz]);
    if (!m.fine) continue;
    // 벽돌 몇 장씩 밝게 바랜 자리는 창 아래에만 둔다.
    for (let k = 0; k < (gate ? 41 : 33); k++) {
      const j = (k * 31 + i * 11) % 55;
      const y = .319 + j * (gate ? .129 : .082);
      const u = ((k * k * 13 + i * 29 + k * 11) % 71) * (length - .212) / 71;
      m.slab(f, u, u + (k % 3 ? .181 : .093), y, y + .064, -.006, .004, pale, 'f');
    }
    for (let j = 0; !wide && j < 8; j++) {
      const u = a + j * (b - a) / 8;
      m.slab(f, u, u + (b - a) / 8 - .01, hi, hi + .21, -.03, .018, j % 3 === 0 ? s.dark : worn, 'flu');
    }
    if (gate || wide) m.slab(f, a - .026, b + .026, lo - .05, lo, -.17, .035, s.sill, 'flrt');
    const rect = (u, v, y, h, depth) => m.leaf(f, opening(u, v, y, h).map(p => [...p, depth]), frame, iron);
    for (const u of [a + .022, c, b - .022]) rect(u - .02, u + .02, lo, hi, -.119);
    const count = wide ? 6 : gate && lo === base ? 4 : 2;
    for (let j = 0; j <= count; j++) {
      const y = lo + (hi - lo) * j / count, d = j === 2 ? .033 : .017;
      rect(a, b, y - d, y + d, -.108);
    }
  }
  if (!gate) {
    gallery(m, x, z, ring, s);
    return;
  }
  m.floor(ring, height, s.cap);
  belt(m, ring, height - .134, height + .01, .105, outside, undefined, height);
  if (!m.fine) return;
  belt(m, ring, height - .326, height - .198, .067, inside);
  belt(m, ring, height - .196, height - .14, .05, s.dark);
}

// 흰 돌판은 아래에서 올려다봐도 막히고 멀리서도 팔각으로 보인다.
function gallery(m, x, z, ring, s) {
  const stone = m.finish('concrete', '#e1dace', .49, .82);
  const slab = (r, y, h) => {
    const rim = octagon(x, z, r), at = (p, y) => [p[0], y, p[1]];
    m.floor(rim, h, stone);
    for (const { i, nx, nz } of edges(rim)) {
      const j = (i + 1) % 8;
      m.poly([at(rim[i], y), at(rim[j], y), at(rim[j], h), at(rim[i], h)], stone, [nx, 0, nz]);
      m.poly([at(rim[i], y), at(rim[j], y), at(ring[j], y), at(ring[i], y)], stone, [0, -1, 0]);
    }
  };
  slab(2.43, 5.04, 5.18);
  slab(2.04, 7.97, 8.17);
  if (!m.fine) return;
  const iron = '#34383e';
  for (const { f, length } of edges(octagon(x, z, 2.38))) {
    m.bar(f, length * .5, 6.129, 0, [length + .024, .062, .055], iron, metal);
    for (let j = 0; j < 7; j++) {
      const width = j ? .03 : .055;
      m.bar(f, length * j / 7, 5.65, 0, [width, .98, width], iron, metal);
    }
  }
}

// 삼각 버팀벽의 위에 경사진 돌을 얹는다.
export function pier(m, f, c, half, low, high, width, rise, s, foot = 0) {
  const a = c - half, b = c + half, v = high - rise, h = foot || low;
  if (foot) m.slab(f, a - .01, b + .01, low, h, -.01, width + .015, s.cap, 'flrt');
  m.slab(f, a, b, h, v, -.014, width, s.brick, 'flr');
  m.sheet(f, [[a, v, width], [b, v, width], [b, high, 0], [a, high, 0]], s.cap, [0, 1, 1]);
  for (const u of [a, b]) m.sheet(f, [[u, v, 0], [u, v, width], [u, high, 0]], s.cap, [u - c, 0, 0]);
}

// way/447956855의 두 장변. 절점은 [x, z, 담 윗면의 높이]다.
export function prisonWall(m, line, s, spacing = 0, side = 1) {
  const t = .28;
  for (let k = 1; k < line.length; k++) {
    const [a, z, h] = line[k - 1], [b, w, y] = line[k];
    const low = Math.min(h, y) - 6.1, apron = m.fine ? .13 : 0;
    const dz = w - z, dx = b - a, length = Math.hypot(dx, dz);
    const nx = -dz / length, nz = dx / length;
    const rim = (side, p) => [[a, h - p, z + t * side], [b, y - p, w + t * side]];
    for (const side of [-1, 1]) {
      m.poly([[a, low, z + t * side], [b, low, w + t * side], ...rim(side, apron).reverse()], s.brick, [nx * side, 0, nz * side], { eaves: (h + y) / 2 });
      if (apron) m.poly([...rim(side, apron), ...rim(side, 0).reverse()], s.sill, [nx * side, 0, nz * side]);
    }
    m.poly([...rim(-1, 0), ...rim(1, 0).reverse()], s.sill, [0, 1, 0]);
    for (const [x, q, hi, side] of [[a, z, h, -1], [b, w, y, 1]]) {
      if (side < 0 ? k !== 1 : k !== line.length - 1) continue;
      m.poly([[x, low, q - t], [x, low, q + t], [x, hi, q + t], [x, hi, q - t]], s.brick, [side, 0, 0]);
    }
  }
  if (!spacing || !m.fine) return;
  const [a] = line[0], b = line.at(-1)[0], n = Math.round((b - a) / spacing);
  for (let k = 0; k < n; k++) {
    const x = a + (b - a) * (k + .45) / n, end = line.findIndex(p => p[0] > x);
    const [u, z] = line[end - 1], [v, w] = line[end];
    const q = z + (w - z) * (x - u) / (v - u), d = Math.atan2(w - z, v - u);
    const y = line[0][2] + (line.at(-1)[2] - line[0][2]) * (x - a) / (b - a);
    const rear = side < 0;
    pier(m, face(x, q + t * side, -side * Math.sin(d), side * Math.cos(d)), 0, rear ? .16 : .225,
      y - 6, y - (rear ? 1.83 : .88), rear ? .29 : .47, rear ? .18 : .29, s);
  }
}
