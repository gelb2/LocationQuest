// 전체 실행이 끝나지 않거나 실제 발생 횟수가 없으면 앞서 나온 통과 값으로 대신하지 않는다.
const total = (items, name) => items.reduce((n, item) => n + (item[name] ?? 0), 0);
const high = (items, key) => items.reduce((n, item) => Math.max(n, item[key] ?? 0), 0);
const round = n => Math.round(n * 100) / 100;
export function runs(results) {
  const shared = results.reference?.events?.some(row => row.event === 'battle' && row.gameStress);
  return ['reference', 'arsenal', 'mix', ...shared ? ['shared'] : [], 'river'];
}

function memory(samples, start, end) {
  const series = samples.filter(point => point.s >= start && point.s <= end && point.all > 0);
  if (!series.length) return null;
  return { first: series[0].all, peak: high(series, 'all'), end: series.at(-1).all, samples: series.length };
}

export function measured(run, result) {
  const begin = result.events.find(row => row.event === 'stress-start' && row.label === run.label)?.seconds;
  const series = result.series ?? [];
  const minutes = run.minutes.map((part, i) => ({
    ...part, memoryMiB: memory(series, begin + i * 60, begin + (i + 1) * 60),
  }));
  const difference = {};
  if (minutes.length > 1) {
    const first = minutes[0], last = minutes.at(-1);
    for (const key of ['fps', 'p95', 'max', 'over34', 'over50', 'calls', 'errors', 'vanished']) difference[key] = round(last[key] - first[key]);
    if (first.memoryMiB && last.memoryMiB) difference.memoryMiB = last.memoryMiB.end - first.memoryMiB.end;
  }
  const saving = run.saving.filter(item => item.sync && item.status === 204);
  return { ...run, minutes, difference, memoryMiB: memory(series, begin, begin + run.total.seconds),
    writes: { count: saving.length, most: high(saving, 'ms'), longestFrame: high(saving, 'gap'),
      slow: saving.filter(item => item.ms > 16.7 || item.gap > 16.7).length, atWave: run.wave.filter(step => step.stop) } };
}

export function gate(results) {
  const reasons = new Set(), need = (ok, name) => { if (!ok) reasons.add(name); };
  const sessions = [], catalog = new Set(), all = [], individual = [];
  for (const name of runs(results)) {
    const result = results[name];
    if (!result) { reasons.add(name + ' 결과 없음'); continue; }
    const events = result.events ?? [], end = events.find(row => row.event === 'stress-end');
    const shots = events.filter(row => row.event === 'snapshot' && row.bytes > 0 && row.pixels?.length === 2);
    const started = events.find(row => row.event === 'started');
    const done = events.find(row => row.event === 'done');
    need(result.engine === 'app' && started?.pid > 1 && done?.seconds > 0 && done.seconds < 240, name + ' 앱 실행 또는 4분 제한');
    need(!result.errors?.length && result.lost === 0 && !result.missing?.length, name + ' 실행 오류');
    need(result.closed === true, name + ' 실행 종료 확인 필요');
    if (result.code !== 0 || result.failed?.length) {
      const explained = end?.faults?.length && result.code === 1 && result.failed?.length === 1 &&
        result.failed[0].split('\n')[0] === 'Error: ' + end.faults.join(', ');
      need(explained, name + ' 대본 실패');
    }
    const session = { name, pid: started?.pid, seconds: done?.seconds, code: result.code, closed: result.closed,
      errors: result.errors, lost: result.lost, failed: result.failed, missing: result.missing,
      snapshots: shots.map(item => item.name), startMiB: result.marks?.battle?.all, peakMiB: result.peak?.all, endMiB: result.marks?.aged?.all ?? result.last?.all };
    sessions.push(session);
    if (name === 'arsenal') {
      const separately = events.filter(row => row.event === 'item');
      const arsenal = events.find(row => row.event === name);
      need(arsenal?.passed && arsenal.complete && !arsenal.missing?.length && arsenal.unheard === 0 &&
        separately.length && separately.every(item => item.verdict === '통과' && item.calls?.most > 0), '개별 장비·타격 검사');
      for (const item of separately) individual.push({ id: item.id, name: item.name, frame: item.frame, calls: item.calls, passed: item.verdict });
      continue;
    }
    need(end && end.scenario === name && end.catalog?.weapons?.length, name + ' 동시 시험 판정 없음');
    for (const fault of end?.faults ?? []) reasons.add(fault);
    for (const id of end?.catalog?.weapons ?? []) catalog.add(id);
    session.sound = end?.sound;
    const fights = events.filter(row => row.event === 'stress-fight').map(row => measured(row, result));
    all.push(...fights);
    if (name === 'reference') {
      for (const part of ['wave', 'camera', 'guns-a', 'guns-b', 'skill', 'escort']) {
        need(fights.some(run => run.label === part && run.total?.drawn > 0), '단독 구간 누락 ' + part);
      }
      continue;
    }
    const run = fights.find(row => row.label === (name === 'mix' ? 'city' : name));
    need(run && run.minutes.length >= 2 && run.minutes.every(item => item.memoryMiB), name + ' 분별 기록 누락');
    need(run?.active?.sixty && run.total.sixty && run.minutes.length && run.minutes.every(m => m.sixty), name + ' 60fps 유지 실패');
    need(run?.photos.some(photo => shots.some(shot => shot.name === photo.name)), name + ' 혼잡 장면 사진 누락');
    need(events.some(row => row.event === 'window-return' && row.minimized && row.restored), name + ' 실제 창 복귀 누락');
    need(run?.writes.count && run.saving.every(item => item.sync && item.status === 204), name + ' 진행 파일 쓰기 미확인');
    if (name !== 'shared') need(run?.writes.atWave.some(step => step.saves.length && step.gap > 0), name + ' 웨이브 종료 저장 구간 미측정');
    if (name === 'river') {
      need(end?.resortie?.origin && fights.some(item => item.label === 'again' && item.stats.kills > 0 && item.fire.main > 0), '재출격 뒤 전투 미확인');
    }
  }
  const mixed = all.filter(row => ['city', 'river'].includes(row.label));
  const fire = Object.fromEntries([...catalog].map(id => [id, total(mixed.map(item => item.fire), id)]));
  for (const [id, count] of Object.entries(fire)) need(count > 0, '동시 시험 발사 누락 ' + id);
  const broken = mixed.flatMap(row => row.broken);
  // 같은 칸을 두 번 세지 않도록 공통 시험은 치트 창구가 실제로 무너뜨린 칸만 센다.
  for (const deck of all.find(row => row.label === 'shared')?.official?.decks ?? []) {
    if (deck.down) broken.push({ ...deck, type: deck.kind === '육교' ? 'foot' : 'bridge' });
  }
  const structures = { buildings: total(mixed.map(row => row.stats), 'buildings'),
    foot: broken.filter(row => row.type === 'foot').length, bridge: broken.filter(row => row.type === 'bridge').length };
  need(structures.buildings > 0, '건물 붕괴 0회');
  need(structures.foot > 0, '육교 파괴 0회');
  need(structures.bridge > 0, '다리 파괴 0회');
  need(mixed.some(row => row.crossed.river > 0 || row.crossed.bridge > 0), '강이나 다리 위 주행 없음');
  const appearances = mixed.reduce((sum, row) => sum + row.vanished.length, 0);
  need(!appearances, '살아 있는 유닛이 화면에서 사라짐');
  return { passed: !reasons.size, reasons: [...reasons], fire, structures, appearances, sessions, individual, all };
}
