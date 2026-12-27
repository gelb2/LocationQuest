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

/** 떨어진 구간들을 이어 한 번에 셈한다. */
export function joined({ gaps, works, draws, calls, triangles }, spans) {
  const pick = list => Float64Array.from(spans.flatMap(({ from, to }) => [...list.subarray(from, to)])), data = { gaps: pick(gaps), works: pick(works), draws: pick(draws), calls: pick(calls), triangles: pick(triangles) };
  return sliceStats(data, 0, data.gaps.length);
}

/** 구간 하나를 판정하는 데 드는 횟수와 장 수. 모자라면 더 돌린다. */
export const least = { times: 3, frames: 60 };
/** 한 번도 재지 못한 구간의 판정. 표의 맨 위에 오고 통과가 될 수 없다. */
export const unmeasured = '안 잼';
/** 전투가 멈춘 동안의 구간. 한 장이 가벼워 전투의 값에 섞지 않는다. */
export const stopped = '멈춤';
/** 구간의 장 번호를 적는다. `now()` 는 지금까지 센 장 수다. 한 장이 두 구간에 들 수 있다(시점과 건카메라). `edge` 는 전투를 멈추거나 잇는 순간이라 초당 장수를 판정하지 않고 가장 긴 장만 전투 쪽에 적는다. */
export function openSpans(now) {
  const spans = [], open = new Map();
  return {
    spans,
    begin(name, kind, edge = false) { if (!open.has(name)) open.set(name, { name, kind, edge, from: now() }); },
    end(name) {
      const span = open.get(name);
      if (open.delete(name) && now() > span.from) spans.push({ ...span, to: now() });
    },
    /** 재지 않은 것으로 친다. */
    drop(name) { open.delete(name); },
    /** 횟수나 장이 모자란 구간의 이름. */
    get thin() {
      return Object.entries(Object.groupBy(spans.filter(span => !span.edge), span => span.name)).filter(([, list]) => list.length < least.times || list.reduce((sum, { from, to }) => sum + to - from, 0) < least.frames).map(([name]) => name);
    },
  };
}
/** 장 [from, to) 에서 전투가 돌던 장만 셈한다. 멈춘 동안의 장은 빼고, 멈추거나 잇는 순간의 장은 가장 긴 것만 `max` 에 견준다. */
export function battleStats(data, spans, from, to) {
  const playing = [], longest = [];
  let at = from;
  for (const span of spans.filter(each => each.kind === stopped && each.to > from && each.from < to).sort((a, b) => a.from - b.from)) {
    if (span.from > at) playing.push({ from: at, to: span.from });
    at = Math.max(at, span.to);
    if (span.edge) for (let i = Math.max(from, span.from); i < Math.min(to, span.to); i++) longest.push(data.gaps[i]);
  }
  if (at < to) playing.push({ from: at, to });
  const found = joined(data, playing);
  return { ...found, max: found.frames ? tenth(longest.reduce((most, gap) => Math.max(most, gap), found.max)) : null };
}
/** 구간마다 여러 번의 장을 이어 방어선 `floor` 와 견준다. 60Hz 화면에서는 60이 천장이라 배포 관문(test-gate/rules.mjs)과 같이 한 장 16.8ms까지 받는다. `slowest` 는 장이 모자라지 않은 구간 가운데 초당 장수가 가장 적은 구간이고, `edges` 는 전투를 멈추고 잇는 순간의 가장 긴 장이다. `asked` 는 이 시험이 재야 하는 구간 `{ name, kind }` 의 목록이고, 한 번도 재지 못한 것은 `안 잼`으로 맨 앞에 넣는다. */
export function judgeSections(data, spans, floor, asked = []) {
  const limit = floor === 60 ? 16.8 : 1000 / floor;
  const named = edge => Object.entries(Object.groupBy(spans.filter(span => span.edge === edge), span => span.name));
  const edges = named(true).map(([name, list]) => ({ name, times: list.length, max: joined(data, list).max }));
  const sections = named(false).map(([name, list]) => {
    let frames = 0, spent = 0;
    for (const { from, to } of list) for (let i = from; i < to; i++) { frames++; spent += data.gaps[i]; }
    const verdict = list.length < least.times || frames < least.frames ? '장 모자람' : spent / frames <= limit ? '통과' : '방어선 밑';
    return { name, kind: list[0].kind, times: list.length, ...joined(data, list), verdict };
  });
  const slow = list => list.reduce((most, each) => !most || each.fps < most.fps ? each : most, undefined), enough = sections.filter(each => each.verdict !== '장 모자람');
  const found = slow(enough.length ? enough : sections);
  const seen = new Set(spans.map(span => span.name)), blank = asked.filter(({ name }) => !seen.has(name)).map(({ name, kind }) => ({ name, kind, times: 0, ...sliceStats(data, 0, 0), verdict: unmeasured }));
  return { sections: [...blank, ...sections], edges, slowest: found && { name: found.name, fps: found.fps, p95: found.p95, max: found.max, frames: found.frames, times: found.times, verdict: found.verdict } };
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

/** 단추로 여닫는 화면. 이름은 구간과 결과 행에 함께 쓴다. */
export const doorNames = { tools: '도구', music: '재생기', map: '큰 지도', pause: '멈춤 화면', archive: '열람 기록' };
/** 결과 행의 목록. 무기와 타격은 게임 자료에서 읽어 빠진 행이 없게 한다. */
export const stressRows = [
  { id: 'main', name: WEAPON_CATALOG.main.name, kind: '무기' }, { id: 'pod', name: WEAPON_CATALOG.pod.name, kind: '무기' },
  ...SECONDARY_IDS.map(id => ({ id, name: WEAPON_CATALOG[id].name, kind: '무기' })),
  ...strikes.map(({ name, label }) => ({ id: name, name: label, kind: '스킬' })),
  { id: 'escortFire', name: '호위전차 사격', kind: '유닛' }, { id: 'escortAll', name: '호위전차 네 대가 함께 선 때', kind: '유닛' },
  { id: 'wave', name: '적 스무 기 넘게 선 때', kind: '유닛' }, { id: 'jet', name: '전투기가 나온 때', kind: '유닛' },
  { id: 'collapse', name: '무너진 건물', kind: '파괴' }, { id: 'deck', name: '끊어진 다리와 육교', kind: '파괴' },
  { id: 'view', name: '시점 변환', kind: '조작' }, { id: 'drive', name: '자동 주행(m)', kind: '조작' }, { id: 'hide', name: '숨겼다 돌아오기', kind: '조작' },
  ...Object.entries(doorNames).flatMap(([id, name]) => [{ id: id + '-open', name: name + ' 열기', kind: '단추' }, { id: id + '-shut', name: name + ' 닫기', kind: '단추' }]),
  { id: 'target', name: '표적 단추', kind: '단추' }, { id: 'gunCamera', name: '건카메라가 비춘 때', kind: '단추' },
];
/** 센 수로 행을 채운다. 한 번도 일어나지 않은 행이나 눌러도 듣지 않은 단추(`faults`)가 있으면 불합격이다. `notes` 는 판정과 무관하게 남기는 까닭이다. `asked` 를 주면 그 행만 판정한다. */
export function filledRows(counts, asked, { faults = {}, notes = {} } = {}) {
  const rows = stressRows.map(row => {
    const why = faults[row.id] ?? notes[row.id];
    return { ...row, count: Math.round(counts[row.id] ?? 0), verdict: asked && !asked.includes(row.id) ? '미실행' : counts[row.id] > 0 && !faults[row.id] ? '통과' : '실패', ...why && { why } };
  });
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
