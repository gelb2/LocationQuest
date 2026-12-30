// 정본: [호위전차](../../../design/BATTLE-CANON.md#호위전차)
// 호위전차의 사격. 주포, 12.7mm 기관총, 부포가 저마다 표적을 고르고 돌고 쏜다. 부포의 발사는 플레이어의 것과 같은 함수다.
import { escortPort } from './escort-port.js';
import * as THREE from '../compat/three.js';
import { fireSingleSecondary } from '../weapons/secondary-port.js';
import { spawnProjectile } from '../weapons/guns.js';
import { wrap } from './march/rules.js';

// 플레이어 주포의 한 포신: 0.22초 간격 세 발과 재장전(반동 감소 2.1/초)을 한 바퀴로 센다.
export const cannon = Object.freeze({
  damage: 48, jetDamage: 48, splash: 32, splashRadiusM: 8.5, buildingDamage: 78, splashBuildingDamage: 48,
  speed: 78, drop: 11.5, reload: .22 * 2 + 1 / 2.1, yaw: 28, pitch: 16, low: -4, high: 26, true: 2.6, muzzle: 5.4,
});
export const pickEvery = .5;
const slotSpeed = { hmg: 96, cram: 162, kashtan: 142, agl: 34 };
const missileEvery = { jet: 1.15, other: 2.4 };
const { PI, abs, atan2, cos, hypot, max, min, sin } = Math, rad = PI / 180;
const clamp = (v, low, high) => max(low, min(high, v));

const aim = new THREE.Vector3(), local = new THREE.Vector3(), eye = new THREE.Vector3(), ray = new THREE.Vector3();
const muzzle = new THREE.Vector3(), front = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
const shell = new THREE.Vector3(), speed = new THREE.Vector3(), brass = new THREE.Vector3(), fling = new THREE.Vector3();

/** 피아식별 반전으로 지상군을 치는 전투기. */
const turned = e => e.isJet && Boolean(e.prey || escortPort.spoofing?.());

/** 한 대의 세 포. `order` 는 표적을 고르는 차례다. */
export const makeGuns = (weapon, i) => [
  { name: 'main', spec: escortPort.FCS_SPECS.main, ground: true, target: null, cd: .4 + i * .2, idle: 0, skip: null, skipUntil: 0 },
  { name: 'slot', spec: escortPort.FCS_SPECS[weapon], ground: false, target: null, cd: .3 + i * .05, missileCd: 1.6, idle: 0, skip: null, skipUntil: 0 },
  { name: 'mg', spec: escortPort.FCS_SPECS.hmg, ground: false, target: null, cd: .3 + i * .04, idle: 0, skip: null, skipUntil: 0 },
];

export function createGunnery({ enemies, units }) {
  const refused = [null, null, null];

  /** 포탑에서 적까지 땅과 건물에 가리지 않는지. */
  function sees(unit, e) {
    if (e.isJet) return true;
    const p = unit.root.position;
    eye.set(p.x, p.y + 2.9, p.z);
    escortPort.getEnemyAimPos(e, ray); ray.y += 1.1; ray.sub(eye);
    const reach = ray.length();
    return escortPort.march(eye, ray.divideScalar(reach || 1), reach - 1.5, 2, 1) === Infinity;
  }
  function inReach(unit, gun, e) {
    if (!e.alive || !e.root.visible || gun.ground && e.kind === 'air' || turned(e) || e === gun.skip && escortPort.clock < gun.skipUntil) return false;
    const p = unit.root.position, q = e.root.position, d = hypot(q.x - p.x, q.y - p.y, q.z - p.z);
    if (d < gun.spec.minRange || d > gun.spec.maxRange) return false;
    if (!gun.ground) return true;
    const pitch = atan2(q.y + e.aimY - p.y - 2.6, d) / rad;
    return pitch > cannon.low && pitch < cannon.high;
  }
  function score(unit, gun, e) {
    const p = unit.root.position, q = e.root.position, { spec } = gun;
    let value = (spec.prefer[e.kind] || 1) * (e.isJet && (spec === escortPort.FCS_SPECS.kashtan || spec === escortPort.FCS_SPECS.cram) ? 1.55 : 1) * 100 - hypot(q.x - p.x, q.y - p.y, q.z - p.z) * .32;
    for (let i = 0; i < units.length; i++) {
      const other = units[i];
      if (other.live) for (let g = 0; g < other.guns.length; g++) if (other.guns[g] !== gun && other.guns[g].target === e) value -= other === unit ? 1000 : 220;
    }
    return value;
  }
  function best(unit, gun) {
    refused[0] = refused[1] = refused[2] = null;
    for (let tries = 0; tries < refused.length; tries++) {
      let found = null, top = -Infinity;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e === refused[0] || e === refused[1] || !inReach(unit, gun, e)) continue;
        const value = score(unit, gun, e);
        if (value > top) { top = value; found = e; }
      }
      if (!found || sees(unit, found)) return found;
      refused[tries] = found;
    }
    return null;
  }
  /** 같은 전차의 다른 포와 겹쳐 겨누는지. */
  function shared(unit, gun) {
    for (let g = 0; g < unit.guns.length; g++) if (unit.guns[g] !== gun && unit.guns[g].target === gun.target) return true;
    return false;
  }
  function pick(unit) {
    for (let g = 0; g < unit.guns.length; g++) {
      const gun = unit.guns[g], now = gun.target;
      if (now && inReach(unit, gun, now) && !shared(unit, gun) && sees(unit, now)) continue;
      gun.target = best(unit, gun);
    }
  }
  /** 부모 좌표에서 본 표적의 방위와 앙각. */
  const seen = { yaw: 0, flat: 0, y: 0 };
  function bearing(parent, point, pivot, y) {
    parent.updateWorldMatrix(true, false);
    parent.worldToLocal(local.copy(point));
    const dx = local.x - pivot.x, dz = local.z - pivot.z;
    seen.yaw = atan2(dx, dz); seen.flat = hypot(dx, dz); seen.y = local.y - y;
    return seen;
  }
  function turn(node, want, rate, ease, dt) {
    const err = wrap(want - node.rotation.y), most = rate * rad * dt;
    node.rotation.y += clamp(err * min(1, dt * ease), -most, most);
    return err;
  }
  function dropCase(unit) {
    if (!unit.live) return;
    const { turretYaw } = unit.shape;
    turretYaw.updateWorldMatrix(true, false);
    brass.set(0, 1.05, -3.55).applyMatrix4(turretYaw.matrixWorld);
    fling.set(0, 0, -1).transformDirection(turretYaw.matrixWorld).multiplyScalar(4.8);
    fling.x += Math.random() - .5; fling.y += 3.2;
    escortPort.spawnShellCasing({ pos: brass, vel: fling, radius: .095, length: .56, mat: escortPort.brassCasingMat, isHeavy: true });
  }
  function fireCannon(unit) {
    const { shape } = unit, { barrelGrp } = shape;
    shape.recoil = shape.flashLife = 1; shape.hatchTimer = .75;
    escortPort.rockUnit?.(unit);
    barrelGrp.updateWorldMatrix(true, false);
    muzzle.set(0, 0, cannon.muzzle).applyMatrix4(barrelGrp.matrixWorld);
    front.set(0, 0, 1).transformDirection(barrelGrp.matrixWorld);
    right.set(1, 0, 0).transformDirection(barrelGrp.matrixWorld);
    up.set(0, 1, 0).transformDirection(barrelGrp.matrixWorld);
    spawnProjectile({ pos: shell.copy(muzzle).addScaledVector(front, .8), vel: speed.copy(front).multiplyScalar(cannon.speed), kind: 'main', owner: unit });
    escortPort.muzzle?.(muzzle, front, right, up);
    escortPort.audio.playEscortCannon(muzzle);
    escortPort.audio.playShellWhoosh(.06, muzzle);
    escortPort.after(170, dropCase, unit);
  }
  function aimCannon(unit, gun, dt) {
    const { shape } = unit, { turretYaw, gunPitch } = shape, target = gun.target;
    let want = 4 * rad, ready = false;
    if (target) {
      // 차체가 도는 만큼 되돌려 겨눈 방향을 지킨다. 차체가 포탑보다 빨리 돌아 그대로 두면 달리는 동안 조준이 풀린다.
      turretYaw.rotation.y -= unit.swung;
      escortPort.getEnemyAimPos(target, aim);
      const { yaw, flat, y } = bearing(turretYaw.parent, aim, turretYaw.position, turretYaw.position.y + gunPitch.position.y);
      const far = max(cannon.muzzle + 1, flat - gunPitch.position.z), fly = (far - cannon.muzzle) / cannon.speed;
      const pitch = atan2(y + cannon.drop * fly * fly / 2, far) / rad, give = unit.leanDeg || 0, blocked = pitch < cannon.low - give || pitch > cannon.high + give;
      want = clamp(pitch, cannon.low - give, cannon.high + give) * rad;
      const off = turn(turretYaw, yaw, cannon.yaw, 6.5, dt);
      ready = !blocked && hypot(off, want + gunPitch.rotation.x) < cannon.true * rad;
      // 차체가 기울어 포가 닿지 않는 적은 놓고 다시 고른다.
      gun.idle = blocked ? gun.idle + dt : 0;
      if (gun.idle > 1.5) { gun.skip = target; gun.skipUntil = escortPort.clock + 3; gun.target = null; gun.idle = 0; }
    } else turn(turretYaw, 0, cannon.yaw, 6.5, dt);
    const most = cannon.pitch * rad * dt;
    gunPitch.rotation.x += clamp((-want - gunPitch.rotation.x) * min(1, dt * 6.5), -most, most);
    gun.cd = max(0, gun.cd - dt);
    if (ready && gun.cd <= 0) { gun.cd = cannon.reload; fireCannon(unit); }
  }
  function aimMachineGun(unit, gun, dt) {
    const { shape } = unit, { auxMgHead, mgBarrelGrp } = shape, target = gun.target;
    gun.cd = max(0, gun.cd - dt);
    let lift = 0;
    if (target) {
      auxMgHead.getWorldPosition(eye);
      escortPort.computeLeadAimPos(eye, target, slotSpeed.hmg, aim);
      const { yaw, flat, y } = bearing(auxMgHead.parent, aim, auxMgHead.position, auxMgHead.position.y + .43);
      const off = turn(auxMgHead, yaw, gun.spec.slewDeg, 10, dt);
      lift = clamp(atan2(y, flat), -10 * rad, 75 * rad);
      if (abs(off) < 9.5 * rad && gun.cd <= 0) { gun.cd = gun.spec.cd; fireMachineGun(unit); }
    } else turn(auxMgHead, 0, gun.spec.slewDeg * .65, 6, dt);
    unit.mgLift += clamp(lift - unit.mgLift, -gun.spec.slewDeg * rad * dt, gun.spec.slewDeg * rad * dt);
    // 총열은 기관부 높이(0.43m)를 축으로 들린다.
    const back = (shape.mgRecoil || 0) * .14, s = sin(unit.mgLift), c = cos(unit.mgLift);
    mgBarrelGrp.rotation.x = -unit.mgLift;
    mgBarrelGrp.position.set(0, .43 * (1 - c) - back * s, .43 * s - back * c);
  }
  function fireMachineGun(unit) {
    const { auxMgHead } = unit.shape;
    unit.shape.mgRecoil = 1;
    auxMgHead.updateWorldMatrix(true, false);
    muzzle.set(0, .43 + 2.05 * sin(unit.mgLift), 2.05 * cos(unit.mgLift)).applyMatrix4(auxMgHead.matrixWorld);
    right.set(1, 0, 0).transformDirection(auxMgHead.matrixWorld);
    front.copy(aim).sub(muzzle);
    const far = max(6, front.length());
    front.normalize();
    speed.copy(front).multiplyScalar(slotSpeed.hmg).addScaledVector(right, (Math.random() - .5) * 1.8);
    speed.y += (Math.random() - .5) * 1.2 + .013 * far;
    spawnProjectile({ pos: muzzle, vel: speed, kind: 'tracer', owner: unit });
    escortPort.spit?.(muzzle, front, .8);
    escortPort.audio.playHmgShot(muzzle);
    brass.copy(right).multiplyScalar(-.3).add(muzzle).addScaledVector(front, -1.7);
    fling.copy(right).multiplyScalar(-1.2 - Math.random()); fling.y += 5.2 + Math.random() * 1.6;
    escortPort.spawnShellCasing({ pos: brass, vel: fling, radius: .036, length: .24, mat: escortPort.brassCasingMat });
  }
  function aimSlot(unit, gun, dt) {
    const mod = unit.slot, data = mod.userData, { head, id } = data, target = gun.target;
    if (data.spinPart) { data.spinBoost = max(0, (data.spinBoost || 0) - dt); data.spinPart.rotation.z += dt * (4.5 + data.spinBoost * 36); }
    if (data.barrelGrp && data.recoil > 0) { data.recoil = max(0, data.recoil - dt * 6.5); data.barrelGrp.position.z = -data.recoil * .24; }
    if (data.barrelGrps && data.recoils) for (let i = 0; i < data.barrelGrps.length; i++) if (data.recoils[i] > 0) { data.recoils[i] = max(0, data.recoils[i] - dt * 11); data.barrelGrps[i].position.z = -data.recoils[i] * .26; }
    data.target = target;
    gun.cd = max(0, gun.cd - dt); gun.missileCd = max(0, gun.missileCd - dt);
    if (!target) { turn(head, 0, gun.spec.slewDeg * .65, 6, dt); return; }
    mod.updateWorldMatrix(true, false);
    eye.set(0, .75, 0).applyMatrix4(mod.matrixWorld);
    escortPort.computeLeadAimPos(eye, target, slotSpeed[id], aim);
    if (id === 'agl') { const fly = eye.distanceTo(aim) / slotSpeed.agl; aim.y += 1.08 * fly * fly; } // 곡사 식이 모자라는 높이
    const { yaw } = bearing(mod, aim, head.position, 0), off = turn(head, yaw, gun.spec.slewDeg, 10, dt);
    if (abs(off) >= 9.5 * rad || gun.cd > 0) return;
    const missile = id === 'kashtan' && gun.missileCd <= 0;
    gun.cd = gun.spec.cd;
    escortPort.shooter = unit;
    try { fireSingleSecondary(mod, aim, missile); } finally { escortPort.shooter = undefined; }
    if (missile) gun.missileCd = target.isJet ? missileEvery.jet : missileEvery.other;
  }

  return {
    turned,
    step(unit, dt) {
      if (escortPort.clock >= unit.pickAt) { unit.pickAt = escortPort.clock + pickEvery; pick(unit); }
      for (let g = 0; g < unit.guns.length; g++) { const { target } = unit.guns[g]; if (target && (!target.alive || !target.root.visible || turned(target))) unit.guns[g].target = null; }
      aimCannon(unit, unit.guns[0], dt);
      aimSlot(unit, unit.guns[1], dt);
      aimMachineGun(unit, unit.guns[2], dt);
    },
  };
}
