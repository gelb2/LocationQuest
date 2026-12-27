// 정본: [60프레임](../../design/BATTLE-CANON.md#60프레임)
import assert from 'node:assert/strict';
import test from 'node:test';
import { nearLevel, rules, stepLod, unitStage, unitRoom } from './world-real/lod.js';

test('유닛은 두 화소 문턱 각각의 겹친 구간에서 단계를 유지한다', () => {
  assert.equal(unitStage(rules.enemy, 0, 541), 0);
  assert.equal(unitStage(rules.enemy, 1, 541), 1);
  assert.equal(unitStage(rules.enemy, 1, 181), 1);
  assert.equal(unitStage(rules.enemy, 2, 181), 2);
  assert.equal(unitStage(rules.enemy, 0, 500), 1);
  assert.equal(unitStage(rules.enemy, 1, 582), 0);
  assert.equal(unitStage(rules.enemy, 1, 167), 2);
  assert.equal(unitStage(rules.enemy, 2, 195), 1);
});

test('그림판이 있는 유닛만 79화소 아래의 단계를 쓰고, 560m 밖은 그리지 않는다', () => {
  assert.equal(unitStage(rules.enemy, 2, 0), 2);
  assert.deepEqual([unitStage(rules.enemy, 2, 79, 90, true), unitStage(rules.enemy, 3, 79, 90, true), unitStage(rules.enemy, 2, 73, 90, true), unitStage(rules.enemy, 3, 85, 90, true)], [2, 3, 3, 2]);
  for (const carded of [false, true]) {
    const far = carded ? 3 : 2;
    assert.deepEqual([unitStage(rules.enemy, far, 12, 590, carded), unitStage(rules.enemy, far, 12, 603, carded), unitStage(rules.enemy, 4, 12, 530, carded), unitStage(rules.enemy, 4, 12, 515, carded)], [far, 4, 4, far]);
  }
});

test('남은 거리만큼 움직이기 전에는 단계가 바뀌지 않고, 넘으면 바뀐다', () => {
  const reach = 820 * 8;
  for (const carded of [false, true]) for (let away = 3; away < 700; away *= 1.07) for (let level = 0; level < 5; level++) {
    if (level === 3 && !carded || unitStage(rules.enemy, level, reach / away, away, carded) !== level) continue;
    const room = unitRoom(rules.enemy, level, reach, away, carded);
    assert.ok(room > 0, `${level} ${away}`);
    for (const moved of [away - room * .999, away + Math.min(room, 1e4) * .999]) assert.equal(unitStage(rules.enemy, level, reach / moved, moved, carded), level, `${level}단계 ${away.toFixed(1)}m → ${moved.toFixed(1)}m`);
    if (room < 1e4) assert.ok([away - room * 1.001, away + room * 1.001].some(moved => unitStage(rules.enemy, level, reach / moved, moved, carded) !== level));
  }
});

test('거리 문턱 사이를 오가도 가까운 단계와 먼 단계가 유지된다', () => {
  for (const distance of [93, 101, 107, 94]) {
    assert.equal(nearLevel(true, distance, 100), true);
    assert.equal(nearLevel(false, distance, 100), false);
  }
  assert.equal(nearLevel(true, 108, 100), false);
  assert.equal(nearLevel(false, 92, 100), true);
});

test('거리 단계를 바꿀 때 0.25초 동안 두 모형이 화면 점을 나눠 쓴다', () => {
  const state = {};
  assert.equal(stepLod(state, 80, 100, 0), 1);
  assert.equal(stepLod(state, 110, 100, 15), 1);
  assert.equal(stepLod(state, 108, 100, 15.125), .5);
  assert.equal(stepLod(state, 100, 100, 15.25), 0);
  assert.equal(stepLod(state, 90, 100, 16), 0);
  assert.equal(stepLod(state, 91, 100, 16.25), 1);
});
