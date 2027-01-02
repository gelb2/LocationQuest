// 정본: [순항미사일](../../../design/BATTLE-CANON.md#순항미사일)
// 순항탄 네 종류(tomahawk, locaas, locaasDart, harop)의 비행: 상승, 순항, 선회, 급강하, 분열.
// 속도만 정하고 옮기는 일은 shot-flight.js 가 한다. 수치는 catalog.js 의 CRUISE 다.
import * as THREE from '../compat/three.js';
import { audio } from '../audio/index.js';
import { enemies } from '../enemies/assets.js';
import { getEnemyAimPos } from '../enemies/combat.js';
import { tankRoot } from '../tank/hull.js';
import { publish } from '../tank/state-port.js';
import { CRUISE, CRUISE_PHASE, WEAPON_CATALOG } from '../weapons/catalog.js';
import { matchesTargetMode, spawnProjectile } from '../weapons/guns.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { projectiles, spawnSprite } from './spawn.js';

const { climb: CLIMB, cruise: CRUISING, loiter: LOITER, dive: DIVE, split: SPLIT } = CRUISE_PHASE;

// 급강하를 시작하는 수평 거리와 높이의 비(수직에서 10도).
const DIVE_CONE = Math.tan(Math.PI / 18);
const RANK = { heavy: 0, light: 1, air: 2 };

// 한 호출 안에서만 쓰는 좌표와 방향. 보관할 값은 발사체 칸에 복사한다.
const targetAt = new THREE.Vector3(), want = new THREE.Vector3(), heading = new THREE.Vector3(), point = new THREE.Vector3();
const puffAt = new THREE.Vector3(), puffVel = new THREE.Vector3(), launch = new THREE.Vector3();

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const groundAt = p => sampleTerrainHeight(p.x, p.z);

function setPhase(pr, phase) {
  pr.phase = phase;
  pr.phaseS = 0;
}

/** 쏜 직후의 탄에 겨눈 곳과 표적, 선회 자리를 적는다. */
export function armCruise(pr, goal, target, lane) {
  pr.goal.copy(goal);
  pr.lane = lane;
  // HAROP 은 겨눈 적을 바로 치지 않고 전차 둘레에서 위협을 기다린다.
  pr.homingTarget = pr.kind === 'harop' ? null : target ?? null;
  let born = 0;
  for (let i = 0; i < enemies.length; i++) born = Math.max(born, enemies[i].id);
  pr.bornId = born;
}

function valid(en, pr) {
  return en.alive && en.root.visible && matchesTargetMode(pr.targetMode, en);
}

/** 이 적을 문 순항탄의 수. */
function claims(en) {
  let n = 0;
  for (let i = 0; i < projectiles.length; i++) if (projectiles[i].family && projectiles[i].homingTarget === en) n++;
  return n;
}

/** 아르고스를 치는 위협: 발사 뒤에 나온 적이거나 쏜 탄이 날고 있는 적이 HAROP 의 사거리 안에 있다. */
function threat(en, pr) {
  getEnemyAimPos(en, targetAt);
  if (flat(targetAt, tankRoot.position) > WEAPON_CATALOG.harop.maxRangeM) return false;
  if (en.id > pr.bornId) return true;
  for (let i = 0; i < projectiles.length; i++) if (projectiles[i].fromEnemy && projectiles[i].owner === en) return true;
  return false;
}

/** 순항탄이 가장 적게 문 적, 같으면 (자탄을 나눌 때는 중전차부터) 가까운 적. */
function pick(pr, heavyFirst, threatsOnly) {
  let best = null, bestClaims = Infinity, bestRank = Infinity, bestD = Infinity;
  for (let i = 0; i < enemies.length; i++) {
    const en = enemies[i];
    if (!valid(en, pr) || (threatsOnly && !threat(en, pr))) continue;
    const n = claims(en), rank = heavyFirst ? RANK[en.kind] ?? 1 : 0;
    getEnemyAimPos(en, targetAt);
    const d = targetAt.distanceToSquared(pr.grp.position);
    if (n > bestClaims || (n === bestClaims && (rank > bestRank || (rank === bestRank && d >= bestD)))) continue;
    best = en; bestClaims = n; bestRank = rank; bestD = d;
  }
  return best;
}

/** 표적이 죽었으면 다른 적으로 바꾸고, 산 표적의 좌표를 적어 둔다. */
function retarget(pr) {
  let lost = false;
  if (pr.homingTarget && !valid(pr.homingTarget, pr)) {
    pr.homingTarget = null;
    lost = true;
  }
  if (!pr.homingTarget && (lost || pr.kind !== 'harop')) {
    // 표적 없이 떨어지는 탄은 새 적이 생기면 문다. HAROP 은 사거리 안의 위협만 문다.
    const harop = pr.kind === 'harop';
    pr.homingTarget = pick(pr, false, harop);
    if (pr.homingTarget && pr.phase === DIVE && !harop) {
      getEnemyAimPos(pr.homingTarget, targetAt);
      if (flat(targetAt, pr.grp.position) > (pr.grp.position.y - targetAt.y) * .7) setPhase(pr, CRUISING);
    }
    // 급강하 중에 표적을 잃으면 다시 올라 선회한다. HAROP 은 낮게 내려온 뒤에도 올라간다.
    if (!pr.homingTarget && lost && pr.phase === DIVE && (harop || pr.grp.position.y - groundAt(pr.grp.position) > 25)) setPhase(pr, LOITER);
  }
  if (pr.homingTarget) getEnemyAimPos(pr.homingTarget, pr.goal);
}

/** 모체를 자탄 다섯으로 가른다. 모체는 update.js 가 폭발 없이 거둔다. */
function split(mother) {
  mother.homingTarget = null;
  setPhase(mother, SPLIT);
  audio.playNamed('LocaasSplit', mother.grp.position);
  const { darts } = CRUISE.locaas, { cruise } = CRUISE.locaasDart;
  const yaw = Math.atan2(mother.vel.x, mother.vel.z);
  for (let k = 0; k < darts; k++) {
    const angle = yaw + (k - (darts - 1) / 2) * .63;
    launch.set(Math.sin(angle) * cruise, 4, Math.cos(angle) * cruise);
    const dart = spawnProjectile({ pos: mother.grp.position, vel: launch, kind: 'locaasDart', targetMode: mother.targetMode, owner: mother.owner });
    dart.age = mother.age;
    dart.phase = CRUISING;
    dart.lane = k;
    dart.goal.copy(mother.goal);
    dart.homingTarget = pick(dart, true, false);
    if (dart.homingTarget) getEnemyAimPos(dart.homingTarget, dart.goal);
  }
}

function dive(pr) {
  setPhase(pr, DIVE);
  if (pr.kind === 'tomahawk') audio.playNamed('CruiseDive', pr.grp.position);
}

/** 체공 한도를 넘긴 탄은 남은 적(HAROP 은 사거리 안의 위협)에게, 없으면 마지막 좌표에 떨어진다. */
function force(pr) {
  if (pr.kind === 'locaas') { split(pr); return; }
  if (!pr.homingTarget) pr.homingTarget = pick(pr, false, pr.kind === 'harop');
  if (pr.homingTarget) getEnemyAimPos(pr.homingTarget, pr.goal);
  dive(pr);
}

function climb(pr, table, dt) {
  const p = pr.grp.position;
  want.set(pr.goal.x - p.x, 0, pr.goal.z - p.z).normalize().multiplyScalar(.35);
  want.y = 1;
  heading.copy(pr.vel).normalize().lerp(want.normalize(), Math.min(1, dt * 3)).normalize();
  pr.vel.copy(heading).multiplyScalar(table.climb);
  if (p.y - groundAt(p) >= table.apexM) setPhase(pr, pr.homingTarget ? CRUISING : LOITER);
}

function cruiseTo(pr, table, dt) {
  const p = pr.grp.position;
  if (!pr.homingTarget) { setPhase(pr, LOITER); return; }
  // 자탄은 부채꼴로 벌어진 뒤에 표적 쪽으로 돈다.
  if (pr.kind === 'locaasDart' && pr.phaseS < .4) return;
  const d = flat(p, pr.goal);
  if (d <= Math.max((p.y - pr.goal.y) * DIVE_CONE, 6)) {
    if (pr.kind === 'locaas') split(pr); else dive(pr);
    return;
  }
  const now = Math.atan2(pr.vel.x, pr.vel.z);
  const off = Math.atan2(pr.goal.x - p.x, pr.goal.z - p.z) - now;
  const rate = table.cruise / table.turnM * (d < 2 * table.turnM ? 4 : 1) * dt;
  const turned = now + THREE.MathUtils.clamp(Math.atan2(Math.sin(off), Math.cos(off)), -rate, rate);
  // 자탄은 갈라진 높이를 지킨다.
  const vy = table.apexM ? THREE.MathUtils.clamp((groundAt(p) + table.apexM - p.y) * 2, -table.cruise * .5, table.cruise * .5) : pr.vel.y * .9;
  pr.vel.set(Math.sin(turned) * table.cruise, vy, Math.cos(turned) * table.cruise);
}

function loiter(pr, table, dt) {
  const harop = pr.kind === 'harop';
  const found = pr.homingTarget ?? pick(pr, false, harop);
  if (found) {
    pr.homingTarget = found;
    getEnemyAimPos(found, pr.goal);
    if (harop) dive(pr); else setPhase(pr, CRUISING);
    return;
  }
  const p = pr.grp.position, center = harop ? tankRoot.position : pr.goal;
  pr.orbit += table.cruise / table.turnM * dt;
  const angle = pr.orbit + pr.lane * Math.PI * 2 / 3;
  const y = table.apexM ? groundAt(center) + table.apexM : Math.max(p.y, groundAt(p) + 40);
  point.set(center.x + Math.sin(angle) * table.turnM, y, center.z + Math.cos(angle) * table.turnM);
  pr.vel.copy(point).sub(p).multiplyScalar(3).clampLength(0, table.cruise * 1.4);
}

function diveOn(pr, table, dt) {
  const p = pr.grp.position, [start, end] = table.dive;
  const speed = Math.min(end, start + (end - start) * pr.phaseS);
  want.copy(pr.goal).sub(p);
  const d = want.length(), across = Math.hypot(want.x, want.z);
  heading.copy(pr.vel).normalize();
  if (d < 12 && !pr.homingTarget) {
    // 표적 없이 떨어지는 탄은 지난 좌표로 되돌아가지 않고 그대로 땅에 닿는다.
    heading.y = Math.min(heading.y, -.5);
    heading.normalize();
  } else {
    // 표적이 45도보다 평평하게 보이면 높이를 지키며 다가간다.
    if (d > 12 && across > Math.max(-want.y, 0)) want.set(want.x, p.y - groundAt(p) < 15 ? across * .4 : 0, want.z);
    want.normalize();
    if (d < 12) heading.copy(want); else heading.lerp(want, Math.min(1, dt * 8)).normalize();
  }
  pr.vel.copy(heading).multiplyScalar(speed);
}

// 상승의 굵은 연기 기둥과 추진 불꽃. 전투가 쓰는 난수의 순서를 바꾸지 않게 나이로 흔든다.
function trail(pr, dt) {
  const age = pr.age + 1e-8, before = age - dt;
  const climbing = pr.phase === CLIMB, every = climbing ? .035 : .08;
  if (Math.floor(age / every) === Math.floor(before / every)) return;
  spawnSprite({ rocketTrail: true, pos: puffAt.copy(pr.grp.position), vel: puffVel.copy(pr.vel).multiplyScalar(-.08), color: 0xffc64a, size0: .9, size1: .2, life: .16, drag: .92, additive: true, opacity: .9 });
  if (!climbing) return;
  puffVel.set(Math.sin(age * 35) * 1.2, .5, Math.cos(age * 29) * 1.2);
  spawnSprite({ rocketTrail: true, pos: puffAt.copy(pr.grp.position), vel: puffVel, color: 0xd9dbd6, size0: 1.4, size1: 6.5, life: 1.8, drag: .92, grav: .3, opacity: .6, useCloud: true });
}

/** 한 걸음: 단계를 바꾸고 속도를 정한다. */
function flyCruise(pr, dt) {
  const table = CRUISE[pr.kind];
  pr.phaseS += dt;
  // 묶음 그리기는 자식의 `visible` 을 보지 않으므로 날개는 크기로 편다.
  if (pr.wing) pr.wing.scale.x = THREE.MathUtils.clamp((pr.age - CRUISE.wingS) / .25, .05, 1);
  retarget(pr);
  if (pr.phase !== DIVE && pr.age >= CRUISE.maxAloftS) force(pr);
  else if (pr.phase === CLIMB) climb(pr, table, dt);
  else if (pr.phase === CRUISING) cruiseTo(pr, table, dt);
  else if (pr.phase === LOITER) loiter(pr, table, dt);
  if (pr.phase === SPLIT) return;
  if (pr.phase === DIVE) diveOn(pr, table, dt);
  trail(pr, dt);
  // 자탄은 여럿이라 반복음을 내지 않는다.
  if (pr.kind !== 'locaasDart' && (pr.kind === 'harop' ? pr.phase !== CLIMB : pr.phase === CRUISING || pr.phase === LOITER)) {
    audio.playCruiseHum(pr.hum, pr.kind === 'harop' ? 'HaropLoiter_loop' : 'CruiseFly_loop', pr.grp.position);
  }
}

// 탄의 한 걸음(shot-flight.js)은 이 엔진을 다리로 부른다. 이 모듈은 field/player-load.js 가 올리고 armCruise 를 발사 포트에 끼운다.
publish('flyCruise', flyCruise);
