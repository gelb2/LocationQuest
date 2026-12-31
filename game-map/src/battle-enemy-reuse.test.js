// 정본: [웨이브](../../design/BATTLE-CANON.md#웨이브)
// 사본 하나를 두 번 내보내 앞 생애의 길과 표시가 남지 않는지 본다. 등장, 사본 반납, 상태 객체는 게임의 코드 그대로다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { loadGame } from './battle-game.fixture.mjs';

const { game, mode, done, closeEnemySession } = await loadGame();
test.after(closeEnemySession);
const { stationUnit } = await mode('enemies/station.js');
const { recycleCopies } = await import('./battle/unit-copy.js');
done();
const { field, late, enemies, crushedWrecks, concreteDebris, enemyGroup } = game;

/** 같은 사본을 거뒀다가 다시 내보낸다. `spoil` 은 첫 생애가 남긴 값이다. */
function twice(t, make, send, spoil) {
  const made = make(), copy = { made, renew() {} };
  t.after(stationUnit(made, enemyGroup));
  t.after(() => { enemies.length = 0; });
  const pool = recycleCopies(new Map([[made.spec.id, { free: [copy] }]]), new Map(), enemies, crushedWrecks, concreteDebris);
  late.takeUnit = () => pool.take(made.spec);
  field.clock = 100;
  const first = send(0);
  Object.assign(first, spoil);
  enemies.length = 0;
  pool.collect(); pool.prepareOne();
  field.clock = 200;
  const second = send(500);
  assert.equal(second, first, '사본은 적 객체를 다시 쓴다');
  return second;
}

for (const kind of ['heavy', 'light']) test(kind + ' 은 다시 나올 때 앞 생애의 길과 막힘 표시를 버린다', t => {
  const nav = { path: [[900, 900]], i: 4, at: 99, goal: [0, 0], wait: 5, pass: 103, none: true, from: [1, 2], mark: 50, aside: [3, 4], turn: 0, join: 6, askAt: 101, trailing: true };
  const e = twice(t, () => game.createEnemyMesh(kind, 0), x => game.addEnemyInstance({ kind, x, y: 0, z: x }),
    { nav, stuck: true, lost: true, buried: true, inWall: true, close: true, fall: 3, fellAt: 99, seen: false, seenAt: 7, foe: {}, foeAt: 200.2, foeSeen: true, foeSeenAt: 7, shownAt: 7 });
  assert.equal(e.nav, nav, '길 객체도 새로 만들지 않고 비운다');
  assert.equal(e.nav.path, null);
  assert.ok(e.nav.at < 0 && !e.nav.none && !e.nav.wait && !e.nav.pass && !e.nav.i, '곧바로 새 길을 찾는다');
  assert.deepEqual([e.nav.from, e.nav.mark], [[500, 500], 200], '막힘은 새 자리와 지금부터 잰다');
  assert.equal(e.nav.trailing, undefined, '앞 생애에 고른 길을 잊는다');
  assert.ok(!e.nav.aside.length && e.nav.askAt < 0, '앞 생애의 우회로를 버린다');
  for (const key of ['stuck', 'lost', 'buried', 'inWall', 'close', 'fall']) assert.ok(!e[key], key);
  for (const key of ['seenAt', 'foe', 'foeAt', 'foeSeenAt', 'shownAt', 'roofAt', 'orbitTight']) assert.equal(e[key], undefined, key);
  assert.ok(field.clock - (e.fellAt ?? -9) > 2, '새 낙하도 센다');
});

test('헬기는 다시 나올 때 앞 생애의 좁힌 원과 지붕 높이를 버린다', t => {
  const e = twice(t, () => game.createEnemyMesh('air', 0), x => game.addEnemyInstance({ kind: 'air', x, y: 20, z: x }), { orbitTight: 13, roofAt: 1e6, roof: 338 });
  assert.equal(e.orbitTight, undefined);
  assert.equal(e.roofAt, undefined);
});

test('전투기는 다시 나올 때 앞 생애의 강하 표시와 막힘 표시를 버린다', t => {
  const site = { x: 0, y: 90, z: 0, aimX: 0, aimY: 0, aimZ: 0, dirX: 1, dirZ: 0, pullout: 30, start: 245 };
  const e = twice(t, () => game.buildFighterJetMesh(0), () => game.spawnFighterJetSortie(0, { site }), { dived: true, buried: true });
  assert.ok(!e.dived && !e.buried);
});
