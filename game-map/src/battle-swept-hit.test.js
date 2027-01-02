// 정본: [지도 전투](../../design/BATTLE-CANON.md#전투-효과음과-불길)
// 한 걸음에 10m 를 가는 탄과 폭탄이 얇은 벽·땅·적·우리 전차를 건너뛰지 않는지 실제 갱신 함수로 본다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as T from 'three';
import { boardField, standing } from './ads/boards.js';
import { configureOrdnance, freeFallBombs, prepareOrdnance, updateFreeFallBombsAndMarkers } from '../../game-mode/src/enemies/jets.js';
import { floorGap } from '../../game-mode/src/enemies/floors.js';
import { bindEnemyRules } from '../../game-mode/src/enemies/rule-ports.js';

globalThis.location = { search: '?battle' };
const { field } = await import('../../game-mode/src/field/hook.js');
delete globalThis.location;
const data = source => 'data:text/javascript,' + encodeURIComponent(source);
const three = import.meta.resolve('three');
const log = data('export const projectiles = [], hurt = [], hits = [], near = [], land = { at: () => 0 };');
const { projectiles, hurt, hits, near, land } = await import(log);
/** 건물은 x 가 ±hw, z 가 z0~z1 인 상자다. */
const overBuilding = (b, x, z, pad) => Math.abs(x) <= b.hw + pad && z >= b.z0 - pad && z <= b.z1 + pad;
const spawn = data(`import { projectiles } from '${log}'; export { projectiles };
  export const flameStreams = [], groundFires = [], igniteGround = () => {}, shellCasings = [], vfxParticles = [], releaseCasingAt = () => {}, releaseFireAt = () => {}, releaseFlameAt = () => {}, releaseSpriteAt = () => {}, sweepSprites = () => {},
    spawnImpactExplosion = () => {}, spawnSprite = () => {};`);
const assets = data('export const enemies = [], crushedWrecks = [], enemyGroup = null');
const { enemies } = await import(assets);
const hull = data(`import { Group } from '${three}'; export const tankRoot = new Group();`), { tankRoot: tank } = await import(hull);
const update = new Map([
  ['../compat/three.js', three], ['../scene.js', data('export const scene = null')], ['../tank/hull.js', hull],
  ['../world/terrain.js', data(`import { land } from '${log}'; export const sampleTerrainHeight = (x, z, y) => land.at(x, z, y);`)],
  ['../audio/index.js', data('export const audio = { lib: {}, playBulletHit() {}, playArmorRicochet() {}, playWhiz() {} }')],
  ['../world/buildings.js', data(`import { hits, near } from '${log}'; export const concreteDebris = [], destructibleBuildings = [], fallingTiers = [], fracturedChunks = [], refBuildings = { visible: true }, buildingGap = () => Infinity, buildingsNear = () => near, damageBuilding = b => hits.push(b), spawnBuildingDebris = () => {}, spawnFloorDust = () => {}, overBuilding = ${overBuilding}, collapseBuilding = () => {}`)],
  ['./spawn.js', spawn], ['../enemies/wrecks.js', data('export const retireHull = () => {}')], ['../weapons/guns.js', data('export const fireSalvo = null, matchesTargetMode = () => true')],
  ['../weapons/projectile-pool.js', data('export const releaseProjectileAt = (list, i) => list.splice(i, 1)')], ['../enemies/assets.js', assets],
  ['../enemies/combat.js', data(`import { hurt } from '${log}'; export const damageEnemy = e => hurt.push(e), fireSecondaryWeapons = null, spawnWreckDebris = () => {}, getEnemyAimPos = (e, out) => out.copy(e.root.position);`)],
]);
registerHooks({ resolve(id, context, next) {
  const from = context.parentURL ?? '';
  if (/\/effects\/(collapse|falling-wrecks|flames|particles|shot-flight|shot-hit|update)\.js$/.test(from) && update.has(id)) return { shortCircuit: true, url: update.get(id) };
  if (from.endsWith('/battle/boards.js')) for (const [end, url] of [['effects/spawn.js', spawn], ['tank/hull.js', hull], ['./hooks.js', data('export const hooks = { fallen: new Map() }')]]) if (id.endsWith(end)) return { shortCircuit: true, url };
  return next(id, context);
} });
globalThis.document ??= { getElementById: () => ({ classList: { add() {}, remove() {} }, style: {} }), querySelectorAll: () => [] };
const { wireBoards } = await import('./battle/boards.js');
const { updateVFX } = await import('../../game-mode/src/effects/update.js');

const told = [];
Object.assign(field, { ready: true, separate: [], onHit: (pr, what) => told.push({ ...what, at: pr.grp.position.toArray() }), onKill() {}, shock() {} });

/** 앞 시험의 것을 치운다. */
function reset() {
  projectiles.length = hurt.length = hits.length = near.length = enemies.length = told.length = freeFallBombs.length = 0;
  land.at = () => 0;
  field.squad = field.boards = undefined;
  tank.position.set(1000, 0, 0);
}
const wall = (z, more) => { const b = { state: 'intact', z0: z - .25, z1: z + .25, hw: 8, baseY: 0, h: 30, ...more }; near.push(b); return b; };
const foe = (z, more) => { const en = { alive: true, radius: 2.7, root: new T.Object3D(), ...more }; en.root.position.set(0, 3, z); enemies.push(en); return en; };
/** z=0 에서 +z 로 200m/s. 0.05초에 10m 를 간다. */
function shot(more = {}, at = [0, 3, 0], vel = [0, 0, 200]) {
  const pr = { kind: 'losat', grp: new T.Object3D(), vel: new T.Vector3(...vel), age: 1, maxLife: 9, grav: 0, ...more };
  pr.grp.position.set(...at);
  projectiles.push(pr);
  return pr;
}
/** 한 걸음 돌리고, 닿았으면 그 결과를 돌려준다. */
const step = (dt = .05) => { updateVFX(dt); return told.at(-1); };
const close = (got, want, by = .03) => assert.ok(Math.abs(got - want) <= by, `${got} ≠ ${want}`);

test('한 걸음 사이에 선 적을 건너뛰지 않고 몸체에 닿은 자리에서 터진다', () => {
  reset();
  const en = foe(5);
  shot();
  const got = step();
  assert.equal(got?.directHitEnemy, en);
  close(got.at[2], 2.3);
});

test('0.5m 두께의 벽을 건너뛰지 않고 닿은 자리에서 터진다', () => {
  reset();
  const b = wall(5);
  shot();
  const got = step();
  assert.equal(got?.directHitBuilding, b);
  close(got.at[2], 4.05);
  assert.deepEqual(hits, [b]);
});

test('벽이 앞이면 벽만, 적이 앞이면 적만 맞는다', () => {
  reset();
  const b = wall(3);
  foe(9);
  shot();
  assert.equal(step()?.directHitBuilding, b);
  assert.equal(told[0].directHitEnemy, null);
  assert.deepEqual(hurt, []);

  reset();
  const en = foe(5);
  wall(9.5);
  shot();
  assert.equal(step()?.directHitEnemy, en);
  assert.equal(told[0].directHitBuilding, null);
  assert.deepEqual(hits, []);
});

test('목록에서 먼 적이 앞서 있어도 가까운 적이 맞는다', () => {
  reset();
  foe(9);
  const first = foe(4);
  shot();
  assert.equal(step()?.directHitEnemy, first);
});

test('능선과 벽은 가까운 쪽에 닿는다', () => {
  reset();
  land.at = (x, z) => Math.abs(z - 3) < 1 ? 5 : 0;
  wall(8);
  shot();
  let got = step();
  assert.equal(got?.hitGround, true);
  assert.equal(got.directHitBuilding, null);
  close(got.at[2], 2);

  reset();
  land.at = (x, z) => Math.abs(z - 8) < 1 ? 5 : 0;
  const b = wall(3);
  shot();
  got = step();
  assert.equal(got?.directHitBuilding, b);
  assert.equal(got.hitGround, false);
});

test('적탄은 우리 전차, 호위전차, 벽 가운데 먼저 닿은 것에 맞는다', () => {
  const escort = {};
  const squad = from => ({ at: p => p.z >= from && p.z <= from + 5 ? escort : null, struck() {} });
  const fire = () => { shot({ kind: 'enemyShell', fromEnemy: true }); return step(); };

  reset();
  tank.position.set(0, 0, 12);
  let got = fire();
  assert.equal(got?.hitPlayer, true);
  close(got.at[2], 5.8);

  reset();
  tank.position.set(0, 0, 12);
  field.squad = squad(1);
  got = fire();
  assert.equal(got?.hitEscort, escort);
  assert.equal(got.hitPlayer, false);
  close(got.at[2], 1);

  reset();
  tank.position.set(0, 0, 12);
  field.squad = squad(8);
  got = fire();
  assert.equal(got?.hitPlayer, true);
  assert.equal(got.hitEscort, null);

  reset();
  tank.position.set(0, 0, 12);
  field.squad = squad(8);
  const b = wall(3);
  got = fire();
  assert.equal(got?.directHitBuilding, b);
  assert.equal(got.hitPlayer, false);
});

test('지붕 위와 벽 옆을 지나는 탄은 맞지 않고 자리가 그대로다', () => {
  reset();
  wall(5);
  foe(5);
  const over = shot({}, [0, 40, 0]), beside = shot({}, [20, 3, 0]);
  assert.equal(step(), undefined);
  assert.deepEqual(over.grp.position.toArray(), [0, 40, 10]);
  assert.deepEqual(beside.grp.position.toArray(), [20, 3, 10]);
});

test('길이가 없는 걸음은 그 점만 본다', () => {
  for (const [dt, vel] of [[.05, [0, 0, 0]], [0, [0, 0, 200]]]) {
    reset();
    const b = wall(5);
    shot({}, [0, 3, 5], vel);
    assert.equal(step(dt)?.directHitBuilding, b);
    reset();
    const en = foe(5);
    shot({}, [0, 3, 5], vel);
    assert.equal(step(dt)?.directHitEnemy, en);
    reset();
    wall(5);
    foe(20);
    shot({}, [0, 3, 0], vel);
    assert.equal(step(dt), undefined);
  }
});

test('올라가는 곡사탄은 벽을 넘는다', () => {
  reset();
  wall(5);
  shot({ kind: 'mortar120' }, [0, 3, 0], [0, 1, 200]);
  assert.equal(step(), undefined);
});

test('20·60·120fps 에서 같은 자리에 닿는다', () => {
  for (const fps of [20, 60, 120]) {
    reset();
    wall(37);
    shot();
    for (let i = 0; i < fps && !told.length; i++) step(1 / fps);
    close(told[0].at[2], 36.05);
  }
});

test('벽 앞의 광고판은 부서지고 벽 뒤의 광고판은 그대로다', () => {
  const site = z => ({ id: `0_0/roof-board/${z}`, tile: '0_0', kind: 'roof-board', basis: 'rule', source: 's' + z, at: [0, 9, z], facing: 0, slope: 0, size: [12, 6.75], building: 'b' + z, view: [0, z + 20] });
  for (const [boardZ, wallZ, struck] of [[5, 3, true], [0, 7, false]]) {
    reset();
    const boards = boardField([site(boardZ)], () => [0, 0], () => 0);
    wireBoards({ roadAt: () => 0 });
    field.boards.use(boards);
    wall(wallZ);
    shot({ kind: 'main' }, [0, 9, 10], [0, 0, -200]);
    step();
    assert.equal(boards.state[0] !== standing, struck);
  }
});

/** z=`at` 에서 +z 를 막는 판. */
const boardAt = (kind, at, id = at) => ({ id: `0_0/${kind}/${id}`, tile: '0_0', kind, basis: 'rule', source: 's' + id, at: [0, 9, at], facing: 0, slope: 0, size: [12, 6.75], building: 'b' + id, view: [0, at + 20] });
function hang(...sites) {
  const boards = boardField(sites, () => [0, 0], () => 0);
  wireBoards({ roadAt: () => 0 });
  field.boards.use(boards);
  return boards;
}
/** z=10 에서 -z 로 한 걸음에 10m. */
const toZero = (more = {}) => shot({ kind: 'main', ...more }, [0, 9, 10], [0, 0, -200]);

test('적 앞의 광고판이 포탄을 막고 적은 맞지 않는다', () => {
  reset();
  const boards = hang(boardAt('roof-board', 5));
  foe(-4).root.position.y = 9;
  toZero();
  const got = step();
  assert.equal(got?.hitBoard, true);
  assert.equal(got.directHitEnemy, null);
  assert.deepEqual(hurt, []);
  assert.notEqual(boards.state[0], standing);
  close(got.at[2], 5);
});

test('광고판에 맞은 포탄은 판에 닿은 자리에서 터진다', () => {
  reset();
  hang(boardAt('roof-board', 5));
  const pr = toZero();
  close(step()?.at[2], 5);
  close(pr.grp.position.z, 5);
});

test('적보다 뒤의 광고판은 그대로다', () => {
  reset();
  const boards = hang(boardAt('roof-board', -3));
  const en = foe(4);
  en.root.position.y = 9;
  toZero();
  assert.equal(step()?.directHitEnemy, en);
  assert.equal(told[0].hitBoard, false);
  assert.equal(boards.state[0], standing);
});

test('지나가는 판 너머에 선 광고판도 한 걸음 안에서 막는다', () => {
  reset();
  const boards = hang(boardAt('wall-screen', 8), boardAt('roof-board', 4));
  toZero();
  close(step()?.at[2], 4);
  assert.notEqual(boards.state[0], standing);
  assert.notEqual(boards.state[1], standing);
});

const blown = [];
function bombing(t, more) {
  reset();
  blown.length = 0;
  t.after(bindEnemyRules({
    state: { playerPosition: () => ({ x: 1000, y: 0, z: 0 }), enemies: [] },
    terrain: { heightAt: (x, z, y) => land.at(x, z, y), buildingsVisible: () => true, buildingsNear: () => near, overBuilding, buildingGap: () => Infinity, damageBuilding: b => hits.push(b) },
    flight: { bombPosition: fb => fb.pos, orient() {}, bombTrail() {}, explode: at => blown.push({ ...at }), shake() {}, playerImpact() {}, setBlame() {}, squadBombed() {} },
    ...more,
  }));
  configureOrdnance(() => ({ releaseBomb: fb => freeFallBombs.splice(freeFallBombs.indexOf(fb), 1), dispose() {} }));
  const pool = prepareOrdnance();
  t.after(() => { pool.dispose(); configureOrdnance(undefined); });
}
/** 이번 걸음의 중력을 더한 속도가 `vel` 이 되는 폭탄 하나를 0.05초 돌린다. */
function drop([x, y, z], [vx, vy, vz], age = 0) {
  freeFallBombs.push({ pos: { x, y, z }, vel: { x: vx, y: vy + 28 * .05, z: vz }, age, smokeCd: 1 });
  updateFreeFallBombsAndMarkers(.05);
  return blown.at(-1);
}

test('폭탄은 한 걸음 사이의 얇은 벽을 건너뛰지 않는다', t => {
  bombing(t);
  const b = wall(5);
  const at = drop([0, 10, 0], [0, 0, 200]);
  assert.ok(at);
  close(at.z, 3.95);
  assert.deepEqual(hits, [b]);
});

test('폭탄은 능선을 건너뛰지 않고, 땅에는 닿은 자리에서 터진다', t => {
  bombing(t);
  land.at = (x, z) => Math.abs(z - 5) < .5 ? 12 : 0;
  close(drop([0, 10, 0], [0, 0, 200]).z, 4.5);
  land.at = () => 0;
  const at = drop([0, 5, 0], [0, -200, 40]);
  close(at.y, .35);
  close(at.z, .93, .05);
});

test('지붕이 땅보다 먼저면 지붕에서 터진다', t => {
  bombing(t);
  const b = wall(0, { z0: -1, z1: 1, h: 8 });
  close(drop([0, 15, 0], [0, -400, 0]).y, 8.8);
  assert.deepEqual(hits, [b]);
});

test('8초가 지난 폭탄은 닿은 것이 없어도 걸음 끝에서 터진다', t => {
  bombing(t);
  wall(40);
  const at = drop([0, 50, 0], [0, 0, 200], 8);
  assert.deepEqual([at.x, at.z], [0, 10]);
  assert.deepEqual(hits, []);
});

/** 폭발이 다치게 한 것을 적는다. 적은 `[수평 거리, 높이]` 다. */
function blast(t, foes, tankAt = [1000, 0]) {
  const got = { damage: [], player: 0, squad: [] };
  const units = foes.map(([x, y]) => ({ alive: true, kind: 'light', at: { x, y, z: 0 } }));
  bombing(t, {
    state: { playerPosition: () => ({ x: tankAt[0], y: tankAt[1], z: 0 }), enemies: units, position: e => e.at },
    flight: { bombPosition: fb => fb.pos, orient() {}, bombTrail() {}, explode: at => blown.push({ ...at }), shake() {}, setBlame() {},
      playerImpact: () => got.player++, damage: (en, amount) => got.damage.push([units.indexOf(en), amount]), squadBombed: (at, measure) => got.squad.push([0, 8, 12].filter(y => measure(y, 1) <= 14.5)) },
  });
  return got;
}
/** 반지름 12m, 윗면 `top`, 두께 1m 의 상판. */
function viaduct(top) {
  land.at = (x, z, y) => Math.abs(z) < 12 && (y === undefined || y > top - 2) ? top : 0;
  return wall(0, { hw: 12, z0: -12, z1: 12, baseY: top - 1, h: 1, topAt: () => top, depth: 1 });
}

test('지붕에서 터진 폭탄은 땅의 전차와 적을 다치게 하지 않는다', t => {
  const got = blast(t, [[9, 0]], [9, 0]);
  wall(0, { z0: -5, z1: 5, h: 12 });
  drop([0, 20, 0], [0, -400, 0]);
  assert.deepEqual([got.damage, got.player, got.squad], [[], 0, [[12]]]);
});

test('낮은 벽과 땅에서 터진 폭탄의 피해', t => {
  const got = blast(t, [[9, 0]], [9, 0]);
  wall(5);
  drop([0, 2, 0], [0, 0, 200]);
  assert.deepEqual([got.damage, got.player, got.squad], [[[0, 85 * (1 - Math.hypot(9, blown[0].z) / 16)]], 1, [[0]]]);
  near.length = got.damage.length = got.squad.length = 0;
  drop([0, 5, 0], [0, -200, 0]);
  assert.deepEqual([got.damage, got.player, got.squad], [[[0, 85 * (1 - 9 / 16)]], 2, [[0]]]);
});

test('상판 위에서 터진 폭탄은 상판 위만 다치게 한다', t => {
  const got = blast(t, [[6, 0], [6, 8]], [6, 0]);
  viaduct(8);
  drop([0, 15, 0], [0, -400, 0]);
  assert.deepEqual([got.damage.map(([i]) => i), got.player, got.squad], [[1], 0, [[8]]]);
});

test('상판 밑에서 터진 폭탄은 상판 밑만 다치게 한다', t => {
  const got = blast(t, [[6, 0], [6, 8]], [6, 8]);
  viaduct(8);
  drop([0, 5, 0], [0, -200, 40]);
  assert.deepEqual([got.damage.map(([i]) => i), got.player, got.squad], [[0], 0, [[0]]]);
});

test('높은 벽에서 터진 폭탄은 땅의 전차와 적에게 닿지 않는다', t => {
  const got = blast(t, [[6, 0]], [6, 0]);
  wall(5, { h: 60 });
  for (const height of [29, 49]) drop([0, height, 0], [0, 0, 200]);
  assert.deepEqual([got.damage, got.player, got.squad], [[], 0, [[], []]]);
  // 9m 는 바닥 층 위로 솟은 만큼 멀어져 약하게 닿는다.
  const at = drop([0, 9, 0], [0, 0, 200]);
  close(at.y, 9, .5);
  assert.deepEqual([got.damage, got.player], [[[0, 85 * (1 - Math.hypot(6, at.z, at.y - floorGap) / 16)]], 1]);
});

test('14m 떨어져 2.8m 높은 비탈의 적은 전처럼 다친다', t => {
  const got = blast(t, [[14, 2.8], [1, 2.8]]);
  drop([0, 5, 0], [0, -200, 0]);
  assert.deepEqual(got.damage.map(([i]) => i), [0]);
});

test('높은 상판의 폭발은 한참 밑의 건물에 닿지 않는다', t => {
  for (const [top, reached] of [[30, false], [8, true]]) {
    bombing(t, { terrain: { heightAt: (x, z, y) => land.at(x, z, y), buildingsVisible: () => true, buildingsNear: () => near, overBuilding, buildingGap: () => 0, damageBuilding: b => hits.push(b) } });
    viaduct(top);
    const low = { state: 'intact', z0: 40, z1: 41, hw: 1, baseY: 0, h: 5 };
    near.push(low);
    drop([0, top + 15, 0], [0, -400, 0]);
    assert.equal(hits.includes(low), reached, `${top}`);
  }
});
