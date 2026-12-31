// 정본: [성능 예산과 시뮬레이터 회차](../../design/RENDERING-STRATEGY-CANON.md#성능-예산과-시뮬레이터-회차)
// 맥 앱에서 잰 회차의 판정과 표. 배수 없이 budget.mjs 의 mac 과 견준다. 회차는 ios/scripts/round.mjs mac 이 돌린다.
import { judgeMemory, mac, memoryTable } from './budget.mjs';
import { busiest, median } from './middle.mjs';

/** 맥에서 재는 그림의 크기. 데스크톱 그림의 상한이다(game-map/src/world-real/draw-ratio.js). */
export const picture = [1920, 1080];
/** 한 장에 든 일(ms). 맥에서는 셋이 겹쳐 돌아 가장 긴 것이 한 장을 정한다. `script` 는 웹 메인이 WebGL 의 답을 기다린 시간까지 든 값이고, 화면 주기를 기다린 시간은 들지 않는다. */
export const frameOf = ({ script, webgl, gpu }) => Math.max(script, webgl, gpu);
const rows = [['한 장', 'frame', 'line', 'ms'], ['웹 메인', 'main', 'main', 'ms'], ['WebGL 스레드', 'webgl', 'webgl', 'ms'], ['GPU', 'gpu', 'gpu', 'ms'], ['드로우콜', 'calls', 'calls', '번'], ['트리스', 'triangles', 'triangles', '개']];
const needed = ['script', 'main', 'webgl', 'gpu', 'mean', 'calls', 'triangles'], whole = part => needed.every(key => Number.isFinite(part?.[key]) && part[key] > 0);
/** 한 바퀴에서 가장 느린 구간의 초당 장수. 화면에 나온 장의 간격으로 센다. */
export const fpsOf = lap => Math.round(Math.min(...lap.map(({ mean }) => 1000 / mean)) * 10) / 10;

export function macVerdict(laps, { memory } = {}) {
  const full = laps.length > 0 && laps.every(lap => lap.length === 6 && lap.every(whole)), missing = [];
  if (laps.length < 4) missing.push(`바퀴 ${laps.length}번(네 번이 있어야 한다)`);
  if (!full) missing.push(...new Set(laps.flatMap(lap => lap.filter(part => !whole(part)).map(({ name }) => '구간 ' + name))));
  const framed = laps.map(lap => lap.map(part => ({ ...part, frame: frameOf(part) }))), over = full ? rows.map(([name, key, limit, unit]) => ({ name, unit, value: busiest(framed, key), budget: mac[limit] })).filter(({ value, budget }) => value > budget) : [];
  const runs = full ? laps.map(fpsOf) : [];
  return { sections: (laps[0] ?? []).map(({ name }, i) => ({ name, ...Object.fromEntries(['frame', ...needed].map(key => { const list = framed.map(lap => lap[i]?.[key]); return [key, list.every(Number.isFinite) ? median(list) : null]; })) })), over, missing, runs, pass: full && !missing.length && !over.length && median(runs) >= 60, ...memory !== undefined && { memory: { ...judgeMemory('desktop', memory), measured: memory } } };
}
/** 관문이 원자료를 다시 셈해 본다. 거절할 까닭을 `no(자리, 까닭)` 으로 말한다. */
export function judgeMac(no, at, { verdict }, raw) {
  const { direct } = raw;
  if (!Array.isArray(direct?.rounds)) { no(at, '맥에서 잰 구간별 값이 없음'); return; }
  if (direct.renderer !== 'gpu') no(at, `그래픽 칩으로 그렸는지 확인되지 않음(${direct.renderer})`);
  if (String(direct.picture) !== String(picture)) no(at, `그림 크기 ${direct.picture}이 ${picture}과 다름`);
  if (direct.meter !== true) no(at, 'FPS 표시를 켜고 재지 않음');
  const { over, missing, runs } = macVerdict(direct.rounds);
  if (missing.length) no(at, '못 잰 칸이 있음: ' + missing.join(', '));
  if (String(runs) !== String(raw.runs)) no(at, `초당 장수가 구간별 값에서 다시 셈한 ${runs}장과 다름`);
  if (verdict === 'pass' && over.length) no(at, '예산을 넘겼는데 통과로 적음: ' + over.map(({ name }) => name).join(', '));
}
const ms = value => Number.isFinite(value) ? value.toFixed(1) : '안 잼', count = value => Number.isFinite(value) ? Math.round(value).toLocaleString('en-US') : '안 잼', shown = (value, unit) => unit === 'ms' ? ms(value) + 'ms' : count(value) + unit;
export function macSheet({ sections, over, missing, runs, pass, memory: judgedMemory }, { first, split, spread, work95, mixing, tracing = [], memory: moreMemory } = {}) {
  const line = (row, name = row.name) => `| ${name} | ${ms(row.frame)} | ${ms(row.main)} | ${ms(row.webgl)} | ${ms(row.gpu)} | ${ms(row.mean)} | ${count(row.calls)} | ${count(row.triangles)} |`;
  const lines = [`맥(맥에서 바로 잼): ${pass ? '합격' : '불합격'}${runs.length ? `, 가장 느린 구간 초당 ${ms(median(runs))}장` : ''}`];
  if (runs.length && median(runs) < 60) lines.push(`- 초당 ${ms(median(runs))}장, 방어선 60장보다 ${ms(60 - median(runs))}장 모자람`);
  for (const { name, unit, value, budget } of over) lines.push(`- ${name}: ${shown(value, unit)}, 예산 ${shown(budget, unit)}보다 ${shown(value - budget, unit)} 넘음`);
  if (missing.length) lines.push('- 안 잼: ' + missing.join(', '));
  lines.push('', '| 구간 | 한 장의 일 ms | 웹 메인 ms | WebGL ms | GPU ms | 장 간격 ms | 드로우콜 | 트리스 |', '| --- | --- | --- | --- | --- | --- | --- | --- |', `| 예산 | ${ms(mac.line)} | ${ms(mac.main)} | ${ms(mac.webgl)} | ${ms(mac.gpu)} | | ${count(mac.calls)} | ${count(mac.triangles)} |`, ...sections.map(row => line(row)), ...(first ? first.map(part => line({ ...part, frame: frameOf(part) }, '첫 바퀴 ' + part.name)) : []), '');
  if (split) lines.push(`웹 메인의 한 장: 게임 규칙 ${ms(split.rules)}ms, 그리기 명령 ${ms(split.draws)}ms`);
  if (work95 !== undefined) lines.push(`웹 메인 계산의 p95: ${ms(work95)}ms(바퀴마다의 p95 가운데 가장 큰 값)`);
  if (mixing !== undefined) lines.push(`화면을 합치는 프로세스의 GPU: 한 장 ${ms(mixing)}ms(게임의 GPU 에 넣지 않음)`);
  if (spread) lines.push(`장 간격 ${count(spread.frames)}장: p50 ${ms(spread.p50)}, p95 ${ms(spread.p95)}, p99 ${ms(spread.p99)}, 가장 긴 장 ${ms(spread.max)}ms, 이어서 끊긴 장 ${spread.streak}장`);
  if (tracing.length) lines.push('추적기를 붙였을 때 한 장의 메인 계산: ' + tracing.map(({ name, cpu }) => `${name} ${ms(cpu)}ms`).join(', '));
  if (moreMemory !== undefined || judgedMemory !== undefined) lines.push('', memoryTable('desktop', moreMemory !== undefined ? moreMemory : judgedMemory?.measured));
  return lines.join('\n');
}
/** 같은 바퀴로 잰 두 판의 구간별 차이. */
export const macAdded = (before, now) => ['| 구간 | 앞 판 한 장 ms | 이 판 한 장 ms | 늘어난 ms | 늘어난 드로우콜 | 늘어난 트리스 |', '| --- | --- | --- | --- | --- | --- |', ...now.sections.map((row, i) => { const old = before.sections[i] ?? {}, more = key => Number.isFinite(old[key]) && Number.isFinite(row[key]) ? row[key] - old[key] : NaN; return `| ${row.name} | ${ms(old.frame)} | ${ms(row.frame)} | ${ms(more('frame'))} | ${count(more('calls'))} | ${count(more('triangles'))} |`; })].join('\n');
