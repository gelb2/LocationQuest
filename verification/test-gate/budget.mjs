// 정본: [성능 예산과 시뮬레이터 회차](../../design/RENDERING-STRATEGY-CANON.md#성능-예산과-시뮬레이터-회차)
// 한 장에 쓸 시간의 예산. 숫자는 이 파일에만 둔다. 예산을 늘려 통과시키지 않는다.
/** 한 줄은 [이름, 기여도 분해의 항목, 40프레임 ms, 그 가운데 계산, 그 가운데 GPU, 60프레임 ms, 드로우콜, 트리스]. 시간은 기기로 환산한 값이다. */
const rows = [
  ['바닥(게임 규칙, 화면 합치기, 내 전차)', ['floor'], 4.2, 2.8, 1.4, 2.9, 20, 30_000],
  ['벽과 지붕', ['walls'], 3.2, .5, 2.7, 2.1, 80, 150_000],
  ['적과 잔해', ['enemies'], 2.8, 2.2, .6, 1.9, 35, 70_000],
  ['폭발·연기·탄·파편', ['effects'], 2.2, .8, 1.4, 1.5, 40, 50_000],
  ['후처리', ['film'], 1.9, .1, 1.8, 1.3, 10, 0],
  ['땅과 도로, 다리', ['ground'], 1.5, .3, 1.2, 1, 40, 90_000],
  ['건카메라·가림·HUD·소리', ['gun-camera', 'occlusion', 'hud'], .9, .6, .3, .6, 15, 20_000],
  ['호위전차', ['escort'], .8, .6, .2, .5, 15, 30_000],
  ['하늘과 먼 배경', ['far'], .7, .1, .6, .5, 15, 60_000],
  ['나무와 거리 소품', ['props'], .7, .3, .4, .5, 45, 80_000],
  ['그림자', ['shadow'], .6, .3, .3, .4, 35, 100_000],
  ['물과 거울', ['water'], .5, .1, .4, .3, 10, 20_000],
];
/** 한강 옆에서 도심과 다른 네 줄(2026-12-28 안티그래비티가 정함). 강이 화면을 덮어 줄어드는 건물, 길, 나무의 몫을 물과 거울로 옮겼다. 합은 도심과 같다. */
const beside = [
  ['벽과 지붕', ['walls'], 2.4, .4, 2, 1.6, 55, 100_000],
  ['땅과 도로, 다리', ['ground'], 1.4, .3, 1.1, .9, 30, 70_000],
  ['나무와 거리 소품', ['props'], .6, .2, .4, .4, 35, 60_000],
  ['물과 거울', ['water'], 1.5, .3, 1.2, 1, 55, 110_000],
];
/** 서 있는 것의 그림자를 통째로 다시 그린 장의 상한. `share` 는 그런 장이 차지할 수 있는 몫이고 이 값부터 불합격이다. 나머지 장은 그림자 줄의 상한을 쓴다. */
export const redrawn = { calls: 65, triangles: 140_000, share: .05 };
const itemOf = ([name, ids, ms, cpu, gpu, goal, calls, triangles]) => ({ name, ids, ms, cpu, gpu, goal, calls, triangles });
export const items = rows.map(itemOf), riverside = rows.map(row => itemOf(beside.find(([name]) => name === row[0]) ?? row));
/** 달린 자리의 항목표. */
export const itemsAt = river => river ? riverside : items;
/** 휴대폰과 태블릿의 한 장. 시뮬레이터 값에 기기 배수를 곱해 견준다. 40프레임은 25ms이고, 환산이 실측보다 19%까지 짧게 나와 20ms에서 자른다. */
export const phone = { line: 20, goal: 13.5, cpu: 8.7, gpu: 11.3, calls: 360, triangles: 700_000 };
/** 맥은 맥에서 바로 잰다. 60프레임은 16.7ms다. */
export const mac = { line: 15, main: 10, webgl: 7, gpu: 9, calls: 450, triangles: 1_000_000 };
const round = n => Math.round(n * 100) / 100;
const counted = [['calls', '드로우콜'], ['triangles', '트리스']];
/**
 * 가장 느린 구간의 값을 예산과 견준다. `total` 은 환산한 한 장 ms, `frame` 은 가장 많은 구간의 { calls, triangles }, `parts` 는 항목 → { ms, low, calls, triangles } 이고 `low` 는 95% 구간의 아래 끝이다.
 * 흔들림보다 크게 넘은 항목(아래 끝도 예산 위)은 불합격, 값만 넘은 항목은 경고, 없는 항목은 안 잼이다. 넘은 ms가 큰 것부터 적는다.
 * 드로우콜과 트리스는 세는 값이라 넘으면 바로 불합격이고 `crowded` 에 적는다. 항목의 값은 켠 바퀴에서 끈 바퀴를 뺀 수다. 상한이 0인 칸(후처리의 트리스)은 정하지 않은 것이라 견주지 않는다.
 * 그림자(`parts.shadow`)는 `whole`({ calls, triangles })과 `share` 를 더 받는다. 서 있는 것의 그림자를 통째로 다시 그린 장의 수와 그 장이 차지한 몫이다. `redraw` 는 그 장에 더 든 ms 이고, 가장 느린 구간에 더한 값도 한 장의 예산 안이어야 한다.
 */
export function judge({ total, redraw, frame = {}, parts = {}, river = false }) {
  const over = [], warn = [], missing = [], crowded = [];
  const crowd = (name, limits, found) => { for (const [key, what] of counted) { const sum = found.reduce((all, each) => all + (each?.[key] ?? NaN), 0); if (!Number.isFinite(sum)) missing.push(`${name}의 ${what}`); else if (limits[key] && sum > limits[key]) crowded.push({ name, what, budget: limits[key], count: Math.round(sum), by: Math.round(sum - limits[key]) }); } };
  crowd('한 장', phone, [frame]);
  for (const item of itemsAt(river)) {
    const found = item.ids.map(id => parts[id]);
    if (found.some(each => !Number.isFinite(each?.ms))) { missing.push(item.name); continue; }
    const ms = round(found.reduce((sum, each) => sum + each.ms, 0)), low = found.reduce((sum, each) => sum + (each.low ?? each.ms), 0), by = round(ms - item.ms);
    if (by > 0) (low > item.ms ? over : warn).push({ name: item.name, budget: item.ms, ms, by });
    crowd(item.name, item, found);
  }
  const { share, whole } = parts.shadow ?? {}, again = '그림자를 다시 그린 장', added = share === 0 ? 0 : redraw, sum = round(total + added);
  if (!Number.isFinite(share)) missing.push(again + '의 몫');
  else {
    if (share >= redrawn.share) crowded.push({ name: again, what: '100장 가운데 장 수', budget: redrawn.share * 100, count: round(share * 100), by: round((share - redrawn.share) * 100) });
    if (share > 0) crowd(again, redrawn, [whole]);
    if (!Number.isFinite(added)) missing.push(again + '의 시간');
  }
  for (const list of [over, warn]) list.sort((a, b) => b.by - a.by);
  const late = Number.isFinite(total) ? Math.max(0, round(total - phone.line)) : undefined, spike = Number.isFinite(sum) ? { ms: sum, by: Math.max(0, round(sum - phone.line)) } : undefined;
  return { ok: late === 0 && spike?.by === 0 && !over.length && !crowded.length && !missing.length, late, spike, over, warn, crowded, missing };
}

/** 물리 메모리(MiB) 목표 상한. 기기/맥 프로세스별 최고치, 안정 구간 합계 평균, 주행/10분 증가량을 함께 본다. */
export const memoryLimits = {
  iphone: { webPeak: 750, gpuPeak: 650, appPeak: 150, totalPeak: 1450, steadyTotal: 1300, growth: 64, longGrowth: 96 },
  ipad: { webPeak: 1050, gpuPeak: 750, appPeak: 180, totalPeak: 1750, steadyTotal: 1600, growth: 80, longGrowth: 128 },
  desktop: { webPeak: 1400, gpuPeak: 1000, appPeak: 250, totalPeak: 2400, steadyTotal: 2200, growth: 96, longGrowth: 144 },
};

const memoryChecks = (limits, memory, long) => [
  { key: 'webPeak', name: '웹 프로세스 최고', value: memory?.runPeak?.web, budget: limits.webPeak, positive: true, role: 'web' },
  { key: 'gpuPeak', name: 'GPU 프로세스 최고', value: memory?.runPeak?.gpu, budget: limits.gpuPeak, positive: true, role: 'gpu' },
  { key: 'appPeak', name: '앱 프로세스 최고', value: memory?.runPeak?.app, budget: limits.appPeak, positive: true, role: 'app' },
  { key: 'totalPeak', name: '합계 최고', value: memory?.runPeak?.total, budget: limits.totalPeak, positive: true },
  { key: 'steadyTotal', name: '안정 구간 합계 평균', value: memory?.steady?.total, budget: limits.steadyTotal, positive: true },
  { key: 'growth', name: long ? '10분 증가량' : '주행 증가량', value: memory?.growth?.total, budget: long ? (limits.longGrowth ?? limits.growth) : limits.growth, positive: false },
];

/** 물리 메모리 측정 요약을 예산과 견준다. 웹/GPU 프로세스가 없거나 0이면 빠짐으로 적는다. */
export function judgeMemory(deviceOrId, memory, { long = false } = {}) {
  const key = typeof deviceOrId === 'string' ? deviceOrId.replace(/-river$/, '') : undefined;
  const limits = typeof deviceOrId === 'object' && deviceOrId !== null ? deviceOrId : memoryLimits[key];
  if (!limits) return { ok: false, over: [], missing: ['물리 메모리 예산'], limits: undefined };
  const growthLimit = long ? (limits.longGrowth ?? limits.growth) : limits.growth;
  const resolvedLimits = { ...limits, growthLimit };
  if (!memory || typeof memory !== 'object') return { ok: false, over: [], missing: ['물리 메모리'], limits: resolvedLimits };
  const over = [], missing = [], reportedMissing = new Set(Array.isArray(memory.missing) ? memory.missing : []);
  for (const row of memoryChecks(limits, memory, long)) {
    const flagged = row.role && reportedMissing.has(row.role);
    const steadyAbsent = row.role && memory.steady && row.role in memory.steady && !(memory.steady[row.role] > 0);
    const absent = flagged || steadyAbsent || !Number.isFinite(row.value) || (row.positive && row.value <= 0);
    if (absent) { missing.push(row.name); continue; }
    if (row.value > row.budget) over.push({ key: row.key, name: row.name, measured: round(row.value), budget: row.budget, by: round(row.value - row.budget) });
  }
  for (const role of reportedMissing) {
    if (!['web', 'gpu', 'app'].includes(role)) missing.push(role);
  }
  over.sort((a, b) => b.by - a.by);
  return { ok: !over.length && !missing.length, over, missing, limits: resolvedLimits };
}

/** 물리 메모리 표(sheet.md 용). */
export function memoryTable(deviceOrId, memory, { long = false, title = '물리 메모리 (MiB)' } = {}) {
  const result = judgeMemory(deviceOrId, memory, { long });
  if (!result.limits) return `${title}: 예산 없음`;
  const note = result.ok ? '통과' : [
    result.over.length ? `상한 초과(${result.over.map(each => `${each.name} +${each.by}`).join(', ')})` : '',
    result.missing.length ? `안 잼(${result.missing.join(', ')})` : '',
  ].filter(Boolean).join(', ');
  const fmt = value => Number.isFinite(value) ? (Number.isInteger(value) ? value : Math.round(value * 10) / 10).toLocaleString('en-US') : '안 잼';
  const rows = memoryChecks(result.limits, memory, long).map(row => {
    const flagged = row.role && Array.isArray(memory?.missing) && memory.missing.includes(row.role);
    const steadyAbsent = row.role && memory?.steady && row.role in memory.steady && !(memory.steady[row.role] > 0);
    const absent = flagged || steadyAbsent || !Number.isFinite(row.value) || (row.positive && row.value <= 0);
    const measured = absent ? (row.value === 0 ? '0 (안 잼)' : steadyAbsent && Number.isFinite(row.value) ? `${fmt(row.value)} (안정 안 잼)` : '안 잼') : fmt(row.value);
    const status = absent ? '안 잼' : row.value > row.budget ? `초과 (+${fmt(round(row.value - row.budget))})` : '통과';
    return `| ${row.name} | ${measured} | ${fmt(row.budget)} | ${status} |`;
  });
  return [`${title}: ${note}`, '', '| 항목 | 측정 MiB | 상한 MiB | 상태 |', '| --- | --- | --- | --- |', ...rows].join('\n');
}
