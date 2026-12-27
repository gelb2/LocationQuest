import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bitsOf, halves, judge, judgeSpeed, lines, middle, newLines } from './precision-judge.mjs';
import { levels, looked, sums, works } from './precision-shaders.mjs';

const around = (center, n = 41, wide = 1) => Array.from({ length: n }, (_, i) => center + wide * (i - (n - 1) / 2) / n);
const wide = { name: '유니폼', raw: { highp: 128, mediump: 128 }, bits: { highp: 32, mediump: 32 } }, narrow = { ...wide, bits: { highp: 32, mediump: 16 } };
const row = (highp, mediump) => ({ name: '산술', half: { highp, mediump, lowp: mediump }, added: [] });

test('번역된 글에서 16비트 형식만 세고 바뀐 줄을 고른다', () => {
  assert.equal(halves('half a; half4 b = half4(1); metal::half3x3 m; float halfway; int half_size;'), 4);
  assert.equal(halves('float4 a = float4(1);'), 0);
  assert.deepEqual(newLines('a;\nb;\nb;', 'a;\n  b;\nb;\nb;\nc;'), ['b;', 'c;']);
});
test('답으로 비트 수를 읽는다', () => {
  assert.equal(bitsOf(127, { wide: 128, narrow: 0 }), 32); assert.equal(bitsOf(0, { wide: 128, narrow: 0 }), 16); assert.equal(bitsOf(60, { wide: 128, narrow: 0 }), undefined);
  // 시험에 쓰는 수가 정말 16비트에서 갈리는지 Float16 의 규칙(가수 10비트)으로 확인한다.
  const step = 2 ** (Math.floor(Math.log2(2049.5)) - 10); assert.equal(Math.round(2049.5 / step) * step % 1, 0); assert.ok(300 * 300 > 65504);
});
test('가운데 값의 신뢰구간은 순위로 구해 튀는 값에 끌리지 않는다', () => {
  const { median, low, high, n } = middle([...around(5, 39), 900, -900]);
  assert.equal(n, 41); assert.ok(Math.abs(median - 5) < .05); assert.ok(low > 4.5 && high < 5.5 && low < median && median < high);
  assert.equal(middle([]).median, null);
});
test('속도는 확인용 둘이 맞을 때만 판정한다', () => {
  const steady = { copy: around(0), light: around(-9) };
  assert.equal(judgeSpeed({ ...steady, low: around(-20) }).state, '빨라짐');
  assert.equal(judgeSpeed({ ...steady, low: around(.05) }).state, '차이 없음');
  assert.equal(judgeSpeed({ ...steady, low: around(6) }).state, '느려짐');
  assert.equal(judgeSpeed({ low: around(-20), copy: around(0), light: around(0) }).state, '눈금이 어긋남');
  assert.equal(judgeSpeed({ low: around(-3), copy: around(4), light: around(-9) }).state, '차이 없음', '확인용이 벌어진 만큼은 차이로 보지 않는다');
  assert.equal(judgeSpeed({ low: [], copy: [], light: [] }).state, '재지 못함');
});
test('판정은 16비트의 흔적과 속도가 함께 가리킬 때만 정한다', () => {
  const fast = [{ state: '차이 없음' }, { state: '빨라짐' }], even = [{ state: '차이 없음' }, { state: '차이 없음' }];
  assert.equal(judge({ translated: [row(0, 9)], sums: [wide], speed: fast }).verdict, '맞음');
  assert.equal(judge({ translated: null, sums: [narrow], speed: fast }).verdict, '맞음', '확장이 없어도 계산으로 안다');
  assert.equal(judge({ translated: [row(0, 0)], sums: [wide], speed: even }).verdict, '틀림');
  assert.match(judge({ translated: null, sums: [wide], speed: even }).why, /번역된 글은 볼 수 없음/);
  for (const each of [{ translated: [row(0, 9)], sums: [narrow], speed: even }, { translated: [row(0, 0)], sums: [wide], speed: fast }, { translated: [row(0, 0)], sums: [wide], speed: [{ state: '눈금이 어긋남' }] }, { translated: [row(0, 0)], sums: [{ ...wide, bits: { highp: undefined, mediump: 32 } }], speed: even }, { translated: null, sums: [wide], speed: [] }]) assert.equal(judge(each).verdict, '가르지 못함');
});
test('짝이 되는 셰이더는 정밀도를 적는 낱말 말고는 같다', () => {
  for (const { text, name } of [...looked, ...sums, ...works]) {
    const [high, medium, low] = levels.map(text), plain = each => each.replace(/\b(?:highp|mediump|lowp)\b/g, '');
    assert.notEqual(high, medium, name); assert.equal(plain(high), plain(medium), name); assert.equal(plain(high), plain(low), name);
    assert.equal(high.split('{').length, high.split('}').length, name);
  }
});
test('결과를 읽는 줄로 적는다', () => {
  const speed = [{ name: '산술 되풀이', rounds: 100, ms: 70, ...judgeSpeed({ low: around(0), copy: around(0), light: around(-9) }) }], device = { agent: 'A', renderer: 'R', language: 'Metal', formats: { highp: 23, mediump: 23, lowp: 23 } };
  const report = { device, translated: [row(0, 0)], sums: [wide], speed };
  const text = lines({ ...report, result: judge(report) }).join('\n');
  assert.match(text, /half 낱말 highp 0개, mediump 0개/); assert.match(text, /mediump 32비트/); assert.match(text, /판정: .*틀림/);
  assert.match(lines({ device, translated: null, problem: '화면이 가려짐' }).join('\n'), /확장이 없어[\s\S]*멈춤: 화면이 가려짐/);
});
