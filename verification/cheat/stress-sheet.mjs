// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 극단시험의 결과를 표로 적는다. `node verification/cheat/stress-sheet.mjs <result.json>…`
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fpsLine } from './fps-line.mjs';

const cell = value => value ?? '—', count = value => value == null ? '—' : value >= 1e6 ? (value / 1e6).toFixed(2) + 'M' : String(value);
const line = (name, each) => `| ${name} | ${cell(each?.fps)} | ${cell(each?.mean)} | ${cell(each?.p95)} | ${cell(each?.max)} | ${cell(each?.over34)} | ${cell(each?.over50)} | ${cell(each?.frames)} | ${cell(each?.work)} | ${cell(each?.draw)} | ${cell(each?.calls)} | ${count(each?.triangles)} |`;
const head = first => `| ${first} | 초당 | 평균 ms | p95 | 최대 | 34ms 넘김 | 50ms 넘김 | 장 | 주기~계산 끝 ms | 그리기 부름 ms | 드로우콜 | 삼각형 |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |`;

export function stressSheet(run) {
  const { device = {}, overlap = {}, foes = {}, escort = {}, made = {}, memory, slowest } = run, lines = [fpsLine(run), ''];
  const blank = (run.sections ?? []).filter(each => !each.times);
  if (blank.length) lines.push(`안 잰 구간 ${blank.length}개: ${blank.map(each => each.name).join(', ')}`, '');
  if (slowest) lines.push(`가장 느린 구간: ${slowest.name} · 초당 ${slowest.fps}장(방어선 ${run.floor}) · p95 ${slowest.p95}ms · 가장 긴 장 ${slowest.max}ms · ${slowest.times}번에 ${slowest.frames}장 · ${slowest.verdict}`, '');
  lines.push(`극단시험 ${run.view ?? ''} ${run.asked ?? ''}초 · ${run.problem ?? (run.passed ? '통과' : '불합격')} · 그림 ${device.canvas?.join('×')} · 화면 ${device.window?.join('×')}@${device.ratio}`, '');
  if (run.sections?.length) {
    lines.push(`| 구간 | 종류 | 판정 | 초당 | p95 | 가장 긴 장 | 평균 ms | 장 | 번 | 드로우콜 | 삼각형 |`, '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
    for (const each of [...blank, ...run.sections.filter(each => each.times).toSorted((a, b) => a.fps - b.fps)]) lines.push(`| ${each.name} | ${each.kind} | ${each.verdict} | ${cell(each.fps)} | ${cell(each.p95)} | ${cell(each.max)} | ${cell(each.mean)} | ${each.frames} | ${each.times} | ${cell(each.calls)} | ${count(each.triangles)} |`);
    lines.push('');
  }
  if (run.edges?.length) lines.push(`전투를 멈추고 잇는 순간의 가장 긴 장: ${run.edges.map(each => `${each.name} ${each.max}ms(${each.times}번)`).join(', ')}`, '');
  lines.push(head('전투'), line('전체', run.total), line('처음 30초', run.first30), line('마지막 30초', run.last30));
  for (const each of run.windows ?? []) lines.push(line(each.from + '초', each));
  if (run.weighed?.length) {
    lines.push('', '| 뺀 것 | 그대로 ms | 뺀 뒤 ms | 줄어든 ms | 줄어든 그리기 부름 ms | 줄어든 드로우콜 | 초당 |', '| --- | --- | --- | --- | --- | --- | --- |');
    for (const { name, base, mean, saved, fps } of run.weighed) lines.push(`| ${name} | ${base.mean} | ${mean} | ${saved.mean} | ${saved.draw} | ${saved.calls} | ${base.fps} → ${fps} |`);
  }
  lines.push('', `겹친 기능 최대 ${cell(overlap.most)}개(${overlap.at}초): ${overlap.names?.join(', ') ?? ''}`, `적 평균 ${cell(foes.mean)}기, 최대 ${cell(foes.most)}기 · 호위전차 투입 ${cell(escort.sent)}대, 잃음 ${cell(escort.lost)}대 · 무너진 건물 ${cell(run.buildings)}채 · 끊은 다리·육교 ${run.decks?.map(deck => `${deck.kind} ${deck.name}`).join(', ') || '없음'}`);
  lines.push('', '| 행 | 종류 | 횟수 | 판정 | 듣지 않은 누름 |', '| --- | --- | --- | --- | --- |', ...(run.rows ?? []).map(row => `| ${row.name} | ${row.kind} | ${row.count} | ${row.verdict} | ${row.why ?? ''} |`));
  lines.push('', `화면에서 사라진 유닛 ${run.vanished?.length ?? '—'} ${run.vanished?.length ? JSON.stringify(run.vanished.slice(0, 6)) : ''}`, `전투 중 새 요청 ${run.requests?.length ?? '—'} ${run.requests?.slice(0, 5).map(each => each.path).join(' ') ?? ''}`, `새로 엮인 셰이더 ${made.programs?.length ?? '—'} ${made.programs?.join(', ') ?? ''}`, `오류 ${run.errors?.length ?? '—'} ${run.errors?.slice(0, 3).join(' / ') ?? ''}`, `숨겼다 돌아오기 ${JSON.stringify(run.hide ?? null)}`, `소리 장치 ${[run.sound, ...(run.windows ?? []).map(each => each.sound)].map(cell).join(' ')}`, `파일 없음 ${run.missed?.length ?? '—'} ${run.missed?.slice(0, 5).join(' ') ?? ''}`);
  if (run.heat?.[0]?.battery) {
    lines.push('', '| 잰 때 | 배터리 | 표면 | 발열 단계 | CPU 상한 MHz | GPU 상한 MHz |', '| --- | --- | --- | --- | --- | --- |');
    for (const { at, battery, skin, status, cpuMax, gpuMax } of [...new Set([run.heat[0], ...run.heat.filter((_, i) => i % 3 === 0), run.heat.at(-1)])]) lines.push(`| ${at}초 | ${cell(battery)} | ${cell(skin)} | ${cell(status)} | ${cell(cpuMax)} | ${cell(gpuMax)} |`);
  }
  if (memory) lines.push(`메모리 ${JSON.stringify(memory)}`);
  if (run.stopped) lines.push('멈춤: ' + run.stopped);
  return lines.join('\n') + '\n';
}
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const path of process.argv.slice(2)) console.log(path + '\n\n' + stressSheet(JSON.parse(readFileSync(path))));
