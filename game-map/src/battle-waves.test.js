// 정본: [웨이브](../../design/BATTLE-CANON.md#웨이브)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { attackDelay, kinds, waveLevel, waveQueue, waveRoster } from './battle/course-waves.js';

test('화면을 복구할 때 진행 중이던 웨이브의 첫 무리부터 준비한다', () => {
  const calls = [];
  const queue = waveQueue(n => { calls.push(n); return waveLevel(n).groups; }, 17);
  assert.deepEqual(queue.upcoming(), waveLevel(17).groups[0]);
  const numbers = [];
  queue.step(0, 0, (_kind, _level, _i, _n, number) => { numbers.push(number); return true; });
  assert.deepEqual(calls, [17]);
  assert.equal(queue.number, 17);
  assert.deepEqual([...new Set(numbers)], [17]);
  const beginning = waveQueue(undefined, 0);
  assert.deepEqual(beginning.upcoming(), waveLevel(1).groups[0]);
});

test('웨이브 편성, 두 무리의 크기, 6단계 상한', () => {
  const counts = [[3, 4, 2, 1], [4, 5, 3, 2], [5, 6, 3, 2], [6, 7, 4, 3], [7, 7, 5, 3], [8, 7, 5, 4]];
  for (const [i, expected] of counts.entries()) {
    const level = waveLevel(i + 1), [one, two] = level.groups;
    assert.equal(one.length, two.length);
    assert.deepEqual(kinds.map(kind => [...one, ...two].filter(item => item === kind).length), expected);
    assert.equal(level.health, 1 + i / 12);
    assert.equal(level.slots, [1, 1, 2, 2, 2, 3][i]);
  }
  assert.equal(waveLevel(7), waveLevel(6));
  assert.equal(waveLevel(1000), waveLevel(6));
  assert.equal(attackDelay(2.6, 3.6, waveLevel(1), 0), 2.6);
  assert.equal(attackDelay(2.6, 3.6, waveLevel(3), 1), 3.4);
  assert.equal(attackDelay(2.6, 3.6, waveLevel(6), 0), 2);
  assert.equal(waveLevel(6).spread, .06 / .09);
});

test('둘째 무리는 첫 무리의 절반 미만 또는 20초 뒤에 나온다', () => {
  for (const [time, alive] of [[10, 2], [20, 5]]) {
    const queue = waveQueue(), seen = [], spawn = kind => seen.push(kind);
    queue.step(0, 0, spawn);
    assert.equal(seen.length, 5);
    queue.step(time - .01, 3, spawn);
    assert.equal(seen.length, 5);
    queue.step(time, alive, spawn);
    assert.equal(seen.length, 10);
    queue.step(time + 3.99, 0, spawn);
    queue.step(time + 4, 4, spawn);
    assert.equal(queue.number, 1);
    queue.step(time + 4, 3, spawn);
    assert.equal(queue.number, 2);
  }
});

test('24기 상한과 배치 실패 뒤 재시도', () => {
  const queue = waveQueue();
  let alive = 0;
  const spawn = () => { alive++; return true; };
  queue.step(0, alive, spawn);
  alive = 20;
  queue.step(20, alive, spawn);
  assert.equal(alive, 20);
  alive = 19;
  queue.step(21, alive, spawn);
  assert.equal(alive, 24);
  alive = 0;
  let fail = true;
  queue.step(25, alive, () => alive === 2 && fail ? false : spawn());
  assert.equal(alive, 2);
  fail = false;
  queue.step(26, alive, spawn);
  assert.equal(alive, 7);
  assert.equal(queue.number, 2);
  // 첫 무리가 일부만 나온 동안 둘째 무리를 시작하지 않는다.
  queue.step(30, alive, spawn);
  assert.equal(alive, 7);
});

test('좁은 도로에서 중전차를 기다리는 동안 헬기부터 등장한다', () => {
  const queue = waveQueue(), seen = [];
  const spawn = kind => kind === 'heavy' ? false : seen.push(kind);
  queue.step(0, 0, spawn);
  assert.equal(queue.number, 1);
  assert.deepEqual(seen, ['light', 'air']);
  queue.step(5, 2, spawn);
  assert.equal(queue.group, 0);
  queue.step(6, 2, spawn);
  assert.equal(queue.group, 1);
  queue.step(7, 2, spawn);
  assert.ok(seen.includes('jet'));
});

test('진행 번호는 6을 지나도 계속 오르고 난이도는 6으로 고정한다', () => {
  const queue = waveQueue();
  const spawn = () => true;
  for (let number = 1; number <= 50; number++) {
    const at = (number - 1) * 24;
    queue.step(at, 0, spawn);
    assert.equal(queue.number, number);
    assert.equal(queue.level.difficulty, Math.min(number, 6));
    queue.step(at + 20, 0, spawn);
  }
});

test('같은 씨앗은 같은 편성을 만들고 첫 전차 셋의 나라가 다르다', () => {
  const base = new URL('../../game-mode/', import.meta.url);
  const files = readdirSync(new URL('tools/unit-factory/forms/', base));
  const read = filename => JSON.parse(readFileSync(new URL('src/enemies/units/' + filename, base)));
  const specs = files.map(read);
  const fleet = {
    heavy: specs.filter(spec => spec.kind === 'tank'),
    light: specs.filter(spec => spec.kind === 'carrier'),
    air: specs.filter(spec => spec.kind === 'heli'),
    jet: specs.filter(spec => spec.kind === 'jet'),
  };
  for (const models of Object.values(fleet)) {
    assert.equal(models.length, 8);
    assert.equal(new Set(models.map(spec => spec.country)).size, 8);
  }
  for (let seed = 1; seed <= 40; seed++) {
    const first = waveRoster(fleet, seed, 1);
    assert.deepEqual(first, waveRoster(fleet, seed, 1));
    const tanks = first[0].filter(({ kind }) => kind === 'heavy');
    assert.equal(tanks.length, 3);
    assert.equal(new Set(tanks.map(({ spec }) => spec.country)).size, 3);
    for (const group of waveRoster(fleet, seed, 6)) assert.ok(new Set(group.map(({ spec }) => spec.country)).size >= 6);
  }
  assert.notDeepEqual(waveRoster(fleet, 2, 1), waveRoster(fleet, 3, 1));
});

test('다음 편성을 먼저 정하고 준비가 끝난 무리를 한 틱에 보낸다', () => {
  const planned = [], seen = [];
  const queue = waveQueue(number => { planned.push(number); return waveLevel(number).groups; });
  const spawn = (kind, _, __, ___, wave, group) => seen.push({ kind, wave, group });
  assert.deepEqual(queue.upcoming(), waveLevel(1).groups[0]);
  assert.equal(queue.step(0, 0, spawn, false), false);
  assert.deepEqual(seen, []);
  queue.step(.1, 0, spawn, true);
  assert.equal(seen.length, 5);
  assert.ok(seen.every(({ wave, group }) => wave === 1 && group === 1));
  assert.deepEqual(queue.upcoming(), waveLevel(1).groups[1]);
  queue.step(20, 5, spawn);
  assert.equal(seen.length, 5);
  queue.step(20.1, 5, spawn);
  assert.equal(seen.length, 10);
  assert.ok(seen.slice(5).every(({ wave, group }) => wave === 1 && group === 2));
  assert.deepEqual(queue.upcoming(), waveLevel(2).groups[0]);
  assert.deepEqual(planned, [1, 2]);
});

test('한 틱에 내보낼 수를 정하면 같은 순서로 나눠 보내고 무리 규칙은 그대로다', () => {
  const queue = waveQueue(), seen = [];
  const spawn = kind => seen.push(kind);
  let now = 0;
  for (let i = 1; i <= 5; i++, now += .05) {
    assert.equal(queue.step(now, i - 1, spawn, true, 1), true);
    assert.equal(seen.length, i);
    assert.equal(queue.more, i < 5);
    assert.equal(queue.group, i < 5 ? 0 : 1);
  }
  assert.deepEqual(seen, waveLevel(1).groups[0]);
  assert.equal(queue.step(1, 5, spawn, true, 1), false);
  assert.equal(queue.more, false);
});

test('자리를 못 찾은 적 뒤의 적도 나눠 보낸다', () => {
  const queue = waveQueue(), seen = [];
  const spawn = kind => kind === 'heavy' ? false : seen.push(kind);
  queue.step(0, 0, spawn, true, 1);
  assert.deepEqual(seen, ['light']);
  assert.equal(queue.more, true);
  queue.step(.05, 1, spawn, true, 1);
  assert.deepEqual(seen, ['light', 'air']);
  assert.equal(queue.more, false);
  assert.equal(queue.stats.pending, 3);
});

test('새 작전은 무리를 보내던 중에도 1웨이브의 첫 무리부터 다시 센다', () => {
  const sent = [], queue = waveQueue(undefined, 6);
  queue.step(0, 0, (kind, level, i, count, wave, group) => sent.push([wave, group]), true, 2);
  assert.ok(queue.more);
  assert.deepEqual(sent, [[6, 1], [6, 1]]);
  queue.restart();
  assert.deepEqual([queue.number, queue.group, queue.more, queue.level], [0, 0, false, waveLevel(1)]);
  assert.deepEqual(queue.upcoming(), waveLevel(1).groups[0]);
  sent.length = 0;
  queue.step(1, 0, (kind, level, i, count, wave, group) => sent.push([wave, group]));
  assert.deepEqual(sent, waveLevel(1).groups[0].map(() => [1, 1]));
  assert.equal(queue.number, 1);
});
