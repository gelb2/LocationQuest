import assert from 'node:assert/strict';
import test from 'node:test';
import { fpsOf, macAdded, macSheet, macVerdict, picture } from './mac.mjs';
import { floorChecks, judgeRow } from './rules.mjs';

const names = ['줌 미는 중', '멀리', '줌 당기는 중', '가까이', '도는 중', '메뉴를 연 중'], lap = more => names.map(name => ({ name, main: 6, script: 9, webgl: 5, gpu: 6, mean: 12.5, calls: 300, triangles: 6e5, ...more })), four = more => Array(4).fill(lap(more));
// 2026-12-28 에 이 맥에서 잰 d8 의 한 바퀴(lab-m-idle-s1). [장 간격, 웹 메인, 기다림까지 든 웹 메인, 드로우콜, 트리스]. WebGL 스레드와 GPU 는 재지 않아 예산 안으로 둔다.
const d8 = [[17.6, 8.97, 13.32, 1722, 2689662], [18.47, 9.5, 15.38, 2069, 3573048], [18.45, 8.69, 13.38, 1449, 2937006], [17.75, 7.55, 11.44, 1000, 2513936], [17.02, 8.38, 12.6, 1174, 3075400], [20.02, 9.9, 17.14, 2126, 5228302]].map(([mean, main, script, calls, triangles], i) => ({ name: names[i], mean, main, script, calls, triangles, webgl: 5, gpu: 6 }));

test('맥은 배수 없이 예산과 견주고, 초당 60장과 예산을 모두 지켜야 합격이다', () => {
  assert.equal(macVerdict(four()).pass, true);
  for (const [more, name] of [[{ script: 15.1 }, '한 장'], [{ main: 10.1, script: 11 }, '웹 메인'], [{ webgl: 7.1 }, 'WebGL 스레드'], [{ gpu: 9.1 }, 'GPU'], [{ calls: 451 }, '드로우콜'], [{ triangles: 1_000_001 }, '트리스']]) { const told = macVerdict(four(more)); assert.equal(told.pass, false); assert.deepEqual(told.over.map(each => each.name), [name]); }
  const slow = macVerdict(four({ mean: 16.8 })); assert.deepEqual([slow.pass, slow.over.length], [false, 0]); assert.match(macSheet(slow), /방어선 60장보다/);
  assert.equal(macVerdict(four().slice(1)).pass, false);
  assert.deepEqual(macVerdict([lap(), lap(), lap(), lap({ gpu: null })]).missing, names.map(name => '구간 ' + name));
});
test('d8 은 맥에서도 불합격이다', () => {
  const told = macVerdict(Array(4).fill(d8)); assert.equal(fpsOf(d8), 50);
  assert.equal(told.pass, false); assert.deepEqual(told.over.map(({ name }) => name), ['한 장', '드로우콜', '트리스']);
  assert.match(macSheet(told, { first: d8 }), /- 드로우콜: 2,126번, 예산 450번보다 1,676번 넘음/);
  assert.match(macAdded(macVerdict(four()), macVerdict(four({ script: 10 }))), /\| 멀리 \| 9\.0 \| 10\.0 \| 1\.0 \| 0 \| 0 \|/);
});
test('관문은 맥의 값을 다시 셈한다', () => {
  const runs = Array(4).fill(80), row = { check: 'floor/desktop', verdict: 'pass', value: 80, production: null, runs, productionRuns: [], evidence: ['one.json'], why: '' }, raw = { check: row.check, verdict: 'pass', runs, productionRuns: [], direct: { renderer: 'gpu', picture, meter: true, rounds: four() } };
  const say = json => { const found = []; judgeRow((at, why) => found.push(why), '', row, floorChecks['floor/desktop'], () => ({ exists: true, inside: true, fresh: true, json })); return found.join(); }, direct = more => say({ ...raw, direct: { ...raw.direct, ...more } });
  assert.equal(say(raw), '');
  assert.match(say({ ...raw, direct: undefined }), /구간별 값이 없음/); assert.match(direct({ rounds: four({ calls: 451 }) }), /통과로 적음: 드로우콜/); assert.match(direct({ rounds: four({ mean: 16 }) }), /다시 셈한/);
  assert.match(direct({ picture: [1280, 720] }), /그림 크기/); assert.match(direct({ meter: false }), /FPS 표시/); assert.match(direct({ renderer: 'unknown' }), /그래픽 칩/); assert.match(direct({ rounds: four({ webgl: null }) }), /못 잰 칸/);
});
test('관문은 60장을 넘긴 맥 회차도 예산을 넘겼으면 실패로 받고, 거짓 판정과 꼴이 틀린 자료는 거절한다', () => {
  const runs = Array(4).fill(80), submit = (verdict, rounds, more = {}, meter = true) => { const found = []; judgeRow((at, why) => found.push(why), '', { check: 'floor/desktop', verdict, value: 80, production: null, runs, productionRuns: [], evidence: ['one.json'], why: verdict === 'fail' ? '예산을 지키지 못함' : '' }, floorChecks['floor/desktop'], () => ({ exists: true, inside: true, fresh: true, json: { check: 'floor/desktop', verdict, runs, productionRuns: [], ...more, direct: { renderer: 'gpu', picture, meter, rounds } } })); return found.join(); }, over = four({ calls: 451 });
  assert.equal(submit('pass', four(), { pass: true }), ''); assert.match(submit('fail', four(), { pass: false }), /값으로는 pass/);
  assert.equal(submit('fail', over), ''); assert.equal(submit('fail', over, { pass: false }), ''); assert.match(submit('pass', over, { pass: true }), /값으로는 fail.*드로우콜/); assert.match(submit('fail', over, { pass: true }), /pass와 verdict가/);
  assert.match(submit('fail', over, {}, false), /FPS 표시/); assert.match(submit('fail', four({ gpu: null })), /값으로는 pass.*못 잰 칸/);
  for (const verdict of ['pass', 'fail']) for (const wrong of [undefined, null, {}, [], [null, null, null, null], Array(4).fill([null])]) assert.notEqual(submit(verdict, wrong), '');
});
test('macVerdict 와 macSheet 는 memory 가 없으면 그대로이고, memory 가 있으면 데스크톱 물리 메모리 표를 덧붙인다', () => {
  const plain = macVerdict(four());
  assert.equal('memory' in plain, false);
  assert.doesNotMatch(macSheet(plain), /물리 메모리/);

  const mem = { unit: 'MiB', runPeak: { app: 190, web: 1200, gpu: 820, total: 2210 }, steady: { app: 180, web: 1120, gpu: 790, total: 2090 }, growth: { app: 0, web: 30, gpu: 10, total: 40 }, missing: [] };
  const withMem = macVerdict(four(), { memory: mem });
  assert.equal(withMem.pass, true);
  assert.equal(withMem.memory.ok, true);
  const sheet = macSheet(withMem);
  assert.match(sheet, /물리 메모리 \(MiB\): 통과/);
  assert.match(sheet, /\| 웹 프로세스 최고 \| 1,200 \| 1,400 \| 통과 \|/);
  assert.match(sheet, /\| 주행 증가량 \| 40 \| 96 \| 통과 \|/);

  const overMem = { ...mem, runPeak: { ...mem.runPeak, web: 1500, total: 2510 } };
  const overVerdict = macVerdict(four(), { memory: overMem });
  assert.equal(overVerdict.pass, true, '메모리 보고는 추가 정보이며 기존 프레임 합격 판정을 깨지 않는다');
  assert.equal(overVerdict.memory.ok, false);
  assert.match(macSheet(overVerdict), /물리 메모리 \(MiB\): 상한 초과/);
});
