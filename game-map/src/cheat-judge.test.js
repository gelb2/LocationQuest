// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { Polyphony } from '../../game-mode/src/audio/polyphony.js';
import { projectileCapacity } from '../../game-mode/src/weapons/projectile-pool.js';
import { WEAPON_CATALOG } from '../../game-mode/src/weapons/catalog.js';
import { above, frameStats, shareOf, signs, slowest, summary, verdict, weaponIds, weaponSteps } from './cheat/judge.js';
import { startFaults } from './cheat/start.js';
import { waveQueue } from './battle/course-waves.js';

test('무기 목록의 모든 무기에 탄과 소리의 판정이 있고 게임에 있는 이름만 쓴다', () => {
  assert.deepEqual(Object.keys(signs).sort(), Object.keys(WEAPON_CATALOG).sort());
  assert.equal(weaponIds.length, 15);
  assert.deepEqual(signs.mlrs.sounds, ['MlrsShot']);
  const { sounds } = new Polyphony();
  for (const [id, { shots, sounds: names }] of Object.entries(signs)) {
    assert.ok(shots.length && names.length, id);
    for (const shot of shots) assert.ok(shot === 'flame' || shot in projectileCapacity, id + ' ' + shot);
    for (const name of names) assert.ok(sounds.has(name), id + ' ' + name);
  }
});

const good = () => ({ bought: true, mounted: true, fired: 3, reloads: 2, shots: { tracer: 9, missile: 1 }, direct: { tracer: 2 }, splash: { missile: 1 }, damage: { tracer: .1 }, sounds: { KashtanFire_start: 1, KashtanFire_loop: 1, MissileLaunch: 1 } });
test('일곱 단계와 구매가 모두 있어야 무기가 통과한다', () => {
  assert.equal(verdict(weaponSteps('kashtan', good())), '통과');
  for (const [step, spoil] of Object.entries({
    buy: s => { s.bought = false; }, mount: s => { s.mounted = false; }, fire: s => { s.fired = 0; }, shot: s => { s.shots.missile = 0; }, hit: s => { s.splash = {}; },
    damage: s => { s.damage = { flame: 1 }; }, sound: s => { delete s.sounds.MissileLaunch; }, reload: s => { s.reloads = 0; },
  })) {
    const seen = good(); spoil(seen);
    const found = weaponSteps('kashtan', seen);
    assert.deepEqual(Object.keys(found).filter(name => found[name] === false), [step]);
    assert.equal(verdict(found), '실패');
  }
  assert.equal(verdict(weaponSteps('없는 무기', good())), '실패');
});

test('프레임 값은 채운 만큼만 세고 33ms 초과를 따로 센다', () => {
  const gaps = new Float64Array(100).fill(16.7);
  gaps[3] = 40; gaps[4] = 33; gaps[50] = 900;
  assert.deepEqual(frameStats(gaps, 20), { frames: 20, median: 16.7, p95: 33, longest: 40, over33: 1, mean: 18.68, workMean: null, work: null, work95: null });
  assert.equal(frameStats(gaps, 0).median, null);
});

test('빠진 항목이 있으면 전체 통과가 아니고 미구현은 막지 않는다', () => {
  const rows = [{ id: 'a', verdict: '통과' }, { id: 'c', verdict: '미구현' }];
  assert.equal(summary(rows, ['a', 'c']).passed, true);
  const missed = summary(rows, ['a', 'b', 'c']);
  assert.equal(missed.passed, false);
  assert.deepEqual([missed.count.미검사, missed.missing], [1, ['b']]);
  assert.equal(summary([...rows, { id: 'b', verdict: '실패' }], ['a', 'b', 'c']).passed, false);
  assert.equal(summary([], []).passed, false);
});

test('한 장 계산 시간도 채운 만큼만 센다', () => {
  const { work, work95 } = frameStats([16, 16, 16], 2, [4, 9, 99]);
  assert.deepEqual([work, work95], [4, 9]);
});

test('무거운 차례는 앞뒤 빈 거리보다 더 든 간격으로 정하고 0.5ms 안에서 같으면 계산 시간으로 가른다', () => {
  const rest = (mean, workMean) => ({ frames: 9, mean, workMean });
  assert.deepEqual(above({ frames: 9, mean: 25, workMean: 20 }, rest(17, 10), rest(21, 14)), { mean: 6, work: 8 });
  assert.deepEqual(above({ frames: 9, mean: 25, workMean: 20 }, rest(17, 10), undefined), { mean: 8, work: 10 });
  assert.deepEqual(above({ frames: 0 }, rest(17, 10)), { mean: null, work: null });
  const row = (id, mean, work) => ({ id, extra: { mean, work } });
  assert.deepEqual(slowest([row('a', .1, 2), row('b', 8, 0), row('c', 0, 5), row('d', null, null), { id: 'e' }]).map(each => each.id), ['b', 'c', 'a']);
});

test('소리가 허락되지 않으면 소리만 미검사이고 전체 통과는 아니다', () => {
  const quiet = { ...good(), sounds: {} };
  const steps = weaponSteps('kashtan', quiet, false);
  assert.equal(steps.sound, null);
  assert.equal(verdict(steps), '통과');
  assert.equal(verdict(weaponSteps('kashtan', quiet)), '실패');
  assert.equal(verdict(weaponSteps('kashtan', { ...quiet, fired: 0 }, false)), '실패');
  const whole = summary([{ id: 'a', verdict: '통과', steps }], ['a']);
  assert.deepEqual([whole.passed, whole.unheard], [false, 1]);
});

test('끄고 켠 차이를 구간별로 나눠 센다', () => {
  const mean = [30, 30, 20, 20, 22, 22, 34, 34], calls = [9, 9, 4, 4, 4, 4, 9, 9];
  const share = shareOf([[0, 2], [6, 8]], [[2, 4], [4, 6]], { mean, calls });
  assert.deepEqual([share.on, share.off], [{ frames: 4, mean: 32, calls: 9 }, { frames: 4, mean: 21, calls: 4 }]);
  assert.deepEqual([share.saved, share.rounds.map(each => each.mean)], [{ mean: 11, calls: 5 }, [10, 12]]);
});

test('치트 저장은 이름이 나뉘어 일반 저장을 읽지도 고치지도 않는다', () => {
  class Storage { #all = new Map([['lq.armory', '일반']]); getItem(key) { return this.#all.get(key) ?? null; } setItem(key, value) { this.#all.set(key, value); } removeItem(key) { this.#all.delete(key); } keys() { return [...this.#all.keys()]; } }
  const opened = [];
  class IDBFactory { open(name, version) { opened.push([name, version]); } deleteDatabase(name) { opened.push([name]); } }
  vm.runInNewContext(readFileSync(new URL('./cheat/wall.js', import.meta.url), 'utf8'), { Storage, IDBFactory });
  const local = new Storage();
  assert.equal(local.getItem('lq.armory'), null);
  local.setItem('lq.armory', '치트');
  assert.equal(local.getItem('lq.armory'), '치트');
  local.removeItem('lq.armory');
  assert.deepEqual(local.keys(), ['lq.armory']);
  new IDBFactory().open('lq-argos-armory', 1);
  assert.deepEqual(opened, [['lq-cheat:lq-argos-armory', 1]]);
});

test('웨이브는 고른 단계의 첫 무리부터 다시 시작하고 값이 없으면 1단계다', () => {
  const asked = [], queue = waveQueue(number => { asked.push(number); return [['a'], ['b']]; });
  queue.restart(6);
  queue.step(0, 0, () => true);
  assert.equal(queue.number, 6);
  queue.restart();
  queue.step(100, 0, () => true);
  assert.equal(queue.number, 1);
});

test('시작 조건은 하나라도 틀리면 까닭을 모두 알린다', () => {
  const known = { places: ['신림동'], cheats: ['scrap'], slots: ['turret_front'], weapons: ['hmg'], lastLevel: 6 };
  assert.deepEqual(startFaults({ place: '신림동', hour: 23, level: 6, round: 0, cheats: { scrap: true }, loadout: { turret_front: null } }, known), []);
  assert.deepEqual(startFaults({}, known), []);
  for (const wrong of [{ place: '없는 곳' }, { hour: 24 }, { hour: '13' }, { level: 0 }, { level: 7 }, { round: -1 }, { cheats: { god: true } }, { cheats: { scrap: 1 } }, { loadout: { roof: 'hmg' } }, { loadout: { turret_front: 'main' } }, { kill: 'all' }])
    assert.equal(startFaults(wrong, known).length, 1, JSON.stringify(wrong));
  assert.equal(startFaults({ hour: 99, level: 99 }, known).length, 2);
});
