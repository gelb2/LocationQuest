// 모형을 사진과 같은 자리에서 본 외곽선으로 그린다. 그래픽 장치 없이 셈으로만 그려 작업 스레드에서 여럿을 함께 돌린다.
/** 모형의 삼각형을 무리별로 펼친다. 포탑과 포는 사진마다 방향이 다르므로 따로 돌린다. */
export function flatten(yard, { skip = part => part.thin } = {}) {
  const groups = {};
  for (const part of yard.parts) {
    if (skip(part)) continue;
    const geo = part.geo, p = geo.attributes.position.array, list = groups[part.frame] ??= [];
    if (geo.index) for (const i of geo.index.array) list.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); else for (const v of p) list.push(v);
  }
  for (const band of yard.bands ?? []) { const p = band.attributes.position.array; for (const i of band.index.array) (groups.root ??= []).push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); }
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
