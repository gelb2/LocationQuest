// 정본: [지도 전투](../../../design/BATTLE-CANON.md#지도-전투)
// 한 걸음의 적: 옮기고, 부품을 움직이고, 쏘게 하고, 궤도에 깔리는지 본다.
import { field } from '../field/hook.js';
import { late } from '../late.js';
import { camera } from '../scene.js';
import { foeOf, seesFoe } from '../escort/foe.js';
import { tankRoot } from '../tank/hull.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { enemies } from './assets.js';
import { crushEnemy } from './crush.js';
import { fireAtFoe } from './gunfire.js';
import { updateFreeFallBombsAndMarkers, updateJetEnemy } from './jets.js';
import { rollTrack, rollWheels, settleRecoil, spinRotors, turnChinGun, turnTurret } from './parts.js';

/** 시안 화면의 적은 정한 점 둘레를 돈다. 움직인 거리를 돌려준다. */
function circle(e, dt, ts) {
  e.orbitAng += e.orbitSpd * dt;
  const nx = e.anchorX + Math.sin(e.orbitAng) * e.orbitDist;
  const nz = e.anchorZ + Math.cos(e.orbitAng) * e.orbitDist;
  const dxMove = nx - e.root.position.x;
  const dzMove = nz - e.root.position.z;
  const movedDist = Math.hypot(dxMove, dzMove);
  e.root.position.x = nx;
  e.root.position.z = nz;
  if (e.kind === 'air') {
    e.root.position.y = e.orbitAlt + Math.sin(ts * 0.002 + e.id) * 1.4;
    e.root.rotation.x = 0.14;
    e.root.rotation.z = e.orbitSpd >= 0 ? -0.26 : 0.26;
  }
  if (movedDist > 1e-4) e.root.rotation.y = Math.atan2(dxMove, dzMove);
  return movedDist;
}

/** 적 한 기의 한 걸음. 살아 있으면 참이다. */
function stepGround(e, dt, ts, rolling) {
  const movedDist = field.ready ? field.moveEnemy(e, dt, ts) : e.stationary ? 0 : circle(e, dt, ts);
  rollWheels(e, movedDist);
  if (e.kind !== 'air' && !field.ready) {
    e.root.position.y = sampleTerrainHeight(e.root.position.x, e.root.position.z);
  }
  rollTrack(e, movedDist);
  const attacking = !field.attacking || field.attacking(e);
  // 적이 노리는 차. 호위전차를 골랐으면 그 기체다. 원본의 조준 높이는 지면 0m 기준이다.
  const foe = foeOf(e), foeAt = (foe?.root ?? tankRoot).position, foeY = foe ? foeAt.y + foe.aimY : 3.8 + (field.ready ? tankRoot.position.y : 0);
  const turretYawErr = e.turretGrp ? turnTurret(e, foeAt, dt) : 99;
  spinRotors(e, dt, ts);
  settleRecoil(e, dt);
  // 기수 포도 포탑처럼 쏠 차례와 상관없이 표적을 따라 움직인다.
  if (e.kind === 'air' && e.chinGunGrp) turnChinGun(e, foeAt, foeY, dt);
  const distToPlayer = e.root.position.distanceTo(foeAt);
  if (attacking && late.enemyFireEnabled && distToPlayer >= 11 && distToPlayer <= 122 && (!field.ready || seesFoe(e))) fireAtFoe(e, foeAt, foeY, distToPlayer, turretYawErr, dt);
  return !crushEnemy(e, rolling, dt);
}

/** 모든 적을 한 걸음 움직이고 살아 있는 수를 돌려준다. */
export function stepEnemies(dt, ts, drive) {
  const rolling = (Math.abs(drive.vL) + Math.abs(drive.vR)) > 0.35;
  let alive = 0;
  updateFreeFallBombsAndMarkers(dt);
  enemies.forEach(e => {
    if (!e.alive) return;
    if (e.isJet) {
      updateJetEnemy(e, dt);
      if (!e.root.visible) return;
    } else if (!stepGround(e, dt, ts, rolling)) return;
    alive++;
    e.hpGroup.lookAt(camera.position);
  });
  return alive;
}
