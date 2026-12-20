// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 원본 전투 코드가 땅·건물·적에 대해 묻는 것(game-mode/src/field/hook.js)을 지도의 조각들이 답하게 잇는다.
import * as THREE from 'three';
import { fordBlend, fordDepth, fordPhase, fordSpeed, fordSupport, mayFord, trackSeats } from './ford.js';
import { hooks } from './hooks.js';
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

export function wireField(renderer, world, start) {
  field.tiles = new Map();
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
  wireRecoil();
  wireRuins(renderer, world);
  wireDecks(renderer, world);
  const streets = wireStreets(renderer, world);
  wireDrivers();
  wireRoads(world, new Worker(new URL('./roads-worker.js', import.meta.url), { type: 'module' }));

  hooks.opened = tile => { field.tiles.set(tile.id, tile); field.openBuildings(tile); field.openDecks(tile); field.openStreets(tile); field.closeRoads(); field.mapOpened?.(tile); };
  hooks.closed = tile => { if (field.tiles.get(tile.id) !== tile) return; field.closeBuildings(tile); field.closeDecks(tile); field.closeDrivers(tile); field.closeStreets(tile); field.tiles.delete(tile.id); field.closeRoads(); };
  // 조각의 물체는 서면 움직이지 않는다(차·사람·물은 인스턴스와 셰이더로 움직인다). 행렬을 프레임마다 다시 셈하지 않는다.
  const settled = () => {};
  // 한 재질을 인스턴스와 보통 메쉬가 나눠 쓰면 three 가 그릴 때마다 셰이더를 다시 고른다. 쓰는 방식마다 재질을 따로 준다.
  const used = new WeakMap(), common = new Set(Object.values(world.mats).flat().filter(value => value?.isMaterial)), pairs = [];
  const split = object => {
    const { material, geometry } = object;
    if (!object.isMesh || Array.isArray(material) || !material.isMeshStandardMaterial || object.customDepthMaterial) return;
    const way = [object.isInstancedMesh, Boolean(object.instanceColor), geometry.attributes.color?.itemSize].join();
    if (!used.has(material)) used.set(material, new Map([[way, material]]));
    const ways = used.get(material);
    if (!ways.has(way)) {
      const own = twin(material);
      used.set(own, ways); ways.set(way, own); pairs.push([new WeakRef(material), new WeakRef(own)]);
      // 조각들이 함께 쓰는 재질은 조각 하나가 닫힌다고 버리지 않는다.
      if (common.has(material)) own.dispose = () => {};
    }
    object.material = ways.get(way);
  };
  field.lightTwins = () => { for (let i = pairs.length - 1; i >= 0; i--) if (!pairs[i][0].deref() || !pairs[i][1].deref()) pairs.splice(i, 1); for (const [from, to] of pairs) { const a = from.deref(), b = to.deref(); if (a && b) b.emissiveIntensity = a.emissiveIntensity; } };
  hooks.joined = (tile, group) => {
    group.traverse(split);
    // 달리는 동안 새로 선 조각은 셰이더를 따로 엮은 뒤에 보인다. 그동안은 먼 땅이 대신한다.
    if (field.ready && !group.userData.moving) { group.visible = false; field.weave(group).catch(() => {}).finally(() => { group.visible = true; }); }
    if (!group.userData.moving) group.updateMatrixWorld = settled; field.joinRuins(tile, group); field.joinDecks(tile, group); field.joinStreets(tile, group); };
  // 전투 코드가 준비되기 전에 선 조각을 잇는다.
  for (const tile of hooks.tiles.values()) { hooks.opened(tile); if (tile.planting) hooks.planted(tile); for (const group of tile.group.children) hooks.joined(tile, group); }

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

  field.restore = () => { const again = field.restoreDecks(); for (const id of field.restoreStreets()) again.add(id); field.restoreBuildings(); field.restoreDrivers(); field.navigation.restore(); for (const id of again) world.again(id); field.closeRoads(); };

  const before = new THREE.Vector3();
  const ford = field.ford = { surface: 0, phase: 0, wet: false };
  let wetAhead = 0, floor = 0;
  const waterAt = (x, z, y) => field.water(x, z) === 1 && !field.deckAt(x, z, y) ? field.hanAt(x, z) ? 2 : 1 : 0;
  function waterUnder(x, z, y) {
    if (field.deckAt(x, z, y)) return 0;
    let wet = waterAt(x, z, y);
    if (wet === 2) return wet;
    const sin = Math.sin(tankRoot.rotation.y), cos = Math.cos(tankRoot.rotation.y);
    for (const [lx, lz] of feet) {
      const a = x + lx * cos + lz * sin, b = z - lx * sin + lz * cos;
      wet = Math.max(wet, waterAt(a, b, y));
      if (wet === 2) return wet;
    }
    return wet;
  }
  field.tankSpeed = () => wetAhead || ford.phase > 0 ? fordSpeed : 1;
  field.fordHeight = (land, dt) => {
    const p = tankRoot.position, wet = field.waterDepth(p.x, p.z) > 0;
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
  const bank = (x, z) => field.waterDepth(x, z) < 0 ? field.height(x, z, tankRoot.position.y + 1) : -Infinity;
  field.fordSupport = (pitch, roll) => {
    if (!ford.phase && !wetAhead) return -Infinity;
    const p = tankRoot.position;
    return fordSupport(trackSeats, p.x, p.z, tankRoot.rotation.y, pitch, roll, bank);
  };
  field.placeTank = () => {
    tankRoot.position.set(start.at[0], field.height(...start.at), start.at[1]);
    tankRoot.rotation.y = start.yaw;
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

  // 카메라와 탱크 사이에 건물이나 땅이 들면 앞으로 당긴다. 너무 가까워지면 벽 위로 올라가 내려다본다.
  const back = new THREE.Vector3(), from = new THREE.Vector3(), side = new THREE.Vector3(), under = new THREE.Vector3();
  const clear = (pitch, far, yaw = late.camYaw) => {
    side.set(Math.cos(yaw), 0, -Math.sin(yaw));
    back.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    let open = far;
    // 가운데와, 카메라 쪽으로 갈수록 양옆 4.5m 까지 벌어지는 두 선을 함께 본다. 가까운 벽이 화면 옆을 덮지 않는다.
    for (const aside of [0, 4.5, -4.5]) open = Math.min(open, field.march(late.camTarget, from.copy(back).multiplyScalar(far).addScaledVector(side, aside).normalize(), far + 1.5, 1.5, 6.5) - 1.5);
    // 시선보다 낮은 나란한 선도 본다. 지붕 난간 바로 위에 앉아 난간이 탱크를 가리는 일이 없다.
    under.copy(late.camTarget); under.y -= Math.max(0, Math.min(3, pitch * 8));
    return Math.min(open, field.march(under, back, far + 1.5, 1.5, 6.5) - 1.5);
  };
  let reach, lift = 0;
  /** 이 방향에서 탱크가 보이는 거리의 몫(0~1). 자동 시점이 높은 건물 사이에서 트인 쪽을 고를 때 묻는다. */
  field.camOpen = yaw => Math.max(0, Math.min(1, clear(late.camPitch, late.camDist, yaw) / late.camDist));
  field.camLift = 0;
  field.camReach = dt => {
    const far = late.camDist;
    // 멀리서 보는 화면(세로 화면)일수록 덜 붙는다. 탱크가 화면 밖으로 잘리지 않는다.
    const least = Math.min(far, Math.max(15, Math.min(32, far * .48)));
    let open = clear(late.camPitch, far), want = 0;
    if (open < least) for (want = .12; want < 1.05 && late.camPitch + want < 1.45; want += .12) { const next = clear(late.camPitch + want, far); if (next > open) open = next; if (open >= least) break; }
    open = Math.max(9, open);
    lift += (want - lift) * Math.min(1, dt * (want > lift ? 7 : 1.6));
    field.camLift = lift;
    // 올라가거나 내려오는 동안에도 벽 앞에 머문다.
    const now = Math.max(9, clear(late.camPitch + lift, far));
    reach = reach === undefined || now < reach ? now : Math.min(far, reach + (now - reach) * Math.min(1, dt * 2.5));
    return reach;
  };
  return streets;
}
