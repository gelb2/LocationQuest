// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 전수 검사의 결과를 표 한 장으로 적는다.
const words = { buy: '구매', mount: '장착', fire: '발사', shot: '탄', hit: '명중', damage: '피해', sound: '소리', reload: '재장전' };
const others = { aim: '조준', launch: '발동', land: '착탄', turn: '목표 전환', tally: '집계', fire: '사격', wreck: '파괴', loadout: '부포', escort: '호위전차', wave: '웨이브', rods: '신의 지팡이', collapse: '붕괴' };
const mark = value => value === undefined ? '-' : value ? 'O' : 'X';

export function arsenalSheet({ engine, phone, slow = 1, problem, stopped, base, rows = [], count = {}, missing = [], passed, order = [], device, audio, outside = [] }) {
  const lines = [`# 치트 전수 검사 · ${engine}${phone ? ' 휴대폰 크기' : ''}${slow > 1 ? ` · CPU를 ${slow}배 늦춤` : ''}`, ''];
  lines.push(`${passed && !problem && !outside.length ? '전체 통과' : '전체 통과 아님'} · 통과 ${count.통과 ?? 0} · 실패 ${count.실패 ?? 0} · 미검사 ${count.미검사 ?? '모름'} · 미구현 ${count.미구현 ?? 0}`);
  if (problem || stopped) lines.push('', '중단: ' + (problem ?? stopped));
  if (missing.length) lines.push('', '돌리지 않은 항목: ' + missing.join(', '));
  if (device) lines.push('', `화면 ${device.screen.join('×')} · 배율 ${device.ratio} · 그림판 ${device.canvas?.join('×')} · 소리 장치 ${audio}`);
  const all = [base, ...rows].filter(Boolean);
  lines.push('', '| 항목 | 판정 | 중앙값 ms | 95백분위 ms | 가장 긴 장 ms | 한 장 계산 중앙값 / 95백분위 ms | 33ms 초과 / 장 | 드로우콜 평균 / 최대 | 도형 / 그림 / 셰이더 | 새 셰이더 | 탭 MiB | 그래픽 MiB | 오류 | 켠 치트 | 막은 피해 / 채운 잔해 / 채운 게이지 |', '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |');
  for (const { name, verdict, frame, calls, memory, made, process, errors, cheats, helped = {} } of all) lines.push(`| ${name} | ${verdict} | ${frame.median ?? ''} | ${frame.p95 ?? ''} | ${frame.longest ?? ''} | ${frame.work ?? ''} / ${frame.work95 ?? ''} | ${frame.over33} / ${frame.frames} | ${calls.mean ?? ''} / ${calls.most} | ${memory.geometries} / ${memory.textures} / ${memory.programs} | ${made.programs} | ${process?.webMiB ?? ''} | ${process?.gpuMiB ?? ''} | ${errors.length} | ${cheats.join(', ') || '없음'} | ${helped.damage ?? 0} / ${helped.scrap ?? 0} / ${helped.gauge ?? 0} |`);
  const weapons = rows.filter(row => row.kind === 'weapon');
  if (weapons.length) {
    lines.push('', '| 무기 | 자리 | ' + Object.values(words).join(' | ') + ' | 발사 | 격파 | 비고 |', '| --- | --- | ' + '--- | '.repeat(Object.keys(words).length) + '---: | ---: | --- |');
    for (const { name, slot, steps = {}, seen, note } of weapons) lines.push(`| ${name} | ${slot ?? ''} | ${Object.keys(words).map(step => mark(steps[step])).join(' | ')} | ${seen.fired} | ${Object.values(seen.kills).reduce((a, b) => a + b, 0)} | ${note ?? ''} |`);
  }
  for (const { name, steps, note } of rows.filter(row => row.kind !== 'weapon')) lines.push('', `${name}: ${Object.entries(steps ?? {}).map(([step, value]) => `${others[step] ?? step} ${mark(value)}`).join(', ')}${note ? (steps ? ' · ' : '') + note : ''}`);
  const failures = all.flatMap(row => row.errors.map(text => row.name + ': ' + text));
  if (failures.length || outside.length) lines.push('', '오류', ...[...failures, ...outside].slice(0, 20).map(text => '- ' + text.replace(/\n/g, ' ').slice(0, 300)));
  if (order.length) lines.push('', '프레임이 무거운 차례(95백분위, 1ms 안에서 같으면 한 장 계산 95백분위): ' + order.slice(0, 6).map(({ name, p95, work95, over33, frames }) => `${name} ${p95}ms (계산 ${work95}ms, 33ms 초과 ${over33}/${frames})`).join(', '));
  return lines.join('\n') + '\n';
}
