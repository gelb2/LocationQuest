// 상판을 길 따라 잰 줄(3m 간격)에서 노란 중앙선의 자리를 정한다. 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리
// 연결로가 붙거나 폭이 바뀌는 자리에서도 중앙선은 도로망의 본선과 나란히 이어진다.
const window = 30, slack = .9, off = 1, most = 3, side = 2.8, open = 90, jump = 2;

/** 앞뒤 90m에서 흔한 좁은 폭. 연결로가 붙은 구간과 비스듬히 잘린 상판 끝은 이 폭과 다르다. */
const common = (widths, i) => { const near = widths.slice(Math.max(0, i - window), i + window + 1).filter(Number.isFinite).sort((a, b) => a - b); return near[near.length >> 2]; };
const gap = (a, b) => Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]);
/** 값이 없는 자리를 앞뒤의 값으로 잇는다. 한쪽에만 있으면 그 값이다. */
function bridged(values) {
  const known = values.flatMap((value, i) => value === undefined ? [] : [i]);
  return values.map((value, i) => {
    if (value !== undefined) return value;
    const b = known.find(at => at > i), a = known.findLast(at => at < i);
    return a === undefined ? values[b] : b === undefined ? values[a] : values[a] + (values[b] - values[a]) * (i - a) / (b - a);
  });
}

/**
 * 줄마다 `{ p, d, low, high, two, mid, share }`: 길의 점에서 오른쪽으로 잰 상판의 양옆, 두 방향이 함께 지나는지, 두 방향 본선의 한가운데, 왼쪽 방향이 차지하는 몫.
 * 상판이 너무 넓게 재어진 줄에는 `low`와 `high`가 없다. 앞뒤 90m 안에 잰 자리가 있으면 그 폭을 이어 쓴다.
 * 흔한 폭인 자리에서 잰 중앙선과 본선의 거리를 나머지 자리에 이어 쓴다. 한 방향 상판에서는 왼쪽 끝이 노란 선이다.
 * 돌려주는 줄의 `low`와 `high`는 차선을 그을 양옆이고, `left`가 참이면 노란 선이 `low`에 있다. `both`는 두 방향이 지나는 상판의 양옆과 중앙선이고, `split`이면 두 방향을 따로 긋는다.
 */
export function middled(rows) {
  const out = rows.map(row => row?.fixed ? { ...row } : undefined);
  for (let from = 0; from < rows.length;) {
    if (!rows[from] || rows[from].fixed) { from++; continue; }
    let to = from + 1;
    while (to < rows.length && rows[to] && !rows[to].fixed && rows[to].two === rows[from].two && Math.abs(rows[to].mid - rows[to - 1].mid) < jump && gap(rows[to - 1], rows[to]) < 6) to++;
    const run = rows.slice(from, to), widths = run.map(({ low, high }) => high - low), plain = run.map((_, i) => Math.abs(widths[i] - common(widths, i)) <= slack);
    from = to;
    if (!widths.some(Number.isFinite)) continue;
    if (!plain.includes(true)) widths.forEach((wide, i) => { plain[i] = Number.isFinite(wide); });
    const lows = bridged(run.map(({ low, mid }, i) => plain[i] ? low - mid : undefined)), highs = bridged(run.map(({ high, mid }, i) => plain[i] ? high - mid : undefined));
    const line = bridged(run.map((row, i) => plain[i] ? row.two ? row.low + widths[i] * row.share - row.mid : row.low : undefined));
    const spans = run.map((row, i) => {
      let { low, high } = row;
      if (low === undefined) {
        const a = run.slice(0, i).findLast(other => other.low !== undefined), b = run.slice(i).find(other => other.low !== undefined);
        if (!a || !b || gap(a, b) > open) return undefined;
        low = lows[i] + row.mid; high = highs[i] + row.mid;
      }
      const near = line.slice(Math.max(0, i - 5), i + 6), at = near.reduce((sum, value) => sum + value, 0) / near.length + (row.two ? row.mid : 0);
      return { low, high, at, middle: Math.max(low, Math.min(at, high)) };
    });
    // 중앙선이 상판 가운데에서 비낀 자리. 180m 넘게 이어지면 두 방향을 따로 긋고, 짧으면 많이 비낀 자리만 따로 긋는다.
    const aside = spans.map(span => span ? Math.abs(span.middle - (span.low + span.high) / 2) : 0);
    const lasting = i => { let a = i, b = i; while (aside[a - 1] > off) a--; while (aside[b + 1] > off) b++; return b - a >= window * 2; };
    run.forEach((row, i) => {
      if (!spans[i]) return;
      const { low, high, at, middle } = spans[i], made = { ...row, low, high };
      if (!row.two) Object.assign(made, { low: Math.max(low, Math.min(at, high - side)), left: true });
      else if (aside[i] > (aside[i] > off && lasting(i) ? off : most) && middle > low + side && middle < high - side) Object.assign(made, { low: middle, two: false, left: true, split: true, both: [low, high, middle] });
      else { const half = Math.min(middle - low, high - middle); Object.assign(made, { low: middle - half, high: middle + half, both: [low, high, middle] }); }
      out[to - run.length + i] = made;
    });
  }
  return out;
}

/** 두 방향을 따로 긋는 구간의 마주 오는 쪽. 가는 방향으로 순서와 좌우를 뒤집는다. 앞뒤의 한 줄을 더해 양방향 줄기와 잇는다. */
export const facing = rows => rows.map((row, i) => row?.both && [rows[i - 1], row, rows[i + 1]].some(near => near?.split) ? { p: row.p, d: [-row.d[0], -row.d[1]], low: -row.both[2], high: -row.both[0], two: false, left: true } : undefined).toReversed();

/** 앞 줄기의 끝 줄을 다음 줄기의 첫 줄로 바꾼다. 중앙선의 자리는 그대로다. */
export function carryOver(last, next) {
  const wide = next.high - next.low;
  if (last.two === next.two) return last.left ? { ...last, high: last.low + wide } : { ...last, low: (last.low + last.high - wide) / 2, high: (last.low + last.high + wide) / 2 };
  // 두 방향이 함께 지나다가 한 방향만 남는 자리에서는 줄기의 한가운데가 이어질 때만 붙인다.
  if (!last.both || !next.both) {
    const [a, b] = [last, next].map(({ low, high, p, d }) => [p[0] - d[1] * (low + high) / 2, p[1] + d[0] * (low + high) / 2]), half = wide / 2, at = (last.low + last.high) / 2;
    return Math.abs((b[0] - a[0]) * last.d[1] - (b[1] - a[1]) * last.d[0]) < 1 ? { ...next, p: last.p, d: last.d, low: at - half, high: at + half, both: undefined, center: at } : undefined;
  }
  const middle = last.both[2];
  return next.two ? { ...last, two: true, left: undefined, low: middle - wide / 2, high: middle + wide / 2 } : { ...last, two: false, left: true, low: middle, high: middle + wide };
}
