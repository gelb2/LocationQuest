// 정본: [이화장](../../../../../../design/landmarks/MODERN-CANON.md#이화장)
// 본채 남동쪽 언덕, 조각당. 골목 쪽 본채 날개 지붕과 구별한다.
import { face } from '../mason.js';
import { inscription } from './relief-modern.js';
import { frameHouse } from './ihwa-timber-modern.js';
import { tileRoofer } from './hanok-modern.js';
import { belt, stairs, walls } from './parts-modern.js';

// 대장 지상부에 표시된 직사각형과 오픈스트리트맵 776569985의 직각 지붕.
const ring = [[.27, -.25], [3.76, -.14], [3.82, -3.25], [6.74, -3.25], [6.74, -6], [.44, -6]];

// 마루의 천장 바로 아래에 건 현판. 오른쪽에서 왼쪽으로 組閣堂.
const plaque = [
  [[[2, 1], [3, 2]], [[5.3, .4], [5.1, 2.8]], [[8.6, .6], [7, 2.4]], [[1.3, 2.9], [.85, 4.9]], [[1.2, 3.2], [9.2, 2.63], [8.46, 4.26]], [[3, 4.32], [3.26, 5.91], [6.62, 5.65], [7.1, 4.06], [3.11, 4.32]], [[5, 6], [5.04, 9.25]], [[2, 7.82], [7.82, 7.22]], [[.9, 9.58], [9.5, 9.07]]],
  [[[1.1, 1.12], [1, 9.48]], [[1.42, 1.54], [4.2, .72], [3.86, 3.9], [1.22, 4.36]], [[1.7, 2.77], [3.51, 2.4]], [[5.74, 1.04], [9, .57], [9.15, 9.58], [7.73, 8.81]], [[5.64, .93], [5.73, 3.84], [8.8, 3.59]], [[6.17, 2.49], [8.59, 2.19]], [[4.54, 4.35], [3, 5.86]], [[4.13, 4.97], [6.6, 4.6], [5.3, 5.98], [2.29, 7.51]], [[3.94, 5.44], [7.74, 6.98]], [[3.68, 7.25], [3.92, 8.75], [6.34, 8.54], [6.53, 6.99], [3.68, 7.25]]],
  [[[3.54, .44], [1.08, 3.73], [3.34, 3.09]], [[4.3, 2.14], [1.01, 6.16], [3.76, 5.43]], [[3.51, 4.56], [4.41, 6.24]], [[2.78, 5.9], [2.3, 9.44]], [[1.19, 7.05], [.51, 9.07]], [[3.67, 6.85], [4.14, 8.38]], [[5.65, 1.66], [5.38, 8.89]], [[5.44, 1.93], [8.16, .85], [8.21, 8.77]], [[5.76, 4.06], [8.01, 3.56]], [[5.65, 6.32], [8.01, 5.74]], [[3.81, 9.55], [9.6, 8.62]]],
];
function sign(m, f, wood) {
  m.slab(f, 4.248, 5.992, 2.47, 3.025, -.03, .168, wood, 'flrtu');
  if (!m.fine) return;
  const dark = m.finish('wood', '#341e19', .213, .264);
  m.slab(f, 4.301, 5.934, 2.517, 2.978, .15, .176, dark, 'flrtu');
  for (const [i, glyph] of plaque.entries()) inscription(m, f, glyph, 4.425 + .503 * i, 2.558, .182, .381, '#e49553', .073);
}

export function ihwajangJogakdang(lib, place = {}) {
  const { m, stone, dark, wood, chalk, frame } = frameHouse(lib, place);
  const eave = 3.48;
  walls(m, ring, -1.52, .615, dark);
  belt(m, ring, -1.526, .402, .138, dark);
  belt(m, ring, .4, .58, .114, stone);
  belt(m, ring, .55, .765, .067, wood);
  const edge = (i, j) => {
    const [x, z] = ring[i], [a, b] = ring[j];
    const r = Math.hypot(x - a, z - b);
    return [face(x, z, (z - b) / r, (a - x) / r), 0, r];
  };
  const end = edge(0, 1), gate = edge(1, 2);
  frame(...end, [.012, end[2]], [[1.46, 2.21, 1.84, 2.78]], { rail: 1.84 });
  frame(...gate, [0, gate[2]], [[.664, 1.966, .78, 2.364, 'shut']], { rail: 1.31 });
  const entrance = face(0, -3.25, 0, 1), side = face(6.74, 0, 1, 0);
  frame(entrance, 3.82, 6.74, [3.82, 5.52, 6.74], [
    [4.071, 5.37, .95, 2.42, 'glass'], [5.7, 6.373, .95, 2.42, 'glass'],
  ], { rail: 2.436 });
  frame(side, 3.25, 6, [3.25, 6], [[4.279, 5.884, 2.364, 2.83]], { rail: 2.36, head: 3.393 });
  sign(m, entrance, wood);
  const north = edge(5, 0);
  frame(...north, [0, 2.346, 3.298, north[2]], [
    [.456, 2.023, .857, 2.737, 'glass', 4], [4.045, 5.208, .823, 2.419, 'shut'],
  ], { rail: 1.53 });
  if (m.fine) {
    m.slab(gate[0], -.017, gate[2] + .012, 2.328, 2.417, -.028, .057, wood, 'flrtu');
    for (const h of [2.516, 2.677]) m.slab(side, 4.279, 5.884, h, h + .03, -.143, -.035, wood, 'ftu');
    for (let i = 1; i < 13; i++) {
      const h = .862 + i * .144;
      m.slab(north[0], .45, 2.037, h, h + .024, -.087, .015, wood, 'ft');
    }
    for (const [f, a, b] of [[entrance, 4.076, 5.36], [entrance, 5.7, 6.38]]) {
      for (const h of [1.25, 1.976]) m.slab(f, a, b, h, h + .049, -.129, .019, wood, 'ftu');
    }
  }
  stairs(m, entrance, 4.017, 6.49, -.05, .904, -.012, stone, { n: 3, tread: .316, bottom: -1.52 });
  stairs(m, gate[0], .567, 2.061, -.29, .735, -.012, stone, { n: 4, tread: .265, bottom: -1.52 });
  walls(m, ring, .615, 3.37, chalk, { skip: ({ i }) => i !== 4 });
  walls(m, ring, 3.37, 3.687, wood, { skip: ({ i }) => i === 3 });
  // 짧은 창을 낸 쪽은 높은 문틀과 처마 막음판이 3.583m에서 만난다.
  m.slab(side, 3.25, 6, 3.583, 3.687, 0, 0, wood, 'f');
  m.floor(ring, 3.665, wood);
  belt(m, ring, eave - .416, eave - .219, .151, wood);
  belt(m, ring, eave - .212, eave - .081, .225, wood);
  const { pitch, crest, mark } = tileRoofer(m, eave, 1.26, { curl: .14 });
  const a = [-.112, .29], b = [4.83, .29], c = [4.83, -2.74];
  const d = [7.32, -2.74], e = [7.32, -7.26], f = [-.112, -7.26];
  const P = [2.37, .29], Q = [7.32, -5.07], J = [2.37, -5.07];
  const left = pitch(f, a, J, P);
  const inner = pitch(b, c, P, J, { lipB: 0 });
  const back = pitch(c, d, J, Q, { lipA: 0 });
  const right = pitch(e, f, Q, J, { hip: true });
  if (m.fine) {
    for (let i = 0; i < 4; i++) mark(inner(1, i / 4), inner(1, (i + 1) / 4));
  }
  crest(J, P, .12); crest(J, Q, .12);
  // 합각이 없는 맞배지붕. 처마선에서 용마루까지 두 박공을 각각 닫는다.
  for (const [plane, sign, nx, nz] of [[left, 1, 0, 1], [inner, 0, 0, 1], [back, 1, 1, 0], [right, 0, 1, 0]]) {
    const top = plane(sign, 1), base = [top[0], eave - .18, top[2]], n = m.fine ? 4 : 2;
    const foot = plane(sign, 0, -.12), low = [foot[0], base[1], foot[2]];
    m.poly([low, foot, base], wood, [nx, 0, nz]);
    const reach = nx ? .71 : .64;
    m.poly([base, low, [low[0] - reach * nx, low[1], low[2] - reach * nz], [base[0] - reach * nx, base[1], base[2] - reach * nz]], wood, [0, -1, 0]);
    for (let k = 0; k < n; k++) {
      const u = plane(sign, k / n, -.12), v = plane(sign, (k + 1) / n, -.12);
      m.poly([base, u, v], chalk, [nx, 0, nz]);
      if (m.fine) m.parts.bar(m.place(u), m.place(v), .069, '#453326', { sides: 5, rough: .73 });
    }
  }
  return m.build('Jogakdang at Ihwajang');
}
