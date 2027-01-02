import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { checkRuins, evidenceFor } from './ruins.mjs';
import { floorChecks, judgeCheck, judgePromise, judgeRow, judgeRuins, judgeShip, median } from './rules.mjs';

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
    // 대흥동 브랜치와 항목도 다른 입력과 똑같이 답해야 한다.
    const asked = join(folder, 'in/old-words.json');
    writeFileSync(asked, JSON.stringify({ format: 'lq-test-request/1', worktree: 'old-words', branch: 'fix/argos-daeheung-1227', commit: head, changes: [], checks: [{ id: 'daeheung-words' }], bakes: [], dropped: [] }));
    assert.match(gate()[1], /답이 빠진 확인 old-words\/daeheung-words/);
    rmSync(asked);
    // 재지 않기로 한 갤럭시만 안 잼으로 두어도 배포를 막지 않는다.
    const idle = check => ({ check, verdict: 'not-run', value: null, production: null, runs: [], productionRuns: [], evidence: [], why: '재지 않기로 함' }), sent = JSON.parse(readFileSync(join(folder, 'out/a.json')));
    const check = 'forbidden/no-frame-loss', seen = join(folder, 'runs', head.slice(0, 9), 'seen.json');
    mkdirSync(join(folder, 'runs', head.slice(0, 9)));
    writeFileSync(seen, JSON.stringify({ check, verdict: 'pass', seen: '화면 관찰만 남김' }));
    const watched = { ...idle(check), verdict: 'pass', evidence: [seen], why: '' };
    writeFileSync(join(folder, 'out/a.json'), JSON.stringify({ ...sent, rows: [watched, ...['floor/galaxy', 'floor/iphone', 'floor/iphone-river'].map(idle)] }));
    const { stdout } = spawnSync(process.execPath, [join(import.meta.dirname, 'gate.mjs'), 'ship', join(folder, 'out/a.json'), head], { encoding: 'utf8', env: { ...process.env, LQ_TEST_GATE: folder } });
    assert.match(stdout, /forbidden\/no-frame-loss.*빌드.json 누락/);
    assert.match(stdout, /^안 잼: floor\/galaxy/m); assert.doesNotMatch(stdout, /안 잰 확인 floor\/galaxy/); assert.match(stdout, /안 잰 확인 floor\/iphone$/m); assert.match(stdout, /안 잰 확인 floor\/iphone-river/, '한강 옆 회차가 없으면 막는다');
  } finally { rmSync(folder, { recursive: true }); }
});

test('실패와 안 잰 확인은 배포를 막고 갤럭시만 안 잼으로 지나간다', () => {
  const skipped = { check: 'a/phone', verdict: 'not-run', why: '기기가 없었다' };
  assert.match(faults(no => judgeShip(no, skipped, check(slower(0), { on: 'ios-device' })))[0], /안 잰 확인 a\/phone/);
  assert.deepEqual(faults(no => judgeShip(no, { ...skipped, check: 'floor/galaxy' }, floorChecks['floor/galaxy'])), []);
  assert.match(faults(no => judgeShip(no, { ...skipped, verdict: 'fail' }, floorChecks['floor/galaxy']))[0], /실패/);
});

const period = { startedAt: '2026-12-27T09:00:00Z', endedAt: '2026-12-27T11:00:00Z', production: 'a'.repeat(40), commit: 'b'.repeat(40) };
const builds = { a: { assets: '1'.repeat(64) }, b: { assets: '2'.repeat(64) } };
const versions = { a: { ...builds.a, commit: period.production }, b: { ...builds.b, commit: period.commit } };
test('부순 동네를 잰 두 빌드와 확인할 두 커밋이 각각 맞아야 한다', () => {
  const check = (which, pair = builds) => faults(no => judgeRuins(no, '', { verdict: 'pass' }, period, pair, which, () => assert.fail('다른 판을 비교함')));
  assert.match(check({}).join(), /a판 커밋/);
  assert.match(check({ ...versions, b: { ...versions.b, commit: period.production } }).join(), /b판 커밋/);
  assert.match(check(versions, { a: builds.b, b: builds.a }).join(), /해시/);
  assert.match(check({ ...versions, b: { ...versions.b, assets: builds.a.assets } }, { a: builds.a, b: builds.a }).join(), /입력이 같음/);
});

// Chrome을 열지 않고 measure가 남기는 JSON의 필드를 만든다.
function sampleRuins(name) {
  const selected = Array.from({ length: 128 }, (_, i) => ({ key: '집' + i }));
  const start = { width: 1180, height: 820, dpr: 2, touch: 1, gpu: 'Metal', canvas: [1440, 1000], t: [0, 0, 0], fallen: 0, errors: [] };
  if (name.startsWith('자리-')) return name.endsWith('-건물') ? selected : start;
  if (name.endsWith('-chrome')) return { left: [] };
  const [, place, turn, side, count] = name.split('-'), run = Number(turn), n = Number(count);
  const utc = new Date(Date.parse(period.startedAt) + (run * 2 + Number(side === 'b')) * 60000).toISOString();
  const eyes = Array.from({ length: 6 }, (_, i) => [[i, 10, 1], [0, 6, 0]]);
  const initial = { w: 3, gpu: 7, gap: 10, d: 230, t: 330000 };
  const still = eyes.map((_, k) => ({ k, level: n, seen: { yaw: k * 60 }, rows: Array(160).fill({ ...initial }) }));
  const w = side === 'a' ? 5 : 5.5, gpu = side === 'a' ? 8 : n === 128 ? 6 : 8.5;
  const frames = Array.from({ length: 60 }, (_, i) => ({
    ...initial, w, gpu, ms: i * 250, x: i, z: 5, yaw: i * Math.PI / 30, eye: i * Math.PI / 30,
    bytes: 640, matrixBytes: 64, wallBytes: 8, writes: 5, matrixWrites: 1, wallWrites: 1,
  }));
  const result = { frames, duration: 15000, proof: 64, controls: 60, warm: 60, expected: n, fell: n, errors: [], extra: [], enemies: 0, lost: false, timed: true };
  return { place, n, side, run, utc, browser: 'Chrome', phone: false, start, selected, eyes, still, result, groups: [{ n, missing: [], extra: [], errors: [] }] };
}

test('세 동네에서 40채와 128채를 부순 뒤 정지와 주행의 CPU·GPU를 여섯 쌍씩 따로 견준다', async () => {
  const saved = process.env.RESULTS;
  process.env.RESULTS = tmpdir();
  let reviewRuins;
  try { ({ reviewRuins } = await import('../battle-ruins/compare.mjs')); }
  finally { if (saved === undefined) delete process.env.RESULTS; else process.env.RESULTS = saved; }
  const review = load => reviewRuins(load, period);
  const all = review(sampleRuins);
  assert.equal(all.length, 24);
  assert.equal(all.filter(r => r.label === '개선 부족').length, 9);
  const judge = load => faults(no => judgeRuins(no, '', { verdict: 'pass' }, period, builds, versions, () => review(load)));
  assert.deepEqual(judge(sampleRuins), []);
  const slower = name => {
    const data = sampleRuins(name);
    if (data.side === 'b' && data.place === '홍대' && data.n === 40) {
      for (const frame of data.result.frames) frame.gpu = data.run <= 3 ? 8.5 : 8.50002;
    }
    if (data.side === 'b' && data.place === '강남' && data.n === 128) for (const shot of data.still) shot.rows.fill({ ...shot.rows[0], w: 3.6 });
    return data;
  };
  assert.match(judge(slower).join(), /강남 128채 정지 CPU.*0.5ms 초과.*홍대 40채 주행 GPU.*0.5ms 초과/);
  const changed = edit => name => name === '주행-을지로-1-a-40' ? edit(sampleRuins(name)) : sampleRuins(name);
  assert.throws(() => review(changed(() => null)), /원자료 누락/);
  assert.throws(() => review(changed(data => ({ ...data, side: 'b' }))), /회차·채수·동네·판/);
  assert.throws(() => review(changed(data => ({ ...data, run: 2 }))), /회차·채수·동네·판/);
  assert.throws(() => review(changed(data => { data.eyes[0][0][0]++; return data; })), /시야 불일치/);
  assert.throws(() => review(changed(data => { data.start.width++; return data; })), /화면 크기/);
  assert.throws(() => review(changed(data => ({ ...data, utc: '2026-12-26T09:00:00.000Z' }))), /측정 시각/);
  assert.throws(() => review(changed(data => ({ ...data, selected: [] }))), /건물 목록/);
  assert.throws(() => review(changed(data => ({ ...data, browser: '다른 브라우저' }))), /browser/);
  assert.throws(() => review(changed(data => { data.result.frames[0].gpu = null; return data; })), /gpu/);
  assert.throws(() => review(changed(data => { data.still[0].rows.pop(); return data; })));
  assert.throws(() => review(name => name.endsWith('-chrome') ? { left: [1] } : sampleRuins(name)), /Chrome 종료/);
});

function evidenceFolder(t) {
  const folder = mkdtempSync(join(tmpdir(), 'lq-ruins-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const run = join('runs', period.commit.slice(0, 9)), began = new Date(period.startedAt);
  function put(dir, name, data) {
    mkdirSync(join(folder, dir), { recursive: true });
    const file = join(dir, name + '.json');
    writeFileSync(join(folder, file), JSON.stringify(data));
    utimesSync(join(folder, file), began, began);
    return file;
  }
  return { folder, run, began, put, read: evidenceFor(folder, period) };
}

test('증거의 실제 경로가 해당 판 폴더 안인지, 수정 시각이 시험 시작 때부터인지 확인한다', t => {
  const { folder, run, began, put, read } = evidenceFolder(t);
  const file = put(run, '빌드', builds), absolute = join(folder, file);
  const found = read(file);
  assert.deepEqual(found, read(absolute));
  assert.equal(found.inside, true);
  assert.equal(found.fresh, true);
  assert.deepEqual(found.json, builds);
  const earlier = new Date(began.getTime() - 1000);
  utimesSync(absolute, earlier, earlier);
  assert.equal(read(file).fresh, false);
  const sibling = put(run + '-other', '빌드', builds);
  const link = join(folder, run, 'link.json');
  symlinkSync(join(folder, sibling), link);
  assert.equal(read(link).inside, false);
  writeFileSync(absolute, '');
  assert.equal(read(file).exists, false);
  assert.equal(read(join(run, 'missing.json')).exists, false);
});

test('부순 동네의 빌드와 판본을 한 번씩 첨부하고 같은 폴더에서 그 시험의 원자료를 읽는다', async t => {
  const { folder, run, began, put, read } = evidenceFolder(t);
  const dir = join(run, 'measure'), build = put(dir, '빌드', builds), version = put(dir, '판본', versions);
  const saved = process.env.RESULTS;
  async function check(evidence) {
    const errors = [];
    await checkRuins((at, why) => errors.push(why), '결과 forbidden/no-frame-loss', { verdict: 'pass', evidence }, period, read);
    assert.equal(process.env.RESULTS, saved);
    return errors.join();
  }
  assert.match(await check([build]), /판본.json 누락/);
  assert.match(await check([build, build, version]), /빌드.json 중복/);
  assert.match(await check([build, put(run, '판본', versions)]), /증거 폴더가 다름/);
  assert.match(await check([build, version]), /원자료 누락/);
  for (const place of ['을지로', '강남', '홍대']) {
    for (const name of ['자리-' + place, '자리-' + place + '-건물']) put(dir, name, sampleRuins(name));
    for (const n of [40, 128]) for (let i = 1; i <= 6; i++) for (const side of ['a', 'b']) {
      const name = ['주행', place, i, side, n].join('-');
      put(dir, name, sampleRuins(name));
      put(dir, name + '-chrome', sampleRuins(name + '-chrome'));
    }
  }
  assert.equal(await check([build, join(folder, version)]), '');
  const earlier = new Date(began.getTime() - 1000);
  utimesSync(join(folder, dir, '주행-을지로-1-a-40.json'), earlier, earlier);
  assert.match(await check([build, version]), /주행-을지로-1-a-40 증거 확인 불가/);
  utimesSync(join(folder, version), earlier, earlier);
  assert.match(await check([build, version]), /판본.json 증거 확인 불가/);
});
