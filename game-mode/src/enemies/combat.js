// 정본: [표적과 건카메라](../../../design/BATTLE-CANON.md#표적과-건카메라)
import { clearOrdnance, spawnFighterJetSortie } from './jets.js';
import { rulePorts } from './rule-ports.js';

export function spawnEnemyWave() {
  const { state } = rulePorts, { enemies } = state;
  if (state.ready()) { state.spawnWave(); return; }
  for (let i = enemies.length - 1; i >= 0; i--) {
    if (!enemies[i].alive) {
      state.setVisible(enemies[i], false);
      enemies.splice(i, 1);
    }
  }
  const center = state.playerPosition();
  const specs = [
    { kind: 'heavy', ang: -0.55, dist: 76, spd: 1.6, dir:  1 },
    { kind: 'heavy', ang:  0.82, dist: 88, spd: 1.3, dir: -1 },
    { kind: 'heavy', ang:  2.45, dist: 82, spd: 1.5, dir:  1 },
    { kind: 'light', ang:  0.18, dist: 44, spd: 5.2, dir:  1 },
    { kind: 'light', ang: -1.65, dist: 48, spd: 5.6, dir: -1 },
    { kind: 'light', ang:  1.78, dist: 52, spd: 4.9, dir:  1 },
    { kind: 'air',   ang: -0.95, dist: 54, alt: 17, spd: 9.5, dir:  1 },
    { kind: 'air',   ang:  1.25, dist: 62, alt: 22, spd: 10.5, dir: -1 }
  ];
  specs.forEach(s => {
    const y = s.kind === 'air' ? s.alt : 0;
    state.spawn({
      kind: s.kind,
      x: center.x + Math.sin(s.ang) * s.dist,
      y,
      z: center.z + Math.cos(s.ang) * s.dist,
      orbitAng: s.ang, orbitDist: s.dist,
      orbitSpd: (s.spd / s.dist) * s.dir,
      anchorX: center.x, anchorZ: center.z
    });
  });
  // Place 2 immediate front targets so the user can test crushing right away with W
  const sinY = Math.sin(state.playerYaw()), cosY = Math.cos(state.playerYaw());
  state.spawn({ kind: 'light', x: center.x + sinY * 18.5 - cosY * 2.2, y: 0, z: center.z + cosY * 18.5 + sinY * 2.2, rotY: state.playerYaw() + Math.PI * 0.85, stationary: true });
  state.spawn({ kind: 'heavy', x: center.x + sinY * 31.0 + cosY * 2.4, y: 0, z: center.z + cosY * 31.0 - sinY * 2.4, rotY: state.playerYaw() + Math.PI * 1.1, stationary: true });
  // Add 1 high-altitude dive-bombing fighter jet sortie to the wave (enters 2.4s after wave start)
  spawnFighterJetSortie(2.4);
}

export function sampleSurfaceHeight(x, z, y) {
  const { state, terrain } = rulePorts, { enemies, wrecks } = state;
  let h = terrain.heightAt(x, z, y);
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.alive || e.crushLevel >= state.crusherLevel) continue;
    const dx = x - state.position(e).x;
    const dz = z - state.position(e).z;
    const rMax = e.radius * 1.25;
    const d2 = dx * dx + dz * dz;
    if (d2 < rMax * rMax) {
      const w = 1 - Math.sqrt(d2) / rMax;
      const smoothW = w * w * (3 - 2 * w);
      const hpFrac = Math.max(0.15, e.hp / e.maxHp);
      const peakH = (e.kind === 'heavy' ? 1.55 : 1.12) * (0.28 + 0.72 * hpFrac);
      h += peakH * smoothW;
    }
  }
  for (let i = 0; i < wrecks.length; i++) {
    const w = wrecks[i];
    if (w.age > w.holdDur) continue;
    const dx = x - state.wreckPosition(w).x;
    const dz = z - state.wreckPosition(w).z;
    const rMax = w.radius * 1.1;
    const d2 = dx * dx + dz * dz;
    if (d2 < rMax * rMax) {
      const t = 1 - Math.sqrt(d2) / rMax;
      h += w.wreckBumpH * t * t;
    }
  }
  return h;
}

export function spawnWreckDebris(pos, isHeavy) {
  rulePorts.impact.debris(pos, isHeavy);
}

export function finalizeCrushEnemy(enemy, localPos) {
  if (!enemy || !enemy.alive) return;
  const { state, impact } = rulePorts;
  enemy.alive = false;
  state.onKill(enemy, true);
  enemy.hp = 0;
  impact.hideHealth(enemy);
  impact.crushed(enemy, localPos);
}

export function damageEnemy(enemy, dmg, hitPos) {
  if (!enemy || !enemy.alive) return;
  const { state, impact } = rulePorts;
  state.onDamage(Math.min(enemy.hp, dmg) / enemy.maxHp);
  enemy.hp = Math.max(0, enemy.hp - dmg);
  impact.health(enemy, enemy.hp / enemy.maxHp, false);
  if (hitPos) impact.hit(enemy, hitPos);
  if (enemy.hp <= 0) {
    enemy.alive = false;
    state.onKill(enemy);
    impact.hideHealth(enemy);
    impact.destroyed(enemy, hitPos);
  }
}

/** 남은 적을 모두 터뜨려 치운다. 격파가 아니므로 잔해·게이지·집계에 넣지 않는다. */
export function clearAllEnemies() {
  const { state, impact } = rulePorts, { enemies, wrecks } = state;
  for (const e of enemies) {
    impact.hideShadow(e);
    if (!e.alive) continue;
    const at = state.position(e);
    e.hp = 0;
    impact.health(e, 0, false);
    impact.hit(e, at);
    e.alive = false;
    impact.hideHealth(e);
    impact.destroyed(e, at);
  }
  clearOrdnance();
  enemies.length = 0;
  while (wrecks.length) impact.retireHull(wrecks.at(-1));
}

export function getEnemyAimPos(e, out) {
  const p = rulePorts.state.position(e);
  return setPoint(out, p.x, p.y + e.aimY, p.z);
}

function setPoint(out, x, y, z) {
  out.x = x; out.y = y; out.z = z;
  return out;
}

function distance(a, b) {
  const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

const leadVelocity = { x: 0, y: 0, z: 0 };
function getEnemyVelocity(e, out) {
  const { state, targets } = rulePorts;
  if (!e || !e.alive) return setPoint(out, 0, 0, 0);
  if (e.isJet && e.jetVel) return setPoint(out, e.jetVel.x, e.jetVel.y, e.jetVel.z);
  if (state.ready() && e.kind !== 'air') return targets.velocity(e, out);
  if (e.stationary || !e.orbitSpd || !e.orbitDist) return setPoint(out, 0, 0, 0);
  const speed = e.orbitDist * e.orbitSpd * (e.pace ?? 1);
  return setPoint(out, Math.cos(e.orbitAng) * speed, 0, -Math.sin(e.orbitAng) * speed);
}

/** 탄이 닿을 때 적이 있을 자리. 곧게 가는 탄은 속도(m/s)로 재고 1.5초 앞까지만 본다. 곡사(`lob`)는 실제 비행 시간만큼 본다. */
export function computeLeadAimPos(origin, target, projSpd, out, lob) {
  if (!target) return out;
  getEnemyAimPos(target, out);
  if (!lob && projSpd <= 1) return out;
  getEnemyVelocity(target, leadVelocity);
  const { x, y, z } = leadVelocity;
  if (x * x + y * y + z * z < 0.04) return out;
  const d = distance(origin, out);
  const { lobSeconds } = rulePorts.targets;
  let t = lob ? lobSeconds(lob, d) : Math.max(0, Math.min(1.5, d / projSpd));
  const px = out.x + x * t, py = out.y + y * t, pz = out.z + z * t;
  const d2 = Math.hypot(px - origin.x, py - origin.y, pz - origin.z);
  t = lob ? lobSeconds(lob, d2) : Math.max(0, Math.min(1.5, d2 / projSpd));
  return setPoint(out, out.x + x * t, out.y + y * t, out.z + z * t);
}

const frontArc = Math.cos(100 * Math.PI / 180);
function inFront(enemy, sin, cos) {
  const { state } = rulePorts, p = state.position(enemy), tank = state.playerPosition();
  const dx = p.x - tank.x, dz = p.z - tank.z;
  return dx * sin + dz * cos >= frontArc * Math.hypot(dx, dz);
}

// 부포가 고르는 차례: 안 잡힌 앞 0, 안 잡힌 뒤 1, 잡힌 앞 2, 잡힌 뒤 3.
function turretRank(enemy, turretKey, claims, sin, cos, self) {
  return (claims > 0 || rulePorts.targets.heldByOther(enemy, turretKey, self) ? 2 : 0) + (inFront(enemy, sin, cos) ? 0 : 1);
}

function engageable(enemy, roeMode, originWorld, spec) {
  const { state, targets } = rulePorts;
  if (!enemy.alive || !state.visible(enemy) || !targets.matches(roeMode, enemy)) return false;
  const d = distance(originWorld, state.position(enemy));
  return d >= spec.minRange && d <= spec.maxRange && (spec.indirect || !state.ready() || targets.sees(enemy)); // 건물에 가린 적은 곡사만 겨눈다
}

/** 지금 겨누는 적보다 앞선 차례의 안 잡힌 적이 있는지. */
function freeBefore(rank, turretKey, roeMode, originWorld, spec, claimedCounts, sin, cos, self) {
  const { enemies } = rulePorts.state;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const other = turretRank(e, turretKey, claimedCounts.get(e.id) || 0, sin, cos, self);
    if (other < 2 && other < rank && engageable(e, roeMode, originWorld, spec)) return true;
  }
  return false;
}

const fireControl = { origin: null, time: 0, min: 0, max: 0, pitchBlocked: false };
export function pickTargetForTurret(turretKey, originWorld, currentTarget, claimedCounts, pitchBlocked = false, self) {
  const { state, targets } = rulePorts, { enemies } = state;
  const spec = targets.spec(turretKey), roeMode = targets.mode(turretKey, self);
  if (state.ready() && turretKey === 'main') {
    fireControl.origin = originWorld;
    fireControl.time = state.clock();
    fireControl.min = spec.minRange;
    fireControl.max = spec.maxRange;
    fireControl.pitchBlocked = pitchBlocked;
    const target = targets.selectMain(currentTarget, roeMode, fireControl);
    const range = target ? distance(originWorld, state.position(target)) : Infinity;
    const inRange = range >= spec.minRange && range <= spec.maxRange;
    targets.setMainInRange(inRange);
    if (inRange) claimedCounts.set(target.id, 1);
    return target;
  }
  const forward = state.ready() && !targets.driven() && targets.hasStops();
  const yaw = forward ? targets.travelYaw() : 0, sin = Math.sin(yaw), cos = Math.cos(yaw);
  if (currentTarget && engageable(currentTarget, roeMode, originWorld, spec)) {
    const claims = claimedCounts.get(currentTarget.id) || 0;
    const rank = forward ? turretRank(currentTarget, turretKey, claims, sin, cos, self) : 0;
    if (!rank || !freeBefore(rank, turretKey, roeMode, originWorld, spec, claimedCounts, sin, cos, self)) {
      claimedCounts.set(currentTarget.id, claims + 1);
      return currentTarget;
    }
  }
  let best = null, bestRank = 4, bestScore = -1e9;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!engageable(e, roeMode, originWorld, spec)) continue;
    const claims = claimedCounts.get(e.id) || 0;
    const rank = forward ? turretRank(e, turretKey, claims, sin, cos, self) : 0;
    const affinity = (spec.prefer[e.kind] || 1.0) * (e.isJet && (turretKey === 'kashtan' || turretKey === 'cram') ? 1.55 : 1.0);
    const score = affinity * 100 - distance(originWorld, state.position(e)) * 0.32 - claims * 220;
    if (rank < bestRank || rank === bestRank && score > bestScore) { bestRank = rank; bestScore = score; best = e; }
  }
  if (best) claimedCounts.set(best.id, (claimedCounts.get(best.id) || 0) + 1);
  return best;
}
