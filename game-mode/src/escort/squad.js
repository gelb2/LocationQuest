// 정본: [호위전차](../../../design/BATTLE-CANON.md#호위전차)
// 호위전차 네 대의 투입, 교전, 체력. 부서질 때까지 함께 싸운다. 모양과 강하는 밖에서 받는다.
import { escortRoads, marchField } from './march/road-port.js';
import { escortPort } from './escort-port.js';
import * as THREE from '../compat/three.js';
import { rockPitch, rockRoll, rollPull, settleRock } from '../tank/rock.js';
import { cannon, createGunnery, makeGuns } from './fire.js';
import { body, feet } from './march/rules.js';
import { createMarch } from './move.js';

/** 차례와 부포. 방향은 지도의 북·서·동·남이다(x 는 동쪽, z 는 남쪽). */
export const escortSeats = [
  { weapon: 'agl', x: 0, z: -1 },
  { weapon: 'kashtan', x: -1, z: 0 },
  { weapon: 'cram', x: 1, z: 0 },
  { weapon: 'hmg', x: 0, z: 1 },
];
export const escortRules = Object.freeze({
  hp: 1740, aimY: 1.7,
  harm: Object.freeze({ enemyShell: 58, enemyRocket: 20, enemyTracer: 2 }), // 건물이 받는 피해와 같은 값
  bomb: Object.freeze({ hit: 85, reach: 14.5 }),   // 폭탄이 지상 적에게 주는 피해와 같은 식: hit × (1 - 거리 / 16)
  crash: Object.freeze({ hit: 85, reach: 8.5 }),   // 떨어지는 헬기·전투기 잔해. 식은 폭탄과 같고 거리는 주포 스플래시와 같다
  switchAt: .8,                                    // 적은 다른 차가 지금 표적 거리의 0.8배 안에 들 때만 표적을 바꾼다
});
const spot = new THREE.Vector3(), seat = { at: new THREE.Vector3(), heading: 0 };

/**
 * 호위전차 부대. `shapes` 는 차례대로 네 대의 모양이다: `root, chassis, turretYaw, gunPitch, barrelGrp, auxMgHead, mgBarrelGrp, slotMod` 와
 * 있으면 쓰는 `roll(왼쪽, 오른쪽)`. `launch(차례 목록)` 은 강하를 시작하고, 못 하면 false 를 돌려준다. 출격이 끝나면 `onReady` 를 부른다.
 * 부서지면 `soot` 을 1 로 적고 다시 부를 때 0 으로 되돌린다. `idle(shape, dt)` 는 조준과 무관한 움직임(레이더, 반동, 해치)이다.
 */
export function createEscort({ shapes, launch, idle, tank, enemies, policy }) {
  const units = shapes.map((shape, index) => ({
    escort: true, index, post: escortSeats[index], shape, root: shape.root, slot: shape.slotMod,
    turretGrp: shape.turretYaw, turretX: shape.turretYaw.position.x, turretY: shape.turretYaw.position.y, turretZ: shape.turretYaw.position.z,
    kind: 'heavy', state: 'idle', live: false, alive: false, hp: 0, maxHp: escortRules.hp,
    aimY: escortRules.aimY, radius: body.round, hits: cannon, hullRock: 0, rollAng: 0, rollVel: 0, fall: 0, fellAt: -9, deckY: NaN,
    guns: makeGuns(escortSeats[index].weapon, index), pickAt: 0, mgLift: 0,
    way: 'wait', goalX: 0, goalZ: 0, step: 0, road: null, roadAt: 0, roadLong: 0, roadX: 0, roadY: 0, roadZ: 0, left: 0, apart: false, drop: false, cut: false, thinkAt: 0, forceUntil: 0, chasing: false,
    shapeOf: null, reformAt: 0, reach: 16, aside: 0, gait: 1, swung: 0,
    feet, wade: false, ashore: false, ford: escortRoads.createFord(),
    speed: 0, vx: 0, vz: 0, markAt: 0, markX: 0, markZ: 0, pushing: -9, lostFor: 0,
  }));
  const march = createMarch({ field: marchField, tank, enemies, units, policy }), gunnery = createGunnery({ enemies, units });
  const missing = [];
  let returnAt = 0; // 복구한 기체의 자리를 다시 찾을 시각

  /** 쏘거나 떨어진 차체를 우리 전차와 같은 식으로 흔든다. */
  function sway(unit, dt) {
    const { chassis, turretYaw } = unit.shape, yaw = turretYaw.rotation.y;
    unit.rollVel += rollPull(0, unit.rollAng, unit.rollVel) * dt;
    unit.rollAng += unit.rollVel * dt;
    unit.hullRock = settleRock(unit.hullRock, dt);
    chassis.rotation.x = rockPitch(unit.hullRock, yaw);
    chassis.rotation.z = rockRoll(unit.hullRock, yaw) + unit.rollAng;
  }
  /** 부서진 차체를 잔해 목록에서 뺀다. */
  function clean(unit) {
    const { root, turretGrp } = unit;
    if (unit.state === 'wreck') {
      escortPort.releaseWrecks(owned => owned === root || owned === turretGrp);
      turretGrp.position.set(unit.turretX, unit.turretY, unit.turretZ);
      turretGrp.quaternion.identity();
      turretGrp.scale.setScalar(1);
      turretGrp.visible = true;
      unit.shape.soot = 0;
    }
    unit.state = 'idle';
    root.visible = false;
  }
  /** 호위전차를 부른다. 살아 있는 기체는 채우고 모자라는 수만 내려보낸다. 강하를 시작하지 못하거나 채울 기체도 모자란 기체도 없으면 false 다. */
  function deployEscort() {
    missing.length = 0;
    for (let i = 0; i < units.length; i++) if (!units[i].live && units[i].state !== 'drop' && units[i].state !== 'return') missing.push(i);
    if (missing.length) {
      for (let i = 0; i < missing.length; i++) clean(units[missing[i]]);
      for (let i = 0; i < missing.length; i++) units[missing[i]].state = 'drop';
      if (launch(missing) === false) {
        for (let i = 0; i < missing.length; i++) units[missing[i]].state = 'idle';
        return false;
      }
      escortPort.stats.escort.sent += missing.length;
    }
    let filled = missing.length > 0;
    for (let i = 0; i < units.length; i++) if (units[i].live || units[i].state === 'return') { units[i].hp = units[i].maxHp; filled = true; }
    return filled;
  }
  /** 컨테이너에서 나와 싸울 수 있게 된 순간. */
  function onReady(index, position, heading) {
    const unit = units[index];
    if (unit.state !== 'drop') return;
    unit.hp = unit.maxHp;
    enter(unit, position, heading);
  }
  function enter(unit, position, heading) {
    const { root, index } = unit, { clock } = escortPort;
    root.position.copy(position);
    root.rotation.set(0, heading, 0);
    root.visible = true;
    unit.live = unit.alive = true;
    unit.state = 'fight';
    unit.way = 'wait'; unit.road = null; unit.chasing = unit.wade = unit.ashore = false; escortRoads.restFord(unit.ford);
    unit.fall = unit.hullRock = unit.rollAng = unit.rollVel = unit.speed = unit.vx = unit.vz = unit.mgLift = unit.lostFor = 0;
    unit.roadAt = unit.forceUntil = unit.step = unit.reformAt = unit.aside = 0;
    unit.shapeOf = null; unit.reach = 16; unit.gait = 1; unit.deckY = NaN; unit.apart = unit.drop = unit.cut = false;
    unit.thinkAt = clock + index * .125; unit.pickAt = clock + index * .11;
    unit.markAt = clock; unit.markX = position.x; unit.markZ = position.z;
    for (let g = 0; g < unit.guns.length; g++) { unit.guns[g].target = unit.guns[g].skip = null; unit.guns[g].idle = 0; }
  }
  /** 싸움에서 뺀다. 이 기체가 잡은 표적과 이 기체를 노리던 적의 표적을 모두 놓는다. */
  function leaveFight(unit, state) {
    unit.live = unit.alive = false;
    escortRoads.restFord(unit.ford);
    unit.state = state;
    for (let g = 0; g < unit.guns.length; g++) unit.guns[g].target = unit.guns[g].skip = null;
    if (unit.slot) unit.slot.userData.target = null;
    for (let i = 0; i < enemies.length; i++) if (enemies[i].foe === unit) { enemies[i].foe = undefined; enemies[i].foeAt = undefined; }
  }
  function damage(unit, amount) {
    if (!unit.live) return;
    unit.hp = Math.max(0, unit.hp - amount);
    if (unit.hp > 0) return;
    const p = unit.root.position;
    leaveFight(unit, 'wreck');
    escortPort.stats.escort.lost++;
    escortPort.note('호위전차 격파당함', p);
    // 적 중전차와 같은 잔해다: 그을리고, 포탑이 날아가고, 차체가 기운다.
    unit.shape.soot = 1;
    escortPort.detachAndFlingTurret(unit, null, 1.15);
    unit.root.rotation.x += .06; unit.root.rotation.z -= .09;
    escortPort.knockOut(unit, p.y, .65, 8, 2.2);
    escortPort.spawnImpactExplosion(spot.set(p.x, p.y + .9, p.z), .92);
    escortPort.spawnWreckDebris(p, true);
  }
  function around(p, { hit, reach }, measure) {
    for (let i = 0; i < units.length; i++) {
      const q = units[i].root.position, flat = Math.hypot(q.x - p.x, q.z - p.z), away = measure ? measure(q.y, flat) : flat;
      if (units[i].live && away <= reach) damage(units[i], hit * (1 - away / 16));
    }
  }

  /** 복구한 기체를 우리 전차 둘레의 길에 세운다. 자리가 없으면 다음 때에 다시 찾는다. */
  function comeBack() {
    if (escortPort.clock < returnAt) return;
    returnAt = escortPort.clock + .5;
    for (let i = 0; i < units.length; i++) {
      const unit = units[i];
      if (unit.state === 'return' && march.stand(unit, seat)) enter(unit, seat.at, seat.heading);
    }
  }

  return {
    units, deployEscort, onReady,
    /** 화면을 다시 열 때 이어받을 차례대로의 체력. 부서졌거나 부르지 않은 기체는 0이고, 내려오던 기체는 다 찬 값이다. 자리를 적을 때만 부른다. */
    checkpoint: () => units.map(unit => unit.live || unit.state === 'return' ? unit.hp : unit.state === 'drop' ? unit.maxHp : 0),
    /** `checkpoint()` 의 기체를 남은 체력 그대로 다시 세운다. 우리 전차 둘레의 길을 받으면 선다. */
    restore(saved) {
      if (!Array.isArray(saved)) return;
      for (let i = 0; i < units.length; i++) {
        if (!(saved[i] > 0) || !Number.isFinite(saved[i]) || units[i].live) continue;
        clean(units[i]);
        units[i].state = 'return';
        units[i].hp = Math.min(units[i].maxHp, saved[i]);
      }
      returnAt = 0;
    },
    step(dt) {
      march.track(dt);
      comeBack();
      for (let i = 0; i < units.length; i++) {
        const unit = units[i];
        if (unit.state === 'wreck' && !unit.turretGrp.visible) unit.turretGrp.scale.setScalar(0); // 날아간 포탑은 차체보다 먼저 사라진다
        if (unit.state === 'wreck' && unit.shape.flashLife > 0) idle?.(unit.shape, dt); // 쏘던 순간 부서지면 남은 화염을 마저 끈다
        if (unit.live) march.step(unit, dt);
        if (unit.live || unit.state === 'wreck') sway(unit, dt);
        if (!unit.live) continue;
        idle?.(unit.shape, dt);
        gunnery.step(unit, dt);
      }
    },
    /** 적탄이 닿은 기체. 차체 크기의 상자로 본다. */
    at(p) {
      for (let i = 0; i < units.length; i++) {
        const unit = units[i];
        if (!unit.live) continue;
        const q = unit.root.position, dx = p.x - q.x, dz = p.z - q.z, dy = p.y - q.y;
        if (dy < .2 || dy > 3.8 || dx * dx + dz * dz > 25) continue;
        const s = Math.sin(unit.root.rotation.y), c = Math.cos(unit.root.rotation.y);
        if (Math.abs(dx * c - dz * s) <= 2.5 && Math.abs(dx * s + dz * c) <= 4.3) return unit;
      }
      return null;
    },
    struck(unit, kind) { damage(unit, escortRules.harm[kind] ?? escortRules.harm.enemyTracer); },
    /** 전투기의 폭탄. `measure(y, 수평 거리)` 는 터진 자리에서 기체까지의 거리고, 닿지 않으면 Infinity 다. */
    bombed(p, measure) { around(p, escortRules.bomb, measure); },
    /** 떨어진 헬기나 전투기의 잔해. */
    crashed(p) { around(p, escortRules.crash); },
    /** 적이 노릴 차(battle/enemy-target.js 의 규칙). 가까운 쪽이고, 우리 전차면 undefined 다. */
    target(kind, country, by) {
      if (!by?.root) return undefined;
      const p = by.root.position, t = tank.position, now = by.foe?.live ? by.foe : undefined;
      let least = Math.hypot(t.x - p.x, t.z - p.z), found;
      if (now) { found = now; least = Math.hypot(now.root.position.x - p.x, now.root.position.z - p.z); }
      const most = by.foeAt === undefined && !now ? 1 : escortRules.switchAt, held = least;
      if (now) { const away = Math.hypot(t.x - p.x, t.z - p.z); if (away < held * most) { least = away; found = undefined; } }
      for (let i = 0; i < units.length; i++) {
        if (!units[i].live || units[i] === now) continue;
        const q = units[i].root.position, away = Math.hypot(q.x - p.x, q.z - p.z);
        if (away < held * most && away < least) { least = away; found = units[i]; }
      }
      return found;
    },
    clear() {
      for (let i = 0; i < units.length; i++) { const was = units[i].state; leaveFight(units[i], was); clean(units[i]); }
      march.reset();
    },
  };
}
