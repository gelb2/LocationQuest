// 정본: [읽기 창구](../../WEB-ARCHITECTURE-CANON.md#읽기-창구)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

const enemies = [], barrels = [{ recoil: 0 }, { recoil: .4 }, { recoil: 0 }], weaponModules = [], sounds = new Map();
globalThis.probeWorld = { enemies, barrels, weaponModules, audio: { polyphony: { sounds } }, tankRoot: { position: { x: 1, y: 2, z: 3 } }, late: { podMissileGauge: 70 } };
const take = names => 'data:text/javascript,' + encodeURIComponent(names.map(name => `export const ${name} = globalThis.probeWorld.${name};`).join(''));
const stubs = [['/audio/index.js', ['audio']], ['/enemies/assets.js', ['enemies']], ['/tank/hull.js', ['barrels', 'tankRoot']], ['/tank/modules.js', ['weaponModules']], ['/src/late.js', ['late']]];
const hook = registerHooks({ resolve(id, context, next) {
  const stub = context.parentURL?.includes('/game-map/src/') && stubs.find(([end]) => id.endsWith(end));
  return stub ? { shortCircuit: true, url: take(stub[1]) } : next(id, context);
} });
globalThis.location ??= { search: '?battle=map' };
const { field } = await import('../../game-mode/src/field/hook.js');
const { openProbe } = await import('./battle/probe.js');
const { watchBattle } = await import('./cheat/gate/watching.js').finally(() => hook.deregister());

/** 게임이 부르는 함수를 끼운다. 부른 차례를 `calls` 에 적는다. */
function game(t) {
  const calls = [], names = ['onShot', 'onHit', 'onDamage', 'onKill', 'onCollapse', 'watch'], before = names.map(name => field[name]);
  for (const name of names) field[name] = (...args) => { calls.push(name); return name + args.length; };
  t.after(() => names.forEach((name, i) => { field[name] = before[i]; }));
  field.blame = undefined; field.clock = 5;
  return { calls, plain: names.map(name => field[name]), names };
}

test('the probe gives copies of the battle and never its objects', () => {
  const root = { position: { x: 10, y: 0, z: 20 } };
  enemies.push({ id: 7, kind: 'air', isJet: true, alive: true, root, hp: 3, maxHp: 9, prey: {} }, { id: 8, kind: 'heavy', alive: false, root, hp: 0, maxHp: 9 }, { id: 9, kind: 'light', alive: true, root, hp: 4, maxHp: 4 });
  // 부포의 자리는 포탑의 물체를 물고 있고, 그 물체는 다시 부포를 문다(tank/modules.js).
  const turret = { userData: {} }, seat = { id: 'hull_right', parent: turret };
  turret.userData.seat = seat;
  weaponModules.push({ userData: { id: 'kashtan', slot: seat, fireCd: .2, missileCd: 1.5, target: {} } }, { userData: { id: 'spare' } });
  sounds.set('CannonBlast', { played: 2 }).set('Unheard', { played: 0 });
  Object.assign(field, { clock: 12, waves: { number: 3 }, stats: { buildings: 5 }, squad: { units: [{ state: 'fight', live: true, hp: 80, maxHp: 100, root }] }, breach: { gauge: 41, aiming: 3, built: i => i > 0, left: i => i * 2 } });
  const probe = openProbe(), now = probe.state();
  assert.deepEqual(now, {
    clock: 12, wave: 3, buildings: 5, tank: [1, 2, 3], guns: [{ id: 'kashtan', slot: 'hull_right', fireCd: .2, missileCd: 1.5, aimed: true }], main: [0, .4, 0], pod: 70,
    breach: { gauge: 41, aiming: 'rodsFromGod', strikes: [{ name: 'escortDeploy', cost: 35, built: false, left: 0 }, { name: 'iffSpoof', cost: 50, built: true, left: 2 }, { name: 'cruiseSalvo', cost: 25, built: true, left: 4 }, { name: 'rodsFromGod', cost: 25, built: true, left: 6 }, { name: 'precisionStrike', cost: 15, built: true, left: 8 }] },
    escorts: [{ state: 'fight', live: true, hp: 80, maxHp: 100 }],
    enemies: [{ id: 7, kind: 'jet', at: [10, 0, 20], hp: 3, maxHp: 9, prey: true }, { id: 9, kind: 'light', at: [10, 0, 20], hp: 4, maxHp: 4, prey: false }], sounds: { CannonBlast: 2 },
  });
  assert.deepEqual(JSON.parse(JSON.stringify(now)), now, '모두 글자로 옮길 수 있는 값이다');
  now.enemies[0].at[0] = 99; now.escorts[0].hp = 0;
  assert.equal(root.position.x, 10);
  assert.equal(field.squad.units[0].hp, 80);
  assert.deepEqual(probe.catalog().watch, ['shot', 'hit', 'damage', 'kill', 'collapse', 'tick']);
  assert.throws(() => probe.watch('없는 일', () => {}), /없는 알림/);
});

test('the game hears first, and each notice names the weapon and the side', t => {
  const { calls } = game(t), probe = openProbe(), said = [];
  for (const name of probe.catalog().watch) probe.watch(name, note => said.push([name, { ...note }, calls.at(-1)]));
  assert.equal(field.onShot('main', false, undefined), 'onShot3');
  field.onShot('rail', true, { foe: true });
  field.onShot('main', false, { escort: true });
  field.onHit({ kind: 'main' }, { directHitEnemy: {} });
  field.onDamage(.5); field.onDamage(.25);
  field.onKill({ kind: 'heavy' });
  field.blame = 'iffSpoof'; field.onDamage(.1); field.blame = undefined;
  field.watch();
  field.onDamage(.2); field.onKill({ kind: 'air', isJet: true }, true);
  field.onCollapse({ isDeck: true });
  assert.deepEqual(said, [
    ['shot', { weapon: 'main', by: 'tank' }, 'onShot'], ['shot', { weapon: 'rail', by: 'enemy' }, 'onShot'], ['shot', { weapon: 'main', by: 'escort' }, 'onShot'],
    ['hit', { weapon: 'main', by: 'tank', direct: true }, 'onHit'], ['damage', { from: 'main', share: .5, direct: true }, 'onDamage'], ['damage', { from: 'main', share: .25, direct: false }, 'onDamage'],
    ['kill', { from: 'main', kind: 'heavy', crushed: false }, 'onKill'], ['damage', { from: 'iffSpoof', share: .1, direct: false }, 'onDamage'], ['tick', { clock: 5 }, 'watch'],
    ['damage', { from: 'flame', share: .2, direct: true }, 'onDamage'], ['kill', { from: 'flame', kind: 'jet', crushed: true }, 'onKill'], ['collapse', { deck: true }, 'onCollapse'],
  ]);
});

test('closing gives the game its own functions back, and one listener can leave alone', t => {
  const { names, plain } = game(t), probe = openProbe(), heard = [];
  assert.deepEqual(names.map(name => field[name]), plain, '듣는 이가 없으면 게임의 함수에 손대지 않는다');
  const leave = probe.watch('tick', () => heard.push('a'));
  probe.watch('tick', () => heard.push('b'));
  field.watch(); leave(); field.watch();
  assert.deepEqual(heard, ['a', 'b', 'b']);
  probe.close();
  assert.deepEqual(names.map(name => field[name]), plain);
});

test('the cheat counts what the probe tells and nothing of the escorts or the enemy', t => {
  game(t);
  globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {};
  const ends = [], probe = openProbe();
  let steps = 0;
  const watch = watchBattle({ defer: work => ends.push(work) }, probe, () => { steps++; });
  t.after(() => { ends.forEach(work => work()); probe.close(); });
  watch.begin();
  field.onShot('main', false); field.onShot('main', false, { escort: true }); field.onShot('rail', true);
  field.onHit({ kind: 'main' }, { directHitEnemy: {} }); field.onDamage(.5); field.onDamage(.25); field.onKill({ kind: 'heavy' });
  field.onHit({ kind: 'rail', fromEnemy: true }, { directHitEnemy: {} });
  field.watch();
  field.onDamage(1); field.onCollapse({ isDeck: true }); field.onCollapse({});
  const { shots, direct, splash, damage, kills, ally, collapses } = watch.tally;
  assert.deepEqual({ shots, direct, splash, damage, kills, ally, collapses, steps }, { shots: { main: 1 }, direct: { main: 1, flame: 1 }, splash: { main: 1 }, damage: { main: .75, flame: 1 }, kills: { main: 1 }, ally: 1, collapses: 1, steps: 1 });
});
