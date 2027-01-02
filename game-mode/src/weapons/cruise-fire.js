// 정본: [순항미사일](../../../design/BATTLE-CANON.md#순항미사일)
// 순항미사일 발사대 셋의 발사. 쏜 관을 비우고 뒤 덮개를 튀긴다. 비행은 effects/cruise-flight.js 다.
import { fireClock, firePort } from './fire-port.js';
import * as THREE from '../compat/three.js';
import { armCruise } from '../effects/cruise-flight.js';
import { spawnProjectile, turretModes } from './guns.js';
import { CRUISE } from './catalog.js';
import { casing, place, smoke, spit } from './launch-parts.js';

const muzzle = new THREE.Vector3(), direction = new THREE.Vector3(), velocity = new THREE.Vector3(), aim = new THREE.Vector3();
const head0 = new THREE.Vector3(), ahead = new THREE.Vector3(), side = new THREE.Vector3(), lift = new THREE.Vector3(), rear = new THREE.Vector3();

// head 의 0.55m 위를 기준으로 한 관의 입(`cells`, 오른쪽·위·앞)과 뒤 덮개(`back`), 관을 든 각. 모형은 tank/modules-cruise.js 다.
const TUBES = {
  tomahawk: { pitch: 52, cells: [[0, 1.98, .73]], back: [0, -.35, -1.4], cap: .33, sound: 'CruiseLaunch' },
  locaas: { pitch: 50, cells: [[0, 1.27, .57]], back: [0, -.3, -1.1], cap: .3, sound: 'CruiseLaunch' },
  harop: { pitch: 45, cells: [[-.58, .94, .54], [0, .94, .54], [.58, .94, .54]], back: [0, -.2, -.9], cap: .2, sound: 'HaropLaunch' },
};

/** 관 하나에서 한 발. 지금 head 가 보는 쪽으로 사출한다. */
function launch(mod, id, goal, target, index) {
  const data = mod.userData, head = data.head, tube = TUBES[id], cell = tube.cells[index];
  head.updateWorldMatrix(true, false);
  ahead.set(0, 0, 1).transformDirection(head.matrixWorld);
  side.set(1, 0, 0).transformDirection(head.matrixWorld);
  lift.set(0, 1, 0).transformDirection(head.matrixWorld);
  head0.set(0, .55, 0).applyMatrix4(head.matrixWorld);
  place(muzzle, head0, side, lift, ahead, cell);
  const angle = THREE.MathUtils.degToRad(tube.pitch);
  direction.copy(ahead).multiplyScalar(Math.cos(angle)).addScaledVector(lift, Math.sin(angle));
  const shot = spawnProjectile({ pos: muzzle, vel: velocity.copy(direction).multiplyScalar(CRUISE[id].climb), kind: id, targetMode: turretModes[data.slot?.id] });
  armCruise(shot, goal, target, index);
  data.barrelGrps[index].visible = false;
  spit(muzzle, direction, 2.2, 0xffd9a0);
  rear.copy(muzzle).addScaledVector(direction, -2.4);
  smoke(rear, direction, 5, -9, 3.6, 0xd9dbd6, true);
  casing(head0, side, lift, ahead, [cell[0] + tube.back[0], tube.back[1], tube.back[2]], tube.cap, .08, firePort.steelCasingMat, 5.5, 2.8, cell[0] * 5);
  firePort.audio.playNamed(tube.sound);
  firePort.audio.playNamed('EndcapDrop');
}

/** HAROP 의 둘째·셋째 기. 그 사이 부포를 빼거나 다른 자리로 옮겼으면 나가지 않는다. */
function launchDrone(mod, x, y, z, index) {
  if (!mod.userData.slot || mod.userData.slot !== mod.userData.salvoSlot) return;
  launch(mod, 'harop', aim.set(x, y, z), null, index);
}

export function fireCruise(mod, id, goal, target) {
  const data = mod.userData, { shots, gapS } = CRUISE[id];
  data.salvoSlot = data.slot;
  for (let k = 1; k < shots; k++) fireClock.after(k * gapS * 1000, launchDrone, mod, goal, k);
  launch(mod, id, goal, target, 0);
}
