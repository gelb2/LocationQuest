// 정본: [지도 전투](../../../design/BATTLE-CANON.md#웨이브)
// 한 걸음의 적: 옮기고, 부품을 움직이고, 쏘게 하고, 궤도에 깔리는지 본다.
import { crushEnemy } from './crush.js';
import { fireAtFoe } from './gunfire.js';
import { updateFreeFallBombsAndMarkers, updateJetEnemy } from './jets.js';
import { rulePorts } from './rule-ports.js';

/** 시안 화면의 적은 정한 점 둘레를 돈다. 움직인 거리를 돌려준다. */
function circle(e, dt, ts, state) {
  e.orbitAng += e.orbitSpd * dt;
  const nx = e.anchorX + Math.sin(e.orbitAng) * e.orbitDist;
  const nz = e.anchorZ + Math.cos(e.orbitAng) * e.orbitDist;
  const p = state.position(e), rotation = state.rotation(e);
  const dxMove = nx - p.x;
  const dzMove = nz - p.z;
  const movedDist = Math.hypot(dxMove, dzMove);
  p.x = nx;
  p.z = nz;
  if (e.kind === 'air') {
    p.y = e.orbitAlt + Math.sin(ts * 0.002 + e.id) * 1.4;
    rotation.x = 0.14;
    rotation.z = e.orbitSpd >= 0 ? -0.26 : 0.26;
  }
  if (movedDist > 1e-4) rotation.y = Math.atan2(dxMove, dzMove);
  return movedDist;
}

/** 적 한 기의 한 걸음. 살아 있으면 참이다. */
function stepGround(e, dt, ts, rolling) {
  const { state, terrain, targets, motion } = rulePorts;
  const movedDist = state.ready() ? motion.move(e, dt, ts) : e.stationary ? 0 : circle(e, dt, ts, state);
  motion.rollWheels(e, movedDist);
  if (e.kind !== 'air' && !state.ready()) {
    const p = state.position(e);
    p.y = terrain.heightAt(p.x, p.z);
  }
  motion.rollTrack(e, movedDist);
  const attacking = targets.attacking(e);
  // 적이 노리는 차. 호위전차를 골랐으면 그 기체다. 원본의 조준 높이는 지면 0m 기준이다.
  const foe = targets.foeOf(e), foeAt = foe ? state.position(foe) : state.playerPosition();
  const foeY = foe ? foeAt.y + foe.aimY : 3.8 + (state.ready() ? foeAt.y : 0);
  const turretYawErr = motion.hasTurret(e) ? motion.turnTurret(e, foeAt, dt) : 99;
  motion.spinRotors(e, dt, ts);
  motion.settleRecoil(e, dt);
  // 기수 포도 포탑처럼 쏠 차례와 상관없이 표적을 따라 움직인다.
  if (e.kind === 'air' && motion.hasChinGun(e)) motion.turnChinGun(e, foeAt, foeY, dt);
  const p = state.position(e), dx = p.x - foeAt.x, dy = p.y - foeAt.y, dz = p.z - foeAt.z;
  const distToPlayer = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (attacking && state.fireEnabled() && distToPlayer >= 11 && distToPlayer <= 122 && (!state.ready() || targets.seesFoe(e))) fireAtFoe(e, foeAt, foeY, distToPlayer, turretYawErr, dt);
  return !crushEnemy(e, rolling, dt);
}

/** 모든 적을 한 걸음 움직이고 살아 있는 수를 돌려준다. */
export function stepEnemies(dt, ts, drive) {
  const rolling = (Math.abs(drive.vL) + Math.abs(drive.vR)) > 0.35;
  const { state, motion } = rulePorts;
  let alive = 0;
  updateFreeFallBombsAndMarkers(dt);
  for (const e of state.enemies) {
    if (!e.alive) continue;
    if (e.isJet) {
      updateJetEnemy(e, dt);
      if (!state.visible(e)) continue;
    } else if (!stepGround(e, dt, ts, rolling)) continue;
    alive++;
    motion.faceHealth(e);
  }
  return alive;
}
