// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 원본 전투 코드가 땅·건물·적에 대해 묻는 것(game-mode/src/field/hook.js)을 지도의 조각들이 답하게 잇는다.
import { weaveQueue } from './weave-queue.js';
import * as THREE from 'three';
import { fordBlend, fordDepth, fordDepthAt, fordPhase, fordSpeed, fordSupport, mayFord, trackSeats } from './ford.js';
import { orbit } from './camera-motion.js';
import { supportedHeight } from './bridge-route.js';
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
import { twin } from './merge.js';
import { camera, layer } from './scene.js';
import { getEnemyAimPos } from '../../../game-mode/src/enemies/combat.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';

const feet = [[2.75, 4.45], [-2.75, 4.45], [5.05, -2.05], [-5.05, -2.05]];

export function wireField(renderer, world, start, flight, cars, lifetime) {
  field.tiles = new Map();
  ownTileHooks(lifetime, hooks, field);
  field.layer = layer;
  field.tick = 0;
  field.shade = () => {};
  /** 셰이더를 미리 엮는다. 지도는 화면이 아니라 필름의 그림에 그리므로 그 그림을 걸어 두고 엮어야 같은 셰이더가 나온다. */
  field.weave = object => {
    const target = renderer.getRenderTarget();
    renderer.setRenderTarget(world.film.picture);
    const trace = field.spawnTrace, at = trace && performance.now();
    try { return renderer.compileAsync(object, camera, world.scene); } finally { renderer.setRenderTarget(target); trace?.cost('tileCompile', at); }
  };
  wireTally(world);
  wireGround(world);
  wireRecoil();
  wireRuins(renderer, world);
  wireDecks(renderer, world);
  const streets = wireStreets(renderer, world, cars, lifetime);
  wireDrivers();
  let worker;
  const openRoads = () => { worker?.terminate(); return worker = new Worker(new URL('./roads-worker.js', import.meta.url), { type: 'module' }); };
  lifetime.defer(() => worker.terminate());
  wireRoads(world, openRoads(), start?.wave, openRoads);

  hooks.keepTile = tile => field.keepRuins(tile);
  hooks.opened = tile => { field.tiles.set(tile.id, tile); field.openBuildings(tile); field.openDecks(tile); field.openStreets(tile); field.closeRoads(); field.mapOpened?.(tile); };
  hooks.closed = tile => { if (field.tiles.get(tile.id) !== tile) return; field.closeBuildings(tile); field.closeDecks(tile); field.closeDrivers(tile); field.closeStreets(tile); field.tiles.delete(tile.id); field.closeRoads(); };
  // 조각의 물체는 서면 움직이지 않는다(차·사람·물은 인스턴스와 셰이더로 움직인다). 행렬을 프레임마다 다시 셈하지 않는다.
  const settled = () => {};
  // 한 재질을 인스턴스와 보통 메쉬가 나눠 쓰면 three 가 그릴 때마다 셰이더를 다시 고른다. 쓰는 방식마다 재질을 따로 준다.
  const used = new WeakMap(), pairs = [];
  const split = object => {
    const { material, geometry } = object;
    if (!object.isMesh || Array.isArray(material) || !material.isMeshStandardMaterial || object.customDepthMaterial) return;
    const way = [object.isInstancedMesh, Boolean(object.instanceColor), geometry.attributes.color?.itemSize].join();
    if (!used.has(material)) used.set(material, new Map([[way, material]]));
    const ways = used.get(material);
    if (!ways.has(way)) {
      const own = twin(material);
      used.set(own, ways); ways.set(way, own); pairs.push([new WeakRef(material), new WeakRef(own)]);
      world.shareTwin(material, own);
    }
    object.material = ways.get(way);
  };
  field.lightTwins = () => { for (let i = pairs.length - 1; i >= 0; i--) if (!pairs[i][0].deref() || !pairs[i][1].deref()) pairs.splice(i, 1); for (const [from, to] of pairs) { const a = from.deref(), b = to.deref(); if (a && b) b.emissiveIntensity = a.emissiveIntensity; } };
  const weaving = weaveQueue(field.weave);
  field.weaveNext = weaving.advance;
  lifetime.defer(weaving.close);
  hooks.joined = (tile, group, warming = flight) => {
    group.traverse(split);
    // 달리는 동안 새로 선 조각은 셰이더를 따로 엮은 뒤에 보인다. 그동안은 먼 땅이 대신한다.
    if (field.ready && !warming) weaving.hold(tile, group);
    if (!group.userData.moving) group.updateMatrixWorld = settled; field.joinRuins(tile, group); field.joinDecks(tile, group); field.joinStreets(tile, group); };
  // 전투 코드가 준비되기 전에 선 조각을 잇는다.
  for (const tile of hooks.takeTiles()) { hooks.opened(tile); if (tile.planting) hooks.planted(tile); for (const group of tile.group.children) hooks.joined(tile, group); }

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

  field.restore = () => { const again = field.restoreDecks(); for (const id of field.restoreStreets()) again.add(id); field.restoreBuildings(); field.boards?.restore(); field.restoreDrivers(); field.navigation.restore(); for (const id of again) world.again(id); field.closeRoads(); };

  const before = new THREE.Vector3();
  const ford = field.ford = { surface: 0, phase: 0, wet: false };
  let wetAhead = 0, floor = 0;
  field.supportedHeight = supportedHeight;
  const waterAt = (x, z, y) => {
    const body = field.waterBody(x, z);
    return body && !field.deckAt(x, z, y) ? body : 0;
  };
  function waterUnder(x, z, y, yaw = tankRoot.rotation.y) {
    if (field.deckAt(x, z, y)) return 0;
    let wet = waterAt(x, z, y);
    if (wet === 2) return wet;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    for (const [lx, lz] of feet) {
      const a = x + lx * cos + lz * sin, b = z - lx * sin + lz * cos;
      wet = Math.max(wet, waterAt(a, b, y));
      if (wet === 2) return wet;
    }
    return wet;
  }
  /** 차체를 `yaw` 로 돌려 곧장 갈 때 한강에 빠지지 않는 거리. */
  field.clearRun = (yaw, most) => {
    const p = tankRoot.position, sin = Math.sin(yaw), cos = Math.cos(yaw);
    let y = p.y, run = 0;
    // 상판이 갈라지는 틈은 발밑에서 바로 시작한다. 첫 걸음을 짧게 본다.
    for (let d = .1; d <= most; d += d < 1 ? .9 : 1) {
      const x = p.x + d * sin, z = p.z + d * cos;
      if (!field.ready2(x, z) || waterUnder(x, z, y, yaw) === 2) break;
      y = field.height(x, z, y + 1);
      run = d;
    }
    return run;
  };
  field.tankSpeed = () => wetAhead || ford.phase > 0 ? fordSpeed : 1;
  field.fordHeight = (land, dt) => {
    const p = tankRoot.position, wet = fordDepthAt(field, p.x, p.z, p.y) > 0;
    if (wet) {
      const surface = field.waterY(p.x, p.z);
      if (!ford.wet) floor = land;
      ford.surface = surface ?? ford.surface;
    }
    ford.wet = wet;
    ford.phase = fordPhase(ford.phase, wet, dt);
    if (!ford.phase) return land;
    const blend = fordBlend(ford.phase), dry = wet ? floor : land;
    return dry + (ford.surface - fordDepth - dry) * blend;
  };
  const bank = (x, z) => fordDepthAt(field, x, z, tankRoot.position.y + 1) < 0 ? field.height(x, z, tankRoot.position.y + 1) : -Infinity;
  field.fordSupport = (pitch, roll) => {
    if (!ford.phase && !wetAhead) return -Infinity;
    const p = tankRoot.position;
    return fordSupport(trackSeats, p.x, p.z, tankRoot.rotation.y, pitch, roll, bank);
  };
  field.placeTank = (spot = start) => {
    tankRoot.position.set(spot.at[0], field.height(...spot.at), spot.at[1]);
    tankRoot.rotation.y = spot.yaw;
    Object.assign(tankRoot.userData, { surfY: tankRoot.position.y, surfPitch: 0, surfRoll: 0, fall: 0 });
    before.copy(tankRoot.position);
    ford.phase = 0; ford.wet = false; wetAhead = 0;
  };
  field.limitTank = policy => {
    const p = tankRoot.position;
    const water = waterUnder(p.x, p.z, p.y);
    if (!field.ready2(p.x, p.z) || water && !mayFord(water, water === 2, false, field.driven(), field.navigation.stops.length) && waterUnder(before.x, before.z, p.y) !== water) {
      p.x = before.x; p.z = before.z; policy.vL *= .2; policy.vR *= .2; field.shore = field.clock;
      wetAhead = 0;
    } else wetAhead = water;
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
