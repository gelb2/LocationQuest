// 정본: [성능 예산과 시뮬레이터 회차](../../design/RENDERING-STRATEGY-CANON.md#성능-예산과-시뮬레이터-회차)
// 시뮬레이터 회차의 판정과 표. 파일을 읽지 않는 셈만 둔다. 예산은 budget.mjs, 배수는 scale.mjs 에 있고 회차는 ios/scripts/round.mjs 가 돌린다.
import { itemsAt, judge, judgeMemory, memoryTable, phone, redrawn } from './budget.mjs';
import { busiest, median } from './middle.mjs';
import { onDevice, redrawOf, scales, slowest } from './scale.mjs';

/** 휴대폰과 태블릿의 방어선(초당 장수). 관문의 `floorOf` 와 같은 값인지 scale.test.mjs 가 본다. */
export const floor = 40;
const keys = ['main', 'webgl', 'gpu'], whole = part => keys.every(key => Number.isFinite(part?.[key]) && part[key] > 0);
/** 맥에서 잰 항목의 몫 셋({ value, low })을 기기의 { ms, low } 로 바꾼다. 셋은 따로 돌린 회차의 값이라 흔들린 폭을 제곱해 더한다. */
export function partOf(id, costs) {
  const { cpu, webgl, gpu } = scales[id];
  const each = [[cpu, costs.main], [webgl, costs.webgl], [gpu, costs.gpu]];
  if (each.some(([, cost]) => !Number.isFinite(cost?.value))) return undefined;

  const mainMs = cpu * costs.main.value;
  const glMs = webgl * costs.webgl.value;
  const gpuMs = gpu * costs.gpu.value;
  const ms = mainMs + glMs + gpuMs;
  return {
    ms,
    low: ms - Math.hypot(...each.map(([weight, { value, low }]) => weight * (value - (low ?? value)))),
    cpu: mainMs + glMs,
    gpu: gpuMs,
  };
}
/** 구간마다 바퀴들의 가운데값. `over` 는 예산의 한 장보다 긴 ms 다. */
export const sectionsOver = (id, laps) => (laps[0] ?? []).map(({ name }, i) => {
  const each = laps.map(lap => lap[i]), good = each.filter(whole), middle = key => { const list = each.map(part => part?.[key]).filter(Number.isFinite); return list.length ? median(list) : null; };
  const ms = good.length ? median(good.map(part => onDevice(scales[id], part))) : null;
  return { name, ...Object.fromEntries([...keys, 'calls', 'triangles'].map(key => [key, middle(key)])), ms, over: ms === null ? null : Math.max(0, ms - phone.line), holes: each.length - good.length };
});
/** `laps` 는 바퀴마다 여섯 구간의 맥 값, `parts` 는 항목 → 기기의 { ms, low }, `redraw` 는 그림자를 다시 그린 장에 더 든 맥의 { main, webgl, gpu } 다. 못 잰 칸이 하나라도 있으면 합격이 아니다.
 * 구간마다의 가운데값이 예산 안이어도, 바퀴마다 가장 느린 구간의 초당 장수(`runs`)의 가운데값이 방어선보다 적으면 합격이 아니다. 느린 구간이 바퀴마다 다르면 구간의 가운데값에는 드러나지 않는다. */
export function verdictOf(id, laps, parts = {}, { river = false, redraw, memory } = {}) {
  const sections = sectionsOver(id, laps), full = laps.length > 0 && laps.every(lap => lap.length === 6 && lap.every(whole)), missing = sections.filter(({ holes }) => holes).map(({ name }) => '구간 ' + name);
  if (laps.length < 4) missing.push(`바퀴 ${laps.length}번(네 번이 있어야 한다)`);
  const told = judge({ total: full ? Math.max(...sections.map(({ ms }) => ms)) : undefined, redraw: redrawOf(scales[id], redraw), frame: { calls: busiest(laps, 'calls'), triangles: busiest(laps, 'triangles') }, parts, river });
  const runs = full ? laps.map(lap => slowest(scales[id], lap)) : [];
  return { river, spike: told.spike, sections, slow: sections.filter(({ over }) => over > 0).sort((a, b) => b.over - a.over), parts, over: told.over, warn: told.warn, crowded: told.crowded, missing: [...missing, ...told.missing], runs, pass: told.ok && !missing.length && full && median(runs) >= floor, ...memory !== undefined && { memory: { ...judgeMemory(id, memory), measured: memory } } };
}
/** 회차의 마지막 판정. `judged` 는 `verdictOf` 나 `macVerdict` 의 답이고, FPS 표시 없이 잰 회차는 못 잰 것으로 친다. 표, 원자료, 종료 값(`code`)은 모두 이 답에서 나온다. */
export function finalOf(judged, meter) {
  const missing = meter === true ? judged.missing : [...judged.missing, 'FPS 표시'], pass = judged.pass === true && !missing.length;
  return { ...judged, missing, pass, verdict: pass ? 'pass' : 'fail', code: pass ? 0 : 1 };
}
/** 장 간격의 p50, p95, p99, 가장 긴 장, 이어서 끊긴 장의 수. `period` 는 화면 주기이고 그 1.5배를 넘으면 끊긴 장이다. 맥에서 잰 값이라 기기의 값으로 읽지 않는다. */
export function spread(gaps, period = 1000 / 60) {
  const sorted = [...gaps].sort((a, b) => a - b), at = share => sorted[Math.max(0, Math.ceil(sorted.length * share) - 1)] ?? null;
  let run = 0, longest = 0;
  for (const gap of gaps) { run = gap > period * 1.5 ? run + 1 : 0; longest = Math.max(longest, run); }
  return { frames: gaps.length, p50: at(.5), p95: at(.95), p99: at(.99), max: sorted.at(-1) ?? null, streak: longest };
}
const draws = '그리기 명령';
/** 메인 스레드의 계산을 게임 규칙과 그리기 명령으로 나눈다. `shares` 는 바퀴마다 일 → 한 장의 ms 다. */
export function splitOf(shares) {
  const mean = pick => shares.reduce((sum, each) => sum + pick(each), 0) / shares.length;
  return shares.length ? { rules: mean(each => Object.entries(each).reduce((sum, [name, ms]) => name === draws ? sum : sum + ms, 0)), draws: mean(each => each[draws] ?? 0) } : { rules: null, draws: null };
}

const cent = (value, digits = 1) => Number.isFinite(value) ? value.toFixed(digits) : '안 잼', count = value => Number.isFinite(value) ? (Math.abs(value) < 10 ? Math.round(value * 100) / 100 : Math.round(value)).toLocaleString('en-US') : '안 잼';
/** 사람이 읽는 표. 넘은 것이 맨 위에 온다. `more` 는 회차에 딸린 것이다: first(첫 바퀴의 구간), split, spread, work95(바퀴마다의 p95 가운데 가장 큰 메인 계산), mixing(화면 합성의 GPU), tracing. */
export function sheetOf(id, { river, spike, sections, slow, parts, over, warn, crowded, missing, runs, pass, memory: judgedMemory }, { first, split, spread: gaps, work95, mixing, tracing = [], memory: moreMemory } = {}) {
  const lines = [`${scales[id].name}(시뮬레이터 환산): ${pass ? '합격' : '불합격'}${runs.length ? `, 가장 느린 구간 초당 ${cent(median(runs))}장` : ''}`];
  for (const row of slow) lines.push(`- 구간 ${row.name}: ${cent(row.ms)}ms, 예산 ${cent(phone.line)}ms보다 ${cent(row.over)}ms 넘음`);
  if (runs.length && median(runs) < floor) lines.push(`- 바퀴마다 가장 느린 구간: 가운데값 초당 ${cent(median(runs))}장, 방어선 ${floor}장보다 ${cent(floor - median(runs))}장 모자람`);
  if (spike?.by > 0) lines.push(`- 그림자를 다시 그린 장: 가장 느린 구간에서 ${cent(spike.ms)}ms, 예산 ${cent(phone.line)}ms보다 ${cent(spike.by)}ms 넘음`);
  for (const row of over) lines.push(`- 항목 ${row.name}: ${cent(row.ms, 2)}ms, 예산 ${cent(row.budget)}ms보다 ${cent(row.by, 2)}ms 넘음`);
  for (const row of crowded) lines.push(`- ${row.name} ${row.what}: ${count(row.count)}, 상한 ${count(row.budget)}보다 ${count(row.by)} 많음`);
  for (const row of warn) lines.push(`- 경고 ${row.name}: ${cent(row.ms, 2)}ms, 예산 ${cent(row.budget)}ms보다 ${cent(row.by, 2)}ms 크지만 잰 오차 안`);
  if (missing.length) lines.push('- 안 잼: ' + missing.join(', '));
  const line = (row, name = row.name) => `| ${name} | ${cent(row.main)} | ${cent(row.webgl)} | ${cent(row.gpu)} | ${cent(row.ms)} | ${cent(phone.line)} | ${count(row.calls)} | ${count(row.triangles)} |`;
  lines.push('', '| 구간 | 맥 메인 ms | 맥 WebGL ms | 맥 GPU ms | 기기 한 장 ms | 예산 ms | 드로우콜 | 트리스 |', '| --- | --- | --- | --- | --- | --- | --- | --- |', ...sections.map(row => line(row)), ...(first ? sectionsOver(id, [first]) : []).map(row => line(row, '첫 바퀴 ' + row.name)));
  lines.push('', `드로우콜 예산 ${count(phone.calls)}번, 트리스 예산 ${count(phone.triangles)}개`);
  if (split) lines.push(`맥 메인 스레드의 한 장: 게임 규칙 ${cent(split.rules, 2)}ms, 그리기 명령 ${cent(split.draws, 2)}ms`);
  if (work95 !== undefined) lines.push(`맥 메인 스레드 계산의 p95: ${cent(work95)}ms(바퀴마다의 p95 가운데 가장 큰 값)`);
  if (mixing !== undefined) lines.push(`화면을 합치는 프로세스의 GPU: 한 장 ${cent(mixing, 2)}ms(게임의 GPU 에 넣지 않음)`);
  lines.push('', '| 항목 | 예산 ms | 환산한 값 ms | 넘은 ms | 드로우콜 / 상한 | 트리스 / 상한 |', '| --- | --- | --- | --- | --- | --- |', ...itemsAt(river).map(({ name, ids, ms: limit, ...caps }) => { const counts = key => count(ids.reduce((sum, each) => sum + (parts[each]?.[key] ?? NaN), 0)) + ' / ' + (caps[key] ? count(caps[key]) : '-'); const found = ids.map(each => parts[each]?.ms), ms = found.every(Number.isFinite) ? found.reduce((sum, each) => sum + each, 0) : null; return `| ${name} | ${cent(limit)} | ${ids.every(each => parts[each]?.none) ? '장면에 없음' : cent(ms, 2)} | ${ms === null ? '' : cent(Math.max(0, ms - limit), 2)} | ${counts('calls')} | ${counts('triangles')} |`; }));
  const { share, whole } = parts.shadow ?? {};
  lines.push('', Number.isFinite(share) ? `서 있는 것의 그림자를 다시 그린 장: 100장 가운데 ${cent(share * 100, 2)}장(${redrawn.share * 100}장보다 적어야 함)${share > 0 ? `, 드로우콜 ${count(whole?.calls)} / ${count(redrawn.calls)}, 트리스 ${count(whole?.triangles)} / ${count(redrawn.triangles)}, 가장 느린 구간에서 다시 그리면 ${cent(spike?.ms)}ms / ${cent(phone.line)}ms` : ''}` : '서 있는 것의 그림자를 다시 그린 장: 안 잼');
  if (gaps) lines.push('', `맥에서 잰 장 간격 ${count(gaps.frames)}장: p50 ${cent(gaps.p50)}, p95 ${cent(gaps.p95)}, p99 ${cent(gaps.p99)}, 가장 긴 장 ${cent(gaps.max)}ms, 이어서 끊긴 장 ${gaps.streak}장`);
  if (tracing.length) lines.push('추적기를 붙였을 때 한 장의 메인 계산: ' + tracing.map(({ name, cpu }) => `${name} ${cent(cpu, 2)}ms`).join(', '));
  if (moreMemory !== undefined || judgedMemory !== undefined) lines.push('', memoryTable(id, moreMemory !== undefined ? moreMemory : judgedMemory?.measured));
  return lines.join('\n');
}
/** 같은 난수, 같은 바퀴로 잰 두 판의 차이. 구간과 항목마다 늘어난 기기 ms 다. */
export function addedOf(id, before, now) {
  const row = (name, a, b) => `| ${name} | ${cent(a, 2)} | ${cent(b, 2)} | ${Number.isFinite(a) && Number.isFinite(b) ? (b - a > 0 ? '+' : '') + cent(b - a, 2) : '안 잼'} |`;
  return ['| 견줌 | 앞 판 ms | 이 판 ms | 늘어난 ms |', '| --- | --- | --- | --- |', ...now.sections.map((each, i) => row('구간 ' + each.name, before.sections[i]?.ms, each.ms)), ...itemsAt(now.river).map(({ name, ids }) => { const of = ({ parts }) => ids.reduce((sum, each) => sum + (parts[each]?.ms ?? NaN), 0); return row(name, of(before), of(now)); })].join('\n');
}
