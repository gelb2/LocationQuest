// 정본: [성능 예산과 시뮬레이터 회차](../../design/RENDERING-STRATEGY-CANON.md#성능-예산과-시뮬레이터-회차)
// 한 장에 쓸 시간의 예산. 숫자는 이 파일에만 둔다. 예산을 늘려 통과시키지 않는다.
/** 한 줄은 [이름, 기여도 분해의 항목, 40프레임 ms, 그 가운데 계산, 그 가운데 GPU, 60프레임 ms, 드로우콜, 삼각형]. 시간은 기기로 환산한 값이다. */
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
export const items = rows.map(([name, ids, ms, cpu, gpu, goal, calls, triangles]) => ({ name, ids, ms, cpu, gpu, goal, calls, triangles }));
/** 휴대폰과 태블릿의 한 장. 시뮬레이터 값에 기기 배수를 곱해 견준다. 40프레임은 25ms이고, 환산이 실측보다 19%까지 짧게 나와 20ms에서 자른다. */
export const phone = { line: 20, goal: 13.5, cpu: 8.7, gpu: 11.3, calls: 360, triangles: 700_000 };
/** 맥은 맥에서 바로 잰다. 60프레임은 16.7ms다. */
export const mac = { line: 15, main: 10, webgl: 7, gpu: 9, calls: 450, triangles: 1_000_000 };
/** 한강 옆에서는 합을 지키는 동안 물의 예산을 이 값으로 본다. */
export const riverside = { water: 1.5 };

const round = n => Math.round(n * 100) / 100;
const counted = [['calls', '드로우콜'], ['triangles', '트리스']];
/**
 * 가장 느린 구간의 값을 예산과 견준다. `total` 은 환산한 한 장 ms, `frame` 은 가장 많은 구간의 { calls, triangles }, `parts` 는 항목 → { ms, low, calls, triangles } 이고 `low` 는 95% 구간의 아래 끝이다.
 * 흔들림보다 크게 넘은 항목(아래 끝도 예산 위)은 불합격, 값만 넘은 항목은 경고, 없는 항목은 안 잼이다. 넘은 ms가 큰 것부터 적는다.
 * 드로우콜과 트리스는 세는 값이라 넘으면 바로 불합격이고 `crowded` 에 적는다. 항목의 값은 켠 바퀴에서 끈 바퀴를 뺀 수다. 상한이 0인 칸(후처리의 트리스)은 정하지 않은 것이라 견주지 않는다.
 */
export function judge({ total, frame = {}, parts = {}, river = false }) {
  const over = [], warn = [], missing = [], crowded = [];
  const crowd = (name, limits, found) => { for (const [key, what] of counted) { const sum = found.reduce((all, each) => all + (each?.[key] ?? NaN), 0); if (!Number.isFinite(sum)) missing.push(`${name}의 ${what}`); else if (limits[key] && sum > limits[key]) crowded.push({ name, what, budget: limits[key], count: Math.round(sum), by: Math.round(sum - limits[key]) }); } };
  crowd('한 장', phone, [frame]);
  for (const item of items) {
    const found = item.ids.map(id => parts[id]), limit = river && item.ids.includes('water') ? riverside.water : item.ms;
    if (found.some(each => !Number.isFinite(each?.ms))) { missing.push(item.name); continue; }
    const ms = round(found.reduce((sum, each) => sum + each.ms, 0)), low = found.reduce((sum, each) => sum + (each.low ?? each.ms), 0), by = round(ms - limit);
    if (by > 0) (low > limit ? over : warn).push({ name: item.name, budget: limit, ms, by });
    crowd(item.name, item, found);
  }
  for (const list of [over, warn]) list.sort((a, b) => b.by - a.by);
  const late = Number.isFinite(total) ? Math.max(0, round(total - phone.line)) : undefined;
  return { ok: late === 0 && !over.length && !crowded.length && !missing.length, late, over, warn, crowded, missing };
}
