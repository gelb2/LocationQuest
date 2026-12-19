// 평면 도형 계산: 넓이, 겹침(IoU), 점이 안에 드는지, 가운데 점. 좌표는 [동, 남] 미터.
export const area = ring => {
  let s = 0;
  for (let i = 0; i + 1 < ring.length; i++) s += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return Math.abs(s) / 2;
};
export const closed = ring => {
  const a = ring[0], b = ring.at(-1);
  return a[0] === b[0] && a[1] === b[1] ? ring : [...ring, a];
};
export const bbox = rings => {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const ring of rings) for (const [x, z] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  return [x0, z0, x1, z1];
};
/**
 * 방향이 있는 선분들이 둘러싼 안쪽의 가로 구간. 감은 수가 0이 아니면 안쪽이다.
 * 바깥 둘레는 넓이가 양수인 방향, 구멍은 반대 방향으로 놓아야 한다. 같은 방향으로 겹친 벽이나 건물 안으로 나온 군더더기가 있어도 안쪽이 바뀌지 않는다.
 */
function spans(segments, z) {
  const hits = [];
  for (const [[ax, az], [bx, bz]] of segments) {
    if ((az > z) === (bz > z)) continue;
    hits.push([ax + (z - az) * (bx - ax) / (bz - az), bz > az ? 1 : -1]);
  }
  hits.sort((p, q) => p[0] - q[0]);
  const out = [];
  let w = 0, start = 0;
  for (const [x, d] of hits) {
    const was = w; w += d;
    if (was === 0 && w !== 0) start = x;
    else if (was !== 0 && w === 0) out.push([start, x]);
  }
  return out;
}
const overlap = (a, b) => {
  let i = 0, j = 0, sum = 0;
  while (i < a.length && j < b.length) {
    const lo = Math.max(a[i][0], b[j][0]), hi = Math.min(a[i][1], b[j][1]);
    if (hi > lo) sum += hi - lo;
    if (a[i][1] < b[j][1]) i++; else j++;
  }
  return sum;
};
const total = list => list.reduce((s, [a, b]) => s + b - a, 0);
const signedArea = r => { let s = 0; for (let i = 0; i + 1 < r.length; i++) s += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return s / 2; };
/** 선분 목록. 바깥 둘레는 넓이가 양수인 방향, hole이 참인 둘레는 반대 방향으로 놓는다. */
export const ringSegments = (rings, hole = false) => rings.flatMap(ring => {
  let r = closed(ring);
  if ((signedArea(r) > 0) === hole) r = r.toReversed();
  return r.slice(1).map((p, i) => [r[i], p]);
});

/**
 * 두 도형(선분 목록)의 겹침 비율(교집합 ÷ 합집합). 가로줄로 훑어 구간을 센다.
 * 줄 위치는 건물 높이 폭의 무리수 배로 비껴 놓아 변과 겹치지 않게 한다.
 */
export function overlapRatio(segA, segB, lines = 240) {
  const all = [...segA, ...segB];
  if (!all.length) return 0;
  const [, z0, , z1] = bbox([all.flatMap(([p, q]) => [p, q])]);
  const step = (z1 - z0) / lines;
  let inter = 0, ua = 0, ub = 0;
  for (let k = 0; k < lines; k++) {
    const z = z0 + (k + 0.5 + 0.0137 * Math.sin(k * 2.399963)) * step;
    const a = spans(segA, z), b = spans(segB, z);
    inter += overlap(a, b) * step; ua += total(a) * step; ub += total(b) * step;
  }
  const union = ua + ub - inter;
  return union > 0 ? inter / union : 0;
}

/** 선분 목록 안쪽의 넓이(훑어서 잰 값)와 가운데 점. */
export function filled(segments, lines = 240) {
  if (!segments.length) return { area: 0, center: null };
  const [, z0, , z1] = bbox([segments.flatMap(([p, q]) => [p, q])]);
  const step = (z1 - z0) / lines;
  let a = 0, mx = 0, mz = 0;
  for (let k = 0; k < lines; k++) {
    const z = z0 + (k + 0.5 + 0.0137 * Math.sin(k * 2.399963)) * step;
    for (const [lo, hi] of spans(segments, z)) { const w = (hi - lo) * step; a += w; mx += w * (lo + hi) / 2; mz += w * z; }
  }
  return { area: a, center: a ? [mx / a, mz / a] : null };
}

/** 같은 방향에서 겹치는 선분을 하나로 합친다(벽이 위아래로 쪼개져 같은 선분이 여러 번 나와도 한 번만 센다). */
export function mergeSegments(segments, angleTol = 1e-3, offTol = 2e-3) {
  const groups = new Map();
  for (const [[ax, az], [bx, bz]] of segments) {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < 1e-4) continue;
    const ux = dx / len, uz = dz / len, nx = -uz, nz = ux;
    const key = `${Math.round(Math.atan2(uz, ux) / angleTol)}|${Math.round((ax * nx + az * nz) / offTol)}`;
    const t0 = ax * ux + az * uz, t1 = bx * ux + bz * uz;
    let g = groups.get(key);
    if (!g) groups.set(key, g = { ux, uz, nx, nz, off: ax * nx + az * nz, spans: [] });
    g.spans.push([Math.min(t0, t1), Math.max(t0, t1)]);
  }
  const out = [];
  for (const g of groups.values()) {
    g.spans.sort((p, q) => p[0] - q[0]);
    let [lo, hi] = g.spans[0];
    const emit = () => out.push([[lo * g.ux + g.off * g.nx, lo * g.uz + g.off * g.nz], [hi * g.ux + g.off * g.nx, hi * g.uz + g.off * g.nz]]);
    for (const [a, b] of g.spans.slice(1)) { if (a <= hi + 1e-3) hi = Math.max(hi, b); else { emit(); [lo, hi] = [a, b]; } }
    emit();
  }
  return out;
}

export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function distToSegment(p, [a, b]) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len2 = dx * dx + dz * dz;
  const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / len2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dz));
}
export const nearestEdge = (p, ring) => {
  const r = closed(ring); let best = { i: -1, d: Infinity };
  for (let i = 0; i + 1 < r.length; i++) { const d = distToSegment(p, [r[i], r[i + 1]]); if (d < best.d) best = { i, d }; }
  return best;
};
export const centroidOf = ring => {
  const r = closed(ring); let a = 0, cx = 0, cz = 0;
  for (let i = 0; i + 1 < r.length; i++) { const f = r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; a += f; cx += (r[i][0] + r[i + 1][0]) * f; cz += (r[i][1] + r[i + 1][1]) * f; }
  return a ? [cx / (3 * a), cz / (3 * a)] : r[0];
};
