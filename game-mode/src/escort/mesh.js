// 호위전차 HT-01 의 모양. 시안 원본 references/Gemini/ht_01_molot_3d.html 의 buildHT01EscortTank 를 그대로 옮겼다.
// 재질은 우리 전차의 것을 함께 쓴다. 시안의 점광 두 개는 넣지 않는다. 빛은 발광 재질과 붉은 후광이 낸다.
import * as THREE from '../compat/three.js';
import { createWeaponModule } from '../tank/modules.js';
import { MAIN_SALVO } from '../weapons/catalog.js';
import { escortHull } from './shape/hull.js';
import { escortObserver, escortRoof } from './shape/optics.js';
import { escortTracks } from './shape/tracks.js';
import { escortTurret } from './shape/turret.js';
import { escortMachineGun, escortMainGun, escortSlot } from './shape/weapons.js';

/** 따로 움직이는 무리. 전투 화면은 이 차례로 자세를 읽는다(game-map/src/battle/escort-draw.js). */
export const escortMoves = ['chassis', 'turretYaw', 'gunPitch', 'barrelGrp', 'auxMgHead', 'mgBarrelGrp', 'radarRig', 'ejHatchPivot'];

/** 부품을 단 차례가 그리는 차례다. */
function shapeEscortTank() {
  const root = new THREE.Group(), chassis = new THREE.Group();
  root.add(chassis);
  const { shoeMesh, shoes, segs, totalLen } = escortTracks(chassis);
  escortHull(chassis);
  const { turretYaw, ejHatchPivot } = escortTurret(chassis), { halo } = escortObserver(turretYaw), { radarRig } = escortRoof(turretYaw);
  const { slotMount, slotRing } = escortSlot(turretYaw), { auxMgHead, mgBarrelGrp } = escortMachineGun(turretYaw), { gunPitch, barrelGrp, flash } = escortMainGun(turretYaw);
  Object.assign(root.userData, { segs, totalLen });
  const named = { chassis, turretYaw, gunPitch, barrelGrp, flash, auxMgHead, mgBarrelGrp, radarRig, ejHatchPivot, halo, slotMount, slotRing, shoeMesh };
  for (const [name, part] of Object.entries(named)) part.name = name;
  return { root, shoes };
}

let mold;
const dummy = new THREE.Object3D();
/** 본을 버린다. 전투 화면은 모양을 합친 뒤 본의 도형을 들고 있을 필요가 없다. */
export function forgetEscortMold() { mold = undefined; }

/** HT-01 한 대. `slotWeaponId` 는 포탑 뒤 자리에 얹을 부포(agl·kashtan·cram·hmg·flamer)이고, 비우면 빈 자리다. 여러 대가 도형과 재질을 나눠 쓴다. */
export function buildEscortTankMesh(slotWeaponId) {
  mold ??= shapeEscortTank();
  const root = mold.root.clone(true), { segs, totalLen } = mold.root.userData, { shoes } = mold, tank = { root }, wheels = [];
  root.name = 'HT-01'; root.userData = {};
  root.traverse(part => {
    if (part.name && part !== root) tank[part.name] = part;
    if (part.userData.wheel) wheels.push({ mesh: part, ...part.userData.wheel });
  });
  // 포구 섬광은 한 대씩 따로 밝아진다.
  tank.flash.material = tank.flash.material.clone();
  tank.slotRing.material = tank.slotRing.material.clone();
  let slotMod = null;
  if (slotWeaponId) { slotMod = createWeaponModule(slotWeaponId); tank.slotMount.add(slotMod); }
  else tank.slotRing.material.opacity = 0.78;
  /** 궤도판을 시안의 식으로 놓는다. 값은 고리 한 바퀴를 1 로 센 거리다. */
  const updateShoes = (offL, offR) => {
    for (let i = 0; i < shoes.length; i++) {
      const it = shoes[i];
      const u = ((it.phase + (it.side > 0 ? offL : offR)) % 1 + 1) % 1;
      const dist = u * it.totalLen;
      let seg = it.segs[0];
      for (let j = 0; j < it.segs.length; j++) {
        if (dist >= it.segs[j].start && dist <= it.segs[j].start + it.segs[j].len) { seg = it.segs[j]; break; }
      }
      const t = (dist - seg.start) / (seg.len || 1);
      const z = seg.a[0] + (seg.b[0] - seg.a[0]) * t;
      const y = seg.a[1] + (seg.b[1] - seg.a[1]) * t;
      dummy.position.set(it.px, y, it.pz + z);
      dummy.rotation.set(-seg.ang, 0, 0);
      dummy.scale.set(it.widthX, 0.78, 0.78);
      dummy.updateMatrix();
      tank.shoeMesh.setMatrixAt(i, dummy.matrix);
    }
    tank.shoeMesh.instanceMatrix.needsUpdate = true;
  };
  updateShoes(0, 0);
  return Object.assign(tank, {
    slotMod, slotKind: slotWeaponId ?? 'empty', recoil: 0, mgRecoil: 0, flashLife: 0, hatchTimer: 0, hatchAng: 0,
    wheels, shoes, segs, totalLen, updateShoes,
    /** 왼쪽과 오른쪽 궤도가 구른 거리(m). `roll` 은 앞으로 갈 때 + 다. */
    tracks: { left: 0, right: 0 },
    roll(left, right) {
      const { tracks } = this;
      tracks.left += left; tracks.right += right;
      this.updateShoes(-tracks.left / totalLen, -tracks.right / totalLen);
    },
  });
}

/** 시안의 매 프레임 움직임 가운데 조준과 무관한 것: 레이더, 후광, 기관총의 반동, 탄피 해치. 포신의 반동은 우리 전차 주포의 값이다. */
export function idleEscortTank(tank, dt, pulse) {
  tank.radarRig.rotation.y += dt * 1.55;
  tank.halo.material.opacity = 0.38 + (pulse - 1.26) * 0.36;
  if (tank.recoil > 0) {
    tank.recoil = Math.max(0, tank.recoil - dt * MAIN_SALVO.recoilPerSecond);
    tank.barrelGrp.position.z = 0.25 - tank.recoil * MAIN_SALVO.recoilM;
  }
  if (tank.mgRecoil > 0) {
    tank.mgRecoil = Math.max(0, tank.mgRecoil - dt * 10.0);
    tank.mgBarrelGrp.position.z = -tank.mgRecoil * 0.14;
  }
  if (tank.flashLife > 0) {
    tank.flashLife = Math.max(0, tank.flashLife - dt * 4.5);
    tank.flash.material.opacity = tank.flashLife * 0.9;
  }
  if (tank.hatchTimer > 0) tank.hatchTimer = Math.max(0, tank.hatchTimer - dt);
  tank.hatchAng += ((tank.hatchTimer > 0 ? 1.75 : 0) - tank.hatchAng) * Math.min(1, dt * 12.0);
  tank.ejHatchPivot.rotation.x = tank.hatchAng;
}
