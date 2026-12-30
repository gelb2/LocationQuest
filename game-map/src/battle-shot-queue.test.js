// 정본: [지도 전투](../../design/BATTLE-CANON.md)
import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.location = { search: '?battle&seed=7' };
const { field, after } = await import('../../game-mode/src/field/hook.js');
delete globalThis.location;

test('지연 발사마다 조준 좌표를 보관하고 예약한 차례대로 호출한다', () => {
  field.ready = true;
  field.clock = 1;
  const aim = { x: 9, y: 4, z: 12 }, seen = [];
  function shoot(id, x, y, z, missile) { seen.push([id, x, y, z, missile]); }
  after(220, shoot, 0, aim, true);
  aim.x = -18;
  after(0, shoot, 1, aim, false);
  aim.z = -12;
  after(220, shoot, 2, aim, false);
  aim.x = aim.z = 0;
  field.queue.drain(1);
  assert.deepEqual(seen, [[1, -18, 4, 12, false]]);
  field.queue.drain(1.219);
  assert.equal(seen.length, 1);
  field.queue.drain(1.22);
  assert.deepEqual(seen.slice(1), [[0, 9, 4, 12, true], [2, -18, 4, -12, false]]);
  assert.equal(field.queue.counts().active, 0);
});

test('시험실 지연 연사에서 무기마다 표적을 따로 고정한다', async t => {
  const { registerHooks } = await import('node:module');
  const { Object3D } = await import('three');
  const data = source => 'data:text/javascript,' + encodeURIComponent(source);
  const modules = data('export const weaponModules = []');
  const guns = data('export const shots = [], spawnProjectile = ({vel}) => shots.push(vel.x), matchesTargetMode = null, turretModes = {}');
  const stubs = new Map([
    ['../tank/modules.js', modules],
    ['../weapons/guns.js', guns],
    ['../compat/three.js', import.meta.resolve('three')],
    ['../audio/index.js', data('export const audio = {playAGLShot() {}}')],
    ['../scene.js', data('export const scene = null')],
    ['../world/terrain.js', data('export const sampleTerrainHeight = null')],
    ['../tank/hull.js', data('export const tankRoot = null')],
    ['../world/buildings.js', data('export const debris = []')],
    ['../effects/spawn.js', data('export const brassCasingMat = null, flameStreams = [], spawnImpactExplosion = null, spawnShellCasing = () => {}, spawnSprite = () => {}, steelCasingMat = null, takeFlame = null')],
  ]);
  const hook = registerHooks({ resolve(id, context, next) {
    if (context.parentURL?.endsWith('/field/secondary.js') && stubs.has(id))
      return { shortCircuit: true, url: stubs.get(id) };
    return next(id, context);
  } });
  t.after(() => hook.deregister());
  const { fireSecondaryWeapons } = await import('../../game-mode/src/field/secondary.js');
  const { bindEnemyRules } = await import('../../game-mode/src/enemies/rule-ports.js');
  t.after(bindEnemyRules({ state: { position: e => e.root.position } }));
  const { weaponModules } = await import(modules), { shots } = await import(guns);
  for (const x of [10, -10]) {
    const root = new Object3D();
    root.position.set(x, 0, 10);
    weaponModules.push({ userData: { id: 'agl', head: new Object3D(), target: { root, alive: true, aimY: 1 } } });
  }
  t.mock.timers.enable({ apis: ['setTimeout'] });
  field.ready = false;
  fireSecondaryWeapons();
  for (const mod of weaponModules) mod.userData.target.root.position.x = 0;
  t.mock.timers.tick(440);
  assert.deepEqual(shots.map(Math.sign), [1, -1, 1, -1, 1, -1]);
});

const { createShotQueue, createTargetCounts, shotQueueSize } = await import('../../game-mode/src/field/shot-queue.js');

test('주포·탄피는 각 0.22초 간격, 탄피는 각 주포의 0.21초 뒤에 같은 순서로 배출한다', async t => {
  const { registerHooks } = await import('node:module');
  const data = source => 'data:text/javascript,' + encodeURIComponent(source);
  const three = import.meta.resolve('three');
  const fx = data('export const projectiles = [], casings = [], brassCasingMat = {}, spawnSprite = () => {}, spawnShellCasing = ({pos}) => casings.push(pos.x)');
  const stubs = new Map([
    ['../compat/three.js', three],
    ['../effects/spawn.js', fx],
    ['../scene.js', data(`import { Scene } from '${three}'; export const scene = new Scene(), camera = null;`)],
    ['../audio/index.js', data('export const audio = {playCannonBlast() {}, playShellWhoosh() {}, playHatchSound() {}, playMissileLaunch() {}}')],
    ['../tank/hull.js', data(`import { Group } from '${three}';
      export const barrels = [0, 1, 2].map(() => ({grp:new Group(), recoil:0})), muzzleFlashes = [{},{},{}],
        podTubeCells = Array(4).fill({ox:0,oy:0}), rightMissilePod = new Group(), turretYaw = new Group();`)],
  ]);
  const hook = registerHooks({ resolve(id, context, next) {
    if (/\/(?:weapons\/guns|field\/player-start)\.js$/.test(context.parentURL) && stubs.has(id))
      return { shortCircuit: true, url: stubs.get(id) };
    return next(id, context);
  } });
  t.after(() => { hook.deregister(); delete globalThis.document; });
  globalThis.document = { getElementById: () => null, body: { hasAttribute: () => false } };
  await import('../../game-mode/src/field/player-start.js');
  const { configureFire, firePort } = await import('../../game-mode/src/weapons/fire-port.js');
  const previousFire = firePort;
  t.after(() => configureFire(previousFire));
  configureFire({
    ...await import(stubs.get('../effects/spawn.js')),
    ...await import(stubs.get('../audio/index.js')),
  });
  const { mainLoaded, prepareProjectiles, fireSalvo, fireTurretMissilePod } = await import('../../game-mode/src/weapons/guns.js');
  const { late } = await import('../../game-mode/src/late.js');
  const { casings, projectiles } = await import(fx);
  const stock = prepareProjectiles(), events = [];
  t.after(stock.dispose);
  Object.assign(field, { clock: 0, ready: true, fireShake: i => events.push(i), muzzle() {}, onShot() {},
    sees: () => true, targetLock: { suppressed: () => false } });
  const { barrels } = await import(stubs.get('../tank/hull.js'));
  fireSalvo();
  for (const [time, count, ejected] of [[0,1,0], [.209,1,0], [.21,1,1], [.22,2,1], [.43,2,2], [.44,3,2], [.65,3,3]]) {
    field.clock = time;
    fireSalvo(); // 누르고 있어도 세 발이 끝나기 전에는 더 예약하지 않는다
    field.queue.drain(time);
    assert.equal(projectiles.length, count);
    assert.equal(casings.length, ejected);
  }
  assert.deepEqual(events, [0, 1, 2]);
  assert.deepEqual(casings, [-.56, 0, .56]);
  barrels[0].recoil = barrels[1].recoil = 0;
  assert.deepEqual([0, 1, 2].map(mainLoaded), [true, true, false]);
  fireSalvo();
  assert.equal(field.queue.length, 0, '한 문이라도 재장전 중이면 쏘지 않는다');
  barrels[2].recoil = 0;
  late.enemies = [1, 2].map(id => ({ id, alive:true, root:{ visible:true, position:{ x:0, y:0, z:35 } }, aimY:1 }));
  for (const target of late.enemies) {
    late.podFireLock = 0;
    assert.equal(fireTurretMissilePod(), true);
    assert.equal(projectiles.at(-1).homingTarget, target);
  }
  fireSalvo();
  assert.equal(field.queue.length, 3, '세 문이 다 차면 다시 쏜다');
  stock.dispose();
  assert.equal(field.queue.length, 0);
  field.queue.drain(9);
  assert.deepEqual(events, [0, 1, 2]);
});

test('고갈 시 가장 오래된 예약만 교체하고 재예약·예외 뒤 칸을 반납한다', () => {
  const q = createShotQueue(3), sample = [];
  function run(n) {
    sample.push(n);
    if (n === 3) q.schedule(0, 0, run, 5);
  }
  for (let n = 1; n <= 4; n++) q.schedule(0, n === 2 ? 200 : 0, run, n);
  q.drain(0);
  assert.deepEqual(sample, [3, 4, 5]);
  q.drain(.2);
  assert.deepEqual(sample, [3, 4, 5, 2]);
  assert.deepEqual(q.counts(), { size:3, active:0, peak:3, acquire:5, release:5, overflow:1 });
  q.schedule(0, 0, () => { throw new Error('사격 실패'); });
  assert.throws(() => q.drain(0), /사격 실패/);
  assert.equal(q.length, 0);
});

test('시험실 타이머 취소·교체·재시작 뒤 늦은 알림은 새 발사로 바뀌지 않는다', () => {
  const timers = [], canceled = [], seen = [];
  const q = createShotQueue(1, {
    setTimeout(fn, ms, slot, id) { timers.push(() => fn(slot, id)); return timers.length - 1; },
    clearTimeout(id) { canceled.push(id); },
  });
  const run = n => seen.push(n);
  q.schedule(null, 80, run, 1);
  q.schedule(null, 50, run, 2);
  q.clear(); q.clear();
  q.schedule(null, 90, run, 3);
  q.drain(10);
  timers[0](); timers[1]();
  assert.deepEqual(canceled, [0, 1]);
  assert.deepEqual(seen, []);
  timers[2](); timers[2]();
  assert.deepEqual(seen, [3]);
  assert.equal(q.length, 0);
});

test('예약은 난수를 쓰지 않고, 적 사본 번호가 바뀌면 이전 표적을 해제한다', t => {
  const old = Math.random;
  t.after(() => { Math.random = old; });
  Math.random = () => assert.fail('예약 중 난수 소비');
  const q = createShotQueue(), target = { id: 181 }, seen = [];
  function run(weapon, x, y, z, missile, who) { seen.push([weapon, missile, who]); }
  q.schedule(0, 10, run, 'left', null, true, target);
  q.schedule(0, 20, run, 'right', null, false, target);
  q.drain(.01);
  target.id++;
  q.drain(.02);
  assert.deepEqual(seen, [['left', true, target], ['right', false, null]]);
  assert.equal(q.counts().size, shotQueueSize);
});

test('조준 점유는 큰 적 번호를 직접 인덱스로 쓰지 않고 사용한 칸을 비운다', () => {
  const q = createTargetCounts(2), a = 2 ** 36;
  q.set(a, 1); q.set(a + 1, 3); q.set(a, 2);
  assert.equal(q.get(a), 2);
  assert.equal(q.get(a + 1), 3);
  q.set(0, 9);
  assert.equal(q.get(a), undefined);
  assert.equal(q.get(0), 9);
  q.clear();
  assert.equal(q.get(0), undefined);
  assert.equal(q.counts().overflow, 1);
});
