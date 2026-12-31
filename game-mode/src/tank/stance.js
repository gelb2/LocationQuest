// 정본: [지도 전투](../../../design/BATTLE-CANON.md#주행-입력과-길-막힘)
// 전차가 땅에 앉는 자세: 네 궤도 밑의 높이로 차체의 높이와 기울기를 정하고, 비탈에서 느려지고, 주포 반동에 흔들린다.
import { drivePort } from './drive-port.js';
import { motion } from './state-port.js';
import { chassisPivot, tankRoot, turretYaw } from './hull.js';
import { rockPitch, rockRoll, settleRock } from './rock.js';
import { steeringPolicy } from './steering.js';

export function seatTank(dt) {
  const sinH = Math.sin(tankRoot.rotation.y), cosH = Math.cos(tankRoot.rotation.y);
  const tx = tankRoot.position.x, tz = tankRoot.position.z;
  // 지도: 해발 높이에 0.62를 곱하지 않도록 탱크 밑 지면을 0으로 놓고 계산한다.
  const reach = drivePort.ready ? drivePort.deckReach(tankRoot.position, tankRoot.userData.deckY) : tankRoot.position.y;
  const seat = drivePort.ready ? drivePort.height(tx, tz, reach) : 0;
  const deck = drivePort.ready && drivePort.deckAt(tx, tz, reach);
  tankRoot.userData.deckY = deck && !tankRoot.userData.fall ? seat : NaN;
  function samplePodH(lx, lz) {
    const x = tx + lx * cosH + lz * sinH, z = tz - lx * sinH + lz * cosH;
    const surface = drivePort.sampleSurfaceHeight(x, z, reach);
    return (deck ? drivePort.supportedHeight(deck, x, z, surface, seat) : surface) - seat;
  }
  const hFL = samplePodH( 2.75,  4.45);
  const hFR = samplePodH(-2.75,  4.45);
  const hRL = samplePodH( 5.05, -2.05);
  const hRR = samplePodH(-5.05, -2.05);
  const hAvg = (hFL + hFR + hRL + hRR) * 0.25;
  const hMax = Math.max(hFL, hFR, hRL, hRR);
  let targetGroundY = Math.max(hAvg, hMax * 0.62) + seat;
  if (drivePort.ready) {
    // 지도의 비탈: 네 궤도를 지나는 면 위에 앉히고, 한 궤도만 솟은 만큼(잔해·적 차량)은 원본의 비율로 든다.
    const along = ((hFL + hFR) - (hRL + hRR)) / 13, across = ((hFL + hRL) - (hFR + hRR)) / 15.6, base = hAvg - along * 1.2;
    const over = Math.max(hFL - base - along * 4.45 - across * 2.75, hFR - base - along * 4.45 + across * 2.75, hRL - base + along * 2.05 - across * 5.05, hRR - base + along * 2.05 + across * 5.05);
    targetGroundY = base + Math.max(0, over) * 0.62 + seat;
  }
  if (drivePort.ready) targetGroundY = drivePort.fordHeight(targetGroundY, dt);
  const dry = drivePort.ready && drivePort.ford.wet ? 1 - drivePort.ford.phase : 1;
  const slopePitch = dry * -Math.atan2((hFL + hFR) * 0.5 - (hRL + hRR) * 0.5, 6.5);
  const slopeRoll  = dry * Math.atan2((hFL + hRL) * 0.5 - (hFR + hRR) * 0.5, 7.8);
  // 물가에 한쪽만 걸리면 물 쪽으로 기운다(battle/ford.js). 주포는 기운 만큼 더 숙이고 든다(weapons/main-aim.js).
  const lean = drivePort.ready ? drivePort.fordLean(slopePitch, slopeRoll, dt) : undefined;
  tankRoot.userData.leanDeg = lean ? Math.hypot(lean.pitch, lean.roll) * 180 / Math.PI : 0;
  const targetSlopePitch = slopePitch + (lean ? lean.pitch : 0);
  const targetSlopeRoll  = slopeRoll + (lean ? lean.roll : 0);

  const suspAlpha = 1 - Math.exp(-dt * 9.5);
  if (typeof tankRoot.userData.surfY !== 'number') {
    tankRoot.userData.surfY = 0; tankRoot.userData.surfPitch = 0; tankRoot.userData.surfRoll = 0;
  }
  if (drivePort.ready && drivePort.ford.phase) tankRoot.userData.fall = 0;
  if (!(drivePort.ready && !drivePort.ford.phase && drivePort.tankFalls(targetGroundY, dt))) tankRoot.userData.surfY += (targetGroundY - tankRoot.userData.surfY) * suspAlpha;
  tankRoot.userData.surfPitch += (targetSlopePitch - tankRoot.userData.surfPitch) * suspAlpha;
  tankRoot.userData.surfRoll  += (targetSlopeRoll  - tankRoot.userData.surfRoll)  * suspAlpha;
  tankRoot.position.y = tankRoot.userData.surfY;

  // Subtle grade resistance on steep uphill climbs (Seoul mountain roads & vehicle climb-over)
  const fwdVel = (steeringPolicy.vL + steeringPolicy.vR) * 0.5;
  const uphillGrade = -tankRoot.userData.surfPitch;
  if (Math.abs(uphillGrade) > 0.03 && Math.abs(fwdVel) > 0.2) {
    const gradeDrag = Math.sin(uphillGrade) * 3.8 * dt;
    steeringPolicy.vL -= gradeDrag;
    steeringPolicy.vR -= gradeDrag;
  }

  motion.hullRock = settleRock(motion.hullRock, dt);
  chassisPivot.rotation.x = rockPitch(motion.hullRock, turretYaw.rotation.y) + steeringPolicy.pitchAng + tankRoot.userData.surfPitch;
  chassisPivot.rotation.z =  rockRoll(motion.hullRock, turretYaw.rotation.y) + steeringPolicy.rollAng  + tankRoot.userData.surfRoll;

  if (drivePort.ready && (drivePort.ford.phase || drivePort.tankSpeed() < 1)) {
    const floor = drivePort.fordSupport(chassisPivot.rotation.x, chassisPivot.rotation.z);
    tankRoot.position.y = tankRoot.userData.surfY = Math.max(tankRoot.position.y, floor);
  }
}
