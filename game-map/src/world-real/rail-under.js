// 정본: [고가 선로](../../../design/TERRAIN-DATA-CANON.md#고가-선로)
// 상판의 자리(OpenStreetMap)와 선로의 기록(국토지리정보원)은 다른 자료다. 위에서 보면 상판에 든 선로라도 그 상판의 선로가 아닐 때가 있다.
const jump = 1.5, straight = Math.cos(12 * Math.PI / 180), tall = 7.5, inside = 485;

/** 레일 하나를 상판 안과 밖으로 끊은 토막. */
function runsOf(pieces, from, to, raised) {
  const runs = [];
  for (let at = from; at < to; at++) {
    const piece = pieces[at], up = raised(piece.x, piece.z) !== undefined;
    if (runs.at(-1)?.up !== up) runs.push({ up, from: at, to: at, long: 0, along: 0 });
    const run = runs.at(-1);
    run.to = at + 1; run.long += piece.length;
    if (up) { const way = raised.along(piece.x, piece.z); if (!way || Math.abs(way[0] * piece.dir[0] + way[1] * piece.dir[1]) > straight) run.along += piece.length; }
  }
  return runs;
}

/**
 * 고가 밑을 가로지르는 선로에 `under` 를 적어 땅에 둔다. 상판을 따라가다 폭 밖으로 벗어난 짧은 토막은 뺀다. 그 자리의 선로는 상판의 목록(`tracks`)에 있다.
 * 땅으로 내려가는 낮은 끝(7.5m 아래)은 그대로 둔다.
 */
export function* settleUnder(rails, raised, level) {
  const { pieces } = rails, gone = new Set();
  for (let from = 0, to = 1, seen = 0; from < pieces.length; from = to++) {
    while (to < pieces.length && pieces[to].id === pieces[from].id && Math.hypot(pieces[to].x - pieces[to - 1].x, pieces[to].z - pieces[to - 1].z) < 6) to++;
    if ((seen += to - from) > 400) { seen = 0; yield; }
    const runs = runsOf(pieces, from, to, raised);
    if (!runs.some(({ up }) => up)) continue;
    // 이웃한 두 토막이 만나는 자리에서 상판과 땅의 차이.
    const step = (a, b) => { if (!a || !b) return 0; const { x, z } = pieces[a.up ? a.to - 1 : b.from]; return level(x, z) - level(x, z, true); };
    const low = runs.reduce((sum, run) => sum + (run.up ? 0 : run.long), 0), high = runs.reduce((sum, run) => sum + (run.up ? run.long : 0), 0);
    for (const [at, run] of runs.entries()) if (run.up) {
      const before = step(runs[at - 1], run), after = step(run, runs[at + 1]);
      run.below = run.along < run.long / 2 || Math.max(before, after) > tall && low > high && (before > jump && after > jump || run.long < 80);
      if (run.below) for (let i = run.from; i < run.to; i++) pieces[i].under = true;
    }
    for (const [at, run] of runs.entries()) if (!run.up) {
      const [a, b] = [runs[at - 1], runs[at + 1]].map(other => other && !other.below ? other : undefined), before = step(a, run), after = step(run, b);
      if (before > jump && after > jump && run.long < 150 || Math.max(before, after) > jump && run.long < 30 && (!runs[at - 1] || !runs[at + 1])) for (let i = run.from; i < run.to; i++) gone.add(pieces[i]);
    }
    // 땅에서 상판 끝에 몇 걸음 걸치고 끝나는 토막도 뺀다. 조각 가장자리에서 끊긴 토막은 옆 조각으로 이어지므로 둔다.
    for (const [at, run] of runs.entries()) if (run.up && !run.below && run.long < 35) {
      const [a, b] = [runs[at - 1], runs[at + 1]].map(other => other && !gone.has(pieces[other.from]) ? other : undefined), { x, z } = pieces[a ? run.to - 1 : run.from];
      if (Boolean(a) !== Boolean(b) && Math.max(Math.abs(x), Math.abs(z)) < inside && (a ? step(a, run) : step(run, b)) > jump) for (let i = run.from; i < run.to; i++) gone.add(pieces[i]);
    }
  }
  if (gone.size) rails.drop(gone);
}
