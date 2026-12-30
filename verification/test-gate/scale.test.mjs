import assert from 'node:assert/strict';
import test from 'node:test';
import { items, phone } from './budget.mjs';
import { floorChecks, floorOf, judgeRow } from './rules.mjs';
import { bench, judged, judgeScaled, onDevice, redrawOf, scales, shortfall, slowest, spots } from './scale.mjs';
import { addedOf, finalOf, floor, partOf, sheetOf, splitOf, spread, verdictOf } from './verdict.mjs';

// 아이폰 에어에서 2026-12-28 에 잰 d8(e6dabf67d)의 모두 켠 바퀴 열여섯 번. [구간, 아이폰의 한 장 ms, 아이폰의 계산 ms, 드로우콜, 맥의 계산 ms, 맥의 GPU ms].
// 맥의 계산은 같은 판을 같은 날 맥 앱에서 잰 두 회차(lab-m-idle-s1, lab-m-pixel-s1)의 평균이다.
// 맥의 GPU 는 정본 "먼지가 칠하는 넓이"의 휴대폰 크기 값(가까이 3.13, 185m 4.54)이고, 그 사이의 구간에는 둘의 가운데를 썼다. 장면이 달라 어림이다.
const between = (3.13 + 4.54) / 2, d8 = [
  ['줌 미는 중', 35, 13.94, 1773, 9.69, between], ['멀리', 44.6, 17.18, 2040, 10.33, 4.54], ['줌 당기는 중', 37.9, 14.64, 1432, 9.01, between],
  ['가까이', 31.1, 11.34, 993, 7.53, 3.13], ['도는 중', 41.5, 14.07, 1249, 9.07, between], ['메뉴를 연 중', 44, 15.3, 1784, 10.02, between],
];
// 드로우콜 하나에 WebGL 스레드가 쓴 ms. 아이폰의 다른 회차 cpu-1(7e04514ad, 열이 오른 탑뷰)에서 한 장 11.88ms, 드로우콜 2,463번이었다.
const perCall = 11.88 / 2463, lap = d8.map(([name, , , calls, main, gpu]) => ({ name, main, webgl: calls * perCall / scales.iphone.cpu, gpu, calls, triangles: 2e6 }));
// 같은 회차의 회귀값과 95% 구간의 아래 끝(아이폰의 ms). 나머지 항목은 예산 안으로 둔다.
const inside = Object.fromEntries(items.flatMap(item => item.ids.map(id => [id, { ms: item.ms / item.ids.length / 2, low: 0, calls: 1, triangles: 100, ...id === 'shadow' && { whole: { calls: 60, triangles: 1e5 }, share: .02 } }]))), redraw = { main: 1, webgl: 1, gpu: 1 }, fits = { ...inside, ...Object.fromEntries([['walls', 6.1, 4.71], ['enemies', 5.65, 4.23], ['film', 3.24, 1.83], ['effects', 2.72, 1.39], ['ground', 2.24, .95], ['escort', 1.48, .14], ['far', 1.63, .23]].map(([id, ms, low]) => [id, { ...inside[id], ms, low }])) };

test('아이폰 배수는 같은 판을 두 기기에서 잰 짝의 가장 큰 비율이고, 셈은 여섯 구간을 적은 비율보다 더 짧게 맞히지 않는다', () => {
  assert.ok(scales.iphone.cpu >= Math.max(...d8.map(([, , cpu, , main]) => cpu / main)) - .001);
  const off = d8.map(([, real], i) => onDevice(scales.iphone, lap[i]) / real - 1);
  assert.ok(Math.min(...off) >= -shortfall, off.map(each => each.toFixed(3)).join());
  assert.ok(Math.min(...off) < -shortfall + .02, '짧게 맞힌 비율을 실제보다 크게 적음');
  for (const [i, [name, real]] of d8.entries()) assert.ok(judged(scales.iphone, lap[i]) >= real * .99, name);
});
test('가장 큰 것 하나만 치는 식은 같은 구간을 3분의 1 넘게 짧게 맞힌다', () => {
  for (const [i, [name, real]] of d8.entries()) { const { cpu, gpu } = scales.iphone; assert.ok(Math.max(cpu * lap[i].main, gpu * lap[i].gpu) < real * 2 / 3, name); }
});
test('예산의 한 장은 40프레임에서 짧게 맞힌 몫을 뺀 값이다', () => assert.ok(Math.abs(phone.line - 1000 / floorOf('ios-sim') * (1 - shortfall)) < 1e-9));
test('d8 은 불합격이고, 넘은 항목은 벽, 적과 잔해 차례다', () => {
  const verdict = verdictOf('iphone', [lap, lap, lap, lap], fits, { redraw }), lines = sheetOf('iphone', verdict, { first: lap, split: splitOf([{ '그리기 명령': 5, '적의 걸음': 1, 길: 2 }]), spread: spread([16, 40, 40, 16]) }).split('\n');
  assert.equal(verdict.pass, false);
  assert.deepEqual(verdict.over.map(({ name }) => name), ['벽과 지붕', '적과 잔해']);
  assert.equal(verdict.slow[0].name, '멀리');
  assert.match(lines[0], /불합격/); assert.match(lines[1], /^- 구간 멀리: 41\.\dms/);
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
  const slow = verdictOf('iphone', four, inside, { redraw: { main: 2, webgl: 2, gpu: 1 } }); assert.equal(slow.pass, false); assert.match(sheetOf('iphone', slow), /- 그림자를 다시 그린 장: 가장 느린 구간에서 23\.0ms, 예산 20\.0ms보다 3\.0ms 넘음/);
  assert.deepEqual(verdictOf('iphone', four, inside).missing, ['그림자를 다시 그린 장의 시간']);
  assert.equal(verdictOf('iphone', four, { ...inside, shadow: { ...inside.shadow, share: 0 } }).pass, true, '한 번도 다시 그리지 않았으면 볼 것이 없다');
  assert.equal(redrawOf(scales.iphone, { main: -1, webgl: 0, gpu: 1 }), 3.2);
  assert.match(sheetOf('iphone', verdictOf('iphone', four, inside, given)), /100장 가운데 2\.00장\(5장보다 적어야 함\), 드로우콜 60 \/ 65, 트리스 100,000 \/ 140,000, 가장 느린 구간에서 다시 그리면 19\.7ms \/ 20\.0ms/);
});
test('맥에서 잰 항목의 몫을 기기의 ms 로 바꾸고, 두 판의 늘어난 ms 를 적는다', () => {
  const cost = (value, low = value) => ({ value, low }), part = partOf('iphone', { main: cost(1), webgl: cost(1), gpu: cost(1, 0) });
  assert.deepEqual([part.ms, part.low, part.cpu, part.gpu].map(n => +n.toFixed(2)), [6.54, 3.34, 3.34, 3.2]);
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
  assert.match(scaled({ redraw: { main: 3, webgl: 3, gpu: 1 } }), /다시 그린 장이 예산보다/); assert.match(scaled({ redraw: undefined }), /다시 그린 장의 시간/);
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
const lasting = (id, ms, part) => ({ ...part, webgl: 2, gpu: 1.5, main: (ms - scales[id].gpu * 1.5) / scales[id].cpu - 2 });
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
    assert.deepEqual([told.pass, told.runs, told.slow, told.missing], [false, [32, 32, 32, 32], [], []], id);
    const lines = sheetOf(id, told).split('\n'); assert.match(lines[0], /불합격/); assert.match(lines[1], /가운데값 초당 32\.0장, 방어선 40장보다 8\.0장 모자람/);
    assert.equal(submit(id, laps, 'fail'), ''); assert.match(submit(id, laps, 'pass'), /값으로는 fail/);
    const fine = verdictOf(id, rounds(id), inside, given); assert.deepEqual([fine.pass, fine.runs], [true, [80, 80, 80, 80]]); assert.doesNotMatch(sheetOf(id, fine), /모자람/);
  }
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
