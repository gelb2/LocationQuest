// 정본: [고가도로와 다리](../../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
// 상판의 차선은 상판 폭으로 어림한 줄기(`middles`)로 그린다. 방향별 차도가 두 줄이면 같은 상판 폭으로 두 번 재어 겹치고, 밑이나 끝을 가로지르는 길도 상판을 가로지르는 줄기가 된다.
const shortest = 7, narrowest = 2.5, step = 3, nearby = 60, along = Math.cos(Math.PI / 6);

const lengthOf = path => { let sum = 0; for (let i = 1; i < path.length; i++) sum += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); return sum; };

/** 점에서 줄기까지의 거리. 줄기의 옆이 아니라 끝 너머이면 무한대다. */
function beside([x, z], path) {
  let least = Infinity;
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1], dx = path[i][0] - ax, dz = path[i][1] - az, t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1);
    if (t >= 0 && t <= 1) least = Math.min(least, Math.abs((x - ax) * dz - (z - az) * dx) / (Math.hypot(dx, dz) || 1));
    else if (t < 0 ? i > 1 : i < path.length - 1) least = Math.min(least, Math.hypot(x - ax - (t < 0 ? 0 : dx), z - az - (t < 0 ? 0 : dz)));
  }
  return least;
}

/** 구간이 60m 안의 가장 가까운 줄기와 30도 안에서 나란한지. 가까운 줄기가 없으면 참이다. */
function level(p, q, paths) {
  const x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2, length = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  let least = nearby, same = true;
  for (const path of paths) for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1], dx = path[i][0] - ax, dz = path[i][1] - az, long = Math.hypot(dx, dz) || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / long ** 2)), gap = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (gap < least) { least = gap; same = Math.abs((q[0] - p[0]) * dx + (q[1] - p[1]) * dz) / length / long >= along; }
  }
  return same;
}

/** 상판에 그릴 차선 줄기. 가장 넓은 줄기의 절반이 안 되는 옆 갈래는 뒤로 미루고, 긴 줄기부터 남긴다. 남긴 줄기의 폭 안에 다시 놓이거나 30도 넘게 어긋난 부분은 뺀다. 차로 하나가 안 되는 2.5m보다 좁은 줄기도 뺀다. */
export function deckMarks(middles = []) {
  const kept = [], paths = [], main = Math.max(...middles.map(({ widthM }) => widthM)) / 2;
  for (const stretch of middles.filter(({ widthM }) => widthM >= narrowest).sort((a, b) => (b.widthM >= main) - (a.widthM >= main) || lengthOf(b.path) - lengthOf(a.path))) {
    const { path, widthM, stops } = stretch, runs = [], longer = [...paths];
    const free = point => kept.every(other => beside(point, other.path) >= (other.widthM + widthM) / 2 - 1.5);
    const pieces = [];
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)), at = k => k === n ? b : !k ? a : [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n];
      for (let k = 0; k < n; k++) {
        const [p, q] = [at(k), at(k + 1)], open = free([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
        pieces.push({ p, q, k, open, drawn: open && level(p, q, longer) });
      }
    }
    // 휘어 가는 줄기는 가운데만 어긋나 보인다. 양쪽을 남긴 줄기는 그 사이도 이어 그린다.
    for (let i = 0; i < pieces.length; i++) {
      if (pieces[i].drawn || !pieces[i - 1]?.drawn) continue;
      let to = i;
      while (pieces[to]?.open && !pieces[to].drawn) to++;
      if (pieces[to]?.drawn) for (let k = i; k < to; k++) pieces[k].drawn = true;
    }
    let run;
    for (const { p, q, k, drawn } of pieces) {
      if (!drawn) { run = undefined; continue; }
      if (!run) runs.push(run = [p]);
      else if (k) run.pop();
      run.push(q);
    }
    // 온전한 줄기는 그대로 쓰고, 잘린 끝에는 정지선을 긋지 않는다.
    const whole = runs.length === 1 && runs[0][0] === path[0] && runs[0].at(-1) === path.at(-1);
    if (whole) kept.push(stretch);
    else for (const piece of runs) if (lengthOf(piece) >= shortest) kept.push({ widthM, stops: [piece[0] === path[0] ? stops[0] : 0, piece.at(-1) === path.at(-1) ? stops[1] : 0], path: piece });
    for (const { path } of kept.slice(paths.length)) paths.push(path);
  }
  return kept;
}
