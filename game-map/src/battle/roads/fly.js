// 정본: [웨이브](../../../../design/BATTLE-CANON.md#웨이브)
// 공격 헬기의 비행. 원을 돌며 우리 전차나 노리는 차를 따라가고, 지붕과 주포 사거리 사이의 높이를 지킨다.
import * as THREE from 'three';
import { foeOf } from '../../../../game-mode/src/escort/foe.js';
import { field } from '../../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { airCeiling } from './level.js';

/** 도는 원에서 앞으로 56m 안의 가장 높은 지붕. */
function roofAround(e, r) {
  const turn = 7 / r * Math.sign(e.orbitSpd || 1);
  let roof = 0;
  for (let i = 0; i <= 8; i++) for (const b of field.near(e.anchorX + Math.sin(e.orbitAng + turn * i) * r, e.anchorZ + Math.cos(e.orbitAng + turn * i) * r, 7)) if (b.state === 'intact' && !b.isDeck) roof = Math.max(roof, b.baseY + b.h + 8);
  return roof;
}
/** 원래 거리로 돌 수 없을 만큼 높은 건물이 있으면 비켜 갈 반지름. 좁힌 원도 막히면 지붕이 가장 낮은 원이다. */
function orbitWithin(e, goal) {
  let best = goal, lowest = Infinity;
  for (let part = 4; part; part--) {
    const r = goal * part / 4, roof = roofAround(e, r);
    if (roof <= airCeiling(r)) return r;
    if (roof < lowest) { lowest = roof; best = r; }
  }
  return best;
}

/** 한 걸음 날고 움직인 거리를 돌려준다. `own` 은 평소 속도, `fast` 는 쫓아오는 배율이다. */
export function fly(e, dt, ts, own, fast) {
  const p = e.root.position, tank = tankRoot.position;
  if (e.stationary) return 0;
  // 원본처럼 원을 돌되, 원을 원본 거리까지 좁히고 중심이 탱크를 따라간다. 지붕보다 8m 위를 지킨다.
  const over = foeOf(e)?.root.position ?? tank, dx = over.x - e.anchorX, dz = over.z - e.anchorZ, away = Math.hypot(dx, dz), shift = Math.min(away, own * fast * dt);
  if (away > 12) { e.anchorX += dx / away * shift; e.anchorZ += dz / away * shift; }
  if (e.orbitGoal) e.orbitDist += THREE.MathUtils.clamp((e.orbitTight ?? e.orbitGoal) - e.orbitDist, -6 * dt, 6 * dt);
  e.orbitAng += e.orbitSpd * fast * dt;
  const nx = e.anchorX + Math.sin(e.orbitAng) * e.orbitDist, nz = e.anchorZ + Math.cos(e.orbitAng) * e.orbitDist, mx = nx - p.x, mz = nz - p.z, moved = Math.hypot(mx, mz);
  if (e.roofAt === undefined || field.tick - e.roofAt >= 6) {
    e.roofAt = field.tick + e.id % 3; e.roof = 0;
    const ahead = moved > 1e-5 ? 56 / moved : 0;
    for (let t = 0; t <= 1; t += .125) for (const b of field.near(nx + mx * ahead * t, nz + mz * ahead * t, 7)) if (b.state === 'intact' && !b.isDeck) e.roof = Math.max(e.roof, b.baseY + b.h + 8);
    if (e.orbitGoal && (e.orbitTight < e.orbitGoal || e.roof > airCeiling(e.orbitGoal))) e.orbitTight = orbitWithin(e, e.orbitGoal);
  }
  const want = Math.max(field.height(nx, nz) + (e.alt ?? 17), e.roof);
  e.orbitAlt += THREE.MathUtils.clamp(want - e.orbitAlt, (e.orbitAlt > airCeiling(e.orbitGoal ?? 0) ? -14 : -5) * dt, 14 * dt);
  p.set(nx, e.orbitAlt + Math.sin(ts * .002 + e.id) * 1.4, nz);
  e.root.rotation.x = .14; e.root.rotation.z = e.orbitSpd >= 0 ? -.26 : .26;
  if (moved > 1e-4) e.root.rotation.y = Math.atan2(mx, mz);
  return moved;
}
