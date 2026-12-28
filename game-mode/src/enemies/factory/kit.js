// 유닛 뼈대가 함께 쓰는 공작 도구와 부품. 화면(DOM)을 쓰지 않아 자동기계(node)와 게임이 같은 코드로 짓는다.
// 정본: [적 기종과 3면도](../../../../design/BATTLE-CANON.md#적-기종과-3면도) · 안내: [유닛 자동기계](../../../README.md#유닛-자동기계)
import * as T from 'three';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const { sin, cos, PI, abs, max, min, hypot, sign, round } = Math;
export const mix = (a, b, t) => a + (b - a) * t;

/** 지금 짓는 모형이 가장 크게 그려질 때 1m가 차지하는 화소. 가장 가까운 모형에는 끝이 없다. */
let grain = Infinity;
/** `work` 가 짓는 모형은 1m가 `pixels` 화소보다 크게 그려지지 않는다. 보이지 않는 부품을 빼고, 둥근 것과 굽은 것은 보이는 만큼만 나눈다. */
export function seenAt(pixels, work) { grain = pixels; try { return work(); } finally { grain = Infinity; } }
/** 남기는 부품의 가장 긴 변(화소)과, 긴 변과 다음 변을 곱한 넓이(제곱화소). 긴 변이 3화소여도 실처럼 가늘면 화면에 남지 않는다. */
const least = { long: 3, area: 5 };
/** 둥근 것을 나눌 때 본래 모양에서 벗어나도 되는 거리(화소)와, 고리와 꺾은선이 벗어나도 되는 거리(m). 뒤의 것은 유리의 아랫단이 동체에서 뜨지 않는 만큼이다. */
const slack = .55, gap = .038;
/** 길이(m)가 가장 크게 그려질 때의 화소. */
export const pixels = metres => metres * grain;
/** 이 도형이 가장 크게 그려질 때도 `least` 에 못 미치는지. */
export function unseen(geo) {
  if (grain === Infinity) return false;
  geo.boundingBox ?? geo.computeBoundingBox();
  const { min: lo, max: hi } = geo.boundingBox, [, wide, long] = [hi.x - lo.x, hi.y - lo.y, hi.z - lo.z].map(pixels).sort((a, b) => a - b);
  return long < least.long || long * wide < least.area;
}
/** 반지름 `r` 의 둘레를 나누는 수. `seg` 는 가까운 모형의 수다. */
const around = (seg, r) => { const off = slack / (r * grain); return grain === Infinity ? seg : min(seg, off >= .5 ? 3 : max(4, 2 * Math.ceil(PI / Math.acos(1 - off) / 2))); };
/** 꺾은선에서 이웃을 이은 줄과 `slack` 화소 안에 있는 점을 뺀다. */
function plainer(line) {
  if (grain === Infinity || line.length < 3) return line;
  const [a, b] = [line[0], line.at(-1)], long = hypot(b[0] - a[0], b[1] - a[1]); let far = 0, at = 0;
  for (let i = 1; i < line.length - 1; i++) {
    const p = line[i], t = long && max(0, min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / long ** 2)), d = hypot(p[0] - mix(a[0], b[0], t), p[1] - mix(a[1], b[1], t));
    if (d > far) { far = d; at = i; }
  }
  return far * grain <= slack ? [a, b] : [...plainer(line.slice(0, at + 1)), ...plainer(line.slice(at)).slice(1)];
}

/** 물체를 짓는 자리. `tier` 는 0 가까이, 1 중간, 2 멀리. 부품은 { geo, mat, frame, … } 목록으로 쌓인다. */
export class Yard {
  constructor(tier = 0) { this.tier = tier; this.parts = []; this.frames = { root: { parent: null, at: [0, 0, 0] } }; this.ports = {}; this.varies = []; this.loosely = false; }
  /** `work` 안에서 놓는 부품은 모두 사진마다 다른 것으로 적는다. */
  loosen(work) { this.loosely = true; work(); this.loosely = false; }
  /** 사진마다 달라지는 자리(지붕 무장, 승무원, 짐, 바깥 무장). 몸통 겹침을 셈할 때 빼는 상자다. */
  vary(name, frame, lo, hi) { this.varies.push({ name, frame, lo, hi }); }
  frame(name, parent, at) { this.frames[name] = { parent, at }; return name; }
  /** 원 둘레를 나누는 수. 멀수록 거칠다. */
  seg(n) { return max(6, round(n * [1, .6, .4][this.tier] / 2) * 2); }
  /** 중간과 먼 단계에서는 보이지 않을 만큼 작은 부품을 뺀다. `to` 가 0인 부품은 그림자를 드리우지 않는다. at·rot 은 무리의 좌표. `thin` 은 외곽선을 잴 때 뺀다(안테나·철망·로터). */
  add(geo, mat, { frame = 'root', at = [0, 0, 0], rot = [0, 0, 0], to = 0, thin = false, wheel, ink, zone, mirror = false, flat = false, cast = to > 0, plate = false, scale, is, loose = this.loosely } = {}) {
    if (!geo || unseen(geo)) return this;
    if (mirror) for (const s of [1, -1]) this.add(geo, mat, { frame, at: [at[0] * s, at[1], at[2]], rot: [rot[0], rot[1] * s, rot[2] * s], to, thin, wheel, zone, flat, cast, plate, is, loose, scale: s < 0 && geo.userData.handed ? [-1, 1, 1] : undefined });
    else {
      const made = geo.clone(), m = new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot)), new T.Vector3(...scale ?? [1, 1, 1]));
      made.applyMatrix4(m);
      if (m.determinant() < 0) flip(made);
      this.parts.push({ geo: made, mat, frame, thin, wheel, ink, zone: zone ?? frame, cast, plate, smooth: geo.userData.smooth, strips: geo.userData.strips, spans: geo.userData.spans, is, loose });
    }
    return this;
  }
}
export function flip(geo) { const { index } = geo; if (index) for (let i = 0; i < index.count; i += 3) { const a = index.getX(i); index.setX(i, index.getX(i + 2)); index.setX(i + 2, a); } else for (const { array, itemSize: n } of Object.values(geo.attributes)) for (let i = 0; i < array.length; i += 3 * n) for (let k = 0; k < n; k++) { const a = array[i + k]; array[i + k] = array[i + 2 * n + k]; array[i + 2 * n + k] = a; } }

let shapeOnly = false;
/** 외곽선만 볼 때는 법선을 셈하지 않는다(자동기계의 맞추기). */
export const outlineOnly = on => { shapeOnly = on; };
const finish = (geo, crease = .6) => {
  if (shapeOnly) { const bare = geo.index ? geo.toNonIndexed() : geo; if (!bare.attributes.normal) bare.setAttribute('normal', bare.attributes.position); return bare; }
  geo.deleteAttribute('uv'); const made = toCreasedNormals(geo.index ? geo.toNonIndexed() : geo, crease); geo.dispose(); return made; };
/** 돌려 깎은 끝처럼 넓이가 없는 삼각형을 뺀다. */
function full(geo) {
  const flat = geo.index ? geo.toNonIndexed() : geo, p = flat.attributes.position.array, kept = [], [a, b, c] = [0, 1, 2].map(() => new T.Vector3());
  for (let i = 0; i < p.length; i += 9) { a.fromArray(p, i); b.fromArray(p, i + 3).sub(a); c.fromArray(p, i + 6).sub(a); if (b.cross(c).lengthSq() > 1e-14) for (let k = 0; k < 9; k++) kept.push(p[i + k]); }
  if (kept.length === p.length) return flat;
  const made = new T.BufferGeometry(); made.setAttribute('position', new T.Float32BufferAttribute(kept, 3)); return made;
}
const solid = (points, crease) => {
  // 고리를 어느 방향으로 주었든 겉이 밖을 보게 한다.
  let volume = 0;
  for (let i = 0; i < points.length; i += 9) {
    const a = points[i], b = points[i + 1], c = points[i + 2];
    const d = points[i + 3], e = points[i + 4], f = points[i + 5];
    const g = points[i + 6], h = points[i + 7], k = points[i + 8];
    volume += a * (e * k - f * h) - b * (d * k - f * g) + c * (d * h - e * g);
  }
  if (volume < 0) for (let i = 0; i < points.length; i += 9) for (let k = 0; k < 3; k++) { const a = points[i + k]; points[i + k] = points[i + 6 + k]; points[i + 6 + k] = a; }
  // finish가 정점 위치에서 면의 기울기에 맞는 법선을 직접 계산한다.
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  return finish(geo, crease);
};

/** 고리(같은 수의 꼭짓점)를 차례로 이어 붙인 덩어리. 고리는 위에서 볼 때 시계 반대 방향이고 아래에서 위로 쌓는다. */
export function loft(rings, { crease = .6, caps = [true, true], sides = true } = {}) {
  if (grain < Infinity) rings = sparse(rings);
  // 한 화소보다 얇은 판은 앞뒤 두 면만 둔다.
  if (rings.length === 2 && rings[0].every((p, i) => pixels(hypot(p[0] - rings[1][i][0], p[1] - rings[1][i][1], p[2] - rings[1][i][2])) < 1)) sides = false;
  const out = [], tri = (...p) => p.forEach(v => out.push(...v)), n = rings[0].length;
  if (sides) for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = rings[r][i], b = rings[r][j], c = rings[r + 1][j], d = rings[r + 1][i];
    tri(a, b, c); tri(a, c, d);
  }
  const cap = (ring, up) => {
    const normal = new T.Vector3(); ring.forEach((p, i) => { const q = ring[(i + 1) % n]; normal.x += (p[1] - q[1]) * (p[2] + q[2]); normal.y += (p[2] - q[2]) * (p[0] + q[0]); normal.z += (p[0] - q[0]) * (p[1] + q[1]); });
    const ax = [abs(normal.x), abs(normal.y), abs(normal.z)], drop = ax.indexOf(max(...ax)), [u, v] = [[1, 2], [2, 0], [0, 1]][drop], s = sign(normal.getComponent(drop)) || 1;
    for (const face of T.ShapeUtils.triangulateShape(ring.map(p => new T.Vector2(p[u] * s, p[v])), [])) { const [a, b, c] = face.map(i => ring[i]); up ? tri(a, b, c) : tri(c, b, a); }
  };
  if (caps[0]) cap(rings[0], false);
  if (caps[1]) cap(rings.at(-1), true);
  return Object.assign(solid(out, crease), { userData: { grid: { strips: n, spans: rings.length - 1 } } });
}
/** 점 `p` 가 a와 b를 이은 줄에서 `slack` 화소 안에 있는지. */
const near = (p, a, b) => { const d = b.map((v, k) => v - a[k]), q = p.map((v, k) => v - a[k]), l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, t = l && max(0, min(1, (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / l)); return hypot(q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t) <= min(slack / grain, gap); };
/** 0부터 `end` 까지에서 남길 번호. `fits(k, a, b)` 는 a와 b를 이으면 k가 필요 없는지다. */
const keep = (end, fits) => { const kept = [0]; for (let a = 0; a < end; a = kept.at(-1)) { let b = a + 1; for (let far = a + 2; far <= end; far++) { let all = true; for (let k = a + 1; k < far && all; k++) all = fits(k, a, far); if (!all) break; b = far; } kept.push(b); } return kept; };
/** 고리의 점과 고리에서, 이웃을 곧게 이어도 `slack` 화소 안에 있는 것을 뺀다. */
function sparse(rings) {
  const n = rings[0].length, across = keep(n, (k, a, b) => rings.every(ring => near(ring[k], ring[a], ring[b % n]))).slice(0, -1);
  const slim = across.length > 2 ? rings.map(ring => across.map(i => ring[i])) : rings, last = slim.length - 1;
  return keep(last, (k, a, b) => slim[k].every((p, i) => near(p, slim[a][i], slim[b][i]))).map(r => slim[r]);
}

/** 깎은 모서리의 너비. 한 화소가 안 되면 깎지 않는다. */
const trim = bevel => bevel * grain < 1 ? 0 : bevel;
/** 모서리를 깎은 상자. */
export function box(w, h, d, bevel = .02) {
  const b = trim(min(bevel, w * .3, h * .3, d * .3)), x = w / 2, y = h / 2, z = d / 2;
  const ring = (px, pz, py) => [[px, py, pz], [px, py, -pz], [-px, py, -pz], [-px, py, pz]];
  if (grain < Infinity && !b) { // 가장 얇은 쪽으로 쌓는다
    const half = [x, y, z], thin = half.indexOf(min(x, y, z)), [u, v] = [[1, 2], [2, 0], [0, 1]][thin];
    return loft([-1, 1].map(s => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([p, q]) => { const at = [0, 0, 0]; at[thin] = s * half[thin]; at[u] = p * half[u]; at[v] = q * half[v]; return at; })), { crease: .3 });
  }
  if (b < .004) return loft([ring(x, z, -y), ring(x, z, y)], { crease: .3 });
  return loft([ring(x - b, z - b, -y), ring(x, z, -y + b), ring(x, z, y - b), ring(x - b, z - b, y)], { crease: .3 });
}
/** 옆모습 [z, y] 를 너비만큼 민 덩어리. `top` 은 위쪽 꼭짓점이 안으로 들어간 만큼(비탈진 옆면). */
export function side(profile, width, { bevel = .025, lean = () => 0 } = {}) {
  const area = profile.reduce((s, [z, y], i) => { const [q, r] = profile[(i + 1) % profile.length]; return s + z * r - q * y; }, 0);
  const line = area > 0 ? [...profile].reverse() : profile, b = trim(min(bevel, width * .2)), c = centre(line);
  const ring = (x, inset) => line.map(([z, y]) => { const k = 1 - inset / max(.05, hypot(z - c[0], y - c[1])); return [x - sign(x) * lean(y, z), c[1] + (y - c[1]) * k, c[0] + (z - c[0]) * k]; });
  const h = width / 2;
  return loft(b || grain === Infinity ? [ring(-h, b), ring(-h + b, 0), ring(h - b, 0), ring(h, b)] : [ring(-h, 0), ring(h, 0)], { crease: .3 });
}
const centre = points => { let a = 0, x = 0, y = 0; points.forEach(([p, q], i) => { const [r, s] = points[(i + 1) % points.length], k = p * s - r * q; a += k; x += (p + r) * k; y += (q + s) * k; }); return [x / (3 * a), y / (3 * a)]; };
/** 위에서 본 모양 [x, z] 의 고리. 오른쪽 절반을 앞에서 뒤로 주면 왼쪽을 마주 만든다. */
export const mirrorRing = half => [...half, ...[...half].reverse().map(([x, y, z]) => [-x, y, z])];

const turnTo = { x: [0, 0, -PI / 2], y: [0, 0, 0], z: [PI / 2, 0, 0] };
/** 한 화소보다 얇은 원판은 옆면을 두지 않는다. */
const disc = (geo, long) => { if (long * grain < 1 && geo.groups.length === 3) geo.setIndex(Array.from(geo.index.array.subarray(geo.groups[1].start))); return geo; };
/** 원통. axis z 는 r0 이 뒤, r1 이 앞이다. */
export function tube(r0, r1, length, seg = 12, axis = 'z', { open = false, crease = .7 } = {}) {
  const r = max(r0, r1), geo = disc(new T.CylinderGeometry(r1, r0, length, around(seg, r), 1, open || r * grain < 1), length);
  geo.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...turnTo[axis])));
  return finish(geo, crease);
}
/** 돌려 깎은 것: [[축 위치, 반지름], …]. */
export function lathe(line, seg = 14, axis = 'z', crease = .5) {
  const geo = new T.LatheGeometry(plainer(line).map(([a, r]) => new T.Vector2(max(r, grain < Infinity ? 0 : 1e-4), a)), around(seg, max(...line.map(([, r]) => r))));
  geo.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...turnTo[axis])));
  return finish(grain < Infinity ? full(geo) : geo, crease);
}
export function ball(r, seg = 10, squash = [1, 1, 1]) { const n = around(seg, r * max(...squash) / 2), geo = new T.SphereGeometry(r, n, max(n < seg ? 3 : 4, n * (n < seg ? .5 : .7) | 0)); geo.scale(...squash); return finish(geo, 1); }
/** 두 점을 잇는 봉. */
export function rod(a, b, r, seg = 6) {
  const p = new T.Vector3(...a), q = new T.Vector3(...b), way = q.clone().sub(p), geo = new T.CylinderGeometry(r, r, way.length(), around(seg, r), 1, r * grain < 1);
  geo.applyMatrix4(new T.Matrix4().compose(p.addScaledVector(way, .5), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), way.normalize()), new T.Vector3(1, 1, 1)));
  return finish(geo, 1);
}
/** 꺾은선을 따라가는 관. 굽은 줄에서 `slack` 화소 안에 있는 점은 뺀다. */
function pipe(points, r, n) {
  const at = keep(points.length - 1, (k, a, b) => near(points[k], points[a], points[b])).map(i => new T.Vector3(...points[i])), out = [];
  const ways = at.slice(1).map((p, i) => p.clone().sub(at[i]).normalize()), up = new T.Vector3(), over = new T.Vector3();
  up.set(...[abs(ways[0].x), abs(ways[0].y), abs(ways[0].z)].map((v, i, all) => i === all.indexOf(min(...all)) ? 1 : 0));
  const rings = at.map((p, i) => {
    const way = (ways[i - 1] ?? ways[i]).clone().add(ways[i] ?? ways[i - 1]).normalize();
    up.addScaledVector(way, -up.dot(way)).normalize(); over.crossVectors(way, up);
    return Array.from({ length: n }, (_, k) => { const a = k / n * PI * 2; return p.clone().addScaledVector(up, cos(a) * r).addScaledVector(over, sin(a) * r); });
  });
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n; k++) { const [a, b] = [rings[i], rings[i + 1]], j = (k + 1) % n; for (const p of [a[k], a[j], b[j], a[k], b[j], b[k]]) out.push(p.x, p.y, p.z); }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(out, 3)); return geo;
}
/** 점들을 지나는 굽은 줄(견인 밧줄, 손잡이). */
export function cable(points, r, seg = 5, turns = 4) {
  const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
  const parts = points.length * turns;
  return finish(grain < Infinity ? pipe(curve.getPoints(parts).map(p => p.toArray()), r, around(seg, r)) : new T.TubeGeometry(curve, parts, r, seg), 1);
}
/** 위나 아래를 보는 면에 붙은 가는 줄. `side` 가 1이면 위를 본다. */
export function stripe(points, r, side) {
  const at = keep(points.length - 1, (k, a, b) => near(points[k], points[a], points[b])).map(i => points[i]), out = [];
  for (let i = 0; i + 1 < at.length; i++) {
    const [p, q] = [at[i], at[i + 1]], l = hypot(q[0] - p[0], q[2] - p[2]) || 1, x = -(q[2] - p[2]) / l * r * side, z = (q[0] - p[0]) / l * r * side;
    const corners = [p, q, q, p].map(([a, b, c], k) => k < 2 ? [a - x, b, c - z] : [a + x, b, c + z]);
    for (const k of [0, 2, 1, 0, 3, 2]) out.push(...corners[k]);
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(out, 3)); return finish(geo, .3);
}
export const weld = geo => mergeVertices(geo, 1e-4);

// ── 공통 부품 창고 ─────────────────────────────────────────────

/** 전차 바퀴 한 쌍(두 겹)과 고무 테, 바퀴 볼트. */
export function roadWheel(yard, { x, y, z, r, width, side: s, k = 1, steel = 'paint', hole = 0 }) {
  const wheel = { y, z, k: 1 / r * k, r }, scale = s < 0 ? [-1, 1, 1] : undefined, put = (geo, mat, dx, to) => yard.add(geo, mat, { at: [x + dx * s, y, z], wheel, to, zone: 'wheel', cast: to > 1, scale }); // 왼쪽 바퀴는 뒤집어 겉이 바깥을 보게 한다
  // Yard.add에서 원형을 복제해 배치하므로 같은 부품은 이 바퀴 안에서 한 번만 만든다.
  const gap = width * .14, half = (width - gap) / 2, seg = yard.seg(22), w = yard.tier ? width : half;
  const edge = pixels(.02) < 1.5 ? [[w / 2, r]] : [[w / 2 - .02, r], [w / 2, r * .97]]; // 궤도에 가린 고무 모서리는 두 화소가 되어야 깎는다
  const rubber = lathe([[-w / 2, r * .8], ...edge.map(([a, b]) => [-a, b]).reverse(), ...edge, [w / 2, r * .8]], seg, 'x');
  for (const i of yard.tier ? [0] : [-1, 1]) {
    const dx = i * (half + gap) / 2;
    put(rubber, 'rubber', dx, 2);
    if (i >= 0) put(lathe([[-w / 2, r * .82], [w * .44, r * .82], [w * .38, r * .62], [w * .12, r * .42], [w * .18, r * .18], [w * .2, 0]], seg, 'x', .35), steel, dx, 1);
  }
  put(lathe([[-.02, r * .3], [width * .55, r * .28], [width * .6, r * .2], [width * .62, 0]], yard.seg(12), 'x'), steel, 0, 1);
  const bolt = tube(.016, .016, .03, 6, 'x');
  for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; yard.add(bolt, 'steel', { at: [x + s * width * .5, y + sin(a) * r * .36, z + cos(a) * r * .36], wheel, zone: 'wheel' }); }
  if (!hole) return;
  const bore = tube(r * .085, r * .085, .012, 8, 'x');
  for (let i = 0; i < hole; i++) { const a = (i + .5) / hole * PI * 2; yard.add(bore, 'bore', { at: [x + s * width * .475, y + sin(a) * r * .6, z + cos(a) * r * .6], wheel, zone: 'wheel' }); }
}
/** 이가 달린 구동륜. */
export function sprocket(yard, { x, y, z, r, width, side: s, teeth = 11 }) {
  const wheel = { y, z, k: 1 / r, r }, scale = s < 0 ? [-1, 1, 1] : undefined, put = (geo, mat, dx, to) => yard.add(geo, mat, { at: [x + dx * s, y, z], wheel, to, zone: 'wheel', scale });
  put(tube(r * .62, r * .62, width * .86, yard.seg(16), 'x'), 'steel', 0, 1);
  const ring = tube(r * .88, r * .88, .035, yard.seg(22), 'x');
  const tooth = teeth > 0 && box(.035, r * .2, r * .16, .004);
  for (const i of [-1, 1]) {
    put(ring, 'steel', i * width * .4, 1);
    if (tooth) for (let t = 0; t < teeth; t++) { const a = t / teeth * PI * 2; yard.add(tooth, 'steel', { at: [x + s * i * width * .4, y + cos(a) * r * .94, z + sin(a) * r * .94], rot: [a, 0, 0], wheel, zone: 'wheel' }); }
  }
  put(lathe([[0, r * .46], [width * .5, r * .42], [width * .56, r * .2], [width * .58, 0]], yard.seg(14), 'x'), 'paint', 0, 1);
}
/** 낮은 돌기의 두 비탈과 +x 쪽 끝. 바닥과 반대쪽 끝은 보이지 않아 비운다. 비탈은 `h` 만큼 아래까지 내려가 각진 타이어에서 뜨지 않는다. */
const ridge = (w, h, d) => {
  const [a, b] = [-w / 2, w / 2].map(x => [[x, -h, -d / 2], [x, h, 0], [x, -h, d / 2]]), geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute([a[0], a[1], b[1], a[0], b[1], b[0], a[1], a[2], b[2], a[1], b[2], b[1], b[0], b[1], b[2]].flat(), 3));
  return finish(geo, .1);
};
/** 특수 차륜(장갑차). */
export function tyre(yard, { x, y, z, r, width, side: s }) {
  const wheel = { y, z, k: 1 / r, r }, scale = s < 0 ? [-1, 1, 1] : undefined, put = (geo, mat, to, dx = 0) => yard.add(geo, mat, { at: [x + dx * s, y, z], wheel, to, zone: 'wheel', cast: to > 1, scale }), w = width / 2, seg = yard.seg(26);
  put(lathe([[-w * .7, r * .6], [-w, r * .72], [-w, r * .88], [-w * .82, r * .985], [-w * .4, r], [w * .4, r], [w * .82, r * .985], [w, r * .88], [w, r * .72], [w * .7, r * .6]], yard.tier < 2 ? 26 : seg, 'x', .5), 'rubber', 2);
  put(lathe([[-w * .6, r * .6], [w * .78, r * .61], [w * .8, r * .55], [w * .35, r * .5], [w * .3, r * .3], [w * .62, r * .26], [w * .66, r * .14], [w * .7, 0]], seg, 'x', .35), 'paint', 1);
  put(tube(r * .74, r * .74, width * .4, seg, 'x'), 'steel', 2, -w * .3); // 속을 막아 안쪽이 비쳐 보이지 않게 한다
  const lugs = 26, thick = r * .105; // 홈이 깊은 고무 무늬
  if (yard.tier > 1 || pixels(thick) < 3) return;
  const lug = yard.tier ? ridge(w * .95, .0175, thick) : box(w * .95, .035, thick, .004);
  for (let i = 0; i < lugs; i++) for (const e of [-1, 1]) { const a = (i + (e > 0 ? .5 : 0)) / lugs * PI * 2; yard.add(lug, 'rubber', { at: [x + e * w * .5, y + cos(a) * r * .995, z + sin(a) * r * .995], rot: [a, e * .35 + (yard.tier && e < 0 ? PI : 0), 0], wheel, zone: 'wheel' }); }
  if (yard.tier) return;
  const bolt = tube(.018, .018, .035, 6, 'x');
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; yard.add(bolt, 'steel', { at: [x + s * w * .4, y + sin(a) * r * .4, z + cos(a) * r * .4], wheel, zone: 'wheel' }); }
}

/** 바퀴들을 감싸는 궤도의 닫힌 길 [z, y]. 원들의 바깥 접선과 지지륜 위의 처짐으로 만든다. */
export function trackPath(wheels, sag = .03) {
  // 바깥 껍질: 원마다 점을 찍어 볼록 껍질을 구한다.
  const dots = []; for (const { z, y, r } of wheels) for (let i = 0; i < 28; i++) { const a = i / 28 * PI * 2; dots.push([z + cos(a) * r, y + sin(a) * r]); }
  dots.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = list => { const h = []; for (const p of list) { while (h.length > 1 && turn(h.at(-2), h.at(-1), p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  const hull = [...half(dots), ...half([...dots].reverse())], path = [];
  hull.forEach((p, i) => { const q = hull[(i + 1) % hull.length], d = hypot(q[0] - p[0], q[1] - p[1]), upper = q[0] < p[0] && d > .5; path.push(p); if (upper) for (let k = 1; k < 8; k++) { const t = k / 8; path.push([mix(p[0], q[0], t), mix(p[1], q[1], t) - sag * sin(t * PI) ]); } });
  const at = [0]; path.forEach((p, i) => { const q = path[(i + 1) % path.length]; at.push(at[i] + hypot(q[0] - p[0], q[1] - p[1])); });
  return { path, at, length: at.at(-1) };
}
/** 길의 `u`(0~1) 자리와 기울기. */
export function alongTrack({ path, at, length }, u) {
  const d = ((u % 1) + 1) % 1 * length; let lo = 0, hi = path.length; while (hi - lo > 1) { const m = lo + hi >> 1; if (at[m] <= d) lo = m; else hi = m; }
  const p = path[lo], q = path[(lo + 1) % path.length], t = (d - at[lo]) / (at[lo + 1] - at[lo] || 1);
  return { z: mix(p[0], q[0], t), y: mix(p[1], q[1], t), turn: -Math.atan2(q[1] - p[1], q[0] - p[0]) };
}
/** 궤도 띠. 그림의 세로는 궤도판 하나의 길이다. */
export function trackBand(loop, width, thick, pitch) {
  const pos = [], uv = [], normal = [], order = [], { path, at } = loop, all = path.length, flat = path.map(([z, y]) => [z, y, 0]);
  const spots = grain < Infinity ? keep(all, (k, a, b) => near(flat[k], flat[a], flat[b % all])) : Array.from({ length: all + 1 }, (_, i) => i), n = spots.length - 1;
  for (const [i, spot] of spots.entries()) {
    const p = path[spot % all], a = path[(spot - 1 + all) % all], b = path[(spot + 1) % all], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, ny = -(b[0] - a[0]) / l, nz = (b[1] - a[1]) / l;
    for (const [x, out, u] of [[-width / 2, 0, 0], [width / 2, 0, 1], [-width / 2, 1, 0], [width / 2, 1, 1]]) { pos.push(x, p[1] + ny * thick * out, p[0] + nz * thick * out); uv.push(u, at[spot] / pitch); normal.push(0, out ? ny : -ny, out ? nz : -nz); }
    if (i < n) { const k = i * 4; order.push(k, k + 4, k + 1, k + 1, k + 4, k + 5, k + 2, k + 3, k + 6, k + 3, k + 7, k + 6, k, k + 2, k + 4, k + 2, k + 6, k + 4, k + 1, k + 5, k + 3, k + 3, k + 5, k + 7); }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(normal, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(order);
  return geo;
}
/** 궤도판 하나: 고무 패드 둘, 연결쇠 둘, 가운데 안내 이빨. 앞뒤(z)가 길, 위(y)가 바깥. */
export function trackShoe(width, pitch, thick) {
  // 한 대에 백몇십 장이 놓인다. 모서리를 깎아도 9m 앞에서 한 화소라 깎지 않는다.
  const parts = [];
  for (const s of [-1, 1]) {
    parts.push([box(width * .4, thick * .7, pitch * .8, 0), [s * width * .25, thick * .75, 0]]);
    parts.push([box(width * .07, thick * 1.1, pitch * .62, 0), [s * width * .485, thick * .5, pitch * .42]]);
  }
  parts.push([box(width * .05, thick * 1.5, pitch * .5, 0), [0, -thick * .7, 0]]);
  parts.push([tube(thick * .26, thick * .26, width * .98, 6, 'x', { open: true }), [0, thick * .45, pitch * .46]]);
  const whole = join(parts.map(([g, at]) => g.translate(...at))), { position, normal } = whole.attributes, seen = [];
  // 궤도 띠(두께의 6할, 너비의 96%)에 통째로 묻힌 면은 어느 방향에서도 보이지 않는다.
  const sunk = v => position.getY(v) > -1e-6 && position.getY(v) < thick * .6 + 1e-6 && Math.abs(position.getX(v)) <= width * .4801;
  for (let v = 0; v < position.count; v += 3) if (!(sunk(v) && sunk(v + 1) && sunk(v + 2))) seen.push(v, v + 1, v + 2);
  const cut = ({ array }) => new T.BufferAttribute(Float32Array.from({ length: seen.length * 3 }, (_, i) => array[seen[i / 3 | 0] * 3 + i % 3]), 3), geo = new T.BufferGeometry();
  geo.setAttribute('position', cut(position)); geo.setAttribute('normal', cut(normal));
  return geo;
}
export function join(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let at = 0;
  for (const g of list) { pos.set(g.attributes.position.array, at * 3); nor.set(g.attributes.normal.array, at * 3); at += g.attributes.position.count; }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3)); return geo;
}

/** 지붕 위 해치와 잠망경. */
export function hatch(yard, { frame, x, y, z, r = .36, periscopes = 6, h = .1 }) {
  yard.add(lathe([[0, r * 1.14], [h * .6, r * 1.1], [h * .7, r], [h, r * .96], [h * 1.25, r * .5], [h * 1.3, 0]], yard.seg(20), 'y', .3), 'paint', { frame, at: [x, y, z], to: 1, plate: true });
  yard.add(box(r * .5, .04, .05, .008), 'steel', { frame, at: [x, y + h, z - r * 1.02] });
  for (let i = 0; i < periscopes; i++) { const a = i / periscopes * PI * 2 + .3; glassBlock(yard, { frame, at: [x + sin(a) * r * 1.2, y + h * .7, z + cos(a) * r * 1.2], yaw: a, w: .17, h: .1, d: .09 }); }
}
/** 유리창이 달린 잠망경·조준경 상자. */
export function glassBlock(yard, { frame, at, yaw = 0, w = .2, h = .12, d = .14, lens = 'glass', to = 0, body = 'paint' }) {
  yard.add(box(w, h, d, .012), body, { frame, at, rot: [0, yaw, 0], to });
  yard.add(box(w * .74, h * .56, .012, .002), lens, { frame, at: [at[0] + sin(yaw) * d * .5, at[1], at[2] + cos(yaw) * d * .5], rot: [0, yaw, 0] });
}
/** 기관총 한 정. 앞은 +z. */
export function machineGun(yard, { frame, at, length = 1.1, r = .022, box: body = [.12, .15, .5], ammo = true }) {
  const [x, y, z] = at;
  yard.add(box(...body, .015), 'gun', { frame, at, to: 1 });
  yard.add(tube(r * 1.9, r * 1.8, length * .34, yard.seg(8)), 'gun', { frame, at: [x, y + .02, z + body[2] / 2 + length * .17] });
  yard.add(tube(r * 1.1, r, length, yard.seg(8)), 'gun', { frame, at: [x, y + .02, z + body[2] / 2 + length / 2], to: 1, thin: true });
  yard.add(tube(r * 1.5, r * 1.5, .07, yard.seg(8)), 'steel', { frame, at: [x, y + .02, z + body[2] / 2 + length * .98] });
  if (ammo) { yard.add(box(.16, .2, .28, .015), 'paint', { frame, at: [x - .19, y - .03, z + .05] }); yard.add(box(.08, .04, .09, .006), 'brass', { frame, at: [x - .09, y + .05, z + .05] }); }
}
/** 원격 조종 무장대. */
export function weaponStation(yard, { frame, x, y, z, size = 1 }) {
  yard.add(lathe([[0, .3 * size], [.1 * size, .28 * size], [.12 * size, .2 * size], [.22 * size, .18 * size]], yard.seg(16), 'y', .4), 'steel', { frame, at: [x, y, z], to: 1 });
  for (const s of [-1, 1]) yard.add(box(.05, .34 * size, .3 * size, .015), 'paint', { frame, at: [x + s * .17 * size, y + .34 * size, z], to: 1 });
  machineGun(yard, { frame, at: [x, y + .42 * size, z + .05], length: 1.15 * size, body: [.12, .15, .55] });
  yard.add(box(.3 * size, .26 * size, .34 * size, .02), 'paint', { frame, at: [x + .34 * size, y + .4 * size, z + .02], to: 1 });
  for (const dy of [-.05, .06]) yard.add(tube(.05 * size, .05 * size, .02, 10), 'lens', { frame, at: [x + .34 * size, y + (.4 + dy) * size, z + .2 * size] });
}
/** 연막탄 발사기 한 벌. `yaw` 는 바깥으로 벌린 각. */
export function smoke(yard, { frame, at, count = 6, rows = 2, yaw = .7, s = 1 }) {
  yard.add(box(.12, .1 * rows + .06, .13 * count / rows + .05, .012), 'steel', { frame, at: [at[0], at[1], at[2]], rot: [0, 0, 0], to: 1 });
  for (let i = 0; i < count; i++) {
    const col = i % (count / rows), row = i / (count / rows) | 0, a = yaw + (col - count / rows / 2) * .12;
    const dir = new T.Euler(-.5, s * a, 0), p = [at[0] + s * .1, at[1] + row * .11 - .03, at[2] + (col - (count / rows - 1) / 2) * .125];
    yard.add(tube(.04, .044, .24, 8, 'z', { crease: .9 }), 'steel', { frame, at: p, rot: [dir.x, dir.y, 0] });
    yard.add(tube(.033, .033, .012, 8), 'bore', { frame, at: [p[0] + s * sin(a) * .1, p[1] + .055, p[2] + cos(a) * .1], rot: [dir.x, dir.y, 0] });
  }
}
export function antenna(yard, { frame, at, h = 2.2, r = .011, base = .05 }) {
  yard.add(lathe([[0, base], [.08, base], [.1, base * .6], [.26, base * .5], [.28, r * 1.6]], yard.seg(8), 'y'), 'steel', { frame, at, thin: true });
  yard.add(tube(r * 1.4, r * .5, h, 5, 'y'), 'steel', { frame, at: [at[0], at[1] + h / 2 + .25, at[2]], to: 1, thin: true, cast: false });
}
/** 등(전조등·미등)과 보호대. */
export function lamp(yard, { frame, at, lens = 'light', w = .2, h = .13, back = false }) {
  const f = back ? -1 : 1;
  yard.add(box(w, h, .12, .015), 'steel', { frame, at, to: 1 });
  yard.add(box(w * .76, h * .6, .012, .003), lens, { frame, at: [at[0], at[1], at[2] + f * .062] });
  if (!back) for (const s of [-1, 1]) yard.add(cable([[at[0] + s * w * .6, at[1] - h * .6, at[2]], [at[0] + s * w * .6, at[1] + .02, at[2] + .16], [at[0] + s * w * .6, at[1] + h * .75, at[2] - .02]], .009), 'steel', { frame });
}
export function shackle(yard, { frame, at, r = .075 }) {
  yard.add(box(.05, .13, .12, .01), 'paint', { frame, at: [at[0] - .05, at[1], at[2]], to: 0 }); yard.add(box(.05, .13, .12, .01), 'paint', { frame, at: [at[0] + .05, at[1], at[2]] });
  yard.add(cable([[at[0] - .055, at[1], at[2] + .03], [at[0] - .06, at[1] - .04, at[2] + .11], [at[0], at[1] - .07, at[2] + .16], [at[0] + .06, at[1] - .04, at[2] + .11], [at[0] + .055, at[1], at[2] + .03]], .017, 6), 'steel', { frame });
}
/** 격자 흡배기구. 가까운 모형은 검은 바닥 위에 살을 세우고, 살과 그 사이의 그늘을 차체의 그림에도 칠해 둔다(`ink`). 중간 모형의 살은 안 보이는 바닥과 양 끝을 뺀 세 면이고, 먼 모형은 칠한 그림을 읽는 면 하나다. */
export function grille(yard, { frame, at, w, d, n = 9, rot = [0, 0, 0] }) {
  const { tier } = yard, thick = d / n * .42, along = Array.from({ length: n }, (_, i) => (i + .5) / n * d - d / 2);
  const plane = (long, z = 0, y = 0, wide = w) => finish(new T.PlaneGeometry(wide, long).rotateX(-PI / 2).translate(0, y, z)), side = (z, way) => finish(new T.PlaneGeometry(w * .96, .0245).rotateY(way > 0 ? 0 : PI).translate(0, .02725, z + way * thick / 2));
  if (tier > 1) { yard.add(box(w + .045, .055, d), 'paint', { frame, at: [at[0], at[1] + .0125, at[2]], rot, to: 1 }); return; }
  yard.add(box(w, .03, d, tier ? 0 : .006), 'bore', { frame, at, rot, to: 1 });
  if (tier) yard.add(join(along.flatMap(z => [plane(thick, z, .0395, w * .96), side(z, 1), side(z, -1)])), 'paint', { frame, at, rot });
  else { yard.add(plane(d), 'paint', { frame, at, rot, ink: [6, 6, 7] }); yard.add(join(along.map(z => plane(thick, z, .001))), 'paint', { frame, at, rot, ink: 'skin' }); }
  const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)), put = (g, p) => { const v = new T.Vector3(...p).applyMatrix4(m); yard.add(g, 'paint', { frame, at: [at[0] + v.x, at[1] + v.y, at[2] + v.z], rot }); };
  for (let i = 0; i < n && !tier; i++) put(box(w * .96, .035, thick, .006), [0, .022, along[i]]);
  for (const s of [-1, 1]) put(box(.045, .05, d, .008), [s * w / 2, .02, 0]);
}
/** 짐칸 틀: 봉으로 짠 바구니와 안에 든 짐. 뒤는 -z. */
export function basket(yard, { frame, w, h, d, at, cargo = true }) {
  const [x, y, z] = at, X = w / 2, p = (sx, sy, sz) => [x + sx * X, y + sy * h, z - sz * d];
  const line = (a, b, r = .016) => yard.add(rod(a, b, r), 'steel', { frame, thin: false });
  yard.add(box(w, .02, d, .004), 'steel', { frame, at: [x, y, z - d / 2], to: 1 });
  for (const sy of [.34, .67, 1]) { line(p(-1, sy, 0), p(-1, sy, 1)); line(p(1, sy, 0), p(1, sy, 1)); line(p(-1, sy, 1), p(1, sy, 1)); }
  for (let i = 0; i <= 10; i++) line(p(-1 + i * .2, 0, 1), p(-1 + i * .2, 1, 1), .012);
  for (const s of [-1, 1]) for (const t of [.33, .66, 1]) line(p(s, 0, t), p(s, 1, t), .012);
  if (!cargo) return;
  const load = [[.3, .62, .78, 'cloth'], [.62, .8, .62, 'paint'], [.45, .7, .5, 'cloth'], [.5, .55, .7, 'steel']]; let at0 = -X * .94;
  load.forEach(([lw, lh, ld, mat], i) => { const bw = w * lw * .46; yard.add(mat === 'cloth' ? lathe([[-bw / 2, 0], [-bw / 2, h * lh * .42], [-bw * .3, h * lh * .5], [bw * .3, h * lh * .5], [bw / 2, h * lh * .42], [bw / 2, 0]], 10, 'x', 1) : box(bw, h * lh, d * ld, .025), mat, { frame, at: [at0 + bw / 2, y + h * lh * .5 + .02, z - d * .48], to: 1 }); at0 += bw + w * .012; });
}

// ── 항공기 ──
/** 둥근 단면을 차례로 이은 몸통. 단면 = { z, y, w, h, n(모난 정도 2~5), up(위쪽 높이 비) }. */
export function hull(sections, seg = 20, { crease = .75, caps } = {}) {
  return Object.assign(loft(sections.map(({ z, x = 0, y, w, h, n = 2.4, up = .5 }) => Array.from({ length: seg }, (_, i) => { const a = (i + .5) / seg * PI * 2, c = cos(a), s = sin(a), e = 2 / n; return [x + sign(c) * abs(c) ** e * w / 2, y + sign(s) * abs(s) ** e * h * (s > 0 ? up : 1 - up), z]; })), { crease, caps }), { userData: { smooth: true } });
}
/** 날개 한 짝: 뿌리와 끝의 [앞전 z, 뒷전 z, x, y, 두께]. 단면은 얇은 마름모를 둥글린 것이다. */
export function wing(root, tip, { mid, crease = .35 } = {}) {
  const ring = ([lead, trail, x, y, t]) => { const c = lead - trail, at = (f, s) => [x, y + t * s, lead - c * f]; return [at(0, 0), at(.06, .42), at(.35, .5), at(.75, .28), at(1, .03), at(1, -.03), at(.75, -.28), at(.35, -.5), at(.06, -.42)]; };
  return loft([root, ...mid ? [mid] : [], tip].map(ring), { crease });
}
/** 세로 날개. 같은 값을 x 대신 y 로 세운다. cant 는 바깥으로 기운 각. */
export function fin(root, tip, { x = 0, cant = 0 } = {}) {
  const ring = ([lead, trail, y, t]) => { const c = lead - trail, px = x + sin(cant) * (y - root[2]), py = root[2] + cos(cant) * (y - root[2]), at = (f, s) => [px + t * s * cos(cant), py - t * s * sin(cant), lead - c * f]; return [at(0, 0), at(.08, .4), at(.4, .5), at(.8, .25), at(1, .03), at(1, -.03), at(.8, -.25), at(.4, -.5), at(.08, -.4)]; };
  return loft([root, tip].map(ring), { crease: .35 });
}
