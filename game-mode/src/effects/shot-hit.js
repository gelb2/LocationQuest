// 정본: [지도 전투](../../../design/BATTLE-CANON.md#전투-효과음과-불길)
// 탄이 닿은 것을 찾고 그 결과를 낸다: 우리 전차, 호위전차, 적, 건물, 광고판, 땅.
import * as THREE from '../compat/three.js';
import { audio } from '../audio/index.js';
import { enemies } from '../enemies/assets.js';
import { damageEnemy, getEnemyAimPos } from '../enemies/combat.js';
import { field } from '../field/hook.js';
import { late } from '../late.js';
import { tankRoot } from '../tank/hull.js';
import { buildingDamageOf, HITS, LOB } from '../weapons/catalog.js';
import { buildingGap, buildingsNear, damageBuilding, overBuilding, refBuildings } from '../world/buildings.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { spawnImpactExplosion, spawnSprite } from './spawn.js';

// 한 호출 안에서만 쓰는 좌표와 방향. 보관할 값은 발사체·입자 칸에 복사한다.
const targetAt = new THREE.Vector3(), hitPt = new THREE.Vector3(), bDir = new THREE.Vector3(), burstAt = new THREE.Vector3();
const sparkAt = new THREE.Vector3(), sparkVel = new THREE.Vector3(), scatter = new THREE.Vector3();
const IMPACT_SCALE = { losat: .85, autocannon30: .3, mortar120: 1.25 };
/** 이번 탄이 닿은 것. 탄마다 다시 채운다. */
const hit = { hitPlayer: false, hitEscort: null, directHitEnemy: null, directHitBuilding: null, hitBoard: false, hitGround: false, proxAirburst: false };

/** 탄이 무엇에 닿았거나 수명이 끝났으면 참이다. */
export function shotEnds(pr, dt) {
  hit.hitPlayer = hit.hitBoard = hit.hitGround = hit.proxAirburst = false;
  hit.hitEscort = hit.directHitEnemy = hit.directHitBuilding = null;
  if (pr.fromEnemy) touchOurs(pr); else touchEnemy(pr);
  // 곡사탄은 올라가는 동안 건물을 넘는다.
  if (refBuildings.visible && !hit.directHitEnemy && !hit.hitPlayer && !hit.hitEscort && !(LOB[pr.kind] && pr.vel.y > 0)) touchBuilding(pr);
  const groundAtProj = sampleTerrainHeight(pr.grp.position.x, pr.grp.position.z, pr.grp.position.y);
  hit.hitGround = pr.grp.position.y <= groundAtProj + 0.22;
  // 지도의 거리에 선 광고판(game-map/src/battle/boards.js). 벽에 붙은 판은 상하기만 하고 포탄은 벽까지 간다.
  hit.hitBoard = !hit.hitPlayer && !hit.hitEscort && !hit.directHitEnemy && Boolean(field.boards?.strike(pr, dt)) && !hit.directHitBuilding;
  return Boolean(hit.hitPlayer || hit.hitEscort || hit.directHitEnemy || hit.directHitBuilding || hit.hitBoard || hit.hitGround || pr.age >= pr.maxLife);
}

function touchOurs(pr) {
  const dxP = pr.grp.position.x - tankRoot.position.x;
  const dzP = pr.grp.position.z - tankRoot.position.z;
  const yP = field.ready ? pr.grp.position.y - tankRoot.position.y : pr.grp.position.y; // 원본은 지면이 0m 근처, 지도는 해발 높이다
  if (Math.hypot(dxP, dzP) <= 6.2 && yP >= 0.4 && yP <= 7.2) {
    hit.hitPlayer = true;
  } else hit.hitEscort = field.squad?.at(pr.grp.position) ?? null;
}

function touchEnemy(pr) {
  const isProxMissile = (pr.kind === 'podMissile' || pr.kind === 'missile');
  const hitPad = pr.kind === 'main' ? 1.8 : (isProxMissile ? 2.4 : 1.4);
  for (let ei = 0; ei < enemies.length; ei++) {
    const en = enemies[ei];
    if (!en.alive || !en.root.visible) continue;
    getEnemyAimPos(en, targetAt);
    const dNow = pr.grp.position.distanceTo(targetAt);
    const directR = en.radius + hitPad + (en.isJet && !isProxMissile ? 1.6 : 0);
    if (dNow <= directR) {
      hit.directHitEnemy = en;
      break;
    }
    // True Proximity-Fuse (근접신관) CPA Airburst for Pod Missiles & Kashtan SAMs
    if (isProxMissile && pr.age > 0.14) {
      const proxR = en.radius + (en.isJet ? 8.8 : (en.kind === 'air' ? 6.0 : 3.6));
      if (dNow <= proxR) {
        if (en === pr.homingTarget) {
          if (pr.prevTargetDist !== null && dNow > pr.prevTargetDist) {
            hit.directHitEnemy = en;
            hit.proxAirburst = true;
            break;
          }
          pr.prevTargetDist = dNow;
        } else if (dNow <= proxR * 0.72) {
          hit.directHitEnemy = en;
          hit.proxAirburst = true;
          break;
        }
      }
    }
  }
}

function touchBuilding(pr) {
  const pp = pr.grp.position;
  const nearby = buildingsNear(pp.x, pp.z, 2);
  for (let bi = 0; bi < nearby.length; bi++) {
    const b = nearby[bi];
    if (b.state !== 'intact') continue;
    if (overBuilding(b, pp.x, pp.z, 0.7) && pp.y >= b.baseY - 1.5 && pp.y <= b.baseY + b.h + 0.8) {
      hit.directHitBuilding = b;
      break;
    }
  }
}

/** 방금 `shotEnds` 가 찾은 것에 피해와 폭발을 낸다. */
export function strikeWith(pr) {
  hitPt.copy(pr.grp.position);
  const lent = pr.kind === 'main' ? pr.owner?.hits : undefined; // 호위전차 주포의 피해(escort/fire.js)
  if (field.ready) field.onHit(pr, hit);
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
  const { splashRadiusM: splashR, splash: splashDmg } = lent ?? HITS[pr.kind];
  enemies.forEach(en => {
    if (!en.alive || en === hit.directHitEnemy) return;
    getEnemyAimPos(en, targetAt);
    if (hitPt.distanceTo(targetAt) <= splashR) damageEnemy(en, splashDmg, hitPt);
  });
  if (refBuildings.visible && HITS[pr.kind].splashBuildingDamage) {
    buildingsNear(hitPt.x, hitPt.z, splashR + 3.0).forEach(b => {
      if (b.state !== 'intact' || b === hit.directHitBuilding) return;
      const d2 = buildingGap(b, hitPt.x, hitPt.z);
      if (d2 <= splashR + 3.0) damageBuilding(b, (lent ?? HITS[pr.kind]).splashBuildingDamage, hitPt, bDir);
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
  else if (!late.airburst?.(pr.kind, hitPt)) explode(IMPACT_SCALE[pr.kind]);
}
