// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 지도(world-real/map.js)가 주소의 battle= 을 보고 로딩 중에 부른다. 지도의 장면·조각·빛·하늘을 그대로 쓰고 탱크와 전투만 얹는다.
/* global __LQ_CHEAT__ */
import { updateShown } from './shown.js';
import { packPictures } from '../pictures/pack.js';
import { mapBuffers } from '../mapped/buffer-pool.js';
import { workerPool } from '../world-real/plan-textures.js';
import * as THREE from 'three';
import { host } from './host.js';
import { arrivalAssets } from './arrival-assets.js';
import { whileLoading } from './loading.js';
import { ownEffects, prepareBattleSession } from './lifetime.js';
import { asPiece } from './piece-paint.js';
import { hooks } from './hooks.js';
import { ammoDisplay, openHud } from './hud.js';
import { courseReady } from './argos-course.js';
import { openLanguage, say } from '../shared/copy/index.js';
import { openTickerCopy } from './copy/ticker.js';
import { openArgos } from './argos/index.js';
import { mountCommand } from './command.js';
import { mountIdle } from './idle.js';
import { frameClock } from './frame-clock.js';
import { behind, shortestTurn } from './camera-motion.js';
import { wireTargetLock } from './target-lock.js';
import { openLockOverlay } from './lock-overlay.js';
import { openContacts } from './contacts.js';
import { openBreach } from './breach.js';
import { wireEnemyTargets } from './enemy-target.js';
import { iffSpoof } from './iff-spoof.js';
import { mountBreach } from './breach-hud.js';
import { openFrameMeter } from '../../../game-mode/src/ui/frame-meter.js';
import { ink } from './ink.js';
import { fleet } from '../../../game-mode/src/enemies/units/index.js';
import starts from './starts.json' with { type: 'json' };
import { battleStorage } from '../shared/storage.js';
import { pixelScale } from '../shared/draw-rules.js';
import { armory } from './armory-state.js';
import { battlePresence } from './presence.js';
import { recoveryStart } from './recovery-start.js';
import { tankSpot } from './tank-spot.js';
import { mountArmory } from './armory.js';
import { mountDebrief } from './debrief-panel.js';
import { spawnTrace } from './spawn-trace.js';
import { lit, reflectSky } from './three.js';
import { screenHeight, screenWidth } from '../../../game-mode/src/landscape.js';
export { battleStart } from './entry.js';

export function openBattle(options) {
  return prepareBattleSession(lifetime => createBattle(options, lifetime), options.signal);
}

/** 투입을 그만두거나 전투를 치우면 끊기는 신호. 첫 자료를 받는 일이 듣는다. */
function untilClosed(signal, lifetime) {
  const arrival = new AbortController(), stop = () => arrival.abort();
  signal?.addEventListener('abort', stop, { once: true });
  lifetime.defer(stop);
  lifetime.defer(() => signal?.removeEventListener('abort', stop));
  return arrival.signal;
}
function traceSpawns(field, trace, lifetime) {
  field.spawnTrace = trace;
  lifetime.defer(() => { if (field.spawnTrace === trace) field.spawnTrace = undefined; });
  lifetime.defer(() => trace?.dispose());
  return trace;
}
/** 전투 화면과 치트판이 같은 게이지·발동·집계를 쓴다. 호위전차는 소대 준비 뒤 등록한다. */
function installStrikes({ field, records, lifetime, audio, argos, tank, enemies, jets, salvo }) {
  const breach = openBreach({ field, records, strike: (name, picked) => { audio.playBreachLaunch(); argos.strike(name, picked); } });
  lifetime.defer(() => breach.dispose());
  const spoof = iffSpoof({ field, enemies, tank, fleet: jets, random: () => Math.random(), radio: argos.turned });
  lifetime.defer(() => { field.spoofing = undefined; });
  lifetime.defer(wireEnemyTargets(field, [spoof.target, (kind, country, by) => field.squad?.target(kind, country, by)]));
  breach.install('iffSpoof', spoof);
  breach.install('cruiseSalvo', salvo);
  return { breach, spoof };
}
/** 전투와 공용 지도가 주고받는 것: 지도의 광고판과 전투가 부순 자리. */
function battleTraces(field, presence) {
  return {
    /** 지도의 광고판을 전투에 넘긴다. */
    advertise(boards) { field.boards?.use(boards); },
    /** 내려놓은 전투가 부순 것을 공용 지도에서 모두 거둔다. 무너진 건물의 목록과, 다시 짓는 조각이 있는지를 준다. 재출격에서는 부르지 않는다. */
    mend() {
      const ruins = field.ruinsLeft();
      try { return { ruins, rebuilt: field.restore(true) }; }
      finally { presence.settle(); }
    },
    /** `mend` 가 준 목록대로 다시 무너뜨린다. 이어서 투입할 때만 부른다. */
    recall(ruins) {
      field.recallBuildings(ruins);
      field.boards.bury();
    },
  };
}
function wireEscort({ escort, squad, ford, tankRoot, chassisPivot, turretYaw, late, field, scene, units, casts, breach, lifetime }) {
  ford.join({ root: tankRoot, chassis: chassisPivot, ford: field.ford, share: 1, speed: () => late.steeringPolicy.linearVel, live: () => true });
  // 물결과 물줄기의 크기는 포탑 고리 높이의 비율로 줄인다.
  if (squad) for (const unit of squad.units) ford.join({ root: unit.root, chassis: unit.shape.chassis, ford: unit.ford, share: unit.shape.turretYaw.position.y / turretYaw.position.y, speed: () => unit.speed, live: () => unit.live });
  if (!escort) return;
  scene.draw(escort.draw.group); units.accompany(escort.draw); casts.join(escort);
  escort.onReady = squad.onReady; field.squad = squad;
  lifetime.defer(() => { field.squad = undefined; });
  breach.install('escortDeploy', { run: squad.deployEscort, again: true });
}
async function createBattle({ renderer, world, sun, tiles, start, models, prepare, flight, signal, initialLight }, lifetime) {
  const arrival = untilClosed(signal, lifetime), assets = arrivalAssets(arrival);
  // 운영 화면에서 내보낸 문구. 첫 화면에서 받아 둔 것을 쓴다. 3초 안에 받지 못하면 저장소 문구다.
  const tickerCopy = openTickerCopy(arrival);
  await Promise.all([openLanguage(), courseReady()]);
  host.canvas = renderer.domElement;
  lifetime.defer(() => { if (host.canvas === renderer.domElement) host.canvas = null; });
  const hud = openHud(renderer.domElement, tiles.city);
  lifetime.defer(() => hud.destroy());
  // 첫 무리 모듈이 HUD보다 먼저 열리면 주소에 battle= 없는 진입에서 id가 비어 있다.
  const { field } = await import('../../../game-mode/src/field/hook.js');
  signal?.throwIfAborted();
  field.id = 'map';
  field.queue.clear();
  lifetime.defer(() => field.queue.clear());
  const { update } = await import('../../../game-mode/src/frame.js'), { toggleLab } = await import('../../../game-mode/src/ui/lab.js');
  const [{ adopt, batches, camera, drawn, layer, scene, sprites }, { unitShadows }, { fuseTank, fuseModule, stockUnits }, buildings, effects, guns, { wireField }, { contactShades }, { makePilot }, { stockPieces, restCuts }, { battleSmoke }, { studioSky }, { late }, { barrels, chassisPivot, muzzleFlashes, tankRoot, gunPitch }, { stagingPad, weaponModules }, { audio }, { bombParts, bombCapacity, prepareOrdnance }, { wreckInventory, wreckPictures, charredMaterials, enemies, enemySharedMuzzleLight, enemyGroup, fcsLinesGroup }, { battleRehearsal }, { ownShades }] = await Promise.all([
    import('./scene.js'), import('./shadow.js'), import('./units.js'), import('../../../game-mode/src/world/buildings.js'), import('../../../game-mode/src/effects/spawn.js'), import('../../../game-mode/src/weapons/guns.js'),
    import('./field.js'), import('./contact-shades.js'), import('./tally.js'), import('./cut.js'), import('./smoke.js'), import('../../../game-mode/src/studio-sky.js'), import('../../../game-mode/src/late.js'),
    import('../../../game-mode/src/tank/hull.js'), import('../../../game-mode/src/tank/modules.js'), import('../../../game-mode/src/audio/index.js'), import('../../../game-mode/src/enemies/jets.js'), import('../../../game-mode/src/enemies/assets.js'),
    import('./rehearsal.js'), import('./shadow-own.js')]);
  // 검수용 parts=1 은 합치지 않은 원본 부품 그대로 그린다(합친 것과 화소를 대조할 때 쓴다).
  signal?.throwIfAborted();
  const query = new URLSearchParams(location.search), debug = query.has('debug'), apart = debug && query.get('parts') === '1';
  let recovery = start?.navigation, escortLeft = start?.escort;
  if (start?.seed) field.seed = start.seed;
  const trace = traceSpawns(field, debug && query.get('spawnTrace') === '1' ? spawnTrace(renderer) : undefined, lifetime);
  const turnWheels = apart ? () => layer(scene) : fuseTank(), units = apart
    ? (await import('../../../game-mode/src/enemies/raw-stock.js')).rawStock(layer, (await import('./subject.js')).subjectBounds)
    : stockUnits(renderer, models, prepare);
  lifetime.defer(() => units.dispose?.());
  layer(scene);
  batches.beginPreparation();
  // 잔해 그림과 전차의 거칠기·금속 그림은 전투를 다시 열어도 같은 것을 쓴다. 색과 법선은 가까이 보여 압축하지 않는다.
  const { pbr } = await import('../../../game-mode/src/tank/materials.js');
  const packed = packPictures([...wreckPictures, pbr.roughnessMap, pbr.metalnessMap], { keep: true });
  if (!apart) adopt(buildings.rubbleGroup);
  scene.batching = !apart;
  for (const [kind, capacity] of Object.entries(guns.projectileCapacity)) guns.projectileShape(kind).traverse(mesh => {
    if (mesh.isMesh) { batches.share(mesh.material); asPiece(mesh.material, mesh.geometry); batches.reserve(mesh.geometry, mesh.material, capacity); }
  });
  const shots = guns.prepareProjectiles();
  lifetime.defer(shots.dispose);
  stockPieces(renderer.getContext(), lifetime);
  const prepared = await assets;
  signal?.throwIfAborted();
  const smoke = battleSmoke({ scene, sprites, cloud: prepared?.dust, lifetime, tank: tankRoot.position, smokeless: query.get('nosmoke') === '1' }), { dust, flames, flak, salvo, rods, precision, ford, rodRules, rodStrike } = smoke;
  const { tracks } = wireField(renderer, world, start, prepared?.cars, lifetime);
  field.unitAvailability = units.availability;
  field.prioritizeUnits = units.prioritize;
  for (const material of [effects.brassCasingMat, effects.steelCasingMat]) { asPiece(material, effects.casingGeo); for (const cast of [false, true]) batches.reserve(effects.casingGeo, material, 256, cast); }
  for (const each of bombParts) { asPiece(each.material, each.geometry); batches.reserve(each.geometry, each.material, bombCapacity); }
  const ordnance = prepareOrdnance();
  lifetime.defer(ordnance.dispose);
  for (const material of charredMaterials) { asPiece(material, charredMaterials.scrap); batches.reserve(charredMaterials.scrap, material, 128); }
  field.reservePieces(charredMaterials, lifetime); field.takeTiles();
  batches.standPieces();
  lifetime.defer(effects.prepareBattleEffects(sprites, apart));
  const shades = contactShades();
  ownEffects(lifetime, [shades.mesh]);
  scene.draw(shades.mesh);

  field.ready = true;
  field.placeTank();
  const closeNavigation = (await import('./navigation.js')).wireNavigation(tiles);
  lifetime.defer(closeNavigation);
  signal?.throwIfAborted();
  late.enemyFireEnabled = true;
  late.camTarget.copy(late.tgtLook).add(tankRoot.position);
  // 달릴 앞길이 보이도록 뒤에서 연다.
  late.camYaw = late.tgtYaw = behind(tankRoot.rotation.y); late.camPitch = late.tgtPitch = .36; // 세로로 긴 PC 창은 좌우가 좁으므로 더 물러나 탱크 전체를 담는다.
  late.camDist = late.tgtDist = 34 * Math.max(1, Math.min(2, 1.15 * screenHeight() / screenWidth()));
  audio.attach(camera);
  // 소리의 잡음 버퍼는 로딩 때 만든다. 첫 입력에서는 켜기만 한다.
  audio.init();
  lifetime.defer(() => audio.fadeMode(false, 0));
  audio.fadeMode(Boolean(tiles.battle), 0);
  world.scene.add(scene);
  lifetime.defer(() => scene.removeFromParent());
  const shadows = unitShadows(renderer, sun, scene, camera);
  batches.shadeWith(shadows); field.shadeTrees?.(shadows);
  const closeUnits = units.drawWith?.(drawn, shadows), casts = apart ? undefined : ownShades({ camera, scene, shadows, lifetime });
  lifetime.defer(() => { closeUnits?.(); batches.shadeWith(null); field.shadeTrees?.(null); shadows.dispose(); });
  // 탱크는 원본의 환경 맵을 비춘다. 주광 띠가 지도의 해를 향하게 돌리고, 해가 약해지면 함께 어두워진다. 1.6 은 같은 구도에서 원본과 나란히 찍어 맞춘 값이다.
  const studio = studioSky(renderer), sunSide = { x: 22, z: 18 }, tuning = { sky: 1.6 };
  // 환경 맵을 첫 그리기 뒤에 걸면 보조 카메라가 첫 등장 순간에 다른 셰이더를 엮는다.
  function lightStudio(profile) {
    reflectSky(studio, Math.atan2(sunSide.z, sunSide.x) - profile.sun.turn, tuning.sky * Math.min(1, .25 + .75 * profile.sun.intensity / 9));
  }
  lightStudio(initialLight);
  let opened = false, inspector;
  lifetime.defer(() => { opened = false; });

  // 무장 패드: 부포를 내려놓았을 때만 탱크 옆 땅에 편다.
  stagingPad.visible = false;
  const homes = weaponModules.map(module => module.userData.homePos.clone());
  function showPad() {
    const loose = weaponModules.some(module => !module.userData.slot && !module.userData.stowed && module !== late.draggedMod);
    if (loose && !stagingPad.visible) {
      stagingPad.position.set(tankRoot.position.x, field.height(tankRoot.position.x + 10.6, tankRoot.position.z, tankRoot.position.y), tankRoot.position.z);
      layer(stagingPad);
      weaponModules.forEach((module, i) => { module.userData.homePos.copy(homes[i]).add(stagingPad.position); if (!module.userData.slot) module.position.copy(module.userData.homePos); });
    }
    stagingPad.visible = loose;
  }

  // 주소에 seed= 가 있으면 전투의 난수를 씨앗에서만 뽑는다. 소리는 따로 뽑는다.
  const native = Math.random;
  let state = field.seed >>> 0 || 1;
  const seeded = () => { state = state + 0x6D2B79F5 | 0; let t = Math.imul(state ^ state >>> 15, 1 | state); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  if (field.seeded) {
    for (let kind = Object.getPrototypeOf(audio); kind !== Object.prototype; kind = Object.getPrototypeOf(kind)) for (const name of Object.getOwnPropertyNames(kind)) if (/^(play|update)/.test(name) && !Object.hasOwn(audio, name)) {
      const play = audio[name];
      audio[name] = (...args) => { const now = Math.random; Math.random = native; try { return play.apply(audio, args); } finally { Math.random = now; } };
    }
  }
  const records = field.records = battleStorage();
  lifetime.defer(() => {
    records.flush();
    if (field.records === records) field.records = undefined;
  });
  makePilot(field.seeded ? seeded : native);
  late.cameraPresetChanged = angle => {
    late.tgtYaw = late.camYaw + shortestTurn(tankRoot.rotation.y + angle - late.camYaw);
  };
  const panel = await import('../../../game-mode/src/ui/panel.js');
  const { applyLoadout } = await import('../../../game-mode/src/input/pointer.js');
  const { hardpoints, slotHoverMat } = await import('../../../game-mode/src/tank/modules.js');
  const { turretYaw, rightMissilePod, shtoraHalo, shtoraLensMat, shtoraLight } = await import('../../../game-mode/src/tank/hull.js');
  const { pulseShtora } = await import('../../../game-mode/src/tank/shtora.js');
  // 무장고에 저장한 장착과 교전 규칙을 전차에 옮긴다.
  await armory.load();
  signal?.throwIfAborted();
  // 같은 부포를 더 끼우면 합치고 전투 층에 올린다. 무장고가 열려 있거나 로딩 중에만 불린다.
  late.moduleMade = mod => { if (!apart) fuseModule(mod); layer(mod); };
  lifetime.defer(() => { late.moduleMade = undefined; });
  const equip = (loadout = armory.record.loadout) => { applyLoadout(loadout); panel.applyTargetModes(armory.record.roe, loadout); };
  equip();
  late.roeChanged = armory.setRoes;
  // 시험실을 닫을 때 저장한 장착을 다시 끼운다(game-mode/src/ui/lab.js).
  late.restoreLoadout = () => equip();
  lifetime.defer(() => { late.roeChanged = late.restoreLoadout = undefined; armory.flush(); });
  const { keys } = panel;
  const idle = mountIdle({ open: () => Boolean(document.getElementById('battle-navigation')?.open) });
  lifetime.defer(() => idle.dispose());
  const { mountNavigation } = await import('./navigation-hud.js');
  signal?.throwIfAborted();
  world.film.over(screen => { rods.draw(screen); ink.draw(screen); });
  lifetime.defer(() => world.film.over());
  const contacts = openContacts(field, late, camera, tankRoot, enemies, effects.projectiles);
  lifetime.defer(() => contacts.dispose());
  await tickerCopy;
  const argos = openArgos({ covered: () => Boolean(document.getElementById('battle-navigation')?.open), field, library: audio.lib, frame: world.frame, city: tiles.city, query, position: tankRoot.position, gunPitch, random: native });
  lifetime.defer(() => argos.dispose());
  const navigation = mountNavigation(field, tiles, world.frame, starts, tankRoot, query, contacts, argos.canFinish);
  lifetime.defer(() => navigation.dispose());
  const { breach, spoof } = installStrikes({ field, records, lifetime, audio, argos, tank: tankRoot.position, enemies, jets: fleet.jet, salvo });
  breach.install('rodsFromGod', { radius: rodRules.radius, run: point => rodStrike(field, point.x, point.z) });
  breach.install('precisionStrike', { radius: precision.radius, available: precision.available, run: precision.run });
  // 전차의 재질과 도형은 HUD 가 선 뒤에 읽어야 한다.
  const [{ openEscort }, { createEscort }] = await Promise.all([import('./escort.js'), import('../../../game-mode/src/escort/squad.js')]);
  signal?.throwIfAborted();
  // 내려보내고 그리는 일은 escort 가, 내려온 뒤 싸우는 일은 squad 가 맡는다.
  const escort = apart ? undefined : openEscort({ field, tank: tankRoot.position, lifetime });
  const squad = escort && createEscort({ shapes: escort.tanks, launch: escort.deploy, idle: escort.idle, tank: tankRoot, enemies, policy: late.steeringPolicy });
  wireEscort({ escort, squad, ford, tankRoot, chassisPivot, turretYaw, late, field, scene, units, casts, breach, lifetime });
  units.accompany?.(smoke.missiles); units.accompany?.(smoke.jets);
  // 조준을 취소하는 Esc 가 멈춤 메뉴보다 먼저 듣도록 조작판에 앞서 붙인다.
  const breachHud = mountBreach({ field, breach, camera, canvas: renderer.domElement, enemies });
  lifetime.defer(() => breachHud.dispose());
  // 다음 모듈을 읽지 못해도 조작판을 닫을 때 일시정지 콜백이 실행된다.
  let paused = false, entered = false, debriefHeld = false;
  // 주행음·연사음·효과음은 걷고 음악은 그대로 둔다. 이어지면 전투가 다시 건다.
  const rest = on => {
    if (on) { argos.checkpoint(); audio.holdEffects(); }
    armory.flush();
  };
  const debrief = mountDebrief({
    parent: document.getElementById('battle-hud'), field, navigation, armory: () => bay.open(),
    halt(on) { if (on !== debriefHeld) { debriefHeld = on; rest(on); } },
    resortie: (operation, failed) => window.dispatchEvent(new CustomEvent('lq:argos-resortie', { detail: { operation, failed } })),
    soon: to => window.dispatchEvent(new CustomEvent('lq:argos-leaving', { detail: { to } })), leave: (to, panel) => window.dispatchEvent(new CustomEvent('lq:argos-leave', { detail: { to, ...panel } })),
  });
  lifetime.defer(() => debrief.dispose());
  hooks.standby = () => debrief.waiting ? navigation.home : undefined;
  const resetCommand = mountCommand(field, panel, () => { smoke.clearStrikes(); return field.restore(); }, on => {
    paused = on;
    rest(on);
  }, navigation, argos.archive, () => bay.open(), debrief.abort);
  lifetime.defer(() => resetCommand.dispose());
  const bay = mountArmory({
    state: armory, apply: equip, field, late, camera, canvas: renderer.domElement, draw: () => show(), pulse: pulseShtora,
    tank: tankRoot, turret: turretYaw, gun: gunPitch, pod: rightMissilePod, modules: weaponModules, hardpoints, highlight: slotHoverMat,
    glow: { halo: shtoraHalo, lens: shtoraLensMat, light: shtoraLight }, hidden: [fcsLinesGroup], cover: () => ink.hide(),
  });
  lifetime.defer(() => bay.dispose());
  const { wireBoards } = await import('./boards.js');
  signal?.throwIfAborted();
  wireBoards(world);
  lifetime.defer(() => { field.boards = undefined; });
  const closeTargetLock = wireTargetLock(field);
  lifetime.defer(closeTargetLock);
  const lockOverlay = openLockOverlay(field, late, camera, argos.talkBox);
  lifetime.defer(() => lockOverlay.dispose());
  const { openGunCamera } = await import('./gun-camera.js');
  signal?.throwIfAborted();
  const gunCamera = openGunCamera(renderer, camera, flames.sight, sprites.sight, debug, apart);
  lifetime.defer(() => gunCamera.dispose());
  const rehearsal = battleRehearsal({ renderer, world, field, units, shadows, casts, gunCamera, escort: escort?.draw, smoke, prepare, lifetime });

  const clock = frameClock();
  let held = false;
  // 켜 둔 조명이 하나라도 남으면 탐색 지도의 셰이더를 모두 새로 엮는다. 준비 그림은 모아 둔 조명을 그대로 쓰므로 조명이 아니라 묶음을 켜고 끈다.
  const enemyLights = new THREE.Group();
  scene.draw(enemyLights);
  enemyLights.add(enemySharedMuzzleLight);
  // 유닛·잔해·탄을 담은 무리는 숨긴 것을 훑지 않는다.
  for (const group of scene.children) if (group.isGroup && !group.userData.unit && !Object.hasOwn(group, 'updateMatrixWorld')) group.updateMatrixWorld = updateShown;
  const presence = battlePresence({ field, batches, shadows, renderer }, [tankRoot, enemyGroup, enemyLights, fcsLinesGroup, shades.mesh, ...ford.groups, ...escort ? [escort.draw.group, casts.group] : []], [dust.mesh, dust.grit, flames.mesh, flak.mesh, sprites.mesh]);
  const _tmpSun = new THREE.Vector3();
  function aimCamera() {
    field.placeCamera(camera, 0, 0);
    camera.lookAt(late.camTarget);
    camera.updateMatrixWorld();
  }
  // 건물이나 나무가 사라진 자리의 상자를 받아 지도의 그림자에서 그 네모만 다시 그린다. 0.2초 동안 모아서 한다.
  field.shade = shadows.clear; field.shaded = () => shadows.turns; field.shadeLost = shadows.lost;
  /** 원본이 고친 값을 그릴 것에 옮긴다. */
  const picture = new THREE.Vector2();
  function show() {
    turnWheels();
    const at = trace && performance.now();
    const scale = pixelScale(camera, renderer.getDrawingBufferSize(picture).height);
    units.roll(scale);
    trace?.cost('lod', at);
    showPad();
    shades.update(tracks);
    escort?.draw.sync(tankRoot.position, camera.position, scale, field.clock);
    const syncing = trace && performance.now();
    field.showStreets(camera, scale); batches.sync();
    trace?.cost('batches', syncing);
    field.showTrees(camera);
    restCuts(shadows);
    shadows.moved();

  }
  const cost = { update: 0, show: 0, argos: 0 }, flashes = [...muzzleFlashes.map(flash => flash.light), enemySharedMuzzleLight];
  const showAmmo = ammoDisplay(barrels, late);
  const meter = openFrameMeter({ renderer, element: document.getElementById('battle-meter') });
  lifetime.defer(() => meter.dispose());
  function step(now) {
    const dt = clock.step(now, held || paused || debriefHeld);
    if (dt === undefined) { meter.pause(); rods.pause(); argos.pause(); if (bay.showing) bay.frame(now); return; }
    meter.begin(now);
    const began = performance.now();
    field.finishRuins();
    field.ruinView(field.steadyCamera);
    const preparing = trace && performance.now();
    field.prepareSpawns();
    trace?.cost('planPositions', preparing);
    if (field.seeded) Math.random = seeded;
    // 검수용: 한 프레임에 여러 걸음을 돌려 긴 주행을 줄인다.
    for (let more = debug && inspector?.rate || 1; more > 0; more--) try {
      field.tick++; field.clock += dt;
      field.queue.drain(field.clock);
      if (field.tick % 30 === 1 || field.gatheringRoads()) field.refreshRoads(1);
      update(now, dt);
      escort?.step(dt);
      squad?.step(dt);
      field.updateDecks(dt);
      field.updateStreets(dt);
      field.updateDrivers(dt);
      field.updateRuins(dt);
      field.boards.step(dt, camera);
      smoke.step(dt);
      if (field.tick % 30 === 0) { field.trim(); const at = trace && performance.now(); units.collect(); trace?.cost('collect', at); }
      field.watch();
      breach.step();
    } catch (error) {
      field.stats.errors.push(String(error?.stack ?? error).slice(0, 400));
      throw error;
    }
    finally { Math.random = native; }
    rods.aim(camera, dt);
    if (debug && inspector?.eye) { camera.position.set(...inspector.eye[0]); camera.lookAt(...inspector.eye[1]); camera.updateMatrixWorld(); }
    field.status();
    if (opened) navigation.draw(now);
    ford.draw(now);
    idle.manual(field.driven());
    showAmmo();
    const hudAt = debug ? performance.now() : 0;
    argos.step(now, debug && inspector?.hudRate || 1);
    if (debug) cost.argos = performance.now() - hudAt;
    // 포구 화염의 빛은 원본의 값이 톤을 입히기 전의 빛에 더해져 길과 벽이 하얗게 탄다. 원본과 나란히 찍어 맞춘 비율이다.
    for (const light of flashes) light.intensity *= .22;
    if (shadows.due(now)) renderer.shadowMap.needsUpdate = true;
    const middle = performance.now();
    show();
    if (opened) { argos.follow(camera); lockOverlay.draw(contacts.draw()); breachHud.draw(); }
    cost.update = middle - began; cost.show = performance.now() - middle;
  }
  step(0);

  rehearsal.stand();
  // 직접 진입과 그래픽 재연결도 같은 효과음 변주를 모두 받은 뒤 연다.
  // 비행 진입은 준비 화면에서 모형과 효과음의 완료 수를 함께 표시한다.
  await Promise.all([packed, units.assembled, field.cutsReady, !flight && whileLoading(progress => audio.lib.prepareEffects(progress), signal)]);
  signal?.throwIfAborted();
  aimCamera();
  rehearsal.fill();
  await gunCamera.warm(prepare);

  let operation, earlyNav;
  const battle = {
    deploy(plan) { operation = plan; },
    camera, target: late.camTarget, view: { tank: tankRoot.position, steady: field.steadyCamera, coverCell: field.cellOf }, step,
    trace, drawn: smoke.chosen(drawn, camera, world.film), picture() { if (!bay.showing) gunCamera.draw(); meter.end(); },
    armory: bay,
    /** 동작 줄이기를 켠 화면에서도 무장고를 여닫는 동안은 다시 그린다. */
    get redraw() { return bay.redraw(); },
    /** 전투를 멈춰 두었다(멈춤 메뉴, 작전 보고). 하늘의 광고 매체도 제자리에 둔다. */
    get held() { return held || paused || debriefHeld; },
    async prepareGpu() {
      if (apart) return ford.warm(field.weave);
      if (flight) {
        audio.lib.prepareEffects().catch(() => {});
        earlyNav ??= navigation.prepare().catch(() => { earlyNav = undefined; });
      }
      await rehearsal.weave();
    },
    prepareMiniMap(tile) { return field.prepareMiniMap?.(tile, prepare); },
    async prepareEntry(onPhase) {
      await Promise.all([
        units.next?.(counts => onPhase?.('models', counts)),
        audio.lib.prepareEffects(counts => onPhase?.('effects', counts)),
        earlyNav ?? navigation.prepare(),
      ]);
    },
    /** 첫 그림을 그린 뒤 부른다. */
    opened(active = true) {
      field.rehearseCut(tankRoot.position.x, tankRoot.position.z);
      batches.finishPreparation();
      rehearsal.clear();
      opened = true;
      if (active) this.activate();
      else this.dispose();
      show();
    },
    /** 지도의 빛이 바뀌면 환경 맵의 방향과 세기를 따라 바꾼다. */
    light(profile) { ford.light(profile); dust.light(Math.min(1, .12 + .88 * profile.sun.intensity / 9), _tmpSun.set(...profile.sun.position).normalize()); lightStudio(profile); },
    mix(on, seconds) { if (on) audio.unlock(); audio.fadeMode(on, seconds); },
    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      field.steadyCamera.projectionMatrix.copy(camera.projectionMatrix);
    },
    position: tankSpot({ field, late, tank: tankRoot, aim: aimCamera }),
    previewLights(on) { tankRoot.visible = enemyLights.visible = on; },
    get point() { return [tankRoot.position.x, tankRoot.position.z]; },
    get recoveryStart() {
      return recoveryStart({ escort: escortLeft ?? squad?.checkpoint(), field, tank: tankRoot, argos, navigation, debrief });
    },
    /** 전차 위 말풍선에 한 줄을 띄운다. */
    notice(text) { argos.tell(() => say(text)); },
    /** 전투의 물체를 화면에 넣는다. `activate`까지는 멈춘 장면을 그린다. */
    enter() {
      hooks.keepTile = field.keepRuins;
      armory.refresh();
      equip();
      presence.enter();
      paused = entered = true;
    },
    activate() {
      if (!entered) this.enter();
      entered = paused = false;
      clock.reset();
      hud.show();
      hooks.ahead = field.navigation.ahead;
      argos.start();
      debrief.start({ saved: recovery && start?.debrief, fresh: Boolean(operation && !recovery) });
      if (operation && !recovery) argos.deploy(operation);
      if (operation?.fresh && !recovery) field.restartWaves();
      if (!operation?.fresh || recovery) squad?.restore(escortLeft);
      escortLeft = undefined;
      breach.start(operation?.fresh);
      breachHud.show(true);
      navigation.start(operation, recovery);
      if (recovery) field.foesBack(start.foes);
      argos.checkpoint();
      recovery = operation = undefined;
      contacts.show(true);
      idle.start();
      meter.start();
    },
    dispose() {
      // 떠난 전투가 잔해의 조각을 붙들고 있으면 첫 화면이 예약한 칸이 비지 않는다.
      Object.assign(hooks, { keepTile: undefined, ahead: undefined });
      field.clearCuts();
      debrief.stop();
      field.boards.settle();
      bay.shut();
      entered = false;
      trace?.pause();
      clock.reset();
      // 일제사격의 남은 발을 다음 투입에서 쏘지 않는다.
      field.queue.clear();
      smoke.clearStrikes(); effects.clearBattleEffects?.();
      presence.leave();
      late.camShake = 0;
      for (const code of Object.keys(keys)) keys[code] = false;
      for (const light of flashes) light.intensity = 0;
      resetCommand();
      argos.stop();
      navigation.close();
      contacts.show(false);
      spoof.stop();
      // 다음 투입에서 이어 싸울 체력. 투입 전에 거두면 앞서 적은 값을 지킨다.
      escortLeft ??= squad?.checkpoint();
      squad?.clear();
      escort?.stop();
      breachHud.show(false);
      idle.stop();
      meter.stop();
      // 시험실이 끈 적 사격과 자동조준을 다음 투입에 넘기지 않는다. 전투 표시를 지우기 전에 닫아야 되돌아온다.
      if (document.body.hasAttribute('data-battle-lab')) toggleLab(false);
      hud.hide();
      presence.settle();
    },
    ...battleTraces(field, presence),
    destroy: lifetime.close,
  };
  lifetime.defer(() => {
    if (inspector && window.__battle === inspector) delete window.__battle;
    inspector = undefined;
  });
  lifetime.defer(() => battle.dispose());
  if (debug) window.__battle = inspector = { breach, salvo, escort, squad, drawn, mapBuffers: () => ({ page: mapBuffers.counts(), worker: workerPool }), records, wreckInventory, ordnanceInventory: ordnance.inventory, projectileInventory: shots.inventory, effectInventory: effects.effectPoolCounts,
    audioInventory: () => audio.polyphony.snapshot(), hold(on) { held = on; }, game: { ...await import('../../../game-mode/src/enemies/meshes.js'), ...await import('../../../game-mode/src/enemies/jets.js'), ...await import('../../../game-mode/src/enemies/combat.js'), ...await import('../../../game-mode/src/enemies/assets.js'), ...await import('../../../game-mode/src/tank/hull.js'), ...guns, ...effects, ...buildings }, ...battle, cost, contacts, navigation, argosTest: argos.test, lit, tuning, reflectSky, studio, units, batches, sprites, show, late, tankRoot, field, scene, renderer, world, hooks };
  // 치트 빌드에만 남는 줄이다(vite.config.js 의 LQ_CHEAT). 운영 빌드에는 cheat 폴더가 들어가지 않는다.
  if (__LQ_CHEAT__) (await import('../cheat/index.js')).openCheat({ equip, battle, renderer, lifetime, navigation, unitShade: shadows });
  return battle;
}
