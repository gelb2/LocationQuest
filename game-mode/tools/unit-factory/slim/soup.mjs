// 정본: [적 기종과 3면도](../../../../design/BATTLE-CANON.md#적-기종과-3면도) · 안내: [줄인 모형](../../../README.md#줄인-모형)
// 모형을 삼각형의 목록으로 펴고, 무리의 자세와 보는 방향을 만든다. 앞면만 그린다.
import { piecesOf } from '../../../src/enemies/factory/slim.js';

const glass = new Set(['canopy', 'goldGlass', 'airGlass', 'tintedAirGlass', 'hudGlass']);
/** 앞뒤로 그리는 재질. */
export const twoSided = bin => bin.mat === 'ductWall';
/** 세모의 목록: 무리의 좌표에 있는 정점, 법선, 묶음(무리·재질·바퀴), 부품. */
export function soupOf(yard) {
  const all = piecesOf(yard).map(({ part, geo }) => part ?? { geo, mat: 'band', frame: 'root' }), n = all.reduce((s, p) => s + p.geo.attributes.position.count / 3, 0);
  const pos = new Float64Array(n * 9), nor = new Float64Array(n * 9), bin = new Int32Array(n), of = new Int32Array(n), bins = [], keys = new Map();
  let at = 0;
  for (const [i, part] of all.entries()) {
    const { position, normal } = part.geo.attributes, w = part.wheel, tag = w ? [w.y.toFixed(3), w.z.toFixed(3), Math.sign(position.getX(0))].join() : '', key = [part.frame, part.mat, tag].join('|');
    if (!keys.has(key)) { keys.set(key, bins.length); bins.push({ key, frame: part.frame, mat: part.mat, wheel: w }); }
    pos.set(position.array, at * 9); nor.set(normal.array, at * 9);
    for (let t = 0; t < position.count / 3; t++) { bin[at + t] = keys.get(key); of[at + t] = i; }
    at += position.count / 3;
  }
  return { n, pos, nor, bin, of, bins };
}
/** 무리마다 세계 행렬(3×4). `turn` 은 { 무리: [축, 각] }, `off` 는 보이지 않는 무리. */
export function framesOf(yard, turn = {}) {
  const out = {};
  const of = name => {
    if (out[name]) return out[name];
    const { parent, at } = yard.frames[name], up = parent ? of(parent) : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], [axis, a] = turn[name] ?? ['x', 0], c = Math.cos(a), s = Math.sin(a);
    const r = axis === 'x' ? [1, 0, 0, 0, c, -s, 0, s, c] : axis === 'y' ? [c, 0, s, 0, 1, 0, -s, 0, c] : [c, -s, 0, s, c, 0, 0, 0, 1], m = [];
    for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) m.push(up[i * 4] * r[j] + up[i * 4 + 1] * r[3 + j] + up[i * 4 + 2] * r[6 + j]); m.push(up[i * 4] * at[0] + up[i * 4 + 1] * at[1] + up[i * 4 + 2] * at[2] + up[i * 4 + 3]); }
    return out[name] = m;
  };
  for (const name of Object.keys(yard.frames)) of(name);
  return out;
}
const dice = seed => { let at = seed * 7919 + 1; return () => (at = Math.imul(at, 1664525) + 1013904223 >>> 0) / 2 ** 32; };
export const wayOf = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
/** 보는 쪽 `eye`(물체에서 눈으로)의 화면 축 [오른쪽, 위, 눈]. */
export function axesOf(eye) {
  const a = Math.abs(eye[1]) < .99 ? [0, 1, 0] : [0, 0, 1], u = cross(a, eye), l = Math.hypot(...u), r = u.map(v => v / l);
  return [r, cross(eye, r), eye];
}
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** 무리의 행렬과 축을 곱한 3×4. 바퀴는 제 축으로 굴린다. */
export function mapsOf(bins, frames, axes, scale, roll = 0, hidden = () => false) {
  return bins.map(({ frame, wheel }) => {
    if (hidden(frame)) return null;
    let e = frames[frame];
    if (wheel && roll) {
      const a = roll / wheel.r, c = Math.cos(a), s = Math.sin(a), { y, z } = wheel;
      // T(y,z) · Rx(a) · T(-y,-z)
      const w = [1, 0, 0, 0, 0, c, -s, y - c * y + s * z, 0, s, c, z - s * y - c * z], m = [];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) m.push(e[i * 4] * w[j] + e[i * 4 + 1] * w[4 + j] + e[i * 4 + 2] * w[8 + j] + (j === 3 ? e[i * 4 + 3] : 0));
      e = m;
    }
    const out = new Float64Array(12);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) out[i * 4 + j] = (axes[i][0] * e[j] + axes[i][1] * e[4 + j] + axes[i][2] * e[8 + j]) * scale;
    return out;
  });
}
export const under = (yard, name, top) => { for (let at = name; at; at = yard.frames[at].parent) if (at === top) return true; return false; };
/** 자세를 뽑는다. */
export function posesOf(yard, spec) {
  const air = spec.kind === 'heli' || spec.kind === 'jet', has = name => yard.frames[name];
  return random => {
    const turn = {}, a = () => random() * Math.PI * 2;
    if (has('turret')) turn.turret = ['y', random() < .35 ? 0 : a()];
    if (has('gun')) turn.gun = ['x', .1 - random() * .4];
    if (has('chin')) turn.chin = ['y', (random() - .5) * 2];
    if (has('rotor')) turn.rotor = ['y', a()];
    if (has('rotorUpper')) turn.rotorUpper = ['y', a()];
    if (has('tail')) turn.tail = ['x', a()];
    const pick = random(), part = !air && has('turret') ? pick < .6 ? 'whole' : pick < .8 ? 'hull' : 'turret' : 'whole', shot = random() < .5;
    const hidden = name => part === 'hull' && under(yard, name, 'turret') || part === 'turret' && !under(yard, name, 'turret') || shot && name.startsWith('bomb');
    const pitch = air || part === 'turret' ? Math.asin(random() * 2 - 1) : Math.asin(Math.min(1, random() * 1.06 - .06));
    return { frames: framesOf(yard, turn), roll: random() * 3, hidden, eye: wayOf(a(), pitch) };
  };
}
/** `views` 번 여러 자세와 방향에서 보고, 세모마다 보인 화소의 합 `seen` 과 한 번에 가장 많이 보인 화소 `best` 를 준다. */
export function watch(soup, yard, spec, { views, scale, seed = 1 }) {
  const { n, pos, bin, bins } = soup, seen = new Float64Array(n), best = new Float64Array(n), random = dice(seed), pose = posesOf(yard, spec), both = bins.map(twoSided), clear = bins.map(b => glass.has(b.mat));
  let depth = new Float32Array(1), ids = new Int32Array(1);
  const at = new Float64Array(n * 9), own = new Float64Array(n);
  for (let v = 0; v < views; v++) {
    const p = pose(random), maps = mapsOf(bins, p.frames, axesOf(p.eye), scale, p.roll, p.hidden);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let t = 0; t < n; t++) { const m = maps[bin[t]]; if (!m) { at[t * 9] = NaN; continue; } for (let k = t * 9; k < t * 9 + 9; k += 3) { const x = pos[k], y = pos[k + 1], z = pos[k + 2], X = m[0] * x + m[1] * y + m[2] * z + m[3], Y = m[4] * x + m[5] * y + m[6] * z + m[7]; at[k] = X; at[k + 1] = Y; at[k + 2] = m[8] * x + m[9] * y + m[10] * z + m[11]; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; } }
    x0 = Math.floor(x0) - 1; y0 = Math.floor(y0) - 1; const W = Math.ceil(x1) + 2 - x0, H = Math.ceil(y1) + 2 - y0;
    if (depth.length < W * H) { depth = new Float32Array(W * H); ids = new Int32Array(W * H); }
    depth.fill(-Infinity, 0, W * H); ids.fill(-1, 0, W * H);
    own.fill(0);
    // 유리는 뒤에 그리되 가리지 않는다. 유리 너머로 보이는 면도 보인 면이다.
    for (const through of [false, true]) for (let t = 0; t < n; t++) {
      const k = t * 9; if (clear[bin[t]] !== through || Number.isNaN(at[k])) continue;
      let ax = at[k] - x0, ay = at[k + 1] - y0, az = at[k + 2], bx = at[k + 3] - x0, by = at[k + 4] - y0, bz = at[k + 5], cx = at[k + 6] - x0, cy = at[k + 7] - y0, cz = at[k + 8];
      let area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (area <= 1e-9) { if (!both[bin[t]] || area > -1e-9) continue; let s = bx; bx = cx; cx = s; s = by; by = cy; cy = s; s = bz; bz = cz; cz = s; area = -area; }
      const lo = Math.max(0, Math.ceil(Math.min(ay, by, cy) - .5)), hi = Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - .5));
      const zx = ((by - cy) * az + (cy - ay) * bz + (ay - by) * cz) / area, zy = ((cx - bx) * az + (ax - cx) * bz + (bx - ax) * cz) / area, z0 = az - zx * ax - zy * ay;
      for (let y = lo; y <= hi; y++) {
        const Y = y + .5; let l = -Infinity, r = Infinity;
        for (let e = 0; e < 3; e++) { const px = e ? e > 1 ? cx : bx : ax, py = e ? e > 1 ? cy : by : ay, qx = e ? e > 1 ? ax : cx : bx, qy = e ? e > 1 ? ay : cy : by, dy = qy - py; if (dy > 0) { const s = px + (Y - py) / dy * (qx - px); if (s < r) r = s; } else if (dy < 0) { const s = px + (Y - py) / dy * (qx - px); if (s > l) l = s; } }
        // y 가 위인 좌표에서 반시계 방향이면 올라가는 모서리가 오른쪽이다
        const a = Math.max(0, Math.ceil(l - .5)), b = Math.min(W - 1, Math.ceil(r - .5) - 1);
        for (let x = a, i = y * W + a, z = z0 + zx * (a + .5) + zy * Y; x <= b; x++, i++, z += zx) if (z > depth[i]) { if (through) own[t]++; else { depth[i] = z; ids[i] = t; } }
      }
    }
    for (let i = 0, e = W * H; i < e; i++) if (ids[i] >= 0) own[ids[i]]++;
    for (let t = 0; t < n; t++) { seen[t] += own[t]; if (own[t] > best[t]) best[t] = own[t]; }
  }
  return { seen, best };
}
/** 견주는 자세와 방향. `shift` 로 검산용의 다른 방향을 만든다. */
export function standsOf(yard, spec, shift = 0) {
  const air = spec.kind === 'heli' || spec.kind === 'jet', out = [], d = Math.PI / 180, add = (yaws, pitches, more = {}) => { for (const p of pitches) for (let i = 0; i < yaws; i++) out.push({ eye: wayOf(((i + shift) / yaws * 360 + p * 1.7) * d, (p + shift * 9) * d), ...more }); };
  if (air) {
    add(12, [2, -28, 28, -58, 58], {}); out.push({ eye: wayOf(.3, 88 * d) }, { eye: wayOf(.3, -88 * d) });
    add(6, [0, 40], { turn: { rotor: ['y', .5], rotorUpper: ['y', .5], tail: ['x', .5] }, bare: true });
  } else {
    add(16, [1, 22], {}); add(12, [45, 68], {}); out.push({ eye: wayOf(.3, 88 * d) });
    if (yard.frames.turret) { add(8, [4, 40], { turn: { turret: ['y', 1.1] }, roll: .11 }); add(8, [4, 35, 70], { part: 'hull' }); add(8, [0, 40, -40, 75, -75], { part: 'turret' }); }
  }
  return out.map(({ eye, turn, roll = 0, part, bare }) => ({ axes: axesOf(eye), frames: framesOf(yard, turn), roll, hidden: name => part === 'hull' && under(yard, name, 'turret') || part === 'turret' && !under(yard, name, 'turret') || bare && name.startsWith('bomb') }));
}
