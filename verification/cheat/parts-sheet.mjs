// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
// 기여도 분해의 원자료를 다시 풀어 표로 적는다. `node verification/cheat/parts-sheet.mjs <result.json>…`
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { analyse } from '../../game-map/src/cheat/parts/fit.js';
import { fpsLine } from './fps-line.mjs';
import { lodLines } from './lod-lines.mjs';

const cell = value => value ?? '—', signed = value => value == null ? '—' : (value > 0 ? '+' : '') + value, count = value => value == null ? '—' : Math.abs(value) >= 1e6 ? (value / 1e6).toFixed(2) + 'M' : String(value);
const range = fit => fit ? `${signed(fit.ms)} (${fit.low} ~ ${fit.high})` : '—';

/** 결과의 행은 순위순이다. 회귀식에서 짝을 찾는 차례는 모든 항목을 끌 때의 차례로 되돌린다. */
function orderedItems(spans, rows) {
  const items = rows.map(({ id, no, name, label, hidden, state, absent }) => ({
    id, no, name: name ?? label, hidden,
    state: absent ? state || '이 판에는 없음' : ['끄지 못함', '이 판에는 없음', '단계 없음'].includes(state) ? state : undefined,
  }));
  const known = new Set(items.map(item => item.id));
  const all = spans.find(({ kind, off }) => kind === 'all' && Array.isArray(off) &&
    new Set(off).size === off.length && off.every(id => known.has(id)) && items.every(item => item.state || off.includes(item.id)));
  if (!all) return items;
  const order = new Map(all.off.map((id, index) => [id, index]));
  return items.sort((a, b) => (order.get(a.id) ?? order.size) - (order.get(b.id) ?? order.size));
}

/** 구간의 원자료가 있으면 순위와 회귀를 다시 푼다. 앱이 도중에 멎은 결과도 표가 된다. */
export function solved(report) {
  const { spans, rows } = report;
  if (!spans?.length || !rows?.length) return report;
  // 시점을 고정해도 장면에는 이동 계획이 남는다. 실제로 달린 구간에만 시점별 기록이 있다.
  const moving = spans.some(span => span.phases);
  return { ...report, ...analyse(spans, orderedItems(spans, rows), moving ? ['wrecks', 'foes'] : []) };
}
export function partsSheet(given) {
  const report = solved(given), { device = {}, scene = {}, seed = {}, baseline, fit, whole, heat = {} } = report, lines = [fpsLine(report), ''];
  lines.push(`기여도 분해 · 판 ${cell(report.build)} · 커밋 ${cell(report.commit)} · ${report.problem ?? report.stopped ?? (report.complete ? '끝까지 잼' : '재는 중')}`, '',
    `기기 ${cell(device.name)} · 그림 ${report.picture?.join('×')} · 화면 주기 ${cell(report.period)}ms · 저전력 ${device.lowPower === undefined ? '모름' : device.lowPower ? '켜짐' : '꺼짐'}`,
    `장면 ${scene.view} (${scene.dist}m, 각 ${scene.pitch}) · 부순 건물 ${cell(scene.fell)}채 · 웨이브 ${cell(scene.level)}단계 · 호위전차 ${cell(scene.escorts ?? 0)}대 · 계속 넣은 이펙트 ${scene.pour?.join(', ') || '없음'} · 씨앗 ${cell(seed.page)}, 차례의 씨앗 ${cell(seed.plan)}`, '');
  if (!baseline) return lines.join('\n') + '\n';
  lines.push(`모두 켬: 평균 ${cell(baseline.mean)}ms · p95 ${cell(baseline.p95)}ms · 계산 ${cell(baseline.cpu)}ms · 드로우콜 ${cell(baseline.calls)} · 삼각형 ${count(baseline.triangles)} · 막힌 곳 ${cell(report.bound)}`, '',
    '| 순위 | 번호 | 항목 | 식으로 구한 ms (95% 구간) | 하나만 끈 Δms | 정순 / 역순 Δms | Δp95 | Δ계산 | 드로우콜 끔 (Δ) | 삼각형 끔 (Δ) | 빠진 수 | 판정 |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const { rank, id, no = id, name, state, hidden, off, delta, laps = [], fit: own, apart } of report.rows)
    lines.push(`| ${rank ?? '—'} | ${no} | ${name} | ${range(own)} | ${signed(delta?.mean)}${apart ? ' (식과 20% 넘게 다름)' : ''} | ${laps.map(signed).join(' / ') || '—'} | ${signed(delta?.p95)} | ${signed(delta?.cpu)} | ${cell(off?.calls)} (${signed(delta?.calls)}) | ${count(off?.triangles)} (${count(delta?.triangles)}) | ${cell(hidden)} | ${state} |`);
  const added = report.rows.filter(row => row.added);
  if (added.length) lines.push('', '| 항목 | 모두 끈 장면에 하나만 넣은 ms | 계산 | 드로우콜 | 판정 |', '| --- | --- | --- | --- | --- |', ...added.map(({ name, added: own }) => `| ${name} | ${signed(own.mean)} | ${signed(own.cpu)} | ${signed(own.calls)} | ${own.state} |`));
  lines.push(...lodLines(report.spans ?? [], report.rows));
  lines.push('', `식: R² ${cell(fit?.r2)} · 남은 오차 ${cell(fit?.residual)}ms · 밀림 1분에 ${range(fit?.drift)}ms · 열 한 단계에 ${range(fit?.heat)}ms · 쓴 구간 ${cell(fit?.used)} · 화면 주기에 닿아 뺀 구간 ${cell(fit?.capped)}`);
  for (const { pair, ...each } of fit?.pairs ?? []) lines.push(`함께 켰을 때만 더 드는 짝: ${pair.map(id => report.rows.find(row => row.id === id)?.name ?? id).join(' + ')} ${range(each)}ms`);
  if (whole) lines.push(`모두 끔 ${cell(whole.off)}ms${whole.capped ? '(화면 주기에 닿음, 실제 몫은 이보다 크다)' : ''} · 모두 꺼서 줄어든 ${cell(whole.saved)}ms · 하나씩 끈 값의 합 ${cell(whole.singles)}ms · 식의 합 ${cell(whole.fits)}ms · 항목에 들지 않은 바탕 ${cell(whole.rest)}ms`);
  for (const { lap, first, last, moved } of report.drifts ?? []) lines.push(`${lap === 1 ? '정순' : lap === 2 ? '역순' : lap - 2 + '번째 더 잰'} 바퀴: 모두 켬 처음 ${first}ms, 끝 ${last}ms (${signed(moved)})`);
  lines.push(`열 ${cell(heat.first)} → ${cell(heat.last)}${heat.list?.length > 1 ? ' · ' + heat.list.map(({ at, heat: now }) => at + '초 ' + now).join(', ') : ''}`);
  if (report.wide?.length) lines.push(`시간이 모자라 95% 구간이 0.5ms 보다 넓게 남은 항목: ${report.wide.join(', ')}`);
  if (Object.keys(report.unsorted ?? {}).length) lines.push(`이름을 가리지 못해 어느 항목에도 들지 않은 것: ${Object.entries(report.unsorted).map(([name, n]) => name + ' ' + n).join(', ')}`);
  if (report.errors?.length) lines.push(`오류 ${report.errors.length}건: ${report.errors[0].slice(0, 200)}`);
  return lines.join('\n') + '\n';
}
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const path of process.argv.slice(2)) console.log(path + '\n\n' + partsSheet(JSON.parse(readFileSync(path))));
