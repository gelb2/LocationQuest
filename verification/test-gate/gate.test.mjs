import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { floorChecks, judgeCheck, judgePromise, judgeRow, median } from './rules.mjs';

const faults = run => { const found = []; run((at, why) => found.push(why)); return found; };
const check = (pass, more = {}) => ({ id: 'one-check', change: 'one', kind: 'frame', on: 'web', url: '/game-map/index.html', at: null, camera: 'top', steps: ['그냥 본다'], pass, ...more });
const slower = value => ({ metric: '한 장의 GPU 시간', unit: 'ms', op: '<=', value, against: 'production' });

test('운영판보다 0.5ms 넘게 느려도 통과하는 조건을 받지 않는다', () => {
  assert.deepEqual(faults(no => judgeCheck(no, '', check(slower(.5)))), []);
  assert.match(faults(no => judgeCheck(no, '', check(slower(.6))))[0], /0\.5ms/);
  assert.match(faults(no => judgeCheck(no, '', check({ ...slower(0), op: '>=' })))[0], /0\.5ms/);
  assert.match(faults(no => judgeCheck(no, '', check({ ...slower(99), against: 'absolute' })))[0], /60장보다 헐거울/);
  assert.match(faults(no => judgeCheck(no, '', check({ metric: '메모리', unit: 'MB', op: '<=', value: 60, against: 'production' }, { kind: 'memory' })))[0], /20MB/);
});
test('휴대폰은 40장, 맥과 윈도는 60장이 방어선이다', () => {
  const rate = value => ({ metric: '가장 느린 구간의 초당 장수', unit: '장', op: '>=', value, against: 'absolute' });
  for (const on of ['ios-device', 'ios-sim', 'android']) { assert.deepEqual(faults(no => judgeCheck(no, '', check(rate(40), { on }))), []); assert.match(faults(no => judgeCheck(no, '', check(rate(39), { on })))[0], /40장보다 헐거울/); }
  for (const on of ['web', 'tauri', 'ios-mac']) { assert.deepEqual(faults(no => judgeCheck(no, '', check(rate(60), { on }))), []); assert.match(faults(no => judgeCheck(no, '', check(rate(40), { on })))[0], /60장보다 헐거울/); }
  assert.deepEqual(Object.entries(floorChecks).map(([id, c]) => [id, c.pass.value]), [['floor/iphone', 40], ['floor/iphone-river', 40], ['floor/ipad', 40], ['floor/galaxy', 40], ['floor/desktop', 60]]);
  // 37장으로 잰 판을 통과라고 적으면 거절한다.
  const id = 'floor/iphone', runs = [36.8, 37, 37, 37.2], row = verdict => ({ check: id, verdict, value: 37, production: null, runs, productionRuns: [], evidence: ['one.json'], why: '방어선 밑으로 떨어짐' });
  const file = verdict => () => ({ exists: true, inside: true, fresh: true, json: { check: id, verdict, runs, productionRuns: [] } });
  assert.match(faults(no => judgeRow(no, '', row('pass'), floorChecks[id], file('pass')))[0], /값으로는 fail/);
  assert.doesNotMatch(faults(no => judgeRow(no, '', row('fail'), floorChecks[id], file('fail'))).join(), /값으로는/);
});
test('프레임을 눈으로 판정하거나 브라우저 확인을 노드로 돌리지 않는다', () => {
  assert.match(faults(no => judgeCheck(no, '', check({ look: '충분히 부드럽게 보인다고 느껴진다' })))[0], /값으로만/);
  assert.match(faults(no => judgeCheck(no, '', check(slower(0), { on: 'node' })))[0], /node에서는/);
  assert.match(faults(no => judgeCheck(no, '', check({ look: '운영판과 같다고 보인다. 정말' }, { kind: 'picture', url: 'https://x.workers.dev/' })))[0], /운영 주소 금지/);
});
test('좋아진다고 적은 만큼을 묻는 확인이 있어야 한다', () => {
  const change = { id: 'one', expect: [{ what: '무너질 때 가장 긴 장', before: 19, after: 8, unit: 'ms' }] };
  assert.equal(faults(no => judgePromise(no, '', change, [check(slower(0))])).length, 1);
  assert.deepEqual(faults(no => judgePromise(no, '', change, [check(slower(-6))])), []);
  assert.match(faults(no => judgePromise(no, '', { id: 'one', expect: [] }, [check(slower(0), { on: 'ios-device' })]))[0], /기기에서만/);
});
test('결과 줄의 판정을 원자료에서 다시 셈한다', () => {
  const row = { check: 'a/one-check', verdict: 'pass', value: 6.1, production: 6, runs: [6, 6.1, 6.1, 6.2], productionRuns: [5.9, 6, 6, 6.1], evidence: ['one.json'], why: '' };
  const file = more => () => ({ exists: true, inside: true, fresh: true, json: { check: row.check, verdict: row.verdict, runs: row.runs, productionRuns: row.productionRuns }, ...more });
  const say = (change, more) => faults(no => judgeRow(no, '', { ...row, ...change }, check(slower(.5)), file(more)));
  assert.deepEqual(say({}), []);
  assert.match(say({ value: 6.9 }).join(), /가운데가 아님.*판정이 값과 다름/);
  assert.match(say({ runs: [6.1, 6.1] }).join(), /네 번 이상/);
  assert.match(say({ runs: [6.1, 6.1, 6.1, 6.1] }).join(), /원자료에서 잰 값과 다름/);
  assert.match(say({}, { fresh: false }).join(), /시험하기 전에 만든 증거/);
  assert.match(say({}, { inside: false }).join(), /폴더 밖/);
  assert.match(say({}, { json: undefined }).join(), /원자료/);
  assert.match(say({ verdict: 'not-run', why: '시간이 없었다' }).join(), /안 쟀다면서/);
});
test('여러 번 잰 값의 가운데', () => { assert.equal(median([3, 1, 2]), 2); assert.equal(median([4, 1, 2, 3]), 2.5); });

test('결과를 못 읽거나 금지조건에 답하지 않은 판은 배포하지 않는다', () => {
  const folder = mkdtempSync(join(tmpdir(), 'lq-gate-')), git = (...args) => execFileSync('git', ['-C', import.meta.dirname, ...args], { encoding: 'utf8' }).trim();
  try {
    for (const each of ['in', 'out', 'runs']) mkdirSync(join(folder, each));
    writeFileSync(join(folder, 'orders.txt'), '');
    const head = git('rev-parse', 'HEAD'), gate = () => { const r = spawnSync(process.execPath, [join(import.meta.dirname, 'gate.mjs'), 'ship', join(folder, 'out/a.json'), head], { encoding: 'utf8', env: { ...process.env, LQ_TEST_GATE: folder } }); return [r.status, r.stdout]; };
    const [none, said] = gate();
    assert.equal(none, 1); assert.match(said, /읽을 수 없음/);
    writeFileSync(join(folder, 'out/a.json'), JSON.stringify({ format: 'lq-test-result/1', commit: head, production: head, startedAt: '2026-12-27T10:00:00Z', endedAt: '2026-12-27T11:00:00Z', rows: [{ check: 'forbidden/no-secret', verdict: 'not-run', value: null, production: null, runs: [], productionRuns: [], evidence: [], why: '돌리지 않음' }], blame: [] }));
    const [some, told] = gate();
    assert.equal(some, 1); assert.match(told, /답이 빠진 확인 forbidden\/no-frame-loss/); assert.match(told, /안 잰 확인 forbidden\/no-secret|모두 \d+건/);
    // 재지 않기로 한 갤럭시만 안 잼으로 두어도 배포를 막지 않는다.
    const idle = check => ({ check, verdict: 'not-run', value: null, production: null, runs: [], productionRuns: [], evidence: [], why: '재지 않기로 함' }), sent = JSON.parse(readFileSync(join(folder, 'out/a.json')));
    writeFileSync(join(folder, 'out/a.json'), JSON.stringify({ ...sent, rows: ['floor/galaxy', 'floor/iphone', 'floor/iphone-river'].map(idle) }));
    const { stdout } = spawnSync(process.execPath, [join(import.meta.dirname, 'gate.mjs'), 'ship', join(folder, 'out/a.json'), head], { encoding: 'utf8', env: { ...process.env, LQ_TEST_GATE: folder } });
    assert.match(stdout, /^안 잼: floor\/galaxy/m); assert.doesNotMatch(stdout, /안 잰 확인 floor\/galaxy/); assert.match(stdout, /안 잰 확인 floor\/iphone$/m); assert.match(stdout, /안 잰 확인 floor\/iphone-river/, '한강 옆 회차가 없으면 막는다');
  } finally { rmSync(folder, { recursive: true }); }
});
