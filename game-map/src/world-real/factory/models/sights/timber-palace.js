// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#부품)
import * as THREE from 'three';
import { face } from '../mason.js';

export const lerp = (a, b, t) => a + (b - a) * t, mix = (p, q, t) => p.map((v, i) => lerp(v, q[i], t));
const wood = { rough: .78 }, colors = new Map(), rgb = hex => colors.get(hex) ?? colors.set(hex, new THREE.Color(hex)).get(hex);
export const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export const sum = list => list.reduce((s, v) => s + v, 0);

/** 부품 재질의 볼록 다각형 한 장(모형 좌표). 재질이 양면이라 도는 방향을 따지지 않는다. 넓이가 없는 삼각형은 버린다. */
export function flat(m, points, hex, { rough = .78, metal = 0, glow = 0, upper } = wood) {
  const { parts } = m, p = points.map(q => m.place(q)), base = rgb(hex), tip = upper ? rgb(upper) : base, start = parts.position.length / 3, tri = []; let n;
  for (let i = 2; i < p.length; i++) {
    const [a, c, d] = [p[0], p[i - 1], p[i]], u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], k = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], s = Math.hypot(...k);
    if (s > 1e-5) { tri.push(i); n ??= k.map(q => q / s); }
  }
  if (!n) return;
  for (let i = 0; i < p.length; i++) {
    const q = p[i], { r, g, b } = i < 2 ? base : tip;
    parts.position.push(q[0], q[1], q[2]); parts.normal.push(n[0], n[1], n[2]); parts.color.push(r, g, b); parts.finish.push(rough, metal, glow);
  }
  for (const i of tri) { parts.index.push(start); parts.index.push(start + i - 1); parts.index.push(start + i); }
}
/** 벽면 f의 사각형. */
export const pane = (m, f, u0, u1, y0, y1, w, hex, finish) => flat(m, [m.on(f, u0, y0, w), m.on(f, u1, y0, w), m.on(f, u1, y1, w), m.on(f, u0, y1, w)], hex, finish);
/** 벽면 f의 각재. sides: f 앞, u 아래, t 위, l·r 옆. */
export function beam(m, f, u0, u1, y0, y1, w0, w1, hex, sides = 'fu', finish) {
  if (sides.includes('f')) pane(m, f, u0, u1, y0, y1, w1, hex, finish);
  if (sides.includes('u')) flat(m, [m.on(f, u0, y0, w0), m.on(f, u1, y0, w0), m.on(f, u1, y0, w1), m.on(f, u0, y0, w1)], hex, finish);
  if (sides.includes('t')) flat(m, [m.on(f, u0, y1, w0), m.on(f, u1, y1, w0), m.on(f, u1, y1, w1), m.on(f, u0, y1, w1)], hex, finish);
  if (sides.includes('l')) flat(m, [m.on(f, u0, y0, w0), m.on(f, u0, y0, w1), m.on(f, u0, y1, w1), m.on(f, u0, y1, w0)], hex, finish);
  if (sides.includes('r')) flat(m, [m.on(f, u1, y0, w0), m.on(f, u1, y0, w1), m.on(f, u1, y1, w1), m.on(f, u1, y1, w0)], hex, finish);
}

/** 둥근 기둥(sides 8)이나 모난 기둥(sides 4). 위아래 뚜껑은 없고 붙박이 벽 속의 면은 facets로 덜어 낸다. */
export function post(m, [x, z], y0, y1, r, hex, { sides = 8, facets = sides, top = r, prism = false, turn = sides === 4 ? Math.PI / 4 : 0, finish = wood } = {}) {
  const { parts } = m, c = rgb(hex), flatSided = prism || sides === 4, start = parts.position.length / 3, { rough = .78, metal = 0, glow = 0 } = finish;
  for (let i = 0; i < (flatSided ? facets : facets + 1); i++) for (const k of flatSided ? [0, 1] : [0]) for (const [y, q] of [[y0, r], [y1, top]]) {
    const a = turn + (i + k) * 2 * Math.PI / sides, b = flatSided ? turn + (i + .5) * 2 * Math.PI / sides : a, p = m.place([x + Math.cos(a) * q, y, z + Math.sin(a) * q]), nx = Math.cos(b), nz = Math.sin(b);
    parts.position.push(p[0], p[1], p[2]); parts.normal.push(nx * m.cos + nz * m.sin, 0, nz * m.cos - nx * m.sin); parts.color.push(c.r, c.g, c.b); parts.finish.push(rough, metal, glow);
  }
  for (let i = 0; i < facets; i++) {
    const a = start + (flatSided ? i * 4 : i * 2), b = flatSided ? a + 2 : start + (i + 1) * 2;
    for (const t of [a, a + 1, b, b, a + 1, b + 1]) parts.index.push(t);
  }
}

/** 근정문 하층. 내목도리 높이에 우물반자를 걸어 양쪽 협칸과 가운데 칸을 모두 덮는다. */
function cofferedCeiling(m, xs, Z, y, paint) {
  const X = xs.at(-1), faceX = face(0, 0, 1, 0), faceZ = face(0, 0, 0, 1);
  flat(m, [[-X, y, -Z], [-X, y, Z], [X, y, Z], [X, y, -Z]], paint.soffit);
  for (let i = 1; i < xs.length; i++) {
    const a = xs[i - 1], b = xs[i], n = Math.round((b - a) / .82);
    const x = t => lerp(a + .15, b - .15, t / n), z = t => (t / 4 - 1) * (Z - .14);
    for (let j = 0; j < n; j++) for (let l = 0; l < 8; l++) {
      const p = (u, v) => [x(j + u), y - .018, z(l + v)];
      flat(m, [p(.08, .08), p(.08, .92), p(.92, .92), p(.92, .08)], paint.white);
    }
  }
  // 횡단하는 큰 보는 칸마다 기둥에 걸고, 가운데 문설주를 잇는 보와 앞뒤 도리를 맞춘다.
  for (const x of xs) {
    beam(m, faceX, -Z, Z, y - .41, y, x - .16, x + .16, paint.beam, 'fu');
    pane(m, faceX, -Z, Z, y - .41, y, x - .16, paint.beam);
    for (const s of [-1, 1]) pane(m, faceX, -Z, Z, y - .33, y - .27, x + s * .164, paint.gold);
  }
  for (const z of [-Z, 0, Z]) {
    beam(m, faceZ, -X, X, y - .55, y - .3, z - .16, z + .16, paint.arm2, 'fu');
    pane(m, faceZ, -X, X, y - .55, y - .3, z - .16, paint.arm2);
  }
}

/** 연등천장. 대들보와 종보 위로 도리를 놓고 경사를 따라 서까래를 드러낸다. */
export function exposedFrame(m, X, Z, y, xs, paint, coffer) {
  if (coffer === 'full') return cofferedCeiling(m, xs, Z, y - .08, paint);
  const h = Math.min(Z * .65, X * .29), span = coffer === 'bays' ? xs.at(-2) : coffer ? X - 2.3 : X - 1.3, y0 = y - .08;
  const front = face(0, 0, 0, 1), side = face(0, 0, 1, 0);
  // 명정문은 합각 아래에만, 흥화문은 양쪽 협칸 전체에 우물반자를 짜 넣는다.
  for (const sign of [-1, 1]) {
    flat(m, [[sign * span, y0, -Z], [sign * X, y0, -Z], [sign * X, y0, Z], [sign * span, y0, Z]], paint.soffit);
    flat(m, [[sign * span, y0, -Z], [sign * span, y0 + h, 0], [sign * span, y0, Z]], paint.board);
    const cols = coffer === 'bays' ? 5 : 3;
    if (coffer) for (let i = 0; i < cols; i++) for (let j = 0; j < 8; j++) {
      const x = t => sign * (span + (X - span) * (i + t) / cols), z = t => Z * ((j + t) / 4 - 1);
      const at = (a, b) => [x(a), y0 - .005, z(b)];
      flat(m, [at(.09, .09), at(.91, .09), at(.91, .91), at(.09, .91)], paint.white);
    }
  }
  for (const sign of [-1, 1]) {
    const at = (x, t, d) => [x, y0 + h * t + d, Z * (1 - t) * sign];
    flat(m, [at(-span, 0, 0), at(span, 0, 0), at(span, 1, 0), at(-span, 1, 0)], paint.soffit);
    const n = Math.ceil(span * 4);
    for (let i = 0; i < n; i++) {
      const x = span * ((2 * i + 1) / n - 1);
      const axis = [[-.094, 0], [-.055, -.095], [.055, -.095], [.094, 0]];
      for (let q = 1; q < axis.length; q++) {
        const [a, b] = axis[q - 1], [c, d] = axis[q];
        flat(m, [at(x + a, 0, b), at(x + c, 0, d), at(x + c, 1, d), at(x + a, 1, b)], paint.rafter);
      }
    }
    for (const t of [0, .5]) {
      const [, a, b] = at(0, t, -.084);
      beam(m, front, -span, span, a - .25, a, b - .14, b + .14, paint.beam, 'fu');
      pane(m, front, -span, span, a - .25, a, b - .14, paint.beam);
    }
  }
  beam(m, front, -span, span, y0 + h - .37, y0 + h, -.18, .18, paint.beam, 'fu');
  for (const x of xs.slice(1, -1)) {
    const low = y0 - .32, high = y0 + h / 2 - .3;
    for (const [z, a, b] of [[Z, low, .4], [Z / 2 + .13, high, .28]]) {
      beam(m, side, -z, z, a - b, a, x - .2, x + .2, paint.beam, 'fu');
      pane(m, side, -z, z, a - b, a, x - .2, paint.beam);
      for (const s of [-1, 1]) pane(m, side, -z, z, a - .09, a - .04, x + s * .202, paint.gold);
    }
    for (const z of [-Z / 2, 0, Z / 2]) {
      const upper = z === 0;
      post(m, [x, z], upper ? high : low, upper ? y0 + h - .36 : high - .26, .18, paint.post, { sides: 4 });
    }
  }
}
