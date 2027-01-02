// 정본: [지도 전투](../../../design/BATTLE-CANON.md#전투-효과음과-불길)
// 화염방사기의 줄기와 땅에 남은 불.
import * as THREE from '../compat/three.js';
import { enemies } from '../enemies/assets.js';
import { damageEnemy, getEnemyAimPos } from '../enemies/combat.js';
import { apartFloors, roofAt, withinHeight } from '../enemies/floors.js';
import { FLAME, FLAME_FLIGHT, WEAPON_CATALOG } from '../weapons/catalog.js';
import { buildingsNear, damageBuilding, overBuilding, refBuildings } from '../world/buildings.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { flameStreams, groundFires, igniteGround, releaseFireAt, releaseFlameAt, spawnSprite } from './spawn.js';

const targetAt = new THREE.Vector3();
/** 땅 높이를 물을 때 상판을 보는 여유(game-map/src/battle/deck-gap.js 의 `underDeck`)와, 상판 윗면에서 이만큼 안이면 위로 치는 값(m). */
const deckReachM = 2, onTop = .25;

/** 줄기는 중력에 휘고 어두운 연기 없이 타다가, 닿은 자리에 불을 남긴다. */
export function stepFlames(dt) {
  for (let i = flameStreams.length - 1; i >= 0; i--) {
    const fs = flameStreams[i];
    fs.age += dt;
    if (fs.age >= fs.life) { releaseFlameAt(i); continue; }
    const u = fs.age / fs.life;
    fs.vel.multiplyScalar(Math.pow(FLAME_FLIGHT.drag, dt * 60));
    fs.vel.y -= FLAME_FLIGHT.gravity * dt;
    fs.pos.addScaledVector(fs.vel, dt);
    // 유효 사거리를 넘은 줄기는 거둔다. 쏜 뒤 선을 넘어 달아난 표적에게는 그 자리까지 간다.
    const rangeM = WEAPON_CATALOG.flamer.maxRangeM;
    if (fs.pos.distanceTo(fs.from) > (fs.target?.alive ? Math.max(rangeM, fs.from.distanceTo(fs.target.root.position)) : rangeM)) { releaseFlameAt(i); continue; }

    fs.emitAcc += dt;
    if (fs.emitAcc >= 0.028) {
      fs.emitAcc = 0;
      const colStart = u < 0.25 ? 0xfff0a8 : (u < 0.62 ? 0xff8c1a : 0xe03208);
      const colEnd   = u < 0.35 ? 0xff620e : 0x991604;
      spawnSprite({
        pos: fs.emitPos.copy(fs.pos).add(fs.offset.set((Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.25)),
        vel: fs.emitVel.copy(fs.vel).multiplyScalar(0.22).add(fs.offset.set((Math.random() - 0.5) * 1.4, 1.8 + Math.random() * 1.6, (Math.random() - 0.5) * 1.4)),
        color: colStart, colorEnd: colEnd,
        size0: 0.32 + u * 0.55,
        peakSize: 1.15 + u * 1.45,
        size1: 0.35 + u * 0.4,
        peakT: 0.30,
        life: 0.28 + Math.random() * 0.16,
        drag: 0.91, grav: 2.2, additive: true, opacity: 0.88 * (1 - u * 0.35),
        useCloud: true, rotVel: (Math.random() - 0.5) * 4.5
      });
    }

    // 이번 걸음을 시작한 높이. 이보다 `onTop` 넘게 위에 있는 상판은 바닥이 아니다.
    const fromY = fs.pos.y - fs.vel.y * dt;
    // Hit enemies (rapid incendiary DoT)
    let hitSomething = false, underside = false;
    for (let ei = 0; ei < enemies.length; ei++) {
      const en = enemies[ei];
      if (!en.alive) continue;
      getEnemyAimPos(en, targetAt);
      if (fs.pos.distanceTo(targetAt) <= en.radius + 1.6 && (en === fs.target || fs.from.distanceTo(en.root.position) <= rangeM)) {
        const dmg = en.kind === 'light' ? FLAME.light : (en.kind === 'heavy' ? FLAME.heavy : FLAME.air);
        damageEnemy(en, dmg, fs.pos);
        hitSomething = true;
        break;
      }
    }
    // Hit buildings
    if (!hitSomething && refBuildings.visible) {
      const nearby = buildingsNear(fs.pos.x, fs.pos.z, 2);
      for (let bi = 0; bi < nearby.length; bi++) {
        const b = nearby[bi];
        if (b.state !== 'intact') continue;
        if (overBuilding(b, fs.pos.x, fs.pos.z, 0.8) && withinHeight(b, fs.pos.x, fs.pos.z, fs.pos.y, 1.0, 0.6)) {
          damageBuilding(b, FLAME.building, fs.pos, fs.offset.copy(fs.vel).setY(0));
          hitSomething = true;
          underside = b.isDeck && fromY < roofAt(b, fs.pos.x, fs.pos.z) - onTop;
          break;
        }
      }
    }
    // Ground contact -> spawn lingering ground fire patch
    // 상판 밑의 불은 상판을 땅으로 보지 않고, 위에서 온 불은 상판에 앉는다.
    const flameGroundY = sampleTerrainHeight(fs.pos.x, fs.pos.z, fromY - deckReachM + onTop);
    if (hitSomething || fs.pos.y <= flameGroundY + 0.25) {
      const gx = fs.pos.x, gz = fs.pos.z;
      // 상판 아랫면에 맞은 불은 밑의 땅에 남는다.
      const gy = Math.max(flameGroundY + 0.15, underside || fs.pos.y <= flameGroundY + 0.25 ? flameGroundY + 0.15 : fs.pos.y);
      let merged = false;
      for (let gi = 0; gi < groundFires.length; gi++) {
        const gf = groundFires[gi];
        if (Math.hypot(gf.x - gx, gf.z - gz) < 2.2 && !apartFloors(gf.floor, flameGroundY)) {
          gf.life = Math.min(3.8, gf.life + 0.45);
          merged = true; break;
        }
      }
      if (!merged) igniteGround(gx, gy, gz, flameGroundY);
      releaseFlameAt(i);
    }
  }
}

/** 땅에 남은 불이 너울거리며 밟은 적을 태운다. */
export function stepGroundFires(dt) {
  for (let i = groundFires.length - 1; i >= 0; i--) {
    const gf = groundFires[i];
    gf.life -= dt;
    if (gf.life <= 0) { releaseFireAt(i); continue; }
    gf.acc += dt;
    if (gf.acc >= 0.11) {
      gf.acc = 0;
      const fade = Math.min(1, gf.life / 1.0);
      spawnSprite({
        pos: gf.emitPos.set(gf.x + (Math.random() - 0.5) * 1.3, gf.y + 0.15, gf.z + (Math.random() - 0.5) * 1.3),
        vel: gf.emitVel.set((Math.random() - 0.5) * 0.8, 2.2 + Math.random() * 1.8, (Math.random() - 0.5) * 0.8),
        color: Math.random() < 0.4 ? 0xffe074 : 0xff6a14, colorEnd: 0xb81d06,
        size0: 0.45 * fade, peakSize: (1.35 + Math.random() * 0.65) * fade, size1: 0.25 * fade, peakT: 0.32,
        life: 0.42 + Math.random() * 0.22,
        drag: 0.94, grav: 1.6, additive: true, opacity: 0.82 * fade,
        useCloud: true, rotVel: (Math.random() - 0.5) * 2.5
      });
    }
    gf.dmgAcc += dt;
    if (gf.dmgAcc >= 0.25) {
      gf.dmgAcc = 0;
      for (let ei = 0; ei < enemies.length; ei++) {
        const en = enemies[ei];
        if (!en.alive || en.kind === 'air' || apartFloors(en.root.position.y, gf.floor)) continue;
        if (Math.hypot(en.root.position.x - gf.x, en.root.position.z - gf.z) <= en.radius + FLAME.ground.reachM) {
          damageEnemy(en, en.kind === 'light' ? FLAME.ground.light : FLAME.ground.other, gf.emitPos.set(gf.x, gf.y + 0.5, gf.z));
        }
      }
    }
  }
}
