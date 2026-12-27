// 정본: [민간 차량](../../../design/BATTLE-CANON.md#민간-차량)
// 민간 차량의 운전에 쓰는 값과 셈: 앞차와의 간격(IDM), 길 찾기(A*), 차마다 따로 뽑는 난수. 화면과 무관해 시험에서 그대로 부른다.
export const rules = {
  step: 1 / 30,
  // IDM: 멈춘 간격(m), 시간 간격(초), 가속, 편한 감속(m/s²). 속도 지수는 4다.
  gap: 2.5, headway: 1.2, accel: 2.4, brake: 3.5,
  sight: 45,          // 길 앞을 이만큼 본다
  tankStand: 30, enemyStand: 14, // 탱크와 적 앞에서 이만큼 떨어져 선다
  wait: [1.5, 4],     // 멈춘 뒤 우회하기까지(초)
  scared: 28, shock: 60, // 탱크가 이 안에 들거나, 폭발·붕괴가 이 안에서 나면 우왕좌왕한다
  whim: [.8, 2.5], calm: [5, 9],
  charge: .04, chargers: 2, chargeSpeed: 14, chargeFor: 12,
  turn: .6, axle: 2.8, // 앞바퀴가 꺾이는 각(라디안)과 축 사이 거리
  near: 80, far: 250,
};
const { PI, hypot, max, min, sqrt } = Math;
export const wrap = a => { while (a > PI) a -= PI * 2; while (a < -PI) a += PI * 2; return a; };

/** 앞차까지의 간격 `gap`, 앞차보다 빠른 만큼 `closing` 에서 낼 가속도. */
export function idm(v, want, gap, closing) {
  const { accel, brake } = rules, hold = rules.gap + max(0, v * rules.headway + v * closing / (2 * sqrt(accel * brake)));
  return max(-9, accel * (1 - (v / want) ** 4 - (hold / max(.1, gap)) ** 2));
}
export function randomOf(text, seed) {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
/** 길 그래프에서 막힌 원 `bans` 를 지나지 않는 가장 짧은 길(A*). */
export function findPath({ at, first, next: beside, metres, point, entry }, from, to, bans, most = 2500) {
  const a = entry(...from), b = entry(...to);
  if (!a || !b || a.gap > 30 || b.gap > 30) return undefined;
  const X = n => at[n * 3], Z = n => at[n * 3 + 1];
  const shut = (ax, az, bx, bz) => bans.some(([x, z, r]) => { const dx = bx - ax, dz = bz - az, t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return hypot(x - ax - dx * t, z - az - dz * t) < r; });
  const cost = new Map(), back = new Map(), done = new Set(), heap = [], ahead = n => hypot(X(n) - b.on[0], Z(n) - b.on[1]);
  const push = (value, n) => { let i = heap.push([value, n]) - 1; while (i) { const up = i - 1 >> 1; if (heap[up][0] <= heap[i][0]) break; [heap[up], heap[i]] = [heap[i], heap[up]]; i = up; } };
  const pop = () => { const top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; for (let i = 0; ;) { let low = i; for (const k of [i * 2 + 1, i * 2 + 2]) if (k < heap.length && heap[k][0] < heap[low][0]) low = k; if (low === i) break; [heap[low], heap[i]] = [heap[i], heap[low]]; i = low; } } return top; };
  for (const n of [a.a, a.b]) if (!shut(...a.on, X(n), Z(n))) { const d = hypot(X(n) - a.on[0], Z(n) - a.on[1]); if (d < (cost.get(n) ?? Infinity)) { cost.set(n, d); push(d + ahead(n), n); } }
  while (heap.length && done.size < most) {
    const [, n] = pop();
    if (done.has(n)) continue;
    done.add(n);
    if ((n === b.a || n === b.b) && !shut(X(n), Z(n), ...b.on)) { const points = [b.on]; for (let node = n; node !== undefined; node = back.get(node)) points.unshift(point(node)); return [a.on, ...points]; }
    for (let i = first[n]; i < first[n + 1]; i++) {
      const next = beside[i], all = cost.get(n) + metres[i];
      if (done.has(next) || all >= (cost.get(next) ?? Infinity) || shut(X(n), Z(n), X(next), Z(next))) continue;
      cost.set(next, all); back.set(next, n); push(all + ahead(next), next);
    }
  }
  return undefined;
}
/** 길을 오른쪽 차로로 1.8m 옮기고 4m 간격으로 나눈다. */
export function rightSide(points) {
  const out = [];
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], dx = points[i][0] - ax, dz = points[i][1] - az, length = hypot(dx, dz);
    if (length < .3) continue;
    for (let k = 0, n = max(1, Math.round(length / 4)); k < n; k++) out.push([ax + dx * (k + .5) / n - dz / length * 1.8, az + dz * (k + .5) / n + dx / length * 1.8]);
  }
  return out;
}
