// 정본: [지도 전투](../../../design/BATTLE-CANON.md#주행-입력과-길-막힘)
// 한 걸음의 조종: 손이나 자동 조종의 뜻을 궤도 속도로 바꿔 차체를 옮기고, 벽과 물에서 멈추고, 흙먼지를 낸다.
import * as THREE from '../compat/three.js';
import { audio } from '../audio/index.js';
import { spawnSprite } from '../effects/spawn.js';
import { field } from '../field/hook.js';
import { late } from '../late.js';
import { dial, say, tint } from '../ui/dials.js';
import { keys, lblYawEl, slYawEl, telemetryEl } from '../ui/panel.js';
import { resolveTankBuildingCollisions } from '../world/buildings.js';
import { tankRoot, turretYaw } from './hull.js';
import { steeringPolicy } from './steering.js';

const trackDustAnchors = [
  { pos: new THREE.Vector3(-2.55, 0.25,  4.15), side: -1 },
  { pos: new THREE.Vector3( 2.55, 0.25,  4.15), side:  1 },
  { pos: new THREE.Vector3(-5.05, 0.25, -1.65), side: -1 },
  { pos: new THREE.Vector3( 5.05, 0.25, -1.65), side:  1 }
];
const dustPos = new THREE.Vector3(), dustVel = new THREE.Vector3();
const fmtSpd = v => (v >= 0 ? '+' : '') + v.toFixed(1);

/** 전차를 한 걸음 몬다. 돌려주는 값은 이번 걸음의 궤도 속도다. */
export function driveTank(dt, panel) {
  let throttle = (keys.w ? 1 : 0) - (keys.s ? 1 : 0);
  let steer = (keys.a ? 1 : 0) - (keys.d ? 1 : 0);
  if (late.demoCruise && throttle === 0 && steer === 0) {
    late.demoPhase = (late.demoPhase + dt) % 14.0;
    if (late.demoPhase < 3.5)       { throttle = 0.75; steer = 0; }
    else if (late.demoPhase < 6.8)  { throttle = 0;    steer = 1.0; }
    else if (late.demoPhase < 10.2) { throttle = 0.75; steer = -0.85; }
    else                       { throttle = 0;    steer = -1.0; }
  }

  if (field.ready) ({ throttle, steer } = field.helm(dt, throttle, steer, keys.w || keys.s || keys.a || keys.d)); // 지도: 손을 떼면 탱크가 스스로 몬다

  const drive = steeringPolicy.update(throttle * (field.ready ? field.tankSpeed() : 1), steer, dt);
  const dYaw = drive.yawRate * dt;
  tankRoot.rotation.y += dYaw;
  const sinY = Math.sin(tankRoot.rotation.y);
  const cosY = Math.cos(tankRoot.rotation.y);
  tankRoot.position.x += sinY * drive.linearVel * dt;
  tankRoot.position.z += cosY * drive.linearVel * dt;
  if (field.ready) field.limitTank(steeringPolicy);
  else {
    tankRoot.position.x = THREE.MathUtils.clamp(tankRoot.position.x, -165, 165);
    tankRoot.position.z = THREE.MathUtils.clamp(tankRoot.position.z, -165, 165);
  }
  resolveTankBuildingCollisions(dt, sinY, cosY, drive);

  if (late.stabilizerOn && Math.abs(dYaw) > 1e-6) {
    late.targetYawDeg -= THREE.MathUtils.radToDeg(dYaw);
    while (late.targetYawDeg > 180) late.targetYawDeg -= 360;
    while (late.targetYawDeg < -180) late.targetYawDeg += 360;
    turretYaw.rotation.y -= dYaw;
    if (panel) dial(slYawEl, lblYawEl, late.targetYawDeg);
  }

  if (panel) {
    say(telemetryEl, `조향: ${steeringPolicy.modeLabel} · 좌궤도 ${fmtSpd(drive.vL)} m/s · 우궤도 ${fmtSpd(drive.vR)} m/s`);
    tint(telemetryEl, drive.isPivot ? '#ffae52' : Math.abs(drive.linearVel) > 0.2 ? '#8fd4a4' : '#9ea0a6');
  }
  audio.updateDriveAudio(drive.vL, drive.vR, drive.isPivot);
  kickDust(drive, sinY, cosY, dt);
  return drive;
}

function kickDust(drive, sinY, cosY, dt) {
  const trackActivity = Math.abs(drive.vL) + Math.abs(drive.vR);
  if ((!field.ready || !field.ford.wet) && trackActivity > 0.6) {
    const spawnProb = drive.isPivot ? dt * 26 : dt * Math.min(18, trackActivity * 1.4);
    if (Math.random() < spawnProb) {
      const anchor = trackDustAnchors[Math.floor(Math.random() * trackDustAnchors.length)];
      const sideVel = anchor.side > 0 ? drive.vL : drive.vR;
      dustPos.copy(anchor.pos).applyMatrix4(tankRoot.matrixWorld);
      dustPos.x += (Math.random() - 0.5) * 1.2;
      dustPos.z += (Math.random() - 0.5) * 1.6;
      spawnSprite({
        pos: dustPos,
        vel: dustVel.set((Math.random() - 0.5) * 2.2 - sinY * sideVel * 0.25, 0.9 + Math.random() * 1.4, (Math.random() - 0.5) * 2.2 - cosY * sideVel * 0.25),
        color: drive.isPivot ? 0x6f6659 : 0x5c5852,
        size0: drive.isPivot ? 1.1 : 0.75,
        size1: drive.isPivot ? 4.4 : 2.8,
        life: 0.95 + Math.random() * 0.55,
        drag: 0.93, grav: 0.4, opacity: drive.isPivot ? 0.44 : 0.28,
        useCloud: true, rotVel: (Math.random() - 0.5) * 1.5
      });
    }
  }
}
