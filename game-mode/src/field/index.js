// 광주 시험장: 경안천 수변 구역의 지도 자료로 전장을 세우고 원본 게임 코드에 이어 준다. 정본: [게임 모드](../../README.md#광주-시험장)
import * as THREE from '../compat/three.js';
import { loadMappedScene } from '../../../game-map/src/mapped/load-scene.js';
import { late } from '../late.js';
import { scene } from '../scene.js';
import { tankRoot } from '../tank/hull.js';
import { enemies, crushedWrecks } from '../enemies/assets.js';
import { audio } from '../audio/index.js';
import { clearAllEnemies, getEnemyAimPos, spawnEnemyWave } from '../enemies/combat.js';
import { field } from './hook.js';
import { makeGround, wireGround } from './ground.js';
import { dim, makeBuildings, wireBuildings } from './buildings.js';
import { makeBridges, restoreDecks, updateDecks } from './bridges.js';
import { dropProps, knock, makeStreets, paint, restoreProps, updateProps } from './street.js';
import { makeNetworks, moveEnemy, spawnWave, velocity, wireNetworks } from './network.js';
import { freshStats, makePilot, watch, wireStats } from './sim.js';

const region = '/game-map/data/gyeongan/';
const start = { at: [-3, -120], yaw: Math.PI }; // 광주대로 위, 송정교(북쪽 110m)를 바라본다
const fixed = 1 / 60;

/** 만들기를 12ms 토막으로 나눠 화면과 입력이 굳지 않게 한다. */
async function slices(steps) {
  for (let from = performance.now(); ;) {
    const { done, value } = steps.next();
    if (done) return value;
    if (performance.now() - from > 12) { await new Promise(run => setTimeout(run)); from = performance.now(); }
  }
}

export async function openField(update) {
  document.body.dataset.field = field.id;
  const cover = document.createElement('div');
  cover.className = 'field-loading'; cover.textContent = '광주 경안천 지도를 불러오는 중';
  document.body.append(cover);
  try { await build(update, cover); } catch (error) { cover.textContent = '광주 지도를 열지 못했습니다. 새로고침하세요.'; throw error; }
  cover.remove();
}

async function build(update, cover) {
  const data = await loadMappedScene(region);
  cover.textContent = '광주 전장을 세우는 중';
  const ground = await slices(makeGround(data));
  // 건물을 만들 때 기초가 땅까지 닿도록 높이를 묻는다.
  const buildings = await slices(makeBuildings(data, ground.land));
  field.land = ground.land; field.water = ground.water;
  const decks = await slices(makeBridges(data, ground.land, paint));
  wireGround(ground, buildings, decks);
  wireBuildings(buildings);
  dim();
  field.stats = freshStats();
  await slices(makeStreets(data, ground));
  const networks = await slices(makeNetworks(data, ground.bounds));
  wireNetworks(networks);
  const roads = field.snapshotRoads();
  Object.assign(field, { data, buildings, decks, moveEnemy, spawnWave, velocity, tick: 0 });
  wireStats();
  wireTank(ground.bounds);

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
  field.onDeck = b => {
    const inside = (x, z) => field.gap(b, x, z) === 0;
    field.closeRoads(b); dropProps(inside); field.onCollapse(b);
    for (const w of crushedWrecks) if (inside(w.root.position.x, w.root.position.z)) w.baseY = w.root.position.y = field.land(w.root.position.x, w.root.position.z);
  };
  field.restore = () => { field.restoreBuildings(); restoreDecks(decks); restoreProps(); field.restoreRoads(roads); };

  // 카메라와 탱크 사이에 건물이나 땅이 들면 앞으로 당긴다.
  const back = new THREE.Vector3();
  let reach;
  field.camReach = dt => {
    back.set(Math.sin(late.camYaw) * Math.cos(late.camPitch), Math.sin(late.camPitch), Math.cos(late.camYaw) * Math.cos(late.camPitch));
    const open = Math.max(11, Math.min(late.camDist, field.march(late.camTarget, back, late.camDist + 1, 1.5, 7) - 1));
    reach = reach === undefined || open < reach ? open : Math.min(late.camDist, reach + (open - reach) * Math.min(1, dt * 2.5));
    return reach;
  };

  // 한 걸음. 시뮬레이션은 난수와 시각을 씨앗에서만 뽑아 같은 씨앗이면 같은 결과가 나온다. 소리는 따로 뽑는다.
  const native = Math.random;
  let state = field.seed >>> 0 || 1;
  const seeded = () => { state = state + 0x6D2B79F5 | 0; let t = Math.imul(state ^ state >>> 15, 1 | state); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  if (field.sim) for (let kind = Object.getPrototypeOf(audio); kind !== Object.prototype; kind = Object.getPrototypeOf(kind)) for (const name of Object.getOwnPropertyNames(kind)) if (/^(play|update)/.test(name) && !Object.hasOwn(audio, name)) {
    const play = audio[name];
    audio[name] = (...args) => { const now = Math.random; Math.random = native; try { return play.apply(audio, args); } finally { Math.random = now; } };
  }
  const step = () => {
    if (field.sim) Math.random = seeded;
    try {
      field.tick++; field.clock += fixed;
      for (let i = 0; i < field.queue.length;) if (field.queue[i].at <= field.clock) field.queue.splice(i, 1)[0].run(); else i++;
      update(field.clock * 1000, fixed);
      updateDecks(fixed); updateProps(fixed);
      if (field.tick % 30 === 0) field.trim();
      watch(fixed);
    } catch (error) { field.stats.errors.push(String(error?.stack ?? error).slice(0, 400)); if (field.stats.errors.length > 20) throw error; }
    finally { Math.random = native; }
  };
  let owed = 0;
  const limit = field.sim ? (Number(new URLSearchParams(location.search).get('time')) || 180) : Infinity;
  field.paused = false;
  field.advance = real => {
    if (field.paused) return;
    owed = Math.min(owed + real, fixed * 3);
    while (owed >= fixed - 1e-6 && field.clock < limit) { step(); owed -= fixed; }
    field.status();
  };
  /** 그리지 않고 게임 시각으로 seconds 만큼 돌린다(검사용). */
  field.run = seconds => { for (let i = Math.round(seconds / fixed); i > 0; i--) step(); return field.report(); };
  field.step = step;

  late.enemyFireEnabled = true;
  field.ready = true;
  field.placeTank();
  late.camTarget.copy(late.tgtLook).add(tankRoot.position);
  // 원본의 전면 쿼터는 앞에서 탱크를 보는 각이다. 달릴 앞길이 보이도록 뒤에서 연다.
  late.camYaw = late.tgtYaw = .42; late.camPitch = late.tgtPitch = .36; late.camDist = late.tgtDist = 34;
  if (field.sim) makePilot(seeded);
  if (new URLSearchParams(location.search).has('debug')) window.__field = field, Object.assign(field, { enemies, tankRoot, late, THREE, scene, spawnEnemyWave, clearAllEnemies, knock });
}

function wireTank([west, north, east, south]) {
  const before = new THREE.Vector3();
  const feet = [[2.75, 4.45], [-2.75, 4.45], [5.05, -2.05], [-5.05, -2.05]];
  const wade = (x, z, y) => feet.some(([lx, lz]) => { const sin = Math.sin(tankRoot.rotation.y), cos = Math.cos(tankRoot.rotation.y), px = x + lx * cos + lz * sin, pz = z - lx * sin + lz * cos; return field.water(px, pz) === 1 && !(field.deckAt(px, pz)?.deckY < y + 2); });
  field.placeTank = () => {
    tankRoot.position.set(start.at[0], field.height(...start.at), start.at[1]);
    tankRoot.rotation.y = start.yaw;
    Object.assign(tankRoot.userData, { surfY: tankRoot.position.y, surfPitch: 0, surfRoll: 0, fall: 0 });
    before.copy(tankRoot.position);
  };
  // 강에는 들어가지 못한다. 다리가 끊겨 강에 떨어진 탱크는 걸어 나올 수 있다.
  field.limitTank = policy => {
    const p = tankRoot.position;
    p.x = THREE.MathUtils.clamp(p.x, west, east); p.z = THREE.MathUtils.clamp(p.z, north, south);
    if (wade(p.x, p.z, p.y) && !wade(before.x, before.z, p.y)) { p.x = before.x; p.z = before.z; policy.vL *= .2; policy.vR *= .2; field.shore = field.clock; }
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
}
