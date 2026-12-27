// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 움직이는 전투의 한 바퀴. 시각표와 셈만 있고 게임을 부르지 않는다. 바퀴마다 같은 초에 같은 시점과 같은 사건이 오므로 같은 초끼리 견줄 수 있다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:route');

/** 구간마다 [이름, 끝나는 초, 거리(m), 각, 도는 각]. 앞 구간의 끝에서 이 값까지 끊김 없이 간다. 거리는 곱으로, 각은 합으로 간다. */
export const legs = [
  ['줌 미는 중', 3, 185, .95, 0], ['멀리', 5.5, 185, .12, 0], ['줌 당기는 중', 8, 9, 1.4, 0], ['가까이', 9.5, 9, .08, 0],
  ['도는 중', 12, 40, .36, Math.PI * 2], ['메뉴를 연 중', 15, 40, .36, Math.PI * 2],
];
export const lapSeconds = legs.at(-1)[1], binSeconds = .5, phaseNames = legs.map(([name]) => name);
const begin = { dist: 9, pitch: .08, turn: 0 };

/** `t` 초의 시점과 구간의 이름. */
export function viewAt(t) {
  let from = begin, started = 0;
  for (const [name, end, dist, pitch, turn] of legs) {
    if (t < end || end === lapSeconds) {
      const share = Math.min(1, Math.max(0, (t - started) / (end - started)));
      return { name, dist: from.dist * (dist / from.dist) ** share, pitch: from.pitch + (pitch - from.pitch) * share, turn: from.turn + (turn - from.turn) * share };
    }
    from = { dist, pitch, turn }; started = end;
  }
}
/** 정한 초에 하는 일. 이름은 trip.js 의 일이다. */
export const events = [
  [1, 'cruiseSalvo'], [3.2, 'rodsFromGod'], [5.6, 'fell'], [9.6, 'iffSpoof'], [11.4, 'target'],
  [12.1, 'toolsOpen'], [13, 'toolsShut'], [13.3, 'mapOpen'], [14.6, 'mapShut'],
];

/** 바퀴를 버릴 까닭. 비면 쓴다. `hud` 는 화면 글자를 뺀 바퀴인지다. 그런 바퀴에는 누를 단추가 없다. */
export function lapFaults(done, { hud = false, broken = 2 } = {}) {
  const faults = [], need = (ok, text) => { if (!ok) faults.push(text); };
  need(done.metres >= 20, `주행 ${done.metres}m`);
  need(done.near <= 12 && done.far >= 170, `줌 ${done.near}~${done.far}m`);
  need(done.turned >= 330, `돈 각도 ${done.turned}도`);
  need(done.main > 0, '주포를 쏘지 않음');
  need(Object.values(done.guns).some(n => n > 0), '부포를 쏘지 않음');
  need(done.skills.length >= 2, '스킬 ' + (done.skills.join(', ') || '없음'));
  need(done.fell >= broken, `부순 건물 ${done.fell}채`);
  need(hud || done.menus.length === 4, '메뉴 ' + (done.menus.join(', ') || '없음'));
  need(hud || done.meter, 'FPS 표시가 꺼짐');
  return faults;
}

const mean = list => list.length ? list.reduce((sum, n) => sum + n, 0) / list.length : null, cent = n => n === null ? null : Math.round(n * 100) / 100;
/** 장마다의 값을 구간과 0.5초 칸으로 나눈다. `marks` 는 [초, 그때까지의 장 수] 이고 `taken` 은 meter.js 의 배열이다. 칸의 평균을 다시 고르게 더하므로 느린 순간의 장이 적어도 몫이 줄지 않는다. */
export function cutLap(taken, marks) {
  const { gaps, busies, works, calls, triangles, size } = taken, bins = Array.from({ length: Math.round(lapSeconds / binSeconds) }, () => []);
  let k = 0;
  for (let i = 0; i < size; i++) {
    while (k + 1 < marks.length && marks[k + 1][1] <= i) k++;
    bins[Math.min(bins.length - 1, Math.floor(marks[k][0] / binSeconds))].push(i);
  }
  // 한 장이 여러 칸을 덮으면 빈 칸에는 그 앞의 장을 넣는다.
  for (let b = 1; b < bins.length; b++) if (!bins[b].length && bins[b - 1].length) bins[b] = [bins[b - 1].at(-1)];
  const of = list => bins.map(each => mean(each.map(i => list[i]))), columns = { mean: of(gaps), cpu: of(busies), script: of(works), calls: of(calls), triangles: of(triangles) };
  const over = (list, inside) => cent(mean(list.filter((value, b) => value !== null && inside(b))));
  const phases = {};
  for (const name of phaseNames) {
    const inside = b => viewAt((b + .5) * binSeconds).name === name;
    phases[name] = { frames: bins.reduce((n, each, b) => n + (inside(b) ? each.length : 0), 0), ...Object.fromEntries(Object.entries(columns).map(([key, list]) => [key, over(list, inside)])) };
  }
  return { whole: Object.fromEntries(Object.entries(columns).map(([key, list]) => [key, over(list, () => true)])), phases, bins: columns.mean.map(cent) };
}
