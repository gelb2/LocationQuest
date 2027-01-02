// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 원본 전투 코드가 땅·건물·적에 대해 묻는 것(game-mode/src/field/hook.js)을 지도의 조각들이 답하게 잇는다.
import { stopWorker, trackWorker } from '../worker-count.js';
import * as THREE from 'three';
import './march-links.js';
import { createFord, fordHeight, fordHold, fordLean, fordPace, mayFord, restFord, trackSeats, waterUnder } from './ford.js';
import { orbit } from './camera-motion.js';
import { deckReach, supportedHeight } from './bridge-route.js';
import { hooks } from './hooks.js';
import { ownTileHooks } from './lifetime.js';
import { wireDecks } from './decks.js';
import { wireDrivers } from './drivers.js';
import { wireGround } from './ground.js';
import { wireRoads } from './roads.js';
import { wireRecoil } from './recoil.js';
import { wireRuins } from './ruins.js';
import { wireStreets } from './streets.js';
import { wireTally } from './tally.js';
import { litTwin } from '../render/merge.js';
import { camera, layer } from './scene.js';
import { ownStages } from '../world-real/stage-paint.js';
import { getEnemyAimPos } from '../../../game-mode/src/enemies/combat.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { motion } from '../../../game-mode/src/tank/state-port.js';

const feet = [[2.75, 4.45], [-2.75, 4.45], [5.05, -2.05], [-5.05, -2.05]];

export function wireField(renderer, world, start, cars, lifetime) {
  field.tiles = new Map();
  ownTileHooks(lifetime, hooks, field);
  field.layer = layer;
  field.tick = 0;
  field.shade = () => {};
  /** 셰이더를 미리 엮는다. 지도는 화면이 아니라 필름의 그림에 그리므로 그 그림을 걸어 두고 엮어야 같은 셰이더가 나온다. */
  field.weave = object => {
    const target = renderer.getRenderTarget();
    renderer.setRenderTarget(world.film.picture);
    try { return renderer.compileAsync(object, camera, world.scene); } finally { renderer.setRenderTarget(target); }
  };
  wireTally(world);
  wireGround(world);
  wireRecoil({
    motion,
    steeringPolicy: late.steeringPolicy,
    installFireShake: run => { field.fireShake = run; },
    installRockUnit: run => { field.rockUnit = run; },
    installQuake: run => { field.quake = run; },
    installKick: run => { field.kick = run; },
    offset: out => field.argos?.offset(out),
  });
  wireRuins(renderer, world);
  wireDecks(renderer, world);
  const streets = wireStreets(renderer, world, cars, lifetime);
  wireDrivers();
  let worker;
  const openRoads = () => { stopWorker(worker); return worker = trackWorker(new Worker(new URL('./roads-worker.js', import.meta.url), { type: 'module' })); };
  lifetime.defer(() => stopWorker(worker));
  wireRoads(world, openRoads(), start, openRoads,
    () => document.body.hasAttribute('data-battle-lab'));

  const open = tile => { field.tiles.set(tile.id, tile); field.openBuildings(tile); field.openDecks(tile); field.openStreets(tile); field.closeRoads(); field.mapOpened?.(tile); };
  hooks.readySteps = field.buildingSteps;
  hooks.opened = tile => { open(tile); field.layRuins(tankRoot.position.x, tankRoot.position.z); };
  hooks.closed = tile => { if (field.tiles.get(tile.id) !== tile) return; field.closeBuildings(tile); field.closeDecks(tile); field.closeDrivers(tile); field.closeStreets(tile); field.tiles.delete(tile.id); field.closeRoads(); };
  // 조각의 물체는 서면 움직이지 않는다(차·사람·물은 인스턴스와 셰이더로 움직인다). 행렬을 프레임마다 다시 셈하지 않는다.
  const settled = () => {};
  // 한 재질을 인스턴스와 보통 메쉬가 나눠 쓰면 three 가 그릴 때마다 셰이더를 다시 고른다. 쓰는 방식마다 재질을 따로 준다.
  const used = new WeakMap();
  const split = object => {
    const { material, geometry } = object;
    if (!object.isMesh || Array.isArray(material) || !material.isMeshStandardMaterial || object.customDepthMaterial) return;
    const way = [object.isInstancedMesh, Boolean(object.instanceColor), geometry.attributes.color?.itemSize].join();
    if (!used.has(material)) used.set(material, new Map([[way, material]]));
    const ways = used.get(material);
    if (!ways.has(way)) {
      const own = litTwin(material);
      // 그리는 방식이 다르면 멀리서 그릴 재질도 따로 둔다.
      ownStages(own, material);
      used.set(own, ways); ways.set(way, own);
      world.shareTwin(material, own);
    }
    object.material = ways.get(way);
  };
  hooks.joined = (tile, group) => {
    group.traverse(split);
    if (tile.traffic) field.joinDrivers(tile);
    if (!group.userData.moving) group.updateMatrixWorld = settled; field.joinRuins(tile, group); field.joinDecks(tile, group); field.joinStreets(tile, group); };
  hooks.propped = (tile, box) => field.stripLate(tile, box);
  /** 전투 코드가 준비되기 전에 선 조각을 잇는다. 앞 화면에서 무너진 건물은 이때 잔해를 놓으므로 잔해 자리(`reservePieces`)를 잡은 뒤에 부른다. 전차는 아직 제자리에 없어 여는 자리에서 잰다. */
  field.takeTiles = () => { for (const tile of hooks.takeTiles()) { open(tile); if (tile.planting) hooks.planted(tile); for (const group of tile.group.children) hooks.joined(tile, group); } field.layRuins(...start.at); };

  const eye = new THREE.Vector3(), aim = new THREE.Vector3();
  field.sees = e => {
    if (e.isJet) return true; // 전투기는 높이 날아 가리지 않는다
    if (e.seenAt === undefined || field.tick - e.seenAt >= 8) {
      e.seenAt = field.tick + e.id % 3;
      eye.copy(tankRoot.position); eye.y += 5.2;
      getEnemyAimPos(e, aim); aim.y += 1.1;
      const d = aim.sub(eye), reach = d.length();
      e.seen = field.march(eye, d.divideScalar(reach || 1), reach - 1.5, 2, 1) === Infinity;
    }
    return e.seen;
  };

  /** 부서진 것을 모두 처음대로 돌리고, 다시 짓는 조각이 있으면 참을 준다. 여러 가지가 함께 부서진 조각도 한 번만 다시 짓는다. `leaving` 은 전투를 끝내는 길이라 가던 길을 다시 찾지 않는다. */
  field.restore = (leaving = false) => {
    const again = field.restoreDecks();
    for (const id of field.restoreStreets()) again.add(id);
    field.restoreBuildings(again);
    field.boards?.restore();
    field.restoreDrivers();
    field.navigation.restore(!leaving);
    for (const id of again) world.again(id);
    field.closeRoads();
    return again.size > 0;
  };

  const before = new THREE.Vector3();
  const ford = field.ford = createFord();
  field.supportedHeight = supportedHeight;
  field.deckReach = (p, deckY, free) => deckReach(field, p, deckY, free);
  const under = (x, z, y, yaw = tankRoot.rotation.y) => waterUnder(field, feet, x, z, y, yaw);
  /** 차체를 `yaw` 로 돌려 곧장 갈 때 한강에 빠지지 않는 거리. */
  field.clearRun = (yaw, most) => {
    const p = tankRoot.position, sin = Math.sin(yaw), cos = Math.cos(yaw);
    let y = p.y, run = 0;
    // 상판이 갈라지는 틈은 발밑에서 바로 시작한다. 첫 걸음을 짧게 본다.
    for (let d = .1; d <= most; d += d < 1 ? .9 : 1) {
      const x = p.x + d * sin, z = p.z + d * cos;
      if (!field.ready2(x, z) || under(x, z, y, yaw) === 2) break;
      y = field.height(x, z, y + 1);
      run = d;
    }
    return run;
  };
  field.tankSpeed = () => fordPace(ford);
  field.fordHeight = (land, dt) => fordHeight(field, ford, tankRoot.position, land, dt);
  field.fordLean = (pitch, roll, dt) => fordLean(field, ford, trackSeats, tankRoot.position, tankRoot.rotation.y, pitch, roll, dt);
  field.fordSupport = (pitch, roll) => fordHold(field, ford, trackSeats, tankRoot.position, tankRoot.rotation.y, pitch, roll);
  /** `spot.y` 는 전투를 이을 때 적어 둔 전차의 높이다. 겹쳐 지나는 다리와 길 가운데 있던 쪽을 고른다. */
  field.placeTank = (spot = start) => {
    tankRoot.position.set(spot.at[0], field.height(...spot.at, spot.y), spot.at[1]);
    tankRoot.rotation.y = spot.yaw;
    Object.assign(tankRoot.userData, { surfY: tankRoot.position.y, surfPitch: 0, surfRoll: 0, fall: 0 });
    before.copy(tankRoot.position);
    restFord(ford);
    field.standStreets?.();
  };
  field.limitTank = policy => {
    const p = tankRoot.position;
    const water = under(p.x, p.z, p.y);
    if (!field.ready2(p.x, p.z) || water && !mayFord(water, water === 2, false, field.driven(), field.navigation.stops.length) && under(before.x, before.z, p.y) !== water) {
      p.x = before.x; p.z = before.z; policy.vL *= .2; policy.vR *= .2; field.shore = field.clock;
      ford.ahead = 0;
    } else ford.ahead = water;
    before.copy(p);
  };
  // 받치던 상판이 없어지면 중력으로 떨어진다.
  field.tankFalls = (floor, dt) => {
    const u = tankRoot.userData;
    if (!u.fall && floor > u.surfY - 1.2) return false;
    if (!u.fall && field.clock - (u.fellAt ?? -9) > 2) field.onFall('탱크');
    u.fellAt = field.clock;
    u.fall = (u.fall || 0) + 9.8 * dt;
    u.surfY = Math.max(floor, u.surfY - u.fall * dt);
    if (u.surfY <= floor) { late.camShake = Math.min(.6, late.camShake + .05 * u.fall); late.steeringPolicy.pitchVel -= .05 * u.fall; u.fall = 0; }
    return true;
  };

  const steady = new THREE.PerspectiveCamera();
  field.steadyCamera = steady;
  let shakeSide = 0, shakeUp = 0;
  field.placeCamera = (view, side, up, dt = 1) => {
    const ease = Math.min(1, dt * 12);
    shakeSide += (side - shakeSide) * ease;
    shakeUp += (up - shakeUp) * ease;
    const { camTarget, camYaw, camPitch, camDist } = late;
    orbit(steady.position, camTarget, camYaw, camPitch, camDist, field.land);
    steady.lookAt(camTarget);
    steady.updateMatrixWorld();
    if (Math.abs(shakeSide) + Math.abs(shakeUp) > .001) orbit(view.position, camTarget, camYaw + shakeSide / camDist, camPitch + shakeUp / camDist, camDist, field.land);
    else view.position.copy(steady.position);
  };
  return streets;
}
