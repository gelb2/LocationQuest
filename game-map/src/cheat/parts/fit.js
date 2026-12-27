// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 잰 구간에서 항목마다의 몫을 회귀로 푼다. 게임을 부르지 않는다. 앱의 페이지와 맥의 도구(verification/cheat/parts-sheet.mjs)가 함께 쓴다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:fit');

const round = (value, digits = 2) => value === undefined || value === null || !Number.isFinite(value) ? null : +value.toFixed(digits);
const mean = list => list.length ? list.reduce((sum, each) => sum + each, 0) / list.length : null;
export const keys = ['mean', 'p95', 'cpu', 'calls', 'triangles'];
const digits = { mean: 2, p95: 1, cpu: 2, calls: 1, triangles: 0 };

/** 95% 신뢰구간에 쓰는 t 값. 자유도 `df` 의 급수 근사이고 자유도 5부터 표와 0.01 안에서 같다. */
export function t95(df) {
  if (df < 1) return Infinity;
  const z = 1.959964, z3 = z ** 3, z5 = z ** 5, z7 = z ** 7, z9 = z ** 9;
  if (df < 4) return [12.706, 4.303, 3.182][df - 1];
  return z + (z3 + z) / (4 * df) + (5 * z5 + 16 * z3 + 3 * z) / (96 * df ** 2) + (3 * z7 + 19 * z5 + 17 * z3 - 15 * z) / (384 * df ** 3) + (79 * z9 + 776 * z7 + 1482 * z5 - 1920 * z3 - 945 * z) / (92160 * df ** 4);
}

/** 최소제곱. `table` 은 행마다 기둥의 값이다. 앞 기둥들로 다 나타나는 기둥은 풀 수 없어 비운다. */
export function leastSquares(table, ys) {
  const width = table[0].length, scale = Array.from({ length: width }, (_, k) => Math.sqrt(table.reduce((sum, row) => sum + row[k] ** 2, 0)) || 1), size = width + 1;
  const m = Array.from({ length: size }, () => new Float64Array(size));
  for (let r = 0; r < table.length; r++) {
    const row = [...table[r].map((value, k) => value / scale[k]), ys[r]];
    for (let i = 0; i < size; i++) for (let k = 0; k < size; k++) m[i][k] += row[i] * row[k];
  }
  const solved = Array(width).fill(false);
  for (let k = 0; k < width; k++) {
    const pivot = m[k][k];
    if (!(pivot > 1e-7)) continue;
    solved[k] = true;
    for (let i = 0; i < size; i++) m[k][i] /= pivot;
    for (let i = 0; i < size; i++) if (i !== k) { const share = m[i][k]; for (let c = 0; c < size; c++) m[i][c] -= share * m[k][c]; m[i][k] = -share / pivot; }
    m[k][k] = 1 / pivot;
  }
  const df = table.length - solved.filter(Boolean).length, error = Math.max(0, m[width][width]), residual = df > 0 ? Math.sqrt(error / df) : null, middle = mean(ys), total = ys.reduce((sum, y) => sum + (y - middle) ** 2, 0);
  return { df, residual, r2: total > 0 ? 1 - error / total : null, at: solved.map((ok, k) => ok ? m[k][width] / scale[k] : null), wide: solved.map((ok, k) => ok && residual !== null ? residual * Math.sqrt(m[k][k]) / scale[k] : null) };
}

/** 화면 주기에 닿은 구간인가. 주기보다 늦은 장이 스무 장에 하나보다 적으면 값이 주기에서 잘렸다. */
export const capped = (gaps, period) => gaps.filter(gap => gap > period * 1.5).length < gaps.length * .05;
/** 장의 간격에서 화면의 주기를 고른다. 60Hz 와 120Hz 만 가린다. */
export function periodOf(lists) { const all = lists.flat().sort((a, b) => a - b); return all[Math.floor(all.length * .02)] < 12 ? 1000 / 120 : 1000 / 60; }
/** 한 구간의 요약. */
export function summed(gaps, busies) {
  const sorted = [...gaps].sort((a, b) => a - b);
  return { frames: gaps.length, mean: round(mean(gaps)), p95: round(sorted[Math.max(0, Math.ceil(sorted.length * .95) - 1)], 1), cpu: round(mean(busies)) };
}

const usable = span => ['base', 'one', 'mix', 'more'].includes(span.kind) && span.frames > 0;
/** 항목을 끈 구간의 식을 푼다: 값 = 모두 켠 값 − 끈 항목의 몫 + 함께 껐을 때 겹치는 몫 + 시간과 열에 따른 밀림. `pairs` 는 함께 넣을 두 항목의 짝이다. */
export function solve(spans, ids, key, pairs = [], uncut = true, beside = []) {
  const rows = spans.filter(span => usable(span) && Number.isFinite(span[key]) && !(uncut && span.capped)), columns = 1 + ids.length + pairs.length + 1;
  // `beside` 는 끄지 않아도 구간마다 달라지는 수(적, 잔해)다. 평균에서 벗어난 만큼을 식에 넣는다.
  const varied = beside.filter(name => rows.every(span => Number.isFinite(span[name])) && new Set(rows.map(span => span[name])).size > 1), middles = varied.map(name => mean(rows.map(span => span[name])));
  if (rows.length < columns + varied.length + 3) return { used: rows.length };
  const middle = mean(rows.map(span => span.at)), heats = rows.map(span => span.heatLevel ?? 0), hot = new Set(heats).size > 1;
  const table = rows.map((span, i) => [1, (span.at - middle) / 60, ...ids.map(id => span.off.includes(id) ? 1 : 0), ...pairs.map(([a, b]) => span.off.includes(a) && span.off.includes(b) ? 1 : 0), ...hot ? [heats[i] - heats[0]] : [], ...varied.map((name, k) => span[name] - middles[k])]);
  const found = leastSquares(table, rows.map(span => span[key]));
  if (found.residual === null) return { used: rows.length };
  const reach = t95(found.df), part = (k, sign = 1) => found.at[k] === null ? undefined : { value: sign * found.at[k], low: sign * found.at[k] - reach * found.wide[k], high: sign * found.at[k] + reach * found.wide[k], t: found.wide[k] ? sign * found.at[k] / found.wide[k] : Infinity };
  return { used: rows.length, df: found.df, r2: found.r2, residual: found.residual, on: part(0), drift: part(1), parts: Object.fromEntries(ids.map((id, i) => [id, part(2 + i, -1)])), pairs: pairs.map((pair, i) => ({ pair, ...part(2 + ids.length + i) })), heat: hot ? part(columns) : undefined, beside: Object.fromEntries(varied.map((name, k) => [name, part(columns + (hot ? 1 : 0) + k)])) };
}
/** 함께 켰을 때만 더 드는 짝을 하나씩 더한다. 두 번 넘게 함께 꺼 본 짝 가운데 0.5ms 넘고 t 가 4를 넘는 것만, 셋까지다. */
export function findPairs(spans, ids, most = 3, beside = []) {
  const chosen = [], rows = spans.filter(span => usable(span) && !span.capped), seen = (a, b) => rows.filter(span => span.off.includes(a) && span.off.includes(b)).length;
  while (chosen.length < most) {
    let best;
    for (let i = 0; i < ids.length; i++) for (let k = i + 1; k < ids.length; k++) {
      const pair = [ids[i], ids[k]];
      if (chosen.some(each => each.join() === pair.join()) || seen(...pair) < 2) continue;
      const last = solve(spans, ids, 'mean', [...chosen, pair], true, beside).pairs?.at(-1);
      if (last?.value !== undefined && Math.abs(last.value) >= .5 && Math.abs(last.t) >= 4 && !(Math.abs(best?.t) >= Math.abs(last.t))) best = { pair, t: last.t };
    }
    if (!best) return chosen;
    chosen.push(best.pair);
  }
  return chosen;
}

/** 앞뒤의 모두 켠 구간을 이어 `span` 을 잰 때의 값을 셈한다. */
export function litAt(lit, span, key) {
  const before = lit.filter(each => each.at <= span.at).at(-1), after = lit.find(each => each.at >= span.at), a = before ?? after, b = after ?? before;
  if (!a) return null;
  return a.at === b.at ? a[key] : a[key] + (b[key] - a[key]) * (span.at - a.at) / (b.at - a.at);
}
/** 하나씩 끈 값. `sign` 은 켠 값에서 끈 값을 뺀 것이면 1 이다. */
function single(spans, id, kind = 'one') {
  const own = spans.filter(span => span.kind === kind && (kind === 'add' ? span.on === id : span.off[0] === id)), lit = lap => spans.filter(span => span.kind === (kind === 'add' ? 'all' : 'base') && span.lap === lap);
  const gapsOf = key => own.map(span => { const from = litAt(lit(span.lap), span, key); return from === null ? null : from - span[key]; }).filter(each => each !== null);
  const average = Object.fromEntries(keys.map(key => [key, round(mean(own.map(span => span[key])), digits[key])])), delta = Object.fromEntries(keys.map(key => [key, round(mean(gapsOf(key)), digits[key])]));
  return { off: average, delta, laps: gapsOf('mean').map(each => round(each)), capped: own.some(span => span.capped) };
}
const part = ({ value, low, high } = {}, places = 2) => value === undefined ? null : { ms: round(value, places), low: round(low, places), high: round(high, places) };

/** 잰 구간에서 보고의 표를 만든다. `items` 는 `{ id, no, name, hidden, state }` 이고 `state` 가 있으면 재지 않은 까닭이다. 그런 줄에는 `absent` 를 적어 순위를 읽는 쪽이 건너뛰게 한다. */
export function analyse(spans, items, beside = []) {
  const asked = items.filter(item => !item.state).map(({ id }) => id), lit = spans.filter(span => span.kind === 'base'), pairs = findPairs(spans, asked, 3, beside), sol = Object.fromEntries(keys.map(key => [key, solve(spans, asked, key, pairs, key === 'mean' || key === 'p95', beside)]));
  const baseline = Object.fromEntries(keys.map(key => [key, round(mean(lit.map(span => span[key])), digits[key])])), whole = spans.filter(span => span.kind === 'all'), cut = lit.length > 0 && lit.every(span => span.capped);
  const rows = items.map(({ id, no = id, name, hidden = 0, state }) => {
    if (state) return { rank: null, id, no, name, state, absent: true, hidden, off: null, delta: null, laps: [], fit: null };
    const one = single(spans, id), own = sol.mean.parts?.[id], fit = part(own), unclear = !fit || cut;
    const row = { rank: null, id, no, name, state: unclear ? '가릴 수 없음' : fit.low <= 0 && fit.high >= 0 ? '값 없음' : '쟀음', hidden, ...one, fit, also: Object.fromEntries(keys.slice(1).map(key => [key, part(sol[key].parts?.[id], digits[key])])) };
    // 하나씩 끈 값과 회귀로 구한 값이 20% 넘게 다르면 적는다. 끈 구간이 주기에 닿았으면 하나씩 끈 값은 적어도 그만큼이라는 뜻이다.
    if (fit && one.delta.mean !== null) row.apart = Math.abs(one.delta.mean - fit.ms) > Math.abs(fit.ms) * .2;
    const adding = single(spans, id, 'add');
    if (adding.laps.length) row.added = { ...Object.fromEntries(keys.map(key => [key, adding.delta[key] === null ? null : -adding.delta[key]])), state: adding.capped ? '가릴 수 없음' : '쟀음' };
    return row;
  });
  const ranked = rows.filter(row => row.state === '쟀음').sort((a, b) => b.fit.ms - a.fit.ms);
  ranked.forEach((row, i) => { row.rank = i + 1; });
  const low = ['값 없음', '가릴 수 없음', '끄지 못함', '이 판에는 없음', '단계 없음'], rest = rows.filter(row => row.rank === null).sort((a, b) => low.indexOf(a.state) - low.indexOf(b.state) || (b.fit?.ms ?? 0) - (a.fit?.ms ?? 0));
  const off = mean(whole.map(span => span.mean)), sums = list => round(list.reduce((sum, each) => sum + (each ?? 0), 0));
  return {
    baseline, rows: [...ranked, ...rest],
    fit: {
      r2: round(sol.mean.r2, 3), residual: round(sol.mean.residual), drift: part(sol.mean.drift), heat: part(sol.mean.heat), beside: Object.fromEntries(Object.entries(sol.mean.beside ?? {}).map(([name, each]) => [name, part(each, 3)])), capped: spans.filter(span => span.capped).length, used: sol.mean.used, df: sol.mean.df ?? null,
      pairs: (sol.mean.pairs ?? []).map(({ pair, ...each }) => ({ pair, ...part(each) })), also: Object.fromEntries(keys.slice(1).map(key => [key, { r2: round(sol[key].r2, 3), residual: round(sol[key].residual, digits[key]) }])),
    },
    // 모두 끈 값과, 하나씩 구한 몫을 더한 값을 견준다. 모두 끈 장이 화면 주기에 닿으면 실제 몫은 그보다 크다.
    whole: whole.length ? { off: round(off), saved: round(baseline.mean - off), capped: whole.some(span => span.capped), singles: sums(rows.map(row => row.delta?.mean)), fits: sums(rows.map(row => row.fit?.ms)), rest: round(baseline.mean - sums(rows.map(row => row.fit?.ms))) } : null,
    drifts: [...new Set(lit.map(span => span.lap))].map(lap => { const own = lit.filter(span => span.lap === lap); return { lap, first: own[0].mean, last: own.at(-1).mean, moved: round(own.at(-1).mean - own[0].mean) }; }),
    bound: cut ? '화면 주기' : baseline.mean === null ? null : baseline.cpu >= baseline.mean * .85 ? '계산' : '그래픽 칩',
  };
}
/** 신뢰구간이 `most` ms 보다 넓은 항목. 넓은 것부터다. */
export const wideOnes = (report, most = .5) => report.rows.filter(row => row.fit && row.fit.high - row.fit.low > most).sort((a, b) => b.fit.high - b.fit.low - (a.fit.high - a.fit.low)).map(row => row.id);
