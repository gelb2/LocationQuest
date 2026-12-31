// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 두 빌드를 번갈아 잰 결과(pair-scene.js)를 표로 적는다. `runs` 는 { build, told, app, memory } 의 목록이다. app 은 기기의 상태를 적은 기록이고, memory 는 맥에서 도는 앱에만 있다.
const tenth = value => +value.toFixed(1), mean = (list, key) => tenth(list.reduce((all, each) => all + each[key], 0) / list.length);

export function pairSheet(runs) {
  const lines = ['FPS 표시: ' + runs.map(({ build, told }, i) => `${i + 1} ${build} ${told?.['FPS 표시'] ?? '기록 없음'}`).join(' · '), '', '| 차례 | 판 | 구간 | 초당 | 가운데 ms | p95 | 느린 5% 평균 | 최대 | 메인 스레드 계산 ms | 그중 그리기 부름 ms | 드로우콜 | 적 | 잔해 | 새 셰이더 | 기기의 열 |', '|' + ' --- |'.repeat(15)], parts = new Map();
  for (const [i, { build, told, app }] of runs.entries()) {
    const heat = app?.device ?? [], warm = heat.length ? [...new Set(heat.map(each => each.heat))].join('→') + (heat.some(each => each.lowPower) ? ' 저전력' : '') : '';
    if (!told?.phases?.length || told.problem) { lines.push(`| ${i + 1} | ${build} | 재지 못함 | ${told?.problem ?? '결과가 없습니다'} |`); continue; }
    for (const phase of told.phases) {
      lines.push(`| ${i + 1} | ${build} | ${phase.name} | ${phase.fps} | ${phase.median} | ${phase.p95} | ${phase.slow5} | ${phase.max} | ${phase.work} | ${phase.draw} | ${phase.calls} | ${phase.foes} | ${phase.wrecks} | ${phase.shaders} | ${warm} |`);
      const key = build + ' ' + phase.name;
      parts.set(key, [...parts.get(key) ?? [], phase]);
    }
  }
  lines.push('');
  for (const [key, list] of parts) lines.push(`${key} 평균(${list.length}판): ${mean(list, 'fps')}장, 가운데 ${mean(list, 'median')}ms, p95 ${mean(list, 'p95')}, 계산 ${mean(list, 'work')}ms, 그리기 부름 ${mean(list, 'draw')}ms, 드로우콜 ${Math.round(mean(list, 'calls'))}`);
  const held = runs.flatMap(({ build, memory }, i) => (memory ?? []).map(({ mark, now, peak }) => `| ${i + 1} | ${build} | ${mark} | ${now.web ?? '-'} / ${peak.web ?? '-'} | ${now.gpu ?? '-'} / ${peak.gpu ?? '-'} |`));
  if (held.length) lines.push('', '메모리(MB, 그때 / 앞 구간부터 그때까지의 최고). 맥에서 잰 값이다. `열림`의 최고가 로딩의 최고다.', '', '| 차례 | 판 | 때 | 웹 화면 프로세스 | GPU 프로세스 |', '| --- | --- | --- | --- | --- |', ...held, '');
  const missing = runs.flatMap(({ build, app }) => (app?.missing ?? []).map(path => build + ' ' + path));
  lines.push(`빠진 파일 ${missing.length}개${missing.length ? ' ' + [...new Set(missing)].slice(0, 5).join(', ') : ''}`);
  const cries = runs.flatMap(({ build, app }) => (app?.lines ?? []).filter(line => /^[\d.]+ (?:error|죽음|열기 실패) /.test(line)).map(line => build + ' ' + line));
  if (cries.length) lines.push('오류 ' + cries.length + '건', ...cries.slice(0, 5).map(line => '- ' + line.slice(0, 240)));
  return lines.join('\n');
}
