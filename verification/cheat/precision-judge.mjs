// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 정밀도 시험의 셈과 판정. 페이지와 Node.js 가 함께 쓰고 WebGL 은 부르지 않는다.

/** 번역된 Metal 글에 나온 16비트 실수 형식의 수. */
export const halves = text => (text.match(/\bhalf(?:[234](?:x[234])?)?\b/g) ?? []).length;
/** `to` 에만 있는 줄. 같은 줄이 여러 번이면 넘치는 만큼만 센다. */
export function newLines(from, to) {
  const left = new Map();
  for (const line of from.split('\n')) left.set(line.trim(), (left.get(line.trim()) ?? 0) + 1);
  return to.split('\n').map(line => line.trim()).filter(line => { const has = left.get(line) ?? 0; if (has) left.set(line, has - 1); return line && !has; });
}

/** 셈 하나의 답을 비트 수로 읽는다. 둘 다 아니면 undefined 다. `wide` 와 `narrow` 는 32비트와 16비트의 답(0~255)이다. */
export const bitsOf = (value, { wide, narrow }) => Math.abs(value - wide) <= 2 ? 32 : Math.abs(value - narrow) <= 2 ? 16 : undefined;

/** 가운데 값과 그 95% 신뢰구간. 튀는 값에 끌리지 않게 순위로 구한다. */
export function middle(values) {
  const list = [...values].sort((a, b) => a - b), n = list.length, reach = 1.96 * Math.sqrt(n) / 2, at = rank => list[Math.max(0, Math.min(n - 1, rank - 1))];
  if (!n) return { n, median: null, low: null, high: null };
  return { n, median: (list[(n - 1) >> 1] + list[n >> 1]) / 2, low: at(Math.floor(n / 2 - reach)), high: at(Math.ceil(1 + n / 2 + reach)) };
}
/**
 * 한 작업의 속도 판정. 값은 묶음마다 highp 와 견준 시간의 차이(%)이고 음수가 빠른 쪽이다.
 * `copy` 는 같은 highp 를 한 번 더 엮은 것이라 0 이어야 하고, `light` 는 되풀이를 10% 줄인 것이라 그만큼 빨라야 한다. 둘로 재는 눈금을 확인한다.
 */
export function judgeSpeed({ low, copy, light }) {
  const seen = { low: middle(low), copy: middle(copy), light: middle(light) };
  if (!seen.low.n) return { ...seen, state: '재지 못함' };
  const noise = Math.max(Math.abs(seen.copy.low), Math.abs(seen.copy.high));
  const state = !(seen.light.high < -noise) ? '눈금이 어긋남' : seen.low.high < -noise ? '빨라짐' : seen.low.low > noise ? '느려짐' : '차이 없음';
  return { ...seen, noise, state };
}

/** 이 브라우저와 기기에서 "mediump 로 쓰면 이득이 있다"가 맞는지. 전력과 발열은 재지 않으므로 판정에 넣지 않는다. */
export function judge({ translated, sums, speed }) {
  const written = translated?.some(({ half }) => half.mediump > half.highp) ?? false, counted = sums.some(({ bits }) => bits.mediump === 16), odd = sums.filter(({ bits }) => bits.highp !== 32 || bits.mediump === undefined);
  const states = speed.map(({ state }) => state), narrowed = written || counted, where = translated ? '번역된 글과 계산' : '계산(번역된 글은 볼 수 없음)';
  const said = (verdict, why) => ({ verdict, why });
  if (odd.length) return said('가르지 못함', '계산 확인의 답이 32비트도 16비트도 아니다: ' + odd.map(({ name }) => name).join(', '));
  if (!states.length || states.some(state => state === '눈금이 어긋남' || state === '재지 못함')) return said('가르지 못함', (narrowed ? '16비트로 낮아진다. ' : `${where}에 16비트가 없다. `) + '속도는 되풀이를 10% 줄인 것도 가리지 못해 쓰지 않는다. 다시 잰다');
  if (narrowed && states.includes('빨라짐')) return said('맞음', '16비트로 낮아지고 같은 산술이 빨라진다');
  if (narrowed) return said('가르지 못함', '16비트로 낮아지지만 이 산술에서는 빨라지지 않는다. 게임 장면의 precision 항목으로 정한다');
  if (states.every(state => state === '차이 없음')) return said('틀림', `${where}에 16비트가 없고 속도도 같다`);
  return said('가르지 못함', `${where}에 16비트가 없는데 속도가 다르다. 다시 잰다`);
}

const signed = value => (value > 0 ? '+' : '') + value.toFixed(1), level = { highp: 'highp', mediump: 'mediump' };
/** 결과를 사람이 읽는 줄로. 화면과 터미널이 함께 쓴다. */
export function lines({ device, translated, sums = [], speed = [], result, problem }) {
  const out = [`브라우저 ${device.agent}`, `그래픽 ${device.renderer}`, `알려 주는 정밀도(소수 자리 비트) highp ${device.formats.highp}, mediump ${device.formats.mediump}, lowp ${device.formats.lowp}`];
  if (!translated) out.push('번역된 글: WEBGL_debug_shaders 확장이 없어 볼 수 없음');
  else {
    out.push(`번역된 글: ${device.language}`);
    for (const { name, half, added } of translated) { out.push(`  ${name}: half 낱말 highp ${half.highp}개, mediump ${half.mediump}개, lowp ${half.lowp}개. 달라진 줄 ${added.length}개`); for (const line of added.slice(0, 4)) out.push('    ' + line); }
  }
  for (const { name, raw, bits } of sums) out.push(`계산 ${name}: ` + Object.keys(level).map(key => `${key} ${bits[key] ?? '알 수 없음'}비트(${raw[key]})`).join(', '));
  for (const { name, rounds, ms, state, low, copy, light, noise } of speed) {
    out.push(`속도 ${name}: ${state}. 되풀이 ${rounds}번, highp 한 번 ${ms.toFixed(1)}ms`);
    if (noise !== undefined) for (const [text, row] of [['mediump', low], ['highp 를 한 번 더', copy], ['되풀이 10% 줄임', light]]) out.push(`    ${text} ${signed(row.median)}% [${signed(row.low)}, ${signed(row.high)}] 묶음 ${row.n}개`);
  }
  if (problem) out.push('멈춤: ' + problem);
  if (result) out.push(`판정: 주장이 이 기기의 이 시험에서 ${result.verdict}. ${result.why}`);
  return out;
}
