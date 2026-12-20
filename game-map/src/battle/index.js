// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 지도(world-real/map.js)가 주소의 battle= 을 보고 로딩 중에 부른다. 지도의 장면·조각·빛·하늘을 그대로 쓰고 탱크와 전투만 얹는다.
import * as THREE from 'three';
import { host } from './host.js';
import { hooks } from './hooks.js';
import { ammoDisplay, openHud } from './hud.js';
import { mountCommand } from './command.js';
import { mountIdle } from './idle.js';
import { battlePace, firstRatio } from './pace.js';
import { wireTargetLock } from './target-lock.js';
import { openLockOverlay } from './lock-overlay.js';
import { openContacts } from './contacts.js';
import starts from './starts.json' with { type: 'json' };
import { lit, reflectSky } from './three.js';

// 조각은 전투 코드보다 먼저 서기 시작한다. 그동안 선 것을 모아 두었다가 잇는다.
hooks.opened = tile => hooks.tiles.set(tile.id, tile);
hooks.closed = tile => hooks.tiles.delete(tile.id);

// 광주는 경안천 송정교 남쪽 110m, 광주대로 위다. 서울의 구역마다 시작하는 자리는 조각 자료에서 고른다(start.js, tools/battle-starts.mjs). 좌표는 그 구역의 원점 기준이다.
const spots = { gyeongan: { at: [-3, -120], yaw: Math.PI }, ...starts };
export const battleStart = (frame, { region }) => {
  const [dx, dz] = frame.shift(region), { at, yaw } = spots[region];
  return { at: [at[0] + dx, at[1] + dz], yaw };
};

export async function openBattle({ renderer, world, sun, tiles, models }) {
  host.canvas = renderer.domElement;
  const reveal = openHud(renderer.domElement, tiles.city);
  const { update } = await import('../../../game-mode/src/frame.js');
  const [{ adopt, batches, camera, layer, scene, sprites }, { unitShadows }, { fuseTank, stockUnits }, buildings, effects, guns, { wireField }, { contactShades }, { makePilot }, { spare, stockPieces, piece }, { makeDust }, { makeFlames, noiseMap }, { studioSky }, { field }, { late }, { barrels, muzzleFlashes, tankRoot }, { stagingPad, weaponModules }, { audio }, { bombParts }, { charredMaterials, enemies, enemySharedMuzzleLight }] = await Promise.all([
    import('./scene.js'), import('./shadow.js'), import('./units.js'), import('../../../game-mode/src/world/buildings.js'), import('../../../game-mode/src/effects/spawn.js'), import('../../../game-mode/src/weapons/guns.js'),
    import('./field.js'), import('./streets.js'), import('./tally.js'), import('./cut.js'), import('./dust.js'), import('./flames.js'), import('../../../game-mode/src/studio-sky.js'), import('../../../game-mode/src/field/hook.js'), import('../../../game-mode/src/late.js'),
    import('../../../game-mode/src/tank/hull.js'), import('../../../game-mode/src/tank/modules.js'), import('../../../game-mode/src/audio/index.js'), import('../../../game-mode/src/enemies/jets.js'), import('../../../game-mode/src/enemies/assets.js')]);
  // 검수용 parts=1 은 합치지 않은 원본 부품 그대로 그린다(합친 것과 화소를 대조할 때 쓴다).
  const query = new URLSearchParams(location.search), debug = query.has('debug'), apart = debug && query.get('parts') === '1';
  const turnWheels = apart ? () => layer(scene) : fuseTank(), units = apart ? { roll() {}, collect() {}, samples: () => [] } : stockUnits(renderer, models);
  layer(scene);
  if (!apart) adopt(buildings.rubbleGroup);
  scene.batching = !apart;
  if (!apart) late.takeSprite = sprites.take;
  for (const kind of ['main', 'enemyShell', 'grenade', 'podMissile', 'missile', 'enemyRocket', 'enemyTracer', 'tracer']) guns.projectileShape(kind).traverse(mesh => { if (mesh.isMesh) { batches.share(mesh.material); batches.reserve(mesh.geometry, mesh.material, 128); } });
  stockPieces();
  const dust = makeDust(), noise = noiseMap(), flames = makeFlames(dust.shared, noise);
  sprites.share(dust.shared, noise);
  scene.draw(dust.mesh); scene.draw(dust.grit); scene.draw(flames.mesh);
  const { fordEffects } = await import('./ford-effects.js');
  const ford = fordEffects();
  scene.draw(ford.mesh);
  const { tracks } = wireField(renderer, world, battleStart(world.frame, tiles));
  field.reservePieces();
  for (const material of [effects.brassCasingMat, effects.steelCasingMat]) for (const cast of [false, true]) batches.reserve(effects.casingGeo, material, 256, cast);
  for (const each of bombParts) batches.reserve(each.geometry, each.material, 8);
  for (const material of charredMaterials) batches.reserve(charredMaterials.scrap, material, 64);
  const shades = contactShades();
  scene.draw(shades.mesh);

  field.ready = true;
  field.placeTank();
  const closeNavigation = (await import('./navigation.js')).wireNavigation(tiles);
  hooks.ahead = field.navigation.ahead;
  late.enemyFireEnabled = true;
  late.camTarget.copy(late.tgtLook).add(tankRoot.position);
  // 달릴 앞길이 보이도록 뒤에서 연다.
  late.camYaw = late.tgtYaw = .42; late.camPitch = late.tgtPitch = .36; // 세로 화면은 좌우가 좁으므로 더 물러나 탱크 전체를 담는다.
  late.camDist = late.tgtDist = 34 * Math.max(1, Math.min(2, 1.15 * innerHeight / innerWidth));
  audio.attach(camera);
  // 소리의 잡음 버퍼는 로딩 때 만든다. 첫 입력에서는 켜기만 한다.
  audio.init();
  world.scene.add(scene);
  const shadows = unitShadows(renderer, sun, scene);
  // 탱크는 원본의 환경 맵을 비춘다. 주광 띠가 지도의 해를 향하게 돌리고, 해가 약해지면 함께 어두워진다. 1.6 은 같은 구도에서 원본과 나란히 찍어 맞춘 값이다.
  const studio = studioSky(renderer), sunSide = { x: 22, z: 18 }, tuning = { sky: 1.6 };
  // 새로 생긴 묶음은 그리기 전에 셰이더를 엮는다.
  let opened = false;
  batches.drawn = mesh => { if (opened) field.weave(mesh).catch(() => {}); };

  // 무장 패드: 부포를 내려놓았을 때만 탱크 옆 땅에 편다.
  stagingPad.visible = false;
  const homes = weaponModules.map(module => module.userData.homePos.clone());
  function showPad() {
    const loose = weaponModules.some(module => !module.userData.slot && module !== late.draggedMod);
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
  makePilot(field.seeded ? seeded : native, renderer.domElement);
  const { setTargetMode, targetMode } = await import('../../../game-mode/src/ui/panel.js');
  const idle = mountIdle();
  const { mountNavigation } = await import('./navigation-hud.js');
  const contacts = openContacts(field, late, camera, tankRoot, enemies, effects.projectiles);
  const navigation = mountNavigation(field, tiles, world.frame, starts, tankRoot, query, contacts);
  mountCommand(field, setTargetMode, targetMode, navigation.presets, navigation.set);
  const closeTargetLock = wireTargetLock(field);
  const lockOverlay = openLockOverlay(field, late, camera);
  const { openGunCamera } = await import('./gun-camera.js');
  const gunCamera = openGunCamera(renderer, camera, flames.mesh, sprites.mesh, debug);

  // 건물과 나무가 바뀌면 지도의 그림자를 다시 그린다. 한꺼번에 여럿이 무너져도 0.2초에 한 번이다.
  let last, held = false, shade = false, shaded = 0;
  field.shade = () => { shade = true; };
  const sight = new THREE.Vector3(Infinity, 0, 0), looked = new THREE.Vector3();
  /** 원본이 고친 값을 그릴 것에 옮긴다. */
  function show() {
    turnWheels();
    units.roll();
    showPad();
    shades.update(tracks);
    batches.sync();
    sprites.sync(camera);
    shadows.moved();
    // 카메라와 탱크 사이에 선 전신주·가로등은 지도의 가까이 보기처럼 치운다.
    if (camera.position.distanceTo(sight) > 10 || late.camTarget.distanceTo(looked) > 10) {
      sight.copy(camera.position); looked.copy(late.camTarget);
      for (const tile of field.tiles.values()) tile.details?.sightOf(tile.offset, sight, looked);
    }
  }
  const cost = { update: 0, show: 0 }, flashes = [...muzzleFlashes.map(flash => flash.light), enemySharedMuzzleLight];
  const showAmmo = ammoDisplay(barrels, late);
  function step(now) {
    if (held) return;
    const real = last === undefined ? 0 : (now - last) / 1000, dt = Math.min(.05, real), began = performance.now();
    last = now;
    if (field.seeded) Math.random = seeded;
    // 검수용: 한 프레임에 여러 걸음을 돌려 긴 주행을 줄인다.
    for (let more = debug && window.__battle?.rate || 1; more > 0; more--) try {
      field.tick++; field.clock += dt;
      for (let i = 0; i < field.queue.length;) if (field.queue[i].at <= field.clock) field.queue.splice(i, 1)[0].run(); else i++;
      if (field.tick % 30 === 1) field.refreshRoads();
      update(now, dt);
      field.updateDecks(dt);
      field.updateStreets(dt);
      field.updateDrivers(dt);
      field.updateRuins(dt);
      dust.update(field.clock); flames.update(field.clock);
      if (field.tick % 30 === 0) { field.trim(); units.collect(); }
      field.watch();
    } catch (error) { field.stats.errors.push(String(error?.stack ?? error).slice(0, 400)); if (field.stats.errors.length < 4) console.error(error); }
    finally { Math.random = native; }
    if (window.__battle?.eye) { camera.position.set(...window.__battle.eye[0]); camera.lookAt(...window.__battle.eye[1]); camera.updateMatrixWorld(); }
    field.status();
    if (opened) navigation.draw(now);
    ford.draw(now, late.steeringPolicy.linearVel);
    idle.manual(field.driven());
    showAmmo();
    // 포구 화염의 빛은 원본의 값이 톤을 입히기 전의 빛에 더해져 길과 벽이 하얗게 탄다. 원본과 나란히 찍어 맞춘 비율이다.
    for (const light of flashes) light.intensity *= .22;
    if (shade && now - shaded > 200) { shade = false; shaded = now; renderer.shadowMap.needsUpdate = true; }
    const middle = performance.now();
    show();
    if (opened) { contacts.draw(); lockOverlay.draw(); }
    cost.update = middle - began; cost.show = performance.now() - middle;
  }
  step(0);

  // 로딩 화면에서 유닛·파편·조각을 한 번씩 그려 셰이더와 버퍼를 GPU 에 올려 둔다.
  const samples = new THREE.Group(), facade = world.mats.facades[0];
  scene.draw(samples);
  function rehearse() {
    const front = new THREE.Vector3(), at = camera.getWorldDirection(front).multiplyScalar(40).add(camera.position);
    for (const root of units.samples()) { samples.add(root); root.position.copy(at); }
    for (const geometry of spare()) { geometry.setDrawRange(0, 3); geometry.boundingSphere ??= new THREE.Sphere(new THREE.Vector3(), 1); const mesh = new THREE.Mesh(geometry, geometry.userData.kind === 'wall' ? facade : geometry.userData.kind === 'painted' ? field.trims() : world.mats.bridge); mesh.position.copy(at); mesh.castShadow = true; samples.add(mesh); }
    layer(samples);
    for (const mesh of batches.meshes()) { mesh.visible = true; mesh.count = 1; mesh.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0)); }
    sprites.mesh.visible = flames.mesh.visible = dust.mesh.visible = dust.grit.visible = true;
    samples.add(dust.cracks[0]); dust.cracks[0].position.copy(at);
  }
  await units.initial;
  rehearse();
  gunCamera.warm(units.samples());
  const battle = {
    camera, target: late.camTarget, step, pace: (...args) => battle.budget = battlePace(...args, undefined, firstRatio(args[0], innerWidth * innerHeight)),
    picture: gunCamera.draw,
    /** 첫 그림을 그린 뒤 부른다. */
    opened() {
      for (const root of [...samples.children]) root.removeFromParent();
      samples.removeFromParent();
      ford.warm(field.weave).catch(() => {});
      for (const mesh of batches.meshes()) { mesh.visible = false; mesh.count = 0; }
      units.next?.();
      dust.update(field.clock); flames.update(field.clock);
      opened = true;
      reveal();
      idle.start();
      show();
    },
    /** 지도의 빛이 바뀌면 환경 맵의 방향과 세기를 따라 바꾼다. */
    light(profile) { ford.light(profile); dust.light(Math.min(1, .12 + .88 * profile.sun.intensity / 9), new THREE.Vector3(...profile.sun.position).normalize()); field.lightShards(); field.lightTwins(); reflectSky(studio, Math.atan2(sunSide.z, sunSide.x) - profile.sun.turn, tuning.sky * Math.min(1, .25 + .75 * profile.sun.intensity / 9)); },
    resize(width, height) { camera.aspect = width / height; camera.updateProjectionMatrix(); },
    dispose() { hooks.ahead = undefined; navigation.dispose(); contacts.dispose(); ford.dispose(); closeNavigation(); units.dispose?.(); gunCamera.dispose(); closeTargetLock(); lockOverlay.dispose(); shadows.dispose(); scene.removeFromParent(); },
  };
  if (debug) window.__battle = { get budget() { return battle.budget; }, hold(on) { held = on; }, game: { ...await import('../../../game-mode/src/enemies/meshes.js'), ...await import('../../../game-mode/src/enemies/jets.js'), ...await import('../../../game-mode/src/enemies/combat.js'), ...await import('../../../game-mode/src/enemies/assets.js'), ...await import('../../../game-mode/src/tank/hull.js'), ...guns, ...effects, ...buildings }, ...battle, cost, contacts, navigation, lit, tuning, reflectSky, studio, units, batches, sprites, show, late, tankRoot, field, scene, renderer, world, hooks };
  return battle;
}
