// 정본: [지도 전투](../../design/BATTLE-CANON.md#60프레임)
// 전투 한 걸음(game-mode/src/frame.js)을 난수를 고정해 돌리고 걸음마다 값을 적는다.
// 다시 적기: node verification/battle-frame/record.mjs
// 시안 화면과 도시 지도는 여는 주소에 따라 건물과 재고를 다르게 만들어 프로세스를 나눈다.
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import * as T from 'three';
import { loadGame } from '../../game-map/src/battle-game.fixture.mjs';

const dt = 1 / 60;
export const read = text => new Map(text.trimEnd().split('\n').map(line => [line.slice(0, line.indexOf(' |')), line]));

/** 두 화면의 장면을 함께 돌린 줄. */
export async function scenes() {
  const run = async world => (await promisify(execFile)(process.execPath, [fileURLToPath(import.meta.url), world], { maxBuffer: 1 << 24 })).stdout;
  return (await Promise.all(['시안', '지도'].map(run))).join('');
}

async function play(world) {
  const native = Math.random;
  let start = 7;
  Math.random = () => (start = start * 48271 % 2147483647) / 2147483647;
  const { game, mode, done } = await loadGame(world === '시안' ? '?seed=7' : '?battle&seed=7');
  const { field, late, tankRoot, chassisPivot, turretYaw, gunPitch, barrels, muzzleFlashes, radarRig, wheelMeshes, trackShoeMesh, enemies, projectiles, steeringPolicy, camera, sun, weaponModules } = game;
  const panel = await mode('ui/panel.js'), pointer = await mode('input/pointer.js'), { flameStreams, groundFires, shellCasings, vfxParticles } = await mode('effects/spawn.js'), { trackBandMaps } = await mode('tank/materials.js');
  const { enemySharedMuzzleLight, mainFcsLine } = await mode('enemies/assets.js'), { setMainAutoAim } = panel, { rawStock } = await mode('enemies/raw-stock.js');
  const { collapseBuilding, concreteDebris, destructibleBuildings, fallingTiers, fracturedChunks } = await mode('world/buildings.js'), { crushedWrecks } = await mode('enemies/assets.js'), { fireTurretMissilePod } = await mode('weapons/guns.js');
  done();
  game.prepareProjectiles(); game.prepareOrdnance(); game.prepareBattleEffects(null, true); rawStock();
  const quiet = () => {};
  let seed, draws, sounds, called, out = [];
  const say = [panel.telemetryEl, panel.fcsTelemetryEl, panel.lblYawEl, pointer.lblPitchEl, pointer.aimModeBadgeEl, pointer.reticleGunLblEl];
  const pose = o => [...o.position, o.rotation.x, o.rotation.y, o.rotation.z, ...o.scale, o.visible];

  /** 지금 전투에서 보이는 값 모두. */
  function* values() {
    yield* pose(tankRoot); yield* pose(chassisPivot); yield* pose(turretYaw); yield* pose(gunPitch); yield* pose(camera); yield* sun.position; yield radarRig.rotation.y;
    for (const b of barrels) yield [b.recoil, b.grp.position.z];
    for (const m of muzzleFlashes) yield [m.age, m.life, ...m.mesh.scale, m.mesh.material.opacity, m.mesh.material.color.getHex(), m.light.intensity];
    for (const w of wheelMeshes) yield w.mesh.rotation.x;
    yield [trackBandMaps.mapL.offset.y, trackBandMaps.nrmR.offset.y, ...trackShoeMesh.instanceMatrix.array.slice(0, 64)];
    for (const mod of weaponModules) { const u = mod.userData; yield [u.slot?.id, u.recoil, u.recoils, u.fireCd, u.missileCd, u.target?.id, u.head?.rotation.y, u.spinPart?.rotation.z, u.fcsLine?.visible]; }
    for (const e of enemies) { yield [e.id, e.kind, e.alive, e.hp, e.crushProgress, e.barrelRecoil, e.hullRock, e.muzzleFlashLife, e.mgFlashLife, e.smokeTimer, e.trackDist, e.mainFireCd, e.mgBurstCd, e.rocketCd]; yield* pose(e.root); for (const part of ['bodyPivot', 'turretGrp', 'chinGunGrp', 'mainRotor', 'upperRotor', 'tailRotor', 'barrelRecoilGrp', 'muzzleFlash', 'mgFlash', 'navStrobe', 'hpGroup', 'fill']) if (e[part]) yield* pose(e[part]); }
    for (const p of projectiles) yield [p.kind, p.fromEnemy, ...p.grp.position, ...p.vel ?? []];
    for (const p of vfxParticles) yield [...p.sp.position, p.sp.scale.x, p.sp.visible, p.sp.material.opacity, p.sp.material.rotation, p.sp.material.color.getHex()];
    for (const c of shellCasings) yield* pose(c.mesh);
    for (const f of flameStreams) yield [...f.pos, f.age];
    for (const f of groundFires) yield [f.x, f.y, f.z, f.life];
    for (const w of crushedWrecks) { yield* pose(w.root); yield [w.crashed, w.age]; }
    for (const b of destructibleBuildings) yield [b.state, b.hp, b.leanAngle, ...b.group.position];
    for (const t of fallingTiers) yield* pose(t.grp);
    for (const c of fracturedChunks) yield* pose(c.mesh);
    for (const d of concreteDebris) yield* pose(d.mesh);
    yield [vfxParticles.length, shellCasings.length, enemySharedMuzzleLight.intensity, ...enemySharedMuzzleLight.position, mainFcsLine.visible];
    for (const key of ['camYaw', 'camPitch', 'camDist', 'camShake', 'hullRock', 'targetYawDeg', 'targetPitchDeg', 'podMissileGauge', 'podRecoilPitch', 'podFireLock', 'hatchAngle', 'crushKillCount']) yield late[key];
    yield [late.mainTarget?.id, field.mainAligned, field.mainInRange, field.mainPitchBlocked, ...pointer.aimTargetWorld, ...pointer.gunImpactWorld];
    yield* pose(pointer.aimTargetRing); yield* pose(pointer.gunImpactRing);
    yield say.map(el => typeof el.textContent === 'string' ? el.textContent : ''); yield [pointer.reticleCamEl, pointer.reticleGunEl].map(el => [String(el.style.display), el.style.left, el.style.top].map(v => typeof v === 'string' ? v : ''));
    yield [steeringPolicy.vL, steeringPolicy.vR];
  }

  /** 장면 하나를 돌려 여섯 걸음마다 한 줄을 적는다. */
  function scene(name, seconds, prepare, each = quiet) {
    seed = 7; draws = 0; sounds = {}; called = {};
    Math.random = () => { draws++; return (seed = seed * 48271 % 2147483647) / 2147483647; };
    globalThis.heard = sound => { sounds[sound] = (sounds[sound] ?? 0) + 1; };
    game.clearAllEnemies();
    while (projectiles.length) game.releaseProjectileAt(projectiles, projectiles.length - 1);
    field.queue.clear();
    late.enemySeq = 1;
    Object.assign(panel.keys, { w: false, a: false, s: false, d: false });
    tankRoot.position.set(0, 0, 0); tankRoot.rotation.set(0, 0, 0); tankRoot.userData = {}; turretYaw.rotation.y = gunPitch.rotation.x = 0;
    steeringPolicy.reset();
    for (const mod of weaponModules) Object.assign(mod.userData, { target: null, fireCd: .3, missileCd: .5 });
    Object.assign(late, { enemyFireEnabled: true, stabilizerOn: true, mainTarget: null, camShake: 0, hullRock: 0, showFcsLines: true, aimMode: 'auto', freeLook: false, demoCruise: false, podMissileGauge: 1, hatchOpenTimer: .4 });
    camera.updateProjectionMatrix();
    prepare();
    for (let i = 1, n = Math.round(seconds / dt); i <= n; i++) {
      field.tick = i; field.clock = i * dt;
      field.queue.drain(field.clock);
      each(i);
      game.update(i * dt * 1000, dt);
      if (i % 6) continue;
      const hash = createHash('sha256').update(JSON.stringify([...values()], (_, value) => typeof value === 'number' && !Number.isFinite(value) ? String(value) : value)).digest('hex').slice(0, 12);
      const of = counts => Object.entries(counts).map(([key, count]) => key + count).join(' ');
      out.push(`${name} ${i} | ${hash} 난수 ${draws} 전차 ${tankRoot.position.x.toFixed(2)} ${tankRoot.position.y.toFixed(2)} ${tankRoot.position.z.toFixed(2)} 포탑 ${turretYaw.rotation.y.toFixed(3)} 적 ${enemies.filter(e => e.alive).length} 탄 ${projectiles.length} 입자 ${vfxParticles.length} 소리 ${of(sounds)} 부름 ${of(called)}`.trimEnd());
    }
    Math.random = native; delete globalThis.heard;
  }
  const add = (kind, x, z, more = {}) => { late.enemySeq++; return game.addEnemyInstance({ kind, x, y: kind === 'air' ? 17 : 0, z, stationary: true, orbitDist: 0, anchorX: x, anchorZ: z, ...more }); };

  if (world === '시안') {
  // 원본 시안 화면: 땅과 건물이 시안의 것이고 조종판과 조준 고리가 있다.
  scene('시안 자동 조준', 8, () => {
    field.ready = false; setMainAutoAim(true); pointer.mountAllSecondaryModules();
    add('heavy', 30, 40); add('light', -36, 30); add('air', 20, 60, { stationary: false, orbitDist: 24, orbitSpd: .4 }); add('light', 60, -30, { stationary: false, orbitDist: 14, orbitSpd: -.3 });
    late.enemySeq++; game.spawnFighterJetSortie(0);
  }, i => { panel.keys.w = i % 240 < 120; panel.keys.a = i % 240 > 90 && i % 240 < 150; });
  scene('시안 손 조준', 8, () => { setMainAutoAim(false); add('heavy', 24, 26); add('light', -20, 34); }, i => {
    late.demoCruise = i < 200;
    late.aimMode = ['auto', 'cursor', 'crosshair', 'manual'][Math.floor(i / 60) % 4];
    late.hasCursorMoved = true; pointer.cursorNDC.set(Math.sin(i / 40) * .6, Math.cos(i / 50) * .3); late.freeLook = i > 420; late.stabilizerOn = i % 200 < 150;
    late.tgtDist = i % 240 < 120 ? 18 : 40;
    if (i === 100) game.fireSalvo();
  });
  scene('시안 깔아뭉개기', 5, () => { setMainAutoAim(true); late.enemyFireEnabled = false; add('heavy', .5, 16); add('light', -2, 26); pointer.mountAllSecondaryModules(); for (const mod of weaponModules) mod.userData.slot = null; late.mainAutoAim = false; }, () => { panel.keys.w = true; });

  scene('시안 무너짐과 추가 무기', 9, () => {
    late.enemyFireEnabled = true; setMainAutoAim(true);
    const loadout = { turret_front: 'losat', turret_left: 'mlrs', turret_rear: 'autocannon30', hull_left: 'mortar120', hull_right: 'flak20' };
    pointer.applyLoadout(loadout); panel.applyTargetModes({}, loadout);
    late.podMissileGauge = 4;
    add('heavy', 40, 60); add('light', -44, 50); add('air', 30, 70); late.enemySeq++; game.spawnFighterJetSortie(0);
    for (const [i, how] of ['cake', 'scatter', 'topple', 'shatter'].entries()) { const b = destructibleBuildings[i]; collapseBuilding(b, new T.Vector3(1, 0, .4).normalize(), new T.Vector3(b.x, b.baseY + 4, b.z), how); }
  }, i => {
    if (i % 100 === 50) fireTurretMissilePod();
    if (i === 60) { const b = destructibleBuildings[5]; b.shake = 1; b.targetLean = .08; }
    // 건물에 바로 붙어 쏜 포탄이 벽에 맞는다.
    if (i === 90) { late.mainAutoAim = false; const b = destructibleBuildings[6]; tankRoot.position.set(b.x, 0, b.z - 30); turretYaw.rotation.y = -tankRoot.rotation.y; }
    if (i === 95) game.fireSalvo();
    if (i === 200) late.mainAutoAim = true;
  });

  return out;
  }

  // 도시 지도: 지도가 건네는 함수는 부른 횟수를 적는 짧은 대역이다.
  const count = (name, value) => (...args) => { called[name] = (called[name] ?? 0) + 1; return typeof value === 'function' ? value(...args) : value; };
  const slope = (x, z) => .06 * z + .5 * Math.sin(x / 9);
  const wall = { x: 26, z: 60, w: 12, d: 12, h: 14, baseY: 0, state: 'intact', key: 'wall' };
  const city = () => Object.assign(field, {
    ready: true, id: 'map', stats: { shots: {}, kills: {}, spawned: {} }, tiles: new Map(), ford: { wet: false, phase: 0 }, targetLock: { suppressed: () => false, select: () => null, reset: count('조준 풀기') }, obstacle: null, squad: undefined, spoofing: undefined,
    driven: () => false, helm: count('조종', () => ({ throttle: field.tick % 200 < 130 ? 1 : 0, steer: Math.sin(field.tick / 70) * .6 })), tankSpeed: () => 1, limitTank: count('막기'), travelYaw: () => 0,
    placeCamera: count('카메라', (view, side, up) => view.position.set(tankRoot.position.x + side, tankRoot.position.y + 20 + up, tankRoot.position.z - 34)), kick: count('흔들기', () => ({ side: .1, up: .05 })),
    moveEnemy: count('적 옮기기', (e, step) => { if (e.kind === 'air') return 0; e.root.position.z -= step * 1.5; e.root.position.y = slope(e.root.position.x, e.root.position.z); return step * 1.5; }),
    attacking: e => e.isJet ? Boolean(e.prey) : e.id % 4 !== 0, sees: () => true, attackDelay: count('쏠 틈', (low, high, level, roll) => low + (high - low) * roll),
    height: slope, land: slope, water: () => undefined, deckAt: () => null, supportedHeight: () => 0, deckReach: (p, deckY, free = p.y) => free, fordHeight: count('물', land => land), fordLean: () => ({ pitch: 0, roll: 0 }), fordSupport: () => -9, tankFalls: count('떨어지기', false), near: () => [], hits: () => [], march: () => Infinity,
    velocity: (e, to) => to.set(0, 0, -1.5), seat: quiet, turned: b => [b.x, b.z], setLean: quiet, rubble: () => 0, breakInto: quiet, beforeCollapse: quiet, blastReach: 0, hasRoom: () => true, touch: () => [], gap: () => 0, ram: quiet, ramPiers: quiet, separate: [], shooter: undefined, muzzle: count('총구'), spit: quiet, onShot: count('쏨'), gunShot: quiet, fireShake: quiet, rockUnit: quiet, onHit: quiet, onDamage: quiet, onKill: count('격파'), beforeDamage: quiet, blast: quiet, shock: quiet, strike: quiet, chip: quiet, crash: quiet, note: quiet, wreckDust: quiet, floorDust: quiet, puff: quiet, shade: quiet, grain: quiet, crack: quiet, enemyTarget: undefined, blame: undefined, skyline: () => 0, navigation: { stops: [] },
  });
  scene('지도 자동 전투', 10, () => {
    city(); setMainAutoAim(true); pointer.mountAllSecondaryModules();
    add('heavy', 28, 50); add('heavy', -34, 46); add('light', -30, 62); add('light', 42, 30); add('air', 10, 70);
  });
  // 우리 포를 쉬게 두어 적이 오래 쏜다.
  scene('지도 적 사격', 12, () => {
    setMainAutoAim(false); for (const mod of weaponModules) mod.userData.slot = null;
    add('heavy', 28, 50); add('heavy', -34, 46); add('light', -30, 62); add('light', 42, 30); add('air', 10, 70); add('air', -20, 40);
  });
  scene('지도 장애물과 물', 6, () => {
    setMainAutoAim(true); add('light', -40, 60);
  }, i => { field.obstacle = i < 150 ? wall : null; field.ford.wet = i > 200; field.ford.phase = i > 200 ? .5 : 0; field.tankSpeed = () => i > 200 ? .4 : 1; field.driven = () => i > 300; if (i === 60) late.mainAutoAim = false; if (i === 90) late.mainAutoAim = true; });
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const world = process.argv[2];
  if (world === '시안' || world === '지도') process.stdout.write((await play(world)).join('\n') + '\n', () => process.exit(0));
  else writeFileSync(world ?? new URL('golden.txt', import.meta.url), await scenes());
}
