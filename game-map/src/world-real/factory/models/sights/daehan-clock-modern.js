// 정본: [대한의원 본관](../../../../../../design/landmarks/MODERN-CANON.md#대한의원-본관)
import { belt, column, dome, drum, edges, metal, opening, pediment, wall } from './parts-modern.js';
import { dial } from './clock-modern.js';
import { flag } from './flags-modern.js';

const cx = 23.24, cz = -3.445;
const bronze = '#493c35', ink = '#292522', white = '#e8e0c9';
const boxRing = r => [[cx - r, cz - r], [cx + r, cz - r], [cx + r, cz + r], [cx - r, cz + r]];

export function taegeuk(m, f, u, y, w, r) {
  const ring = Array.from({ length: 20 }, (_, i) => [u + Math.cos(i * Math.PI / 10) * r, y + Math.sin(i * Math.PI / 10) * r]);
  m.leaf(f, ring.map(p => [...p, w]), '#b5aa87', metal);
  flag({ fine: false, leaf: (...args) => m.leaf(...args) }, f, u, y, w + .012, 3.48 * r, ink,
    { raised: '#bf3940', inset: '#576576', tilt: Math.PI * .73 });
}

export function finial(m, x, z, h, s, scale = 1) {
  const steps = [[0, .142], [.098, .18], [.18, .114], [.266, .157], [.31, .073], [.42, .095], [.81, 0]];
  for (let i = 1; i < steps.length; i++) {
    const [a, r] = steps[i - 1], [b, q] = steps[i];
    drum(m, x, z, r * scale, q * scale, h + a * scale, h + b * scale, s, { sides: 8, cap: false });
  }
}

function brickStage(m, s) {
  const ring = boxRing(3.04);
  // 탑은 본체보다 0.4~0.6m 앞으로 나온다. 차양 위 양옆의 턱도 탑 벽돌로 감싼다.
  m.box(cx - 3.04, cx + 3.04, 6.04, 10.26, -1.03, cz + 3.04, s.brick, 'lru');
  for (const { f, length, nz } of edges(ring)) {
    const c = length / 2, centres = nz > .5 ? [c - .76, c, c + .76] : nz < -.5 ? [] : [c];
    const holes = centres.map(u => ({ u0: u - .224, u1: u + .224, y0: 14.8, y1: 15.86, bars: [0, 2] }));
    if (nz > .5) {
      for (const x of [-1.37, 0, 1.37]) {
        const w = x === 0 ? .49 : .3;
        holes.push({ u0: c + x - w, u1: c + x + w, y0: 7.38, y1: 9.68, bars: [1, 1] });
      }
    }
    wall(m, f, 0, length, nz > .5 ? 6.04 : 10.26, 17.73, s.brick, holes, { glass: '#505252', frame: '#c9bea9', depth: .21 });
    if (!m.fine) continue;
    if (centres.length) {
      const w = centres.length === 3 ? 1.15 : .37;
      for (const y of [14.67, 15.86]) m.slab(f, c - w, c + w, y, y + .13, -.05, .12, s.trim, 'flrtu');
    }
    for (const sign of [-1, 1]) {
      const u = c + 2.59 * sign;
      m.slab(f, u - .379, u + .379, 16.45, 17.41, 0, .16, s.ochre, 'flrtu');
      const toe = [[u - .31, 17.33], [u + .31, 17.33], [u + .31, 16.71], [u, 16.48], [u - .31, 16.71]];
      m.plate(f, toe, [], .216, s.trim, { rim: .061 });
    }
    for (let i = -3; i <= 3; i++) {
      const u = c + i * .627;
      m.slab(f, u - .096, u + .096, 16.63, 17.45, 0, .147, s.ochre, 'flru');
      m.slab(f, u - .106, u + .106, 16.96, 17.45, .14, .233, s.trim, 'flru');
    }
    if (nz > .5) {
      pediment(m, f, c - 1.71, c + 1.71, 11.01, .637, s.trim, { inner: s.brick, out: .41, thick: .14 });
      m.slab(f, c - 2.28, c + 2.28, 10.65, 10.93, 0, .44, s.trim, 'flrtu');
      for (const d of [-1.96, -.84, .84, 1.96]) {
        const u = c + d;
        m.slab(f, u - .21, u + .21, 7.25, 10.73, 0, .213, s.trim, 'flrtu');
        m.slab(f, u - .24, u + .24, 9.61, 9.83, 0, .33, s.ochre, 'flrtu');
      }
      for (const d of [-1.38, 0, 1.38]) m.slab(f, c + d - .48, c + d + .48, 9.87, 10.01, -.04, .29, s.trim, 'flrtu');
    }
  }
  m.floor(boxRing(3.43), 17.94, s.copper);
  belt(m, ring, 17.43, 17.94, .39, s.copper);
  if (!m.fine) return;
  belt(m, ring, 17.3, 17.43, .26, s.copper);
  belt(m, ring, 17.79, 17.89, .453, s.edge);
  for (const { f, length } of edges(ring)) {
    for (let j = 0; j < 29; j++) {
      const u = (j + .5) * length / 29;
      m.slab(f, u - .051, u + .051, 17.5, 17.68, .38, .43, s.trim, 'flru');
    }
  }
}

function rail(m, s) {
  const h = 17.94, r = 2.64;
  for (const x of [cx - r, cx + r]) for (const z of [cz - r, cz + r]) {
    m.box(x - .28, x + .28, h, h + .88, z - .28, z + .28, s.copper);
    if (!m.fine) continue;
    m.box(x - .37, x + .37, h + .88, h + 1, z - .37, z + .37, s.edge, 'fblrtu');
    finial(m, x, z, h + 1, s.copper, 1.2);
  }
  for (const { f, length } of edges(boxRing(r))) {
    m.slab(f, 0, length, h + .52, h + .64, -.16, .16, s.copper, m.fine ? 'flrtu' : 'f');
    if (!m.fine) continue;
    const c = length / 2;
    m.slab(f, c - .289, c + .289, h, h + .793, -.17, .251, s.copper, 'flrt');
    m.slab(f, c - .351, c + .351, h + .788, h + .899, -.216, .301, s.edge, 'flrtu');
    taegeuk(m, f, c, h + .388, .269, .181);
    for (const sign of [-1, 1]) for (let j = 0; j < 7; j++) {
      const u = c + sign * (.478 + j * .284), [x, , z] = m.on(f, u, 0, 0);
      drum(m, x, z, .049, .103, h, h + .18, s.trim, { sides: 5, cap: false });
      drum(m, x, z, .103, .046, h + .18, h + .51, s.trim, { sides: 5, cap: false });
      m.slab(f, u - .082, u + .082, h + .455, h + .54, -.068, .08, s.trim, 'flr');
    }
  }
}

function clockFace(m, f, s) {
  const c = 1.824, n = m.fine ? 16 : 8;
  const crest = (offset, d) => [[c - 1.93, 21.59 + offset], ...Array.from({ length: n + 1 }, (_, i) => {
    const a = Math.PI * i / n;
    return [c - d * Math.cos(a), 21.59 + offset + Math.sin(a) * 1.03];
  }), [c + 1.93, 21.59 + offset]];
  wall(m, f, 0, 2 * c, 17.94, 21.59, s.cream, [{ u0: c - .68, u1: c + .68, y0: 18.33, y1: 19.99, bars: [1, 2] }],
    { glass: '#657174', frame: '#baaf9c', depth: .12 });
  const top = crest(0, 1.272);
  m.plate(f, top.slice(1, -1), [], 0, s.cream, { rim: .4 });
  m.band(f, top, .17, crest(.235, 1.345), .17, s.copper);
  m.edge(f, crest(.235, 1.345), .17, -.51, s.copper, false, false);
  dial(m, f, c, 21.43, .235, .867, 542, { rim: bronze, ink, paper: '#f7efe3', marks: 'four' });
  if (!m.fine) return;
  m.band(f, crest(.11, 1.32), .223, crest(.166, 1.33), .223, s.edge);
  m.slab(f, c - 1.05, c + 1.05, 19.99, 20.2, -.09, .338, s.edge, 'flrtu');
  m.slab(f, c - .948, c + .948, 20.2, 20.37, 0, .289, s.copper, 'flrtu');
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    const p = (r, w) => [c + Math.cos(a) * r + w * Math.sin(a), 21.43 + Math.sin(a) * r - w * Math.cos(a)];
    m.plate(f, [p(.785, -.112), p(1.173, -.167), p(1.173, .167), p(.785, .112)], [], .393, s.copper, { rim: .414 });
  }
  for (const sign of [-1, 1]) {
    const u = c + sign * 1.716, [x, , z] = m.on(f, u, 0, .18);
    column(m, x, z, 18.11, 21.44, .122, s.cream, { sides: 8 });
    m.slab(f, u - .181, u + .181, 21.25, 21.53, -.01, .362, s.trim, 'flrtu');
    m.slab(f, u - .228, u + .228, 21.51, 21.81, -.1, .397, s.copper, 'flrtu');
  }
}

export function hospitalClock(m, s) {
  brickStage(m, s);
  rail(m, s);
  for (const { f } of edges(boxRing(1.824))) clockFace(m, f, s);
  // 네 박공 뒤의 지붕을 사면으로 덮고 그 위에 둥근 동판 지붕을 놓는다.
  const base = [cx - 1.825, cx + 1.825, cz - 1.825, cz + 1.825], cap = [cx - 1.134, cx + 1.134, cz - 1.134, cz + 1.134];
  m.block(base, 21.61, cap, 22.53, s.copper);
  m.block(cap, 22.53, cap, 24.04, s.copper, 'fblrt');
  if (m.fine) {
    belt(m, boxRing(1.134), 23.82, 24.025, .179, s.edge);
    for (const { f } of edges(boxRing(1.134))) for (let i = 0; i < 4; i++) {
      const c = .278 + i * .57;
      m.plate(f, opening(c - .226, c + .226, 22.86, 23.71, .24), [], .062, s.copper, { rim: .074 });
    }
  }
  drum(m, cx, cz, 1.124, 1.176, 24.04, 24.51, s.copper, { sides: 20, cap: false });
  dome(m, cx, cz, 1.176, 24.51, .81, bronze, { sides: 20 });
  if (m.fine) drum(m, cx, cz, .062, .007, 25.24, 27.4, null, { color: ink, material: metal, sides: 6 });
}
