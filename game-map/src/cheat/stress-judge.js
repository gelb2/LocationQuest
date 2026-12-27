// 정본: [치트 검증판](../../../design/BATTLE-CANON.md#치트-검증판)
// 극단시험의 셈. 게임을 부르지 않는다.
import { SECONDARY_IDS, WEAPON_CATALOG } from '../../../game-mode/src/weapons/catalog.js';
import { strikes } from '../battle/breach.js';

const whole = value => Math.round(value), tenth = value => +value.toFixed(1);

/** 장 [from, to) 의 요약. 초당 장수는 장 수를 그 장들이 걸린 시간으로 나눈 값이다.
 * `work` 는 화면 주기에서 그 장의 스크립트가 끝난 때까지라 기다린 시간이 들어 있고, `draw` 는 그리기를 부르는 데만 든 시간이다. */
export function sliceStats({ gaps, works, draws, calls, triangles }, from, to) {
  const count = to - from;
  if (count <= 0) return { frames: 0, seconds: 0, fps: null, mean: null, p95: null, max: null, over34: 0, over50: 0, work: null, draw: null, calls: null, triangles: null };
  const sorted = Float64Array.from(gaps.subarray ? gaps.subarray(from, to) : gaps.slice(from, to)).sort();
  let sum = 0, over34 = 0, over50 = 0, work = 0, draw = 0, call = 0, shape = 0;
  for (let i = from; i < to; i++) {
    sum += gaps[i]; work += works[i]; draw += draws[i]; call += calls[i]; shape += triangles[i];
    if (gaps[i] > 34) over34++;
    if (gaps[i] > 50) over50++;
  }
  return {
    frames: count, seconds: tenth(sum / 1000), fps: tenth(1000 * count / sum), mean: tenth(sum / count), p95: tenth(sorted[Math.max(0, Math.ceil(count * .95) - 1)]), max: tenth(sorted[count - 1]),
    over34, over50, work: tenth(work / count), draw: tenth(draw / count), calls: whole(call / count), triangles: whole(shape / count),
  };
}

/** 처음 `seconds` 초와 마지막 `seconds` 초의 장 번호. 전체가 짧으면 절반씩 나눈다. */
export function endsOf(gaps, from, to, seconds = 30) {
  let total = 0;
  for (let i = from; i < to; i++) total += gaps[i];
  const each = Math.min(seconds * 1000, total / 2);
  let head = from, tail = to, a = 0, b = 0;
  while (head < to && a < each) a += gaps[head++];
  while (tail > from && b < each) b += gaps[--tail];
  return { first: [from, head], last: [Math.max(head, tail), to] };
}

/** 하나씩 뺀 구간을 앞뒤의 그대로인 구간과 견준다. `parts` 는 잰 차례대로다. */
export function weighed(parts) {
  const whole = parts.map((part, at) => ({ ...part, at }));
  return whole.filter(part => part.id !== 'base').map(part => {
    const before = whole.slice(0, part.at).reverse().find(each => each.id === 'base'), after = whole.slice(part.at + 1).find(each => each.id === 'base');
    const near = [before, after].filter(Boolean), base = key => near.length ? near.reduce((sum, each) => sum + each.frame[key], 0) / near.length : null;
    const less = key => near.length ? tenth(base(key) - part.frame[key]) : null;
    return { id: part.id, name: part.name, base: { mean: tenth(base('mean')), work: tenth(base('work')), draw: tenth(base('draw')), fps: tenth(base('fps')) }, mean: part.frame.mean, fps: part.frame.fps, saved: { mean: less('mean'), work: less('work'), draw: less('draw'), calls: near.length ? Math.round(base('calls') - part.frame.calls) : null } };
  });
}

/** 결과 행의 목록. 무기와 타격은 게임 자료에서 읽어 빠진 행이 없게 한다. */
export const stressRows = [
  { id: 'main', name: WEAPON_CATALOG.main.name, kind: '무기' }, { id: 'pod', name: WEAPON_CATALOG.pod.name, kind: '무기' },
  ...SECONDARY_IDS.map(id => ({ id, name: WEAPON_CATALOG[id].name, kind: '무기' })),
  ...strikes.map(({ name, label }) => ({ id: name, name: label, kind: '스킬' })),
  { id: 'escortFire', name: '호위전차 사격', kind: '유닛' }, { id: 'escortAll', name: '호위전차 네 대가 함께 선 때', kind: '유닛' },
  { id: 'wave', name: '적 스무 기 넘게 선 때', kind: '유닛' }, { id: 'jet', name: '전투기가 나온 때', kind: '유닛' },
  { id: 'collapse', name: '무너진 건물', kind: '파괴' }, { id: 'deck', name: '끊어진 다리와 육교', kind: '파괴' },
  { id: 'view', name: '시점 변환', kind: '조작' }, { id: 'drive', name: '자동 주행(m)', kind: '조작' }, { id: 'hide', name: '숨겼다 돌아오기', kind: '조작' },
];
/** 센 수로 행을 채운다. 한 번도 일어나지 않은 행이 있으면 불합격이다. `asked` 를 주면 그 행만 판정한다. */
export function filledRows(counts, asked) {
  const rows = stressRows.map(row => ({ ...row, count: Math.round(counts[row.id] ?? 0), verdict: asked && !asked.includes(row.id) ? '미실행' : counts[row.id] > 0 ? '통과' : '실패' }));
  return { rows, missing: rows.filter(row => row.verdict === '실패').map(row => row.name) };
}

/** 같은 순간에 겹친 기능을 센다. `mark(name, until)` 은 그때까지 이어진다고 적고, `step(now)` 은 지금 겹친 수를 본다. */
export function openOverlap() {
  const live = new Map(), seconds = {};
  let most = 0, names = [], at, last;
  return {
    mark(name, until) { if (!(live.get(name) > until)) live.set(name, until); },
    step(now) {
      let n = 0;
      for (const until of live.values()) if (until >= now) n++;
      if (n > most) { most = n; at = now; names = [...live].filter(([, until]) => until >= now).map(([name]) => name); }
      if (last !== undefined) seconds[n] = (seconds[n] ?? 0) + now - last;
      last = now;
      return n;
    },
    /** `seconds` 는 겹친 수마다 이어진 시간(초)이다. */
    get result() { return { most, names, at: at === undefined ? null : tenth(at), seconds: Object.fromEntries(Object.entries(seconds).map(([n, s]) => [n, tenth(s)])) }; },
  };
}
