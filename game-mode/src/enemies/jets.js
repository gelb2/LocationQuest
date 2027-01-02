import { apartFloors, floorGap, roofAt, soffitAt, withinHeight } from './floors.js';
import { jetPath, jetPose, pulloutOver } from './jet-path.js';
import { rulePorts } from './rule-ports.js';

const _pose = { y: 0, pitch: 0, bank: 0, phase: '' };
const lead = { x: 0, y: 0, z: 0 };
const hitPos = { x: 0, y: 0, z: 0 }, blastDirection = { x: 0, y: 0, z: 0 };

/** 폭탄이 닿은 것을 찾는 걸음(m)과 닿은 자리를 좁히는 횟수. 탄의 값과 같다(effects/shot-hit.js). */
const BOMB_STRIDE = 1.35, BOMB_HALVINGS = 6;
/** `bombStops` 가 마지막으로 본 점의 건물. */
let struck = null;
/** 지금 터지는 폭탄의 층과, 벽에 맞았을 때의 높이. 벽이 아니면 높이를 보지 않는다. */
let blastFloor = 0, blastWallY = -Infinity;
/** 높이 `y`, 수평 `flat` 인 표적까지의 거리. 다른 층이면 닿지 않고, 벽에 맞은 폭발은 바닥 층 위로 솟은 만큼 더 멀다. */
const blastReach = (y, flat) => apartFloors(y, blastFloor, flat) ? Infinity : Math.hypot(flat, Math.max(0, blastWallY - y - floorGap));

export const freeFallBombs = [];
const jetFlares = [];

let stock, createPool;

export function configureOrdnance(factory) {
  createPool = factory;
}

export function prepareOrdnance() {
  const pool = createPool(freeFallBombs, jetFlares);
  stock = pool;
  return { inventory: pool.inventory, dispose() {
    if (stock === pool) stock = undefined;
    pool.dispose();
  } };
}
export function clearOrdnance() { stock?.clear(); }

const doorstep = { spawnPosition: { x: 0, y: 0, z: 0 } };
/** 아직 없는 전투기가 들어올 자리. 가까운 차를 고를 때 쓴다. */
function cameFrom(arrival, state) {
  if (!arrival) return undefined;
  const { x, z } = state.playerPosition(), toward = arrival.angle + Math.PI * 1.5;
  doorstep.spawnPosition.x = x - Math.cos(toward) * 155;
  doorstep.spawnPosition.z = z - Math.sin(toward) * 155;
  return doorstep;
}
/** 지도 전투의 피아식별 반전 중에는 지상군을 노린다(battle/enemy-target.js). 노릴 지상군이 없으면 뜨지 않는다. */
export function planFighterJetSortie(arrival, random = rulePorts.random, country, by) {
  const { state, targets, terrain } = rulePorts;
  const prey = targets.enemyTarget('jet', country, by ?? cameFrom(arrival, state));
  if (prey === null) return;
  const tgt = prey ? state.position(prey) : state.playerPosition();
  const sinT = Math.sin(state.playerYaw()), cosT = Math.cos(state.playerYaw());
  const travel = state.playerSpeed() * 1.35;
  const leadDist = Math.max(-14, Math.min(24, travel));
  if (prey?.escort) { lead.x = prey.vx; lead.z = prey.vz; }
  else if (prey) targets.velocity(prey, lead);
  const ahead = (arrival ? 155 : 245) / 72;
  const aimX = tgt.x + (prey ? lead.x * ahead : sinT * leadDist) + (random() - 0.5) * 8;
  const aimZ = tgt.z + (prey ? lead.z * ahead : cosT * leadDist) + (random() - 0.5) * 8;
  const aimY = terrain.heightAt(aimX, aimZ);

  let toward = random() * Math.PI * 2, pullout, found = false;
  const start = arrival ? 155 : -jetPath.start;
  for (let i = 0; i < (arrival ? 24 : 1); i++) {
    if (arrival) toward = arrival.angle + Math.PI * 1.5 + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI / 12;
    const x = Math.cos(toward), z = Math.sin(toward);
    pullout = pulloutOver(aimY, state.ready() ? terrain.skyline(aimX, aimZ, x, z) : -Infinity);
    if (!arrival || arrival.outside(aimX - x * start, jetPose(-start, pullout, 1, _pose).y, aimZ - z * start, 9)) { found = true; break; }
  }
  if (!found) return;
  const dirX = Math.cos(toward), dirZ = Math.sin(toward);
  const x = aimX - dirX * start, { y } = jetPose(-start, pullout, 1, _pose), z = aimZ - dirZ * start;
  return { x, y, z, aimX, aimY, aimZ, dirX, dirZ, pullout, start, prey: prey?.escort ? undefined : prey, foe: prey?.escort ? prey : undefined };
}

function setupJetSortiePass(e, initialDelay = 0, arrival) {
  const { state, flight, random } = rulePorts;
  const site = arrival?.site ?? planFighterJetSortie(arrival, random, e.country, e);
  if (!site) return false;
  const { x, y, z, aimX, aimY, aimZ, dirX, dirZ, pullout, start } = site;
  setPoint(e.jetDir, dirX, 0, dirZ);
  setPoint(e.jetAim, aimX, aimY, aimZ);
  e.jetProgress = -start;
  e.prey = site.prey;
  e.foe = site.foe; // 이번 강하에서 폭탄을 떨어뜨릴 호위전차
  e.jetPhase = initialDelay > 0 ? 'delay' : 'approach';
  e.jetTimer = initialDelay;
  e.jetSpeed = jetPath.speed;
  e.jetPulloutAlt = pullout;
  e.jetBombsLeft = 4;
  e.jetBombCd = 0;
  e.jetFlaresLeft = 3;
  e.mgBurstLeft = site.prey ? 10 : 0;
  e.mgShotCd = 0;
  e.jetFlareCd = 0;
  e.jetBankDir = random() < 0.5 ? -1 : 1;
  flight.resetPass(e);
  e.jetVaporCd = 0;
  flight.resetPayload(e);

  setPoint(state.position(e), x, y, z);
  state.setVisible(e, initialDelay <= 0);
  flight.shadow(e);
  return true;
}

function setPoint(p, x, y, z) {
  p.x = x; p.y = y; p.z = z;
}

export function spawnFighterJetSortie(initialDelay = 0, arrival) {
  const { state, flight, random } = rulePorts;
  if (!flight.hasRoom()) return;
  const site = arrival && (arrival.site ?? planFighterJetSortie(arrival, random, arrival.spec?.country));
  if (arrival && !site) return;
  const e = flight.takeJet(arrival?.spec);
  if (!e) return;
  e.kind = 'air';
  e.isJet = true;
  e.called = false;
  e.country = e.spec.country;
  e.name = e.spec.name;
  e.alive = true;
  e.crushLevel = 99;
  e.stationary = true;
  e.hp = 75;
  e.maxHp = 75;
  e.radius = 6.4 * flight.jetSize;
  e.aimY = 0.4 * flight.jetSize;
  e.trackDist = 0;
  e.barrelRecoil = 0;
  e.hullRock = 0;
  e.muzzleFlashLife = 0;
  e.mgFlashLife = 0;
  e.smokeTimer = 0;
  e.crushing = false;
  e.crushProgress = 0;
  e.crushSoundCd = 0;
  e.crushTwistSign = 1;
  e.mainFireCd = 99;
  e.mgBurstLeft = 0;
  e.mgShotCd = 0;
  e.mgBurstCd = 99;
  e.rocketCd = 99;
  e.rocketParity = 0;
  e.orbitAng = 0;
  e.orbitDist = 0;
  e.orbitAlt = 120;
  e.orbitSpd = 0;
  e.anchorX = 0;
  e.anchorZ = 0;
  if (!setupJetSortiePass(e, initialDelay, site && { site })) return;

  state.enemies.push(e);
  return e;
}

export function updateJetEnemy(e, dt) {
  const { state, flight, targets, random } = rulePorts;
  if (e.jetPhase === 'delay' || e.jetPhase === 'cooldown') {
    e.jetTimer -= dt;
    state.setVisible(e, false);
    flight.hideShadow(e);
    if (e.jetTimer <= 0 && state.fireEnabled()) {
      setupJetSortiePass(e, 0);
    }
    return;
  }

  state.setVisible(e, true);
  e.jetProgress += e.jetSpeed * dt;
  const p = e.jetProgress; // -245 -> 0 (target pass) -> +260 (egress)
  const wx = e.jetAim.x + e.jetDir.x * p;
  const wz = e.jetAim.z + e.jetDir.z * p;

  // 높이와 자세는 AS-03 과 함께 쓰는 길(jet-path.js)에서 읽는다. 솟구칠 때만 후연기가 길어진다.
  const { y: wy, pitch: pitchRad, bank: bankRad, phase } = jetPose(p, e.jetPulloutAlt, e.jetBankDir, _pose);
  e.jetPhase = phase;
  const abScale = phase === 'pullup' ? 1.45 + random() * 0.35 : 0.45;

  const position = state.position(e), invDt = 1 / Math.max(1e-4, dt);
  setPoint(e.jetVel, (wx - position.x) * invDt, (wy - position.y) * invDt, (wz - position.z) * invDt);
  setPoint(position, wx, wy, wz);

  const yaw = Math.atan2(e.jetDir.x, e.jetDir.z);
  flight.pose(e, pitchRad, bankRad, yaw, abScale, dt);
  flight.shadow(e, yaw);
  flight.pass(e, -p / e.jetSpeed);
  // 반전한 전투기는 폭탄을 떨어뜨리기 전에 목표를 기총으로 쓸고 지나간다. 탄과 발사 간격, 산포는 헬기의 기총과 같다.
  if (e.prey?.alive && e.mgBurstLeft > 0 && p >= -150 && p < -72) {
    e.mgShotCd -= dt;
    if (e.mgShotCd <= 0) {
      const first = e.mgBurstLeft === 10;
      e.mgBurstLeft--;
      e.mgShotCd = 0.10;
      flight.strafe(e, first);
    }
  }
  // Free-fall bomb ripple drop during dive (-68 .. -18)
  if (state.fireEnabled() && e.jetBombsLeft > 0 && p >= -72 && targets.attacking(e)) {
    e.jetBombCd -= dt;
    if (e.jetBombCd <= 0) {
      e.jetBombCd = 0.135;
      const idx = 4 - e.jetBombsLeft;
      e.jetBombsLeft--;
      flight.payload(e, idx);
      if (e.foe?.live) flight.countEscortBomb();
      if (idx === 0 || idx === 2) flight.whistle();
    }
  }

  // High-G pull-up defensive flares + wingtip condensation vapor
  if (e.jetPhase === 'pullup' && e.jetFlaresLeft > 0 && p > 4) {
    e.jetFlareCd -= dt;
    if (e.jetFlareCd <= 0) {
      e.jetFlareCd = 0.22;
      e.jetFlaresLeft--;
      flight.flare(e, e.jetFlaresLeft % 2 === 0 ? 1 : -1);
    }
  }

  e.jetVaporCd -= dt;
  if (e.jetVaporCd <= 0 && p > -120 && p < 140) {
    e.jetVaporCd = e.jetPhase === 'pullup' ? 0.025 : 0.055;
    flight.vapor(e, -1);
    flight.vapor(e, 1);
  }

  // Exit offscreen -> enter loiter cooldown before next sortie
  if (p > jetPath.end) {
    e.jetPhase = 'cooldown';
    e.jetTimer = state.attackDelay(14, 18.5, e.waveLevel, random());
    state.setVisible(e, false);
    flight.hideShadow(e);
  }
}

/** 그 점에서 폭탄이 건물이나 땅에 닿는지 본다. */
function bombStops(terrain, x, y, z) {
  struck = null;
  if (terrain.buildingsVisible()) {
    const nearby = terrain.buildingsNear(x, z, 2);
    for (let bi = 0; bi < nearby.length; bi++) {
      const b = nearby[bi];
      if (b.state !== 'intact') continue;
      if (terrain.overBuilding(b, x, z, 0.8) && withinHeight(b, x, z, y, 1.0, 0.8)) {
        struck = b; break;
      }
    }
  }
  return struck !== null || y <= terrain.heightAt(x, z, y) + 0.35;
}

/** 이번 걸음 (`sx`,`sy`,`sz`) 의 선분에서 처음 닿은 자리로 폭탄을 되돌린다. 닿은 것이 없으면 걸음 끝에 둔다. */
function stopBomb(terrain, pp, sx, sy, sz) {
  const n = Math.max(1, Math.ceil(Math.hypot(sx, sy, sz) / BOMB_STRIDE));
  for (let i = 1; i <= n; i++) {
    let high = i / n;
    if (!bombStops(terrain, pp.x - sx * (1 - high), pp.y - sy * (1 - high), pp.z - sz * (1 - high))) continue;
    let low = (i - 1) / n;
    for (let k = 0; k < BOMB_HALVINGS; k++) {
      const middle = (low + high) / 2;
      if (bombStops(terrain, pp.x - sx * (1 - middle), pp.y - sy * (1 - middle), pp.z - sz * (1 - middle))) high = middle; else low = middle;
    }
    pp.x -= sx * (1 - high); pp.y -= sy * (1 - high); pp.z -= sz * (1 - high);
    bombStops(terrain, pp.x, pp.y, pp.z);
    return;
  }
}

export function updateFreeFallBombsAndMarkers(dt) {
  const { state, terrain, flight } = rulePorts;
  // Update decoy flares
  for (let i = jetFlares.length - 1; i >= 0; i--) {
    const fl = jetFlares[i];
    fl.age += dt;
    if (fl.age >= fl.life) { stock.releaseFlare(fl); continue; }
    fl.vel.y -= 11.5 * dt;
    const drag = Math.pow(0.55, dt);
    fl.vel.x *= drag; fl.vel.y *= drag; fl.vel.z *= drag;
    fl.pos.x += fl.vel.x * dt; fl.pos.y += fl.vel.y * dt; fl.pos.z += fl.vel.z * dt;
    fl.emitCd -= dt;
    if (fl.emitCd <= 0) {
      fl.emitCd = 0.03;
      flight.flareTrail(fl);
    }
  }

  // Update ballistic free-fall iron bombs
  for (let i = freeFallBombs.length - 1; i >= 0; i--) {
    const fb = freeFallBombs[i];
    fb.age += dt;
    fb.vel.y -= 28.0 * dt;
    const pp = flight.bombPosition(fb);
    const sx = fb.vel.x * dt, sy = fb.vel.y * dt, sz = fb.vel.z * dt;
    pp.x += sx; pp.y += sy; pp.z += sz;
    flight.orient(fb);

    fb.smokeCd -= dt;
    if (fb.smokeCd <= 0) {
      fb.smokeCd = 0.035;
      flight.bombTrail(fb);
    }

    stopBomb(terrain, pp, sx, sy, sz);
    const hitBld = struck;
    const gy = terrain.heightAt(pp.x, pp.z, pp.y);
    if (hitBld || pp.y <= gy + 0.35 || fb.age > 8.0) {
      setPoint(hitPos, pp.x, Math.max(gy + 0.3, pp.y), pp.z);
      const blame = fb.owner?.prey ? 'iffSpoof' : undefined;
      // 터진 층. 지붕이나 상판에 떨어졌으면 그 윗면이고, 벽과 땅이면 그 자리의 땅이다.
      const roof = hitBld ? roofAt(hitBld, pp.x, pp.z) : gy;
      blastFloor = pp.y >= roof ? roof : gy;
      blastWallY = pp.y >= roof ? -Infinity : hitPos.y;
      stock.releaseBomb(fb);

      // Heavy 500lb free-fall bomb detonation!
      flight.explode(hitPos, 1.42);
      flight.shake(0.34);

      // Collateral destruction on Seoul buildings!
      if (terrain.buildingsVisible()) {
        setPoint(blastDirection, fb.vel.x, 0, fb.vel.z);
        if (hitBld) terrain.damageBuilding(hitBld, 320, hitPos, blastDirection);
        terrain.buildingsNear(hitPos.x, hitPos.z, 16).forEach(b => {
          if (b.state !== 'intact' || b === hitBld) return;
          const rise = Math.max(0, soffitAt(b, hitPos.x, hitPos.z) - hitPos.y, hitPos.y - roofAt(b, hitPos.x, hitPos.z));
          const d2 = Math.hypot(terrain.buildingGap(b, hitPos.x, hitPos.z), rise);
          if (d2 <= 15.5) terrain.damageBuilding(b, 220 * (1 - d2 / 18.0), hitPos, blastDirection);
        });
      }

      // Blast impact on HT-03 player hull (rocking + sparks + armor thud)
      const tank = state.playerPosition(), dPlayer = blastReach(tank.y, Math.hypot(hitPos.x - tank.x, hitPos.z - tank.z));
      if (dPlayer < 17.0) flight.playerImpact(1 - dPlayer / 17.0);

      // Collateral damage to nearby ground enemies too
      flight.setBlame(blame);
      state.enemies.forEach(en => {
        if (!en.alive || en.kind === 'air') return;
        const at = state.position(en), de = blastReach(at.y, Math.hypot(at.x - hitPos.x, at.z - hitPos.z));
        if (de <= 14.5) flight.damage(en, 85 * (1 - de / 16.0), hitPos);
      });
      flight.setBlame(undefined);
      if (!blame) flight.squadBombed(hitPos, blastReach);
    }
  }
}
