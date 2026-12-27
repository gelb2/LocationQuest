// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 전수 검사의 결과를 표 한 장으로 적는다.
import { fpsLine } from './fps-line.mjs';

const words = { buy: '구매', mount: '장착', fire: '발사', shot: '탄', hit: '명중', damage: '피해', sound: '소리', reload: '재장전' };
const others = { sound: words.sound, aim: '조준', launch: '발동', land: '착탄', turn: '목표 전환', tally: '집계', fire: '사격', wreck: '파괴', loadout: '부포', escort: '호위전차', wave: '웨이브', rods: '신의 지팡이', collapse: '붕괴' };
const mark = value => value === undefined ? '-' : value === null ? '미검사' : value ? 'O' : 'X';
const signed = value => value == null ? '' : (value > 0 ? '+' : '') + value;

export function arsenalSheet({ engine, phone, slow = 1, problem, stopped, base, rows = [], count = {}, missing = [], passed, order = [], device, audio, outside = [], unheard = 0, breakdown, ...run }) {
  const lines = [`# 치트 전수 검사 · ${engine}${phone ? ' 휴대폰 크기' : ''}${slow > 1 ? ` · CPU를 ${slow}배 늦춤` : ''}`, '', fpsLine(run), ''];
  lines.push(`${passed && !problem && !outside.length ? '전체 통과' : '전체 통과 아님'} · 통과 ${count.통과 ?? 0} · 실패 ${count.실패 ?? 0} · 미검사 ${count.미검사 ?? '모름'} · 미구현 ${count.미구현 ?? 0}${unheard ? ` · 소리 미검사 ${unheard}` : ''}`);
  if (problem || stopped) lines.push('', '중단: ' + (problem ?? stopped));
  if (missing.length) lines.push('', '돌리지 않은 항목: ' + missing.join(', '));
  if (device) lines.push('', `화면 ${device.screen.join('×')} · 배율 ${device.ratio} · 그림판 ${device.canvas?.join('×')} · 소리 장치 ${audio}`);
  const all = [base, ...rows].filter(Boolean);
  lines.push('', '| 항목 | 판정 | 평균 ms | 빈 거리보다 더 든 간격 / 계산 ms | 중앙값 ms | 95백분위 ms | 가장 긴 장 ms | 한 장 계산 중앙값 / 95백분위 ms | 33ms 초과 / 장 | 드로우콜 평균 / 최대 | 도형 / 그림 / 셰이더 | 새 셰이더 | 탭 MiB | 그래픽 MiB | 오류 | 켠 치트 | 막은 피해 / 채운 잔해 / 채운 게이지 |', '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |');
  for (const { name, verdict, frame, calls, memory, made, process, errors, cheats, helped = {}, extra = {} } of all) lines.push(`| ${name} | ${verdict} | ${frame.mean ?? ''} | ${signed(extra.mean)} / ${signed(extra.work)} | ${frame.median ?? ''} | ${frame.p95 ?? ''} | ${frame.longest ?? ''} | ${frame.work ?? ''} / ${frame.work95 ?? ''} | ${frame.over33} / ${frame.frames} | ${calls.mean ?? ''} / ${calls.most} | ${memory.geometries} / ${memory.textures} / ${memory.programs} | ${made.programs} | ${process?.webMiB ?? ''} | ${process?.gpuMiB ?? ''} | ${errors.length} | ${cheats.join(', ') || '없음'} | ${helped.damage ?? 0} / ${helped.scrap ?? 0} / ${helped.gauge ?? 0} |`);
  const weapons = rows.filter(row => row.kind === 'weapon');
  if (weapons.length) {
    lines.push('', '| 무기 | 자리 | ' + Object.values(words).join(' | ') + ' | 발사 | 격파 | 비고 |', '| --- | --- | ' + '--- | '.repeat(Object.keys(words).length) + '---: | ---: | --- |');
    for (const { name, slot, steps = {}, seen, note } of weapons) lines.push(`| ${name} | ${slot ?? ''} | ${Object.keys(words).map(step => mark(steps[step])).join(' | ')} | ${seen.fired} | ${Object.values(seen.kills).reduce((a, b) => a + b, 0)} | ${note ?? ''} |`);
  }
  for (const { name, steps, note } of rows.filter(row => row.kind !== 'weapon')) lines.push('', `${name}: ${Object.entries(steps ?? {}).map(([step, value]) => `${others[step] ?? step} ${mark(value)}`).join(', ')}${note ? (steps ? ' · ' : '') + note : ''}`);
  const late = all.filter(({ made }) => made.names?.length).map(({ name, made }) => `${name}: ${made.names.join(', ')}`);
  if (late.length) lines.push('', '로딩 뒤에 새로 만든 셰이더: ' + late.join(' / '));
  const failures = all.flatMap(row => row.errors.map(text => row.name + ': ' + text));
  if (failures.length || outside.length) lines.push('', '오류', ...[...failures, ...outside].slice(0, 20).map(text => '- ' + text.replace(/\n/g, ' ').slice(0, 300)));
  if (breakdown) {
    lines.push('', '무거운 까닭 나누기: 가장 무거운 장면에서 하나씩 끄고 켜며 순서를 바꿔 두 번 잰 평균. 그리기만 뺀 항목은 계산을 그대로 한다.', '', '| 항목 | 켬 ms | 끔 ms | 줄어든 간격 ms (첫째 / 둘째) | 줄어든 계산 ms | 줄어든 그리기 명령 ms | 줄어든 드로우콜 | 호위전차 계산 ms | 숨긴 물체 |', '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const { name, on, off, saved, rounds, hid } of breakdown.parts) lines.push(`| ${name} | ${on.mean} | ${off.mean} | ${saved.mean} (${rounds.map(each => each.mean).join(' / ')}) | ${saved.work} | ${saved.draw} | ${saved.calls} | ${on.squad} | ${hid || '-'} |`);
  }
  if (order.length) lines.push('', '프레임이 무거운 차례(앞뒤 빈 거리보다 더 든 간격, 0.5ms 안에서 같으면 더 든 계산): ' + order.slice(0, 6).map(({ name, extra }) => `${name} ${signed(extra.mean)}ms (계산 ${signed(extra.work)}ms)`).join(', '));
  return lines.join('\n') + '\n';
}
