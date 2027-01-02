// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
import { ReusePool } from '../reuse-pool.js';
import { CRUISE, LOB, OWN_LIMIT, WEAPON_CATALOG } from './catalog.js';

// 로켓은 다섯 자리에 모두 달고 쉬지 않고 쏴도 먼저 쏜 탄이 끝까지 난다.
// 가장 긴 비행은 사거리 끝에서 초속 72m로 멀어지는 전투기의 앞을 겨눈 7.2초다. 지상의 적에게는 길어야 4.3초다.
const rocketFlightS = 7.2;
const rockets = OWN_LIMIT * LOB.mlrs.shots * Math.ceil(rocketFlightS / WEAPON_CATALOG.mlrs.fireIntervalS);

// 순항미사일도 다섯 자리에 모두 달고 쉬지 않고 쏴도 가장 긴 비행(26초)의 탄이 남는다.
const cruise = (id, perShot = CRUISE[id].shots) => OWN_LIMIT * (Math.ceil(CRUISE.lifeS / WEAPON_CATALOG[id].fireIntervalS) + 1) * perShot;

// 적은 최대 24기다. 수명이 1.1초인 예광탄은 적 한 기당 20발 이상을 준비한다.
export const projectileCapacity = Object.freeze({
  main: 32, enemyShell: 64, grenade: 64, podMissile: 48,
  missile: 64, enemyRocket: 128, enemyTracer: 512, tracer: 192,
  losat: 16, mlrs: rockets, autocannon30: 96, mortar120: 24, flak20: 160,
  tomahawk: cruise('tomahawk'), locaas: cruise('locaas'), locaasDart: cruise('locaas', CRUISE.locaas.darts), harop: cruise('harop'),
});

/** 순항탄의 비행 상태를 처음으로 돌린다. 반복음 칸(`hum`)은 켜진 소리를 멈춰야 하므로 남긴다. */
function resetCruise(shot) {
  shot.phase = shot.phaseS = shot.lane = shot.orbit = shot.bornId = 0;
  shot.goal.set(0, 0, 0);
  if (shot.wing) shot.wing.scale.x = .05;
}

function forget(shot) {
  shot.grp.visible = false;
  shot.owner = shot.homingTarget = null;
  if (shot.family) resetCruise(shot);
}

// 포드 카메라가 발사 순서를 사용한다. splice의 결과 배열을 만들지 않는다.
function unlink(projectiles, index) {
  const shot = projectiles[index];
  for (let j = index + 1; j < projectiles.length; j++) projectiles[j - 1] = projectiles[j];
  projectiles.pop();
  forget(shot);
}

export function releaseProjectileAt(projectiles, index) {
  const shot = projectiles[index];
  unlink(projectiles, index);
  shot.pool.release(shot);
}

export function createProjectilePool(scene, projectiles, shapeFor, capacities = projectileCapacity) {
  const bins = new Map(), stock = [];
  let closed = false;
  function retire(oldest) {
    const i = projectiles.indexOf(oldest);
    if (i >= 0) unlink(projectiles, i);
    else forget(oldest);
  }
  function dispose() {
    if (closed) return;
    closed = true;
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const shot = projectiles[i];
      if (shot.pool === bins.get(shot.kind)) releaseProjectileAt(projectiles, i);
    }
    for (const shot of stock) {
      forget(shot);
      scene.remove(shot.grp);
    }
    bins.clear();
    stock.length = 0;
  }
  try {
    for (const [kind, size] of Object.entries(capacities)) {
      const shape = shapeFor(kind);
      let randoms = 0;
      shape.traverse(() => { randoms += 4; });
      const pool = new ReusePool(size, () => {
        const grp = shape.clone();
        grp.visible = false;
        const shot = {
          grp, kind, randoms, pool: null, vel: grp.position.clone(), fromEnemy: false, owner: null,
          age: 0, grav: 0, maxLife: 0, homingTarget: null, targetMode: 'both',
          prevTargetDist: null, speed: 0, nearest: Infinity, whizzed: false,
          family: CRUISE[kind] ? 'cruiseMissile' : null, phase: 0, phaseS: 0, lane: 0, orbit: 0, bornId: 0,
          goal: grp.position.clone(), wing: grp.getObjectByName?.('wing') ?? null, hum: { loop: null, lastAudio: 0, quiet: undefined },
        };
        stock.push(shot);
        scene.add(grp);
        return shot;
      }, retire);
      for (const shot of pool.items) shot.pool = pool;
      bins.set(kind, pool);
    }
  } catch (error) {
    dispose();
    throw error;
  }

  function fire(kind, pos, vel, fromEnemy, owner, grav, maxLife, homingTarget, targetMode, seeded) {
    const shot = bins.get(kind).dequeue();
    // 고정 시드로 기록한 주행은 복제 당시 UUID가 쓰던 난수도 같은 순서로 소비한다.
    if (seeded) for (let n = 0; n < shot.randoms; n++) Math.random();
    shot.grp.position.copy(pos);
    shot.grp.quaternion.identity();
    shot.vel.copy(vel);
    shot.fromEnemy = fromEnemy;
    shot.owner = owner;
    shot.grav = grav;
    shot.maxLife = maxLife;
    shot.homingTarget = homingTarget;
    shot.targetMode = targetMode;
    shot.age = 0;
    shot.prevTargetDist = null;
    shot.speed = vel.length();
    shot.nearest = Infinity;
    shot.whizzed = false;
    if (shot.family) resetCruise(shot);
    shot.grp.visible = true;
    projectiles.push(shot);
    return shot;
  }
  return { fire, dispose, inventory() {
    const result = {};
    for (const [kind, pool] of bins) result[kind] = pool.counts();
    return result;
  } };
}
