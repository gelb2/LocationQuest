// 모형을 사진과 같은 자리에서 본 외곽선으로 그린다. 그래픽 장치 없이 셈으로만 그려 작업 스레드에서 여럿을 함께 돌린다.
/** 모형의 삼각형을 무리별로 펼친다. 포탑과 포는 사진마다 방향이 다르므로 따로 돌린다. */
const DARK = { rubber: .28, steel: .5, pad: .6, gun: .4, bore: .08, glass: .35, lens: .2, canopy: .35, cloth: .6, nozzle: .4 };
export function flatten(yard, { skip = part => part.thin } = {}) {
  const groups = {}, tones = {};
  for (const part of yard.parts) {
    if (skip(part)) continue;
    const geo = part.geo, p = geo.attributes.position.array, list = groups[part.frame] ??= [], tone = tones[part.frame] ??= []; for (let n = (geo.index?.count ?? p.length / 3) / 3; n > 0; n--) tone.push(DARK[part.mat] ?? 1);
    if (geo.index) for (const i of geo.index.array) list.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); else for (const v of p) list.push(v);
  }
  for (const band of yard.bands ?? []) { const p = band.attributes.position.array; for (let n = band.index.count / 3; n > 0; n--) (tones.root ??= []).push(.3); for (const i of band.index.array) (groups.root ??= []).push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); }
  return { groups: Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, new Float32Array(v)])), tones: Float32Array.from(Object.keys(groups).flatMap(k => tones[k])), frames: yard.frames };
}

/** 사진마다 다른 것이 놓이는 상자들. 같은 방법으로 펼친다. */
export function boxes(yard) {
  const groups = {}; for (const { frame, lo, hi } of yard.varies) { const c = i => [i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]], list = groups[frame] ??= []; for (const [a, b, d, e] of [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]) for (const i of [a, b, d, a, d, e]) list.push(...c(i)); }
  return { groups: Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, new Float32Array(v)])), frames: yard.frames };
}

/** 무리를 제자리에 놓은 한 벌의 삼각형. turn = { turret: 좌우 각, gun: 위아래 각 }. */
export function posed({ groups, frames }, turn = {}) {
  let n = 0; for (const list of Object.values(groups)) n += list.length;
  const out = new Float32Array(n); let o = 0;
  const place = name => { const chain = []; for (let f = name; f; f = frames[f].parent) chain.push(f); return chain; };
  for (const [name, list] of Object.entries(groups)) {
    // 자기 무리에서 바깥으로 차례로 옮긴 행렬(3×4)
    let m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
    for (const f of place(name)) {
      const [x, y, z] = frames[f].at, yaw = f === 'turret' ? turn.turret ?? 0 : 0, up = f === 'gun' ? -(turn.gun ?? 0) : 0;
      const c = Math.cos(yaw), s = Math.sin(yaw), a = Math.cos(up), b = Math.sin(up);
      const r = [c, s * b, s * a, 0, a, -b, -s, c * b, c * a], k = new Array(12);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) k[i * 4 + j] = r[i * 3] * m[j] + r[i * 3 + 1] * m[4 + j] + r[i * 3 + 2] * m[8 + j] + (j === 3 ? [x, y, z][i] : 0);
      m = k;
    }
    for (let i = 0; i < list.length; i += 3) { const x = list[i], y = list[i + 1], z = list[i + 2]; out[o++] = m[0] * x + m[1] * y + m[2] * z + m[3]; out[o++] = m[4] * x + m[5] * y + m[6] * z + m[7]; out[o++] = m[8] * x + m[9] * y + m[10] * z + m[11]; }
  }
  return out;
}

/** 카메라: az 는 앞(+z)에서 오른쪽(+x)으로 도는 각, el 은 내려다보는 각, roll, far 는 물체 길이에 대한 거리. 화면 좌표를 돌려준다(아직 크기를 맞추지 않음). */
export function project(points, { az, el, roll = 0, far = 8 }, middle, span) {
  const D = far * span, ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el), cr = Math.cos(roll), sr = Math.sin(roll), n = points.length / 3, out = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = points[i * 3], y = points[i * 3 + 1] - middle[1], z = points[i * 3 + 2] - middle[2];
    const u = x * ca - z * sa, w = x * sa + z * ca, v = y * ce - w * se, d = D - (w * ce + y * se), k = D / Math.max(d, span * .05);
    const a = u * k, b = -v * k;
    out[i * 2] = a * cr - b * sr; out[i * 2 + 1] = a * sr + b * cr;
  }
  return out;
}
export function bounds(flat) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i < flat.length; i += 2) { const x = flat[i], y = flat[i + 1]; if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } return [a, b, c, d]; }

/** 화면 좌표의 삼각형을 흑백 판에 채운다. 좌표 = 값 × k + (tx, ty). */
export function fill(flat, k, tx, ty, w, h, out = new Uint8Array(w * h)) {
  for (let i = 0; i < flat.length; i += 6) {
    let ax = flat[i] * k + tx, ay = flat[i + 1] * k + ty, bx = flat[i + 2] * k + tx, by = flat[i + 3] * k + ty, cx = flat[i + 4] * k + tx, cy = flat[i + 5] * k + ty;
    if (ay > by) { [ax, ay, bx, by] = [bx, by, ax, ay]; } if (by > cy) { [bx, by, cx, cy] = [cx, cy, bx, by]; } if (ay > by) { [ax, ay, bx, by] = [bx, by, ax, ay]; }
    const y0 = Math.max(0, Math.ceil(ay - .5)), y1 = Math.min(h - 1, Math.floor(cy - .5)); if (y1 < y0) continue;
    for (let y = y0; y <= y1; y++) {
      const q = y + .5, e = ax + (cx - ax) * (cy > ay ? (q - ay) / (cy - ay) : 0), f = q < by ? ax + (bx - ax) * (by > ay ? (q - ay) / (by - ay) : 1) : bx + (cx - bx) * (cy > by ? (q - by) / (cy - by) : 1);
      const x0 = Math.max(0, Math.round(Math.min(e, f))), x1 = Math.min(w, Math.max(Math.round(Math.max(e, f)), Math.round(Math.min(e, f)) + (Math.abs(e - f) > .35 ? 1 : 0)));
      if (x1 > x0) out.fill(1, y * w + x0, y * w + x1);
    }
  }
  return out;
}
export function overlap(a, b, skip) { let and = 0, or = 0; for (let i = 0; i < a.length; i++) { if (skip && skip[i]) continue; const p = a[i], q = b[i]; and += p & q; or += p | q; } return or ? and / or : 0; }

/** 직교 투영에서 가려지지 않은 부위만 남긴다. 깊이는 카메라 쪽으로 커진다. */
export function visibleMask(mesh, part, axis, k, tx, ty, w, h) {
  const [u, su, v, sv] = axis;
  const forward = 3 - u - v;
  const depth = new Float32Array(w * h).fill(-Infinity), mask = new Uint8Array(w * h);
  for (const points of [mesh, part]) {
    for (let i = 0; i < points.length; i += 9) {
      const ax = points[i + u] * su * k + tx, ay = points[i + v] * sv * k + ty;
      const bx = points[i + 3 + u] * su * k + tx, by = points[i + 3 + v] * sv * k + ty;
      const cx = points[i + 6 + u] * su * k + tx, cy = points[i + 6 + v] * sv * k + ty;
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-6) continue;
      const left = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5));
      const right = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx) - .5));
      const top = Math.max(0, Math.ceil(Math.min(ay, by, cy) - .5));
      const bottom = Math.min(h - 1, Math.floor(Math.max(ay, by, cy) - .5));
      const az = points[i + forward], bz = points[i + 3 + forward], cz = points[i + 6 + forward];
      for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
        const p = x + .5, q = y + .5;
        const a = ((bx - p) * (cy - q) - (by - q) * (cx - p)) / area;
        const b = ((cx - p) * (ay - q) - (cy - q) * (ax - p)) / area;
        const c = 1 - a - b;
        if (a < 0 || b < 0 || c < 0) continue;
        const z = a * az + b * bz + c * cz, index = y * w + x;
        if (points === mesh) depth[index] = Math.max(depth[index], z);
        else if (z >= depth[index] - .00001) mask[index] = 1;
      }
    }
  }
  return mask;
}

/** 모형의 밝기 그림: 하늘빛을 위에서 받은 것으로 어림하고 앞에 선 면이 뒤를 가린다. 앞과 뒤처럼 외곽선이 같은 자세를 안쪽 모양으로 가릴 때 쓴다. */
export function shade(points, tones, pose, middle, span, k, tx, ty, w, h) {
  const D = pose.far * span, ca = Math.cos(pose.az), sa = Math.sin(pose.az), ce = Math.cos(pose.el), se = Math.sin(pose.el), flat = project(points, pose, middle, span), lum = new Float32Array(w * h), depth = new Float32Array(w * h).fill(-1e9);
  for (let t = 0, i = 0; i < points.length; i += 9, t++) {
    const ux = points[i + 3] - points[i], uy = points[i + 4] - points[i + 1], uz = points[i + 5] - points[i + 2], vx = points[i + 6] - points[i], vy = points[i + 7] - points[i + 1], vz = points[i + 8] - points[i + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const face = (nx * sa + nz * ca) * ce + ny * se; if (face <= 0) continue;
    const light = tones[t] * (.42 + .4 * ny + .2 * face), z = (points[i] * sa + points[i + 2] * ca) * ce + points[i + 1] * se, z1 = (points[i + 3] * sa + points[i + 5] * ca) * ce + points[i + 4] * se, z2 = (points[i + 6] * sa + points[i + 8] * ca) * ce + points[i + 7] * se, o = t * 6;
    const ax = flat[o] * k + tx, ay = flat[o + 1] * k + ty, bx = flat[o + 2] * k + tx, by = flat[o + 3] * k + ty, cx = flat[o + 4] * k + tx, cy = flat[o + 5] * k + ty, area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(area) < 1e-6) continue;
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= Math.min(h - 1, Math.max(ay, by, cy)); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= Math.min(w - 1, Math.max(ax, bx, cx)); x++) {
      const p = x + .5, q = y + .5, e1 = ((bx - p) * (cy - q) - (by - q) * (cx - p)) / area, e2 = ((cx - p) * (ay - q) - (cy - q) * (ax - p)) / area, e3 = 1 - e1 - e2; if (e1 < 0 || e2 < 0 || e3 < 0) continue;
      const d = e1 * z + e2 * z1 + e3 * z2, j = y * w + x; if (d > depth[j]) { depth[j] = d; lum[j] = light; }
    }
  }
  return lum;
}
const blur = (a, w, h, r) => { const b = new Float32Array(w * h), c = new Float32Array(w * h); for (let y = 0; y < h; y++) { let s = 0, n = 0; for (let x = -r; x < w; x++) { if (x + r < w) { s += a[y * w + x + r]; n++; } if (x - r - 1 >= 0) { s -= a[y * w + x - r - 1]; n--; } if (x >= 0) b[y * w + x] = s / n; } } for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let y = -r; y < h; y++) { if (y + r < h) { s += b[(y + r) * w + x]; n++; } if (y - r - 1 >= 0) { s -= b[(y - r - 1) * w + x]; n--; } if (y >= 0) c[y * w + x] = s / n; } } return c; };
const slopes = (a, w, h, mask) => { const g = new Float32Array(w * h); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (mask[i] & mask[i - 1] & mask[i + 1] & mask[i - w] & mask[i + w]) g[i] = Math.hypot(a[i + 1] - a[i - 1], a[i + w] - a[i - w]); } return g; };
const alike = (a, b, mask) => { let n = 0, p = 0, q = 0; for (let i = 0; i < mask.length; i++) if (mask[i]) { n++; p += a[i]; q += b[i]; } if (n < 50) return 0; p /= n; q /= n; let pq = 0, pp = 0, qq = 0; for (let i = 0; i < mask.length; i++) if (mask[i]) { const u = a[i] - p, v = b[i] - q; pq += u * v; pp += u * u; qq += v * v; } return pq / Math.sqrt(pp * qq + 1e-12); };
/** 안쪽 모양이 얼마나 닮았나(-1~1): 크게 본 밝기와 안쪽 선을 따로 견줘 평균한다. 선은 조금 어긋나도 닮은 것으로 보게 번지게 한다. */
export function inside(model, photo, mask, w, h) {
  const r = Math.max(1, Math.round(w / 60)), soft = v => { const g = blur(slopes(v, w, h, mask), w, h, r); for (let i = 0; i < g.length; i++) g[i] = Math.sqrt(g[i]); return g; };
  return [alike(blur(model, w, h, r), blur(photo, w, h, r), mask), alike(soft(model), soft(photo), mask)];
}
