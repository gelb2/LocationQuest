// 정본: [광고판 파괴와 다시 걸기](../../SKY-ADS-CANON.md#광고판-파괴와-다시-걸기)
// 날아가는 포탄이 광고판을 부수는 것을 실제 갱신 함수로 본다. 광고판은 적의 수와 격파, 조준에 들어가지 않는다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from 'three';
import { boardField, falling, gone, standing } from './ads/boards.js';

globalThis.location = { search: '?battle' };
const { field } = await import('../../game-mode/src/field/hook.js');
delete globalThis.location;
const data = source => 'data:text/javascript,' + encodeURIComponent(source);
const three = import.meta.resolve('three');
const log = data('export const projectiles = [], bursts = [], hurt = [], hits = [], near = []');
const { projectiles, bursts, hurt, hits, near } = await import(log);
const spawn = data(`import { bursts, projectiles } from '${log}'; export { projectiles };
  export const flameStreams = [], groundFires = [], igniteGround = () => {}, shellCasings = [], vfxParticles = [], releaseCasingAt = () => {}, releaseFireAt = () => {}, releaseFlameAt = () => {}, releaseSpriteAt = () => {}, sweepSprites = () => {},
    spawnImpactExplosion = (at, scale) => bursts.push([at.x, at.y, at.z, scale]), spawnSprite = () => {};`);
const assets = data('export const enemies = [], crushedWrecks = [], enemyGroup = null');
const { enemies } = await import(assets);
const hull = data(`import { Group } from '${three}'; export const tankRoot = new Group();`), { tankRoot: tank } = await import(hull);
const update = new Map([
  ['../compat/three.js', three], ['../scene.js', data('export const scene = null')], ['../world/terrain.js', data('export const sampleTerrainHeight = () => 0')], ['../tank/hull.js', hull],
  ['../audio/index.js', data('export const audio = { lib: {}, playBulletHit() {} }')],
  ['../world/buildings.js', data(`import { hits, near } from '${log}'; export const concreteDebris = [], destructibleBuildings = [], fallingTiers = [], fracturedChunks = [], refBuildings = { visible: true }, buildingGap = () => 0, buildingsNear = () => near, damageBuilding = (b, d) => hits.push(d), spawnBuildingDebris = () => {}, spawnFloorDust = () => {}, overBuilding = (b, x, z, pad) => z < b.front + pad, collapseBuilding = () => {}`)],
  ['./spawn.js', spawn], ['../enemies/wrecks.js', data('export const retireHull = () => {}')], ['../weapons/guns.js', data('export const fireSalvo = null, matchesTargetMode = () => true')],
  ['../weapons/projectile-pool.js', data('export const releaseProjectileAt = (list, i) => list.splice(i, 1)')], ['../enemies/assets.js', assets],
  ['../enemies/combat.js', data(`import { hurt } from '${log}'; export const damageEnemy = (e, d) => hurt.push(d), fireSecondaryWeapons = null, spawnWreckDebris = () => {}, getEnemyAimPos = (e, out) => out.copy(e.root.position);`)],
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

const site = (kind, x, z, more) => ({ id: `0_0/${kind}/${x}`, tile: '0_0', kind, basis: 'rule', source: 's' + x, at: [x, 9, z], facing: 0, slope: 0, size: [12, 6.75], building: 'b' + x, view: [x, z + 20], ...more });
const boards = boardField([site('wall-screen', 0, 0), site('roof-board', 100, 0), site('shelter', 200, 0, { size: [.98, 1.6], building: undefined }), site('wall-screen', 300, 0)], () => [0, 0], () => 0);
const shot = (kind, x, z, speed, more) => ({ kind, grp: new T.Object3D(), vel: new T.Vector3(0, 0, -speed), age: 1, maxLife: 9, grav: 0, ...more, start: [x, 9, z] });
const lines = [], told = [];
let kills = 0;
Object.assign(field, { ready: true, separate: [], onHit: (pr, what) => told.push(what), onKill: () => { kills++; }, shock() {}, argos: { board: (w, h) => lines.push([w, h]) } });
wireBoards({ roadAt: () => 0 });
field.boards.use(boards);
const camera = new T.PerspectiveCamera();
camera.position.set(0, 9, 60); camera.updateMatrixWorld();
/** 탄을 쏘고 터질 때까지 1/60초씩 돌린다. 돌린 걸음 수를 돌려준다. */
function fly(pr, most = 240) {
  pr.grp.position.set(...pr.start);
  projectiles.push(pr);
  let steps = 0;
  while (projectiles.length && steps < most) { updateVFX(1 / 60); field.boards.step(1 / 60, camera); steps++; }
  projectiles.length = 0;
  return steps;
}

test('주포 한 발이 벽 전광판을 부수고 뒤의 건물도 그대로 맞는다', () => {
  near.push({ state: 'intact', front: -.35, baseY: 0, h: 30 });
  fly(shot('main', 0, 40, 230));
  assert.notEqual(boards.state[0], standing);
  assert.deepEqual(hits, [155]);
  assert.deepEqual(lines, [[12, 6.75]]);
  near.length = hits.length = 0;
});

test('옥상 간판에서는 포탄이 터지고, 정류장 광고는 부서져도 포탄이 지나간다', () => {
  told.length = 0;
  fly(shot('main', 100, 40, 230));
  assert.equal(boards.state[1] === standing, false);
  assert.equal(told.at(-1).hitBoard, true);
  assert.ok(fly(shot('main', 200, 40, 230), 60) === 60, '정류장 광고를 지난 포탄은 계속 난다');
  assert.notEqual(boards.state[2], standing);
  // 정류장 광고는 로그에 적지 않는다.
  assert.equal(lines.length, 2);
});

test('기관총은 여러 발에 부서지고, 적 포탄도 판을 상하게 한다', () => {
  boards.restore();
  fly(shot('tracer', 300, 20, 300), 30);
  assert.equal(boards.hp[3], 153);
  fly(shot('enemyShell', 300, 20, 120, { fromEnemy: true }), 60);
  assert.equal(boards.hp[3], 95);
  for (let i = 0; i < 48; i++) fly(shot('tracer', 300, 20, 300), 30);
  assert.equal(boards.state[3] === falling || boards.state[3] === gone, true);
});

test('광고판은 적의 수·격파·조준에 들어가지 않고, 건물이 무너지면 그 건물의 판이 떨어진다', () => {
  assert.equal(enemies.length, 0);
  assert.equal(kills, 0);
  assert.equal(hurt.length, 0);
  field.boards.restore();
  field.boards.collapse({ item: { id: 'b0' }, tile: { id: '0_0' } });
  assert.equal(boards.state[0], falling);
  field.boards.settle();
  assert.equal(boards.state[0], gone);
  assert.equal(boards.active.length, 0);
  field.boards.restore();
  assert.ok(boards.state.every(state => state === standing));
});

test('건물이 무너지면 외벽·옥상 현수막, 돌출 전광판의 두 면, 애드벌룬이 함께 떨어지고 다른 건물의 것은 남는다', () => {
  const kinds = ['wall-cloth', 'roof-floor', 'blade-screen', 'blade-screen-face', 'balloon'];
  const own = boardField([...kinds.map((kind, i) => site(kind, i * 20, 0, { building: 'home' })), site('wall-cloth', 200, 0), site('plaza-cloth', 220, 0, { building: undefined, bed: Array(9).fill(0) })], () => [0, 0], () => 0);
  field.boards.use(own);
  field.boards.collapse({ item: { id: 'home' }, tile: { id: '0_0' } });
  field.boards.settle();
  assert.deepEqual([...own.state], [gone, gone, gone, gone, gone, standing, standing]);
  field.boards.restore();
  assert.ok(own.state.every(state => state === standing));
  // 돌출 전광판은 한 면이 부서져도 두 면이 함께 떨어진다.
  own.damage(3, 1000, () => 0);
  assert.deepEqual([own.state[2], own.state[3], own.state[4]], [falling, falling, standing]);
  field.boards.use(boards);
  assert.equal(kills, 0);
});

test('판이 땅에 닿을 때와 다시 걸릴 때 그 자리의 그림자를 다시 그린다', () => {
  const own = boardField([site('roof-screen', 0, 0, { building: undefined }), site('shelter', 40, 0, { building: undefined }), site('blade-screen', 80, 0, { building: undefined }), site('blade-screen-face', 80, 0, { building: undefined })], () => [0, 0], () => 0), asked = [];
  field.boards.use(own);
  field.shade = box => asked.push([...box]);
  for (const i of [0, 1, 2]) own.damage(i, 1000, () => 0);
  const back = new T.PerspectiveCamera();
  back.position.set(0, 9, -60); back.updateMatrixWorld();
  for (let i = 0; i < 180; i++) field.boards.step(1 / 60, back);
  assert.equal(asked.length, 2, '정류장 광고와 뒷면은 그림자를 드리우지 않는다');
  const box = asked.find(([x0, , , x1]) => x0 < 0 && x1 > 0);
  assert.ok(box[0] <= -6 && box[3] >= 6 && box[1] <= 0 && box[4] >= 9 + 6.75 / 2, '걸려 있던 자리부터 땅까지 덮는다');
  asked.length = 0;
  tank.position.z = -200;
  for (let i = 0; i < 70; i++) field.boards.step(1, back);
  assert.ok(own.state.every(state => state === standing));
  assert.equal(asked.length, 2);
  tank.position.z = 0; delete field.shade;
  field.boards.use(boards);
});

test('전투 파일은 화면 틀을 만들기 전에 게임 모듈을 실행하지 않는다', () => {
  // 재질·포탑·효과 모듈은 실행되는 순간 HUD의 칸과 캔버스를 찾는다. openHud 뒤에 import() 로 불러야 한다.
  const allowed = new Set(['arrivals.js', 'audio/mix.js', 'enemies/units/index.js', 'fetch-again.js', 'landscape.js', 'reuse-pool.js', 'ui/frame-meter.js', 'weapons/catalog.js']);
  const game = new URL('../../game-mode/src/', import.meta.url).href, seen = new Set(), early = [];
  (function walk(url, via) {
    if (seen.has(url) || !url.endsWith('.js')) return;
    seen.add(url);
    if (url.startsWith(game) && !allowed.has(url.slice(game.length))) { early.push(`${url.slice(game.length)} ← ${via}`); return; }
    for (const [, from, bare] of readFileSync(new URL(url), 'utf8').matchAll(/^(?:import|export)\s[^;]*?from\s*'(\.[^']+)'|^import\s*'(\.[^']+)'/gm)) walk(new URL(from ?? bare, url).href, url);
  })(new URL('./battle/index.js', import.meta.url).href);
  assert.deepEqual(early, []);
});
