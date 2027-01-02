// 정본: [지도 전투](../../../design/BATTLE-CANON.md#전투-효과음과-불길)
// 탄이 닿은 것을 찾고 그 결과를 낸다: 우리 전차, 호위전차, 적, 건물, 광고판, 땅.
import * as THREE from '../compat/three.js';
import { audio } from '../audio/index.js';
import { enemies } from '../enemies/assets.js';
import { damageEnemy, getEnemyAimPos } from '../enemies/combat.js';
import { field } from '../field/hook.js';
import { late } from '../late.js';
import { tankRoot } from '../tank/hull.js';
import { buildingDamageOf, CRUISE_PHASE, HITS, LOB, WEAPON_CATALOG } from '../weapons/catalog.js';
import { buildingGap, buildingsNear, damageBuilding, overBuilding, refBuildings } from '../world/buildings.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { spawnImpactExplosion, spawnSprite } from './spawn.js';

// 한 호출 안에서만 쓰는 좌표와 방향. 보관할 값은 발사체·입자 칸에 복사한다.
const targetAt = new THREE.Vector3(), hitPt = new THREE.Vector3(), bDir = new THREE.Vector3(), burstAt = new THREE.Vector3();
const sparkAt = new THREE.Vector3(), sparkVel = new THREE.Vector3(), scatter = new THREE.Vector3();
// 한 걸음에 지나온 선분. 점 `t` 는 `position - step * (1 - t)` 라서 `t = 1` 은 걸음 끝 그대로다.
const step = new THREE.Vector3(), probe = new THREE.Vector3(), stepEnd = new THREE.Vector3();
/** 벽·땅·호위전차를 찾는 걸음(m)과 닿은 자리를 좁히는 횟수. 벽은 여유 0.7m 를 양쪽에 더해 1.4m 보다 두껍다. */
const STRIDE = 1.35, HALVINGS = 6;
/** 전차나 적에 맞았을 때 터지는 자리. */
let impactT = 1;
const IMPACT_SCALE = { losat: .85, autocannon30: .3, mortar120: 1.25, locaasDart: .7, harop: 1.05 };
/** 이번 탄이 닿은 것. 탄마다 다시 채운다. */
const hit = { hitPlayer: false, hitEscort: null, directHitEnemy: null, directHitBuilding: null, hitBoard: false, hitGround: false, proxAirburst: false };
/** 이번 탄이 무엇에든 닿았는지. */
const touched = () => Boolean(hit.hitPlayer || hit.hitEscort || hit.directHitEnemy || hit.directHitBuilding || hit.hitBoard || hit.hitGround);
/** 겨눈 거리에서 터지는 시한신관 탄. 다른 탄은 수명이 끝나면 폭발 없이 사라진다. */
const timeFused = kind => Boolean(WEAPON_CATALOG[kind]?.tags.includes('airburst'));

/**
 * 탄이 무엇에 닿았거나 수명이 끝났으면 참이다. 이번 걸음의 선분에서 가장 먼저 닿은 것을 고르고,
 * 닿았으면 탄을 그 자리로 되돌린다.
 */
export function shotEnds(pr, dt) {
  hit.hitPlayer = hit.hitBoard = hit.hitGround = hit.proxAirburst = false;
  hit.hitEscort = hit.directHitEnemy = hit.directHitBuilding = null;
  // 순항탄은 급강하 전에는 아무것에도 부딪히지 않는다.
  if (pr.family && pr.phase !== CRUISE_PHASE.dive) return pr.age >= pr.maxLife;
  step.copy(pr.vel).multiplyScalar(dt); // flyShot 이 옮긴 만큼이다.
  // 곡사탄은 올라가는 동안 건물을 넘고, 산 표적을 문 순항탄은 건물과 광고판을 지난다.
  const locked = Boolean(pr.family && pr.homingTarget?.alive);
  const walls = refBuildings.visible && !locked && !(LOB[pr.kind] && pr.vel.y > 0);
  const unitT = pr.fromEnemy ? touchOurs(pr) : touchEnemy(pr);
  const solidT = firstSolid(pr, Math.min(1, unitT), walls);
  let t = 1;
  if (solidT < unitT) {
    t = solidT;
    hit.hitPlayer = hit.proxAirburst = false;
    hit.directHitEnemy = null;
    solidAt(pr, t, walls);
  } else if (unitT <= 1) {
    // 같은 자리면 전차와 적이 먼저다.
    t = impactT;
    hit.hitEscort = hit.directHitBuilding = null;
    probe.copy(pr.grp.position).addScaledVector(step, t - 1);
    hit.hitGround = onGround(probe);
  }
  // 지도의 거리에 선 광고판(game-map/src/battle/boards.js). 벽에 붙은 판은 상하기만 하고 포탄은 벽까지 간다.
  // 전차·적·벽·땅에 먼저 닿는 곳까지만 걸음을 줄여 넘기므로 그 뒤의 판은 보지 않는다.
  const end = Math.min(1, unitT, solidT);
  // 자리는 매번 걸음 끝에서 한 번에 구한다. 두 번에 나눠 옮기면 반올림 값이 달라진다.
  stepEnd.copy(pr.grp.position);
  pr.grp.position.addScaledVector(step, end - 1);
  const board = locked ? null : field.boards?.strike(pr, dt * end);
  if (typeof board === 'number') { // 포탄이 막힌 판. 값은 넘긴 걸음에서 판에 닿은 자리라 다른 것보다 앞이다.
    t = Math.min(1, end * board);
    hit.hitPlayer = hit.hitGround = hit.proxAirburst = false;
    hit.hitEscort = hit.directHitEnemy = hit.directHitBuilding = null;
    hit.hitBoard = true;
  } else hit.hitBoard = Boolean(board) && !hit.hitPlayer && !hit.hitEscort && !hit.directHitEnemy && !hit.directHitBuilding;
  pr.grp.position.copy(stepEnd).addScaledVector(step, t - 1);
  return touched() || pr.age >= pr.maxLife;
}

/** 선분이 `c` 를 둘러싼 반지름 `r` 의 공에 처음 닿는 `t`. 닿지 않으면 Infinity. */
function sphereEntry(pr, c, r) {
  const p = pr.grp.position;
  const ox = p.x - step.x - c.x, oy = p.y - step.y - c.y, oz = p.z - step.z - c.z;
  const a = step.lengthSq(), b = ox * step.x + oy * step.y + oz * step.z, k = ox * ox + oy * oy + oz * oz - r * r;
  if (k <= 0) return 0;
  const root = b * b - a * k;
  if (b >= 0 || root < 0) return Infinity;
  const t = (-b - Math.sqrt(root)) / a;
  return t <= 1 ? t : Infinity;
}

/** 우리 전차를 둘러싼 세운 원기둥(반지름 6.2m, 바닥에서 0.4~7.2m)에 처음 닿는 `t`. */
function touchOurs(pr) {
  const p = pr.grp.position, q = tankRoot.position;
  const ox = p.x - step.x - q.x, oz = p.z - step.z - q.z;
  const a = step.x * step.x + step.z * step.z, b = ox * step.x + oz * step.z, k = ox * ox + oz * oz - 6.2 * 6.2;
  let from = 0, to = 1;
  if (a === 0) { if (k > 0) return Infinity; }
  else {
    const root = b * b - a * k;
    if (root < 0) return Infinity;
    from = Math.max(from, (-b - Math.sqrt(root)) / a);
    to = Math.min(to, (-b + Math.sqrt(root)) / a);
  }
  const base = field.ready ? q.y : 0; // 원본은 지면이 0m 근처, 지도는 해발 높이다
  const y = p.y - step.y - base;
  if (step.y === 0) { if (y < 0.4 || y > 7.2) return Infinity; }
  else {
    const low = (0.4 - y) / step.y, high = (7.2 - y) / step.y;
    from = Math.max(from, Math.min(low, high));
    to = Math.min(to, Math.max(low, high));
  }
  if (from > to) return Infinity;
  hit.hitPlayer = true;
  return impactT = from;
}

/**
 * 가장 먼저 닿는 적과 그 `t`. 먼저 닿은 것은 여유를 더한 공으로 고르고, 터지는 자리는 몸체 반지름에 닿은 곳이다.
 * 몸체를 지나치지 않으면 가장 가까운 곳이고, 그 전에 걸음이 끝나면 걸음 끝이다.
 */
function touchEnemy(pr) {
  const isProxMissile = (pr.kind === 'podMissile' || pr.kind === 'missile');
  const hitPad = pr.kind === 'main' ? 1.8 : (isProxMissile ? 2.4 : 1.4);
  let first = Infinity, struck = null, fused = null;
  for (let ei = 0; ei < enemies.length; ei++) {
    const en = enemies[ei];
    if (!en.alive || !en.root.visible) continue;
    getEnemyAimPos(en, targetAt);
    const directR = en.radius + hitPad + (en.isJet && !isProxMissile ? 1.6 : 0);
    const entry = sphereEntry(pr, targetAt, directR);
    if (entry <= 1) {
      if (entry < first) { first = entry; struck = en; }
      continue;
    }
    // True Proximity-Fuse (근접신관) CPA Airburst for Pod Missiles & Kashtan SAMs
    if (isProxMissile && pr.age > 0.14) {
      const dNow = pr.grp.position.distanceTo(targetAt);
      const proxR = en.radius + (en.isJet ? 8.8 : (en.kind === 'air' ? 6.0 : 3.6));
      if (dNow <= proxR) {
        if (en === pr.homingTarget) {
          if (pr.prevTargetDist !== null && dNow > pr.prevTargetDist) fused ??= en;
          pr.prevTargetDist = dNow;
        } else if (dNow <= proxR * 0.72) fused ??= en;
      }
    }
  }
  if (struck) {
    hit.directHitEnemy = struck;
    getEnemyAimPos(struck, targetAt);
    impactT = bodyT(pr, targetAt, struck.radius, first);
    return first;
  }
  if (!fused) return Infinity;
  hit.directHitEnemy = fused;
  hit.proxAirburst = true;
  return impactT = 1;
}

function bodyT(pr, c, r, contact) {
  let t = sphereEntry(pr, c, r);
  if (t === Infinity) {
    const p = pr.grp.position, a = step.lengthSq();
    t = a > 0 ? ((c.x - p.x) * step.x + (c.y - p.y) * step.y + (c.z - p.z) * step.z) / a + 1 : 1;
  }
  return Math.min(1, Math.max(contact, t));
}

const onGround = p => p.y <= sampleTerrainHeight(p.x, p.z, p.y) + 0.22;

/** 선분의 점 `t` 에 있는 호위전차, 건물, 땅을 `hit` 에 적는다. 하나라도 있으면 참이다. */
function solidAt(pr, t, walls) {
  probe.copy(pr.grp.position).addScaledVector(step, t - 1);
  hit.hitEscort = pr.fromEnemy ? field.squad?.at(probe) ?? null : null;
  hit.directHitBuilding = walls && !hit.hitEscort ? buildingAt(probe) : null;
  hit.hitGround = onGround(probe);
  return Boolean(hit.hitEscort || hit.directHitBuilding || hit.hitGround);
}

/** `limit` 까지에서 처음 단단한 것에 닿는 `t`. 없으면 Infinity. 걸음의 시작점은 보지 않는다. */
function firstSolid(pr, limit, walls) {
  if (limit <= 0) return Infinity;
  const n = Math.max(1, Math.ceil(step.length() * limit / STRIDE));
  for (let i = 1; i <= n; i++) {
    let high = limit * i / n;
    if (!solidAt(pr, high, walls)) continue;
    let low = limit * (i - 1) / n;
    for (let k = 0; k < HALVINGS; k++) {
      const middle = (low + high) / 2;
      if (solidAt(pr, middle, walls)) high = middle; else low = middle;
    }
    return high;
  }
  return Infinity;
}

function buildingAt(p) {
  const nearby = buildingsNear(p.x, p.z, 2);
  for (let bi = 0; bi < nearby.length; bi++) {
    const b = nearby[bi];
    if (b.state !== 'intact') continue;
    if (overBuilding(b, p.x, p.z, 0.7) && p.y >= b.baseY - 1.5 && p.y <= b.baseY + b.h + 0.8) return b;
  }
  return null;
}

/** 방금 `shotEnds` 가 찾은 것에 피해와 폭발을 낸다. 닿은 것 없이 수명이 끝난 탄은 시한신관만 터진다. */
export function strikeWith(pr) {
  hitPt.copy(pr.grp.position);
  const lent = pr.kind === 'main' ? pr.owner?.hits : undefined; // 호위전차 주포의 피해(escort/fire.js)
  if (field.ready) field.onHit(pr, hit);
  if (!touched() && !timeFused(pr.kind)) return;
  const bullet = pr.kind === 'tracer' || pr.kind === 'enemyTracer';
  if (bullet && hit.directHitEnemy) audio.playBulletHit('metal', hitPt);
  else if (bullet && hit.hitGround && !hit.hitPlayer && !hit.hitEscort && !hit.directHitBuilding) audio.playBulletHit('ground', hitPt);
  bDir.copy(pr.vel).setY(0);
  if (hit.hitPlayer || hit.hitEscort) sparkArmour(pr);
  if (hit.directHitEnemy) {
    // 적이 쏜 탄은 적을 맞히지 않으므로 목록에 없는 종류는 기관총탄으로 센다.
    const by = lent ?? HITS[pr.kind] ?? HITS.tracer;
    damageEnemy(hit.directHitEnemy, hit.directHitEnemy.isJet ? by.jetDamage : by.damage, hitPt);
  }
  if (hit.directHitBuilding) damageBuilding(hit.directHitBuilding, buildingDamageOf(pr), hitPt, bDir);
  if (!pr.fromEnemy && (lent ?? HITS[pr.kind])?.splashRadiusM > 0) {
    splash(pr, lent);
    burst(pr);
  } else if (pr.fromEnemy && !hit.hitPlayer && !hit.hitEscort && (pr.kind === 'enemyShell' || pr.kind === 'enemyRocket')) {
    explode(pr.kind === 'enemyShell' ? 0.58 : 0.44);
  }
}

const explode = (scale, silent) => spawnImpactExplosion(burstAt.set(hitPt.x, Math.max(0.1, hitPt.y), hitPt.z), scale, silent);

/** 우리 전차나 호위전차의 장갑에서 튀는 불꽃. */
function sparkArmour(pr) {
  const isHeavyHit = pr.kind === 'enemyShell' || pr.kind === 'enemyRocket';
  const nSparks = isHeavyHit ? 14 : 5;
  for (let si = 0; si < nSparks; si++) {
    spawnSprite({
      pos: sparkAt.copy(hitPt),
      vel: sparkVel.copy(pr.vel).normalize().multiplyScalar(-6 - Math.random() * 10).add(scatter.set((Math.random() - 0.5) * 14, 3 + Math.random() * 8, (Math.random() - 0.5) * 14)),
      color: si % 2 === 0 ? 0xfff0b0 : 0xff942e,
      size0: isHeavyHit ? 0.36 : 0.20, size1: 0.04, life: 0.26 + Math.random() * 0.28,
      drag: 0.95, grav: -20, additive: true, opacity: 1.0
    });
  }
  if (isHeavyHit) {
    spawnSprite({ pos: sparkAt.copy(hitPt), vel: sparkVel.set(0, 1.2, 0), color: 0xffb347, size0: 1.4, size1: 3.4, life: 0.22, additive: true, opacity: 0.9 });
    spawnSprite({ pos: sparkAt.copy(hitPt), vel: sparkVel.set((Math.random() - 0.5) * 2, 2.2, (Math.random() - 0.5) * 2), color: 0x4b4844, size0: 1.0, size1: 3.8, life: field.ready ? 2.4 : 1.1, drag: 0.93, grav: 0.6, opacity: 0.45, useCloud: true });
    if (hit.hitPlayer) {
      late.hullRock = Math.min(0.06, late.hullRock + 0.012);
      late.camShake = Math.min(0.35, late.camShake + 0.08);
    }
  }
  if (hit.hitEscort) { audio.playArmorRicochet(isHeavyHit, hitPt); field.squad.struck(hit.hitEscort, pr.kind); } else audio.playArmorRicochet(isHeavyHit);
}

/** 터진 자리 둘레의 적과 건물. */
function splash(pr, lent) {
  const { splashRadiusM: splashR, splash: splashDmg, falloffM, splashBuildingDamage, buildingFalloffM } = lent ?? HITS[pr.kind];
  enemies.forEach(en => {
    if (!en.alive || en === hit.directHitEnemy) return;
    getEnemyAimPos(en, targetAt);
    const d = hitPt.distanceTo(targetAt);
    if (d <= splashR) damageEnemy(en, falloffM ? splashDmg * (1 - d / falloffM) : splashDmg, hitPt);
  });
  if (refBuildings.visible && HITS[pr.kind].splashBuildingDamage) {
    buildingsNear(hitPt.x, hitPt.z, splashR + 3.0).forEach(b => {
      if (b.state !== 'intact' || b === hit.directHitBuilding) return;
      const d2 = buildingGap(b, hitPt.x, hitPt.z);
      if (d2 <= splashR + 3.0) damageBuilding(b, buildingFalloffM ? splashBuildingDamage * (1 - d2 / buildingFalloffM) : splashBuildingDamage, hitPt, bDir);
    });
  }
}

/** 우리 탄이 터지는 모양. */
function burst(pr) {
  if (pr.kind === 'main') {
    const ally = Boolean(pr.owner?.escort);
    explode(1.0, ally);
    if (ally) audio.playEscortImpact(burstAt);
  }
  else if (pr.kind === 'grenade') explode(0.42);
  else if (pr.kind === 'podMissile') {
    explode(hit.proxAirburst ? 0.92 : 0.78);
    if (hit.proxAirburst) {
      // Proximity-fuse mid-air fragmentation ring & shrapnel burst
      for (let sf = 0; sf < 12; sf++) {
        const a1 = Math.random() * Math.PI * 2, a2 = (Math.random() - 0.5) * Math.PI;
        const sp = 14 + Math.random() * 18;
        spawnSprite({
          pos: sparkAt.copy(hitPt),
          vel: sparkVel.set(Math.cos(a1) * Math.cos(a2) * sp, Math.sin(a2) * sp, Math.sin(a1) * Math.cos(a2) * sp),
          color: sf % 2 === 0 ? 0xfff6cc : 0xffaa38, size0: 0.36, size1: 0.05,
          life: 0.24 + Math.random() * 0.16, drag: 0.92, grav: -6, additive: true, opacity: 0.96
        });
      }
    }
  }
  else if (pr.kind === 'missile') explode(0.55);
  else if (pr.kind === 'tomahawk') {
    // 전투기 500lb 폭탄과 같은 크기의 폭발이다(enemies/jets.js).
    explode(1.42, true);
    audio.playNamed('CruiseImpact', burstAt);
    late.camShake = Math.max(late.camShake, .34);
  }
  else if (!late.airburst?.(pr.kind, hitPt)) explode(IMPACT_SCALE[pr.kind]);
}
