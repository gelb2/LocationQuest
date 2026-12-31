import assert from 'node:assert/strict';
import test from 'node:test';
import { items, phone } from './budget.mjs';
import { median } from './middle.mjs';
import { floorChecks, floorOf, judgeRow } from './rules.mjs';
import { bench, judged, judgeScaled, onDevice, redrawOf, scales, shortfall, slowest, spots } from './scale.mjs';
import { addedOf, finalOf, floor, partOf, sheetOf, splitOf, spread, verdictOf } from './verdict.mjs';

const closeTo = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `기댓값 ${expected}, 실제값 ${actual}`);

// 2026-12-31 을지로, 1440×663. [구간, 실기기 프레임 ms, 실기기 CPU ms, 시뮬레이터 main·WebGL·GPU ms].
const paired = [
  ['줌 미는 중', 31.6, 12.0, 7.0, 10.9, 8.3],
  ['멀리', 32.6, 12.9, 7.0, 7.3, 7.7],
  ['줌 당기는 중', 31.6, 12.2, 6.7, 6.2, 6.7],
  ['가까이', 25.4, 9.6, 5.8, 4.8, 5.9],
  ['도는 중', 36.7, 13.9, 7.9, 13.6, 8.7],
  ['메뉴를 연 중', 35.7, 12.6, 7.5, 13.6, 8.7],
];

// 2026-12-31T02-31-41-710Z-iphone-now/floor-iphone.json의 scaled.rounds.
// 각 줄은 한 바퀴, 각 묶음은 위 구간 순서의 [main, WebGL, GPU] ms다.
const recordedSimulator = [
  [
    [6.93, 10.67741935483871, 7.993650378946289], [7.25, 7.052631578947368, 7.689080510868814],
    [6.69, 5.845454545454546, 6.340162111110793], [6.19, 4.805194805194805, 6.116526693332174],
    [8.36, 12.15625, 9.004750492537049], [7.57, 13.181818181818182, 10.047814987012103],
  ],
  [
    [7.14, 11.089887640449438, 8.213445670452984], [6.99, 7.021052631578947, 7.768505215053919],
    [6.59, 6.388888888888889, 7.1644989047595855], [5.77, 4.628205128205129, 5.588553348481307],
    [8.04, 14, 9.933263424239902], [7.52, 14.04, 8.958299705127269],
  ],
  [
    [7.16, 11.195402298850574, 8.514189315788329], [7.08, 8.348837209302326, 8.304693311827226],
    [7.18, 5.9523809523809526, 7.131736999998466], [5.65, 4.7272727272727275, 6.241973944442382],
    [7.45, 13.272727272727273, 7.473640725806857], [7.29, 13.1875, 8.048562869565723],
  ],
  [
    [6.86, 9.8125, 8.399390329786717], [6.92, 7.451612903225806, 7.681489157889155],
    [6.7, 10.173913043478262, 6.04509940384168], [5.82, 6.7368421052631575, 4.016873569619183],
    [7.72, 14.133333333333333, 8.492585728566752], [7.81, 14.026315789473685, 8.519468474996211],
  ],
];
// iphone-real-iphone-5laps.json의 spans에서 첫 바퀴를 뺀 구간별 mean(ms).
const recordedIPhone = [
  [31.55, 32.51, 31.39, 25.66, 36.73, 36.71],
  [31.66, 33.04, 31.90, 25.31, 36.16, 35.76],
  [32.50, 32.52, 31.76, 25.59, 36.75, 35.21],
  [31.41, 32.70, 31.12, 24.51, 37.19, 35.62],
];

// 표의 상한 초과와 표시 형식을 검사하기 위해 구간별 시간에 합성 드로우콜·트리스 수를 붙인다.
const lap = paired.map(([name, , , main, webgl, gpu]) => ({ name, main, webgl, gpu, calls: 2040, triangles: 2e6 }));
// 표의 초과 순서를 검사할 항목별 시간과 95% 구간의 아래 끝이다.
const inside = Object.fromEntries(items.flatMap(item => item.ids.map(id => [id, { ms: item.ms / item.ids.length / 2, low: 0, calls: 1, triangles: 100, ...id === 'shadow' && { whole: { calls: 60, triangles: 1e5 }, share: .02 } }]))), redraw = { main: 1, webgl: 1, gpu: 1 }, fits = { ...inside, ...Object.fromEntries([['walls', 6.1, 4.71], ['enemies', 5.65, 4.23], ['film', 3.24, 1.83], ['effects', 2.72, 1.39], ['ground', 2.24, .95], ['escort', 1.48, .14], ['far', 1.63, .23]].map(([id, ms, low]) => [id, { ...inside[id], ms, low }])) };

test('아이폰 에어의 여섯 구간에서 판정 시간은 실측의 100~118%이고 모두 25ms를 넘는다', () => {
  const cpuRatio = Math.max(...paired.map(([, , realCpu, main]) => realCpu / main));
  assert.equal(scales.iphone.cpu, Math.ceil(100 * cpuRatio) / 100);
  for (const [name, real, , main, webgl, gpu] of paired) {
    const ms = judged(scales.iphone, { main, webgl, gpu });
    assert.ok(ms >= real, name);
    assert.ok(ms <= real * 1.18, name);
    assert.ok(ms > 25, name);
  }
});
test('첫 바퀴를 뺀 원자료에서도 판정의 구간별 중앙값은 실측의 100~118%이고 모두 25ms를 넘는다', () => {
  const laps = recordedSimulator.map(round => round.map(([main, webgl, gpu], i) => ({ name: paired[i][0], main, webgl, gpu })));
  const before = { cpu: 1.67, webgl: 1.67, gpu: 3.2 };
  assert.equal(median(laps.map(round => slowest(before, round))).toFixed(1), '12.3');
  assert.equal(median(laps.map(round => slowest(scales.iphone, round))).toFixed(1), '24.3');
  assert.equal(median(recordedIPhone.map(round => 1000 / Math.max(...round))).toFixed(1), '27.2');

  for (const [i, [name]] of paired.entries()) {
    const real = median(recordedIPhone.map(round => round[i]));
    const ms = median(laps.map(round => judged(scales.iphone, round[i])));
    assert.ok(ms >= real && ms <= real * 1.18 && ms > 25, name);
  }
});
test('아이폰의 WebGL 1ms는 0.11ms를 더하고 아이패드는 기존 배수로 환산한다', () => {
  const part = { main: 1, webgl: 1, gpu: 1 };
  const ms = onDevice(scales.iphone, part);
  closeTo(ms, 3.82);
  closeTo(onDevice(scales.iphone, { ...part, webgl: 2 }) - ms, 0.11);
  closeTo(onDevice(scales.ipad, part), 5.34);
  assert.equal(onDevice(scales.ipad, { main: 3.02, webgl: 6.98, gpu: 1.65 }), 20);
  assert.equal(slowest(scales.ipad, [{ main: 3.02, webgl: 6.98, gpu: 1.65 }]), 40);
});
test('예산의 한 장은 40프레임에서 짧게 맞힌 몫을 뺀 값이다', () => assert.ok(Math.abs(phone.line - 1000 / floorOf('ios-sim') * (1 - shortfall)) < 1e-9));
test('실측에서 가장 느린 구간은 도는 중이고, 표는 예산을 넘긴 구간과 항목을 큰 값부터 적는다', () => {
  const verdict = verdictOf('iphone', [lap, lap, lap, lap], fits, { redraw }), lines = sheetOf('iphone', verdict, { first: lap, split: splitOf([{ '그리기 명령': 5, '적의 걸음': 1, 길: 2 }]), spread: spread([16, 40, 40, 16]) }).split('\n');
  assert.equal(verdict.pass, false);
  assert.deepEqual(verdict.over.map(({ name }) => name), ['벽과 지붕', '적과 잔해']);
  assert.equal(verdict.slow[0].name, '도는 중');
  assert.match(lines[0], /불합격/); assert.match(lines[1], /^- 구간 도는 중: 32\.3ms/);
  assert.ok(lines.some(line => line.startsWith('- 한 장 드로우콜: 2,040, 상한 360보다')) && lines.some(line => line.startsWith('- 한 장 트리스: 2,000,000')));
  assert.match(lines.find(line => line.startsWith('- 항목')), /벽과 지붕: 6\.10ms, 예산 3\.2ms보다 2\.90ms 넘음/);
  assert.ok(lines.some(line => line.startsWith('| 첫 바퀴 멀리')) && lines.some(line => /게임 규칙 3\.00ms, 그리기 명령 5\.00ms/.test(line)) && lines.some(line => /이어서 끊긴 장 2장/.test(line)));
});
const light = lap.map(part => ({ ...part, main: 3, webgl: 2, gpu: 1.5, calls: 300, triangles: 6e5 })), four = [light, light, light, light], given = { redraw };
test('모두 예산 안이어야 합격이고, 못 잰 칸이 있으면 합격이 아니다', () => {
  assert.equal(verdictOf('iphone', four, inside, given).pass, true);
  assert.equal(verdictOf('iphone', four, fits, given).pass, false);
  const heavy = light.map((part, i) => i ? part : { ...part, calls: 400 });
  assert.equal(verdictOf('iphone', [heavy, light, light, light], inside, given).pass, true, '한 바퀴만 튄 것은 가운데값에서 빠진다');
  const many = verdictOf('iphone', [heavy, heavy, heavy, light], inside, given); assert.equal(many.pass, false); assert.match(sheetOf('iphone', many), /- 한 장 드로우콜: 400, 상한 360보다 40 많음/);
  assert.equal(verdictOf('iphone', four).missing.length, items.length + 1, '항목 열둘과 그림자를 다시 그린 장의 몫');
  assert.equal(verdictOf('iphone', four.slice(1), inside, given).pass, false);
  const hole = verdictOf('iphone', [light, light, light, light.map((part, i) => i ? part : { ...part, gpu: null })], inside, given);
  assert.deepEqual([hole.pass, hole.missing, hole.runs], [false, ['구간 줌 미는 중'], []]);
});
test('그림자를 다시 그린 장도 20ms 안이어야 하고, 더 든 시간을 재지 못하면 합격이 아니다', () => {
  const slow = verdictOf('iphone', four, inside, { redraw: { main: 6, webgl: 2, gpu: 1 } });
  assert.equal(slow.pass, false);
  closeTo(slow.spike.ms, 21.74);
  assert.match(sheetOf('iphone', slow), /- 그림자를 다시 그린 장: 가장 느린 구간에서 21\.7ms, 예산 20\.0ms보다 1\.7ms 넘음/);
  assert.deepEqual(verdictOf('iphone', four, inside).missing, ['그림자를 다시 그린 장의 시간']);
  assert.equal(verdictOf('iphone', four, { ...inside, shadow: { ...inside.shadow, share: 0 } }).pass, true, '한 번도 다시 그리지 않았으면 볼 것이 없다');
  closeTo(redrawOf(scales.iphone, { main: -1, webgl: 0, gpu: 1 }), 1.86);
  assert.equal(redrawOf(scales.iphone, { main: 1, gpu: 1 }), undefined);
  const good = verdictOf('iphone', four, inside, given);
  closeTo(good.sections[0].ms, 8.56);
  closeTo(good.spike.ms, 12.38);
  assert.match(sheetOf('iphone', good), /100장 가운데 2\.00장\(5장보다 적어야 함\), 드로우콜 60 \/ 65, 트리스 100,000 \/ 140,000, 가장 느린 구간에서 다시 그리면 12\.4ms \/ 20\.0ms/);
});
test('맥에서 잰 항목의 몫을 기기의 ms 로 바꾸고, 두 판의 늘어난 ms 를 적는다', () => {
  const cost = (value, low = value) => ({ value, low }), part = partOf('iphone', { main: cost(1), webgl: cost(1), gpu: cost(1, 0) });
  closeTo(part.ms, 3.82);
  closeTo(part.low, 1.96);
  closeTo(part.cpu, 1.96);
  closeTo(part.gpu, 1.86);
  const varied = partOf('iphone', { main: cost(1, 0), webgl: cost(2, 1), gpu: cost(1, 0) });
  closeTo(varied.ms - part.ms, 0.11);
  closeTo(varied.low, 3.93 - Math.hypot(1.85, 0.11, 1.86));
  assert.equal(partOf('iphone', { main: cost(1), webgl: undefined, gpu: cost(1) }), undefined);
  const sheet = addedOf('iphone', verdictOf('iphone', four, inside, given), verdictOf('iphone', four, { ...inside, walls: { ms: 6.1, low: 5 } }));
  assert.match(sheet, /\| 벽과 지붕 \| 1\.60 \| 6\.10 \| \+4\.50 \|/);
});
test('관문은 환산값을 다시 셈하고, 소프트웨어로 그렸거나 그림 크기와 맥이 다르면 거절한다', () => {
  const runs = Array(4).fill(slowest(scales.iphone, light)), row = { check: 'floor/iphone', verdict: 'pass', value: runs[0], production: null, runs, productionRuns: [], evidence: ['one.json'], why: '' };
  const raw = { check: row.check, verdict: 'pass', runs, productionRuns: [], parts: inside, river: false, place: spots.city, scaled: { bench, renderer: 'gpu', picture: [1440, 663], meter: true, redraw, rounds: [light, light, light, light] } };
  const say = json => { const found = []; judgeRow((at, why) => found.push(why), '', row, floorChecks['floor/iphone'], () => ({ exists: true, inside: true, fresh: true, json })); return found.join(); };
  const scaled = more => say({ ...raw, scaled: { ...raw.scaled, ...more } });
  assert.equal(say(raw), '');
  assert.match(scaled({ renderer: 'software' }), /그래픽 칩으로 그렸는지/);
  assert.match(scaled({ picture: [1920, 1080] }), /그림 크기/);
  assert.match(scaled({ bench: { chip: 'Apple M1', gpuCores: 8 } }), /기준이 아닌 맥/);
  assert.match(scaled({ meter: false }), /FPS 표시/);
  assert.match(scaled({ rounds: [lap, light, light, light] }), /다시 셈한/);
  assert.match(say({ ...raw, scaled: undefined }), /구간별 값이 없음/);
  assert.match(say({ ...raw, parts: {} }), /항목을 재지 않았는데/);
  assert.match(scaled({ redraw: { main: 6, webgl: 2, gpu: 1 } }), /다시 그린 장이 예산보다/); assert.match(scaled({ redraw: undefined }), /다시 그린 장의 시간/);
  assert.match(say({ ...raw, parts: { ...inside, shadow: { ...inside.shadow, share: .06 } } }), /다시 그린 장 100장 가운데 장 수/);
  const none = { ms: 0, low: 0, calls: 0, triangles: 0, none: true };
  assert.equal(say({ ...raw, parts: { ...inside, water: none } }), '');
  const beside = { ...raw, check: 'floor/iphone-river', river: true, place: spots.river }, wet = json => { const found = []; judgeRow((at, why) => found.push(why), '', { ...row, check: json.check }, floorChecks['floor/iphone-river'], () => ({ exists: true, inside: true, fresh: true, json })); return found.join(); };
  assert.equal(wet(beside), '');
  assert.match(wet({ ...beside, parts: { ...inside, water: none } }), /물이 장면에 없음/);
  assert.match(wet({ ...beside, place: spots.city }), /한강 옆에서 재지 않음/); assert.match(say({ ...raw, river: true, place: spots.river }), /도심에서 재지 않음/);
  const thick = Array(4).fill(light.map(part => ({ ...part, calls: 361 }))); assert.match(scaled({ rounds: thick }), /상한을 넘었는데 통과로 적음: 한 장 드로우콜/);
  assert.match(say({ ...raw, parts: { ...inside, walls: { ...inside.walls, triangles: 150_001 } } }), /벽과 지붕 트리스/);
  assert.match(scaled({ rounds: Array(4).fill(light.map(({ calls, ...part }) => part)) }), /한 장의 드로우콜/);
  assert.match(say({ ...raw, parts: { ...inside, walls: none } }), /물이 아닌 항목을/);
  assert.match(say({ ...raw, parts: fits }), /예산을 넘긴 항목이 있는데 통과로 적음: 벽과 지붕, 적과 잔해/);
  const other = []; judgeScaled((at, why) => other.push(why), '', { check: 'floor/desktop' }, raw); assert.match(other.join(), /환산으로 재지 않는/);
});

/** 환산한 한 장이 `ms` 인 구간. */
const lasting = (id, ms, part) => {
  const { cpu, webgl, gpu } = scales[id];
  return { ...part, webgl: 2, gpu: 1.5, main: (ms - webgl * 2 - gpu * 1.5) / cpu };
};
/** 한 장이 모두 10ms 인 바퀴 넷. `turning` 이면 바퀴마다 다른 구간 하나가 25ms 다. */
const rounds = (id, turning) => Array.from({ length: 4 }, (_, n) => light.map((part, i) => lasting(id, turning && i === n ? 25 : 10, part)));
const wall = { ...inside, walls: { ...inside.walls, ms: 4, low: 3.5 } };
/** 원자료를 다시 셈한 초당 장수로 결과 줄을 적어 관문에 낸다. 거절한 까닭을 준다. */
function submit(id, laps, verdict, { parts = inside, scaled, ...more } = {}) {
  const check = 'floor/' + id, runs = laps.map(each => slowest(scales[id], each)), found = [], value = [...runs].sort((a, b) => a - b).slice(1, 3).reduce((sum, n) => sum + n / 2, 0);
  const json = { check, verdict, runs, productionRuns: [], parts, river: false, place: spots.city, ...more, scaled: { bench, renderer: 'gpu', picture: scales[id].picture, meter: true, redraw, rounds: laps, ...scaled } };
  judgeRow((at, why) => found.push(why), '', { check, verdict, value, production: null, runs, productionRuns: [], evidence: ['one.json'], why: verdict === 'fail' ? '방어선이나 예산을 지키지 못함' : '' }, floorChecks[check], () => ({ exists: true, inside: true, fresh: true, json }));
  return found.join();
}
test('느린 구간이 바퀴마다 달라도 바퀴의 최저 장수가 40장보다 적으면 불합격이다', () => {
  assert.equal(floor, floorOf('ios-sim'));
  for (const id of ['iphone', 'ipad']) {
    const laps = rounds(id, true), told = verdictOf(id, laps, inside, given);
    assert.deepEqual([told.pass, told.slow, told.missing], [false, [], []], id);
    assert.equal(told.runs.length, 4);
    for (const fps of told.runs) closeTo(fps, 32);
    const lines = sheetOf(id, told).split('\n'); assert.match(lines[0], /불합격/); assert.match(lines[1], /가운데값 초당 32\.0장, 방어선 40장보다 8\.0장 모자람/);
    assert.equal(submit(id, laps, 'fail'), ''); assert.match(submit(id, laps, 'pass'), /값으로는 fail/);
    const fine = verdictOf(id, rounds(id), inside, given);
    assert.equal(fine.pass, true);
    assert.equal(fine.runs.length, 4);
    for (const fps of fine.runs) closeTo(fps, 80);
    assert.doesNotMatch(sheetOf(id, fine), /모자람/);
  }
});
test('구간별 중앙값이 예산 안이어도 바퀴마다 최저 FPS의 중앙값이 39.96이면 불합격이다', () => {
  const id = 'iphone', ms = (1000 / 39.96) * (1 - shortfall);
  const laps = Array.from({ length: 4 }, (_, lap) =>
    light.map((part, i) => lasting(id, i === lap ? ms : 10, part)));
  const told = verdictOf(id, laps, inside, given);
  assert.deepEqual([told.pass, told.slow, told.missing], [false, [], []]);
  closeTo(median(told.runs), 39.96);
  assert.equal(submit(id, laps, 'fail'), '');
  assert.match(submit(id, laps, 'pass'), /구간별 값에서 다시 셈하면 합격이 아님/);
});
test('관문은 장수가 넉넉해도 예산을 넘긴 실패를 받고, 거짓 합격과 거짓 실패를 거절한다', () => {
  for (const id of ['iphone', 'ipad']) {
    const laps = rounds(id);
    assert.equal(submit(id, laps, 'pass'), ''); assert.equal(submit(id, laps, 'pass', { pass: true }), '');
    assert.match(submit(id, laps, 'fail'), /값으로는 pass/); assert.match(submit(id, laps, 'fail', { pass: false }), /값으로는 pass/, '원자료의 pass 만 믿지 않는다');
    assert.equal(submit(id, laps, 'fail', { parts: wall }), ''); assert.equal(submit(id, laps, 'fail', { parts: wall, pass: false }), '');
    assert.match(submit(id, laps, 'pass', { parts: wall }), /값으로는 fail.*벽과 지붕/); assert.match(submit(id, laps, 'pass', { parts: wall, pass: true }), /합격이 아님/);
    assert.match(submit(id, laps, 'pass', { pass: false }), /pass와 verdict가/); assert.match(submit(id, laps, 'fail', { parts: wall, pass: true }), /pass와 verdict가/);
    assert.match(submit(id, laps, 'pass', { parts: {} }), /합격이 아님/); assert.match(submit(id, laps, 'fail', { parts: {} }), /값으로는 pass/, '재지 않은 것은 실패의 근거가 아니다');
    for (const verdict of ['pass', 'fail']) assert.match(submit(id, laps, verdict, { parts: wall, scaled: { meter: false } }), /FPS 표시/);
    assert.match(submit(id, laps, 'fail', { parts: wall, scaled: { renderer: 'software' } }), /그래픽 칩으로/);
  }
});
test('꼴이 틀린 원자료는 예외 없이 거절한다', () => {
  const laps = rounds('iphone');
  for (const verdict of ['pass', 'fail']) for (const more of [{ parts: null }, { parts: { ...inside, walls: null } }, ...[undefined, null, {}, [], [null, null, null, null], Array(4).fill([null]), Array(4).fill(Array(6).fill(null))].map(each => ({ scaled: { rounds: each } }))]) assert.notEqual(submit('iphone', laps, verdict, more), '', verdict + ' ' + JSON.stringify(more).slice(0, 80));
});
test('FPS 표시 없이 잰 회차는 못 잰 것이 되고, 판정과 종료 값이 함께 바뀐다', () => {
  const fine = verdictOf('iphone', rounds('iphone'), inside, given), of = ({ pass, verdict, code }) => [pass, verdict, code];
  assert.deepEqual(of(finalOf(fine, true)), [true, 'pass', 0]);
  for (const meter of [false, undefined]) { const told = finalOf(fine, meter); assert.deepEqual(of(told), [false, 'fail', 1]); assert.match(sheetOf('iphone', told), /불합격[\s\S]*안 잼: FPS 표시/); }
  assert.deepEqual(fine.missing, [], '받은 판정은 고치지 않는다');
});
test('verdictOf 와 sheetOf 는 memory 가 없으면 그대로이고, memory 가 있으면 물리 메모리 표를 덧붙인다', () => {
  const plain = verdictOf('iphone', rounds('iphone'), inside, given);
  assert.equal('memory' in plain, false);
  assert.doesNotMatch(sheetOf('iphone', plain), /물리 메모리/);

  const mem = { unit: 'MiB', runPeak: { app: 110, web: 680, gpu: 590, total: 1380 }, steady: { app: 105, web: 640, gpu: 520, total: 1265 }, growth: { app: 0, web: 20, gpu: 12, total: 32 }, missing: [] };
  const withMem = verdictOf('iphone', rounds('iphone'), inside, { ...given, memory: mem });
  assert.equal(withMem.pass, true);
  assert.equal(withMem.memory.ok, true);
  const sheet = sheetOf('iphone', withMem);
  assert.match(sheet, /물리 메모리 \(MiB\): 통과/);
  assert.match(sheet, /\| GPU 프로세스 최고 \| 590 \| 650 \| 통과 \|/);

  const overMem = { ...mem, runPeak: { ...mem.runPeak, gpu: 700, total: 1490 } };
  const overVerdict = verdictOf('iphone', rounds('iphone'), inside, { ...given, memory: overMem });
  assert.equal(overVerdict.pass, true, '물리 메모리가 넘어도 기존 프레임 관문 판정과 종료 값은 유지된다');
  assert.equal(overVerdict.memory.ok, false);
  assert.match(sheetOf('iphone', overVerdict), /물리 메모리 \(MiB\): 상한 초과/);
  assert.equal(submit('iphone', rounds('iphone'), 'pass', { memory: { ...overMem, verdict: false } }), '', '원자료에 raw.memory 가 있어도 기존 관문 재검증과 호환된다');
});
