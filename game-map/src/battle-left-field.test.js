// 정본: [뒤로 내렸다 돌아올 때](../../design/BATTLE-CANON.md#뒤로-내렸다-돌아올-때)
import assert from 'node:assert/strict';
import test from 'node:test';
import { hooks } from './battle/hooks.js';
import { foesBack, foesLeft } from './battle/left-foes.js';
import { liveLimit, waveLevel, waveQueue } from './battle/course-waves.js';

const fleet = Object.fromEntries(['heavy', 'light', 'air', 'jet'].map(kind => [kind, [{ id: kind + '-1', country: 'A' }, { id: kind + '-2', country: 'B' }]]));
/** 기기에 적었다 읽은 값. */
const kept = value => JSON.parse(JSON.stringify(value));
function yard() {
  const enemies = [];
  const add = ({ kind, spec, x, y, z, rotY, ...orbit }) => { const e = { kind, spec, alive: true, hp: 100, maxHp: 100, ...orbit, orbitAlt: y, root: { position: { x, y, z }, rotation: { y: rotY } } }; enemies.push(e); return e; };
  const jet = (_, { spec, outside }) => { assert.equal(typeof outside, 'function'); const e = { kind: 'air', isJet: true, spec, alive: true, hp: 75, maxHp: 75, root: { position: { x: 0, y: 90, z: 0 }, rotation: { y: 0 } } }; enemies.push(e); return e; };
  return { enemies, made: { fleet, add, jet, delay: (low, high, level, roll) => low + roll, outside: () => true } };
}

test('싸우던 적은 우리 전차에서 떨어진 자리, 기종, 남은 체력 그대로 다시 선다. 지도의 원점이 달라져도 같다', () => {
  const before = yard(), tank = { x: 1000, y: 3, z: -500 }, level = waveLevel(3);
  before.enemies.push(
    { alive: true, kind: 'heavy', spec: fleet.heavy[1], hp: 41.25, waveLevel: level, speed: 1.6, standoff: 76, root: { position: { x: 1080.04, y: 2.5, z: -420 }, rotation: { y: 1.2345 } } },
    { alive: true, kind: 'air', spec: fleet.air[0], hp: 60, waveLevel: level, alt: 17, orbitGoal: 54, orbitAng: .5, orbitDist: 120, orbitSpd: .17, anchorX: 1010, anchorZ: -510, root: { position: { x: 1060, y: 25, z: -400 }, rotation: { y: 0 } } },
    { alive: true, kind: 'air', isJet: true, spec: fleet.jet[1], hp: 20, waveLevel: level, root: { position: { x: 0, y: 90, z: 0 }, rotation: { y: 0 } } },
    { alive: false, kind: 'light', spec: fleet.light[0], hp: 0, root: { position: { x: 0, y: 0, z: 0 }, rotation: { y: 0 } } },
    { alive: true, called: true, kind: 'air', isJet: true, spec: fleet.jet[0], hp: 75, root: { position: { x: 0, y: 90, z: 0 }, rotation: { y: 0 } } });
  const saved = kept(foesLeft(before.enemies, tank));
  assert.equal(saved.length, 3, '격파된 적과 반전으로 부른 편대는 적지 않는다');

  const after = yard(), moved = { x: -20, y: 3, z: 40 };
  assert.equal(foesBack(saved, moved, after.made), 3);
  const [tankFoe, heli, jet] = after.enemies;
  assert.deepEqual([tankFoe.spec.id, tankFoe.hp, tankFoe.speed, tankFoe.standoff, tankFoe.root.position], ['heavy-2', 41.3, 1.6, 76, { x: 60, y: 2.5, z: 120 }]);
  assert.equal(tankFoe.waveLevel, level);
  assert.equal(tankFoe.maxHp, 100 * level.health);
  assert.deepEqual([heli.anchorX, heli.anchorZ, heli.orbitDist, heli.orbitGoal, heli.alt], [-10, 30, 120, 54, 17]);
  assert.deepEqual([jet.spec.id, jet.hp], ['jet-2', 20]);
});

test('저장이 비었거나 덜 적혔거나 없는 기종이면 그 적만 건너뛴다', () => {
  for (const saved of [undefined, null, 'x', {}, [null, 3, {}, { kind: 'heavy', id: '없음', hp: 9 }, { kind: 'heavy', id: 'heavy-1', hp: 9 }, { kind: 'heavy', id: 'heavy-1', hp: 0, at: [1, 1, 1], yaw: 0, drive: [1, 1] }, { kind: 'air', id: 'air-1', hp: 9, at: [1, 1, 1], yaw: 0 }, { kind: '__proto__', id: 'x', hp: 1 }]]) {
    const { enemies, made } = yard();
    assert.equal(foesBack(saved, { x: 0, z: 0 }, made), 0);
    assert.equal(enemies.length, 0);
  }
});

test('적 24기를 적은 크기는 5KB를 넘지 않는다', () => {
  const foes = Array.from({ length: liveLimit }, (_, i) => ({ alive: true, kind: 'air', spec: { id: 'ger-tornado-ids' }, hp: 123.456, waveLevel: waveLevel(6), alt: 22, orbitGoal: 62, orbitAng: 123.45678, orbitDist: 154.98765, orbitSpd: .169354, anchorX: 1234.56789, anchorZ: -987.65432, root: { position: { x: 1234.5678 + i, y: 45.6789, z: -876.54321 }, rotation: { y: 2.3456789 } } }));
  const size = JSON.stringify(foesLeft(foes, { x: 3.21, z: 9.87 })).length;
  assert.ok(size < 5000, size + '바이트');
});

const groups = [['a', 'b', 'c'], ['d', 'e']];
/** 웨이브를 돌리며 보낸 것을 적는다. */
function run(waves, sent, { from = 0, to = 1, alive = 0, most } = {}) {
  for (let now = from; now <= to; now += .5) waves.step(now, alive, (unit, _level, i, _n, wave, group) => sent.push([wave, group, unit, i]), true, most);
}

test('보내다 만 무리는 남은 적만 이어 보내고, 이미 나온 적을 다시 보내지 않는다', () => {
  const sent = [], first = waveQueue(() => groups, 4);
  run(first, sent, { to: .5, most: 1 });
  assert.deepEqual(sent, [[4, 1, 'a', 0], [4, 1, 'b', 1]]);
  const left = kept(first.checkpoint(.5));
  assert.deepEqual(left, { number: 4, group: 0, started: true, waiting: [2] });
  const again = [], next = waveQueue(() => groups, 4, left);
  assert.equal(next.number, 4);
  run(next, again, { to: 30 });
  assert.deepEqual(again.slice(0, 3), [[4, 1, 'c', 2], [4, 2, 'd', 0], [4, 2, 'e', 1]]);
});

test('첫 무리를 다 보냈으면 둘째 무리를 기다린 시간부터, 웨이브를 다 보냈으면 다음 웨이브부터 잇는다', () => {
  const first = waveQueue(() => groups, 2);
  run(first, [], { to: 0 });
  const waiting = kept(first.checkpoint(15));
  assert.deepEqual(waiting, { number: 2, group: 1, started: true, since: 15 });
  const next = waveQueue(() => groups, 2, waiting), sent = [];
  run(next, sent, { to: 4.5, alive: 3 });
  assert.deepEqual(sent, [], '첫 무리가 절반 넘게 남았고 20초가 지나지 않았다');
  run(next, sent, { from: 5, to: 5, alive: 3 });
  assert.deepEqual(sent.map(([wave, group]) => [wave, group]), [[2, 2], [2, 2]]);
  const done = kept(next.checkpoint(6));
  assert.deepEqual(done, { number: 2 });
  const after = waveQueue(() => groups, 2, done), more = [];
  run(after, more, { to: 0, alive: 3 });
  assert.equal(more[0][0], 3);
});

test('옛 저장처럼 진행이 없거나 덜 적혔으면 그 웨이브를 처음부터 연다', () => {
  for (const left of [undefined, null, {}, { number: -1 }, { number: 2, group: 7 }, { number: 2, group: 0, waiting: 5 }]) {
    const waves = waveQueue(() => groups, 5, left), sent = [];
    run(waves, sent, { to: 0 });
    assert.deepEqual(sent[0], [5, 1, 'a', 0]);
  }
});

test('무너진 건물은 조각을 짓기 전에 넣고, 덜 적힌 것은 건너뛴다', t => {
  t.after(() => { hooks.fallen.clear(); hooks.carried.clear(); });
  for (const saved of [undefined, null, 4, {}, { tiles: 3, models: 'x' }, { tiles: { a: 'x', b: [4, null] } }]) assert.equal(hooks.recall(saved), hooks);
  assert.equal(hooks.fallen.size + hooks.carried.size, 0);
  hooks.recall({ tiles: { '3_4': ['osm/way/1', 7, 'osm/way/2'] }, models: ['3_4|osm/way/2'] });
  assert.deepEqual([...hooks.fallen.get('3_4')], ['osm/way/1', 'osm/way/2']);
  assert.deepEqual([...hooks.carried], [['3_4|osm/way/1', false], ['3_4|osm/way/2', true]]);
});
