// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import { containsPoint } from '../src/mapped/polygon-coverage.js';

const fine = 4, stride = 22;

/**
 * 외곽선만 있는 다리의 가운데 길. 단면을 4m마다 잘라 상판이 이어진 토막으로 나누고, 끊기지 않고 가장 넓게 이어지는 토막의 가운데를 잇는다.
 * 본선과 연결로가 갈라진 단면에서 양 끝의 가운데를 고르면 그 사이의 빈 곳으로 길이 난다.
 */
export function deckLine({ ring, holes = [] }, joined = () => false) {
  let dx = 0, dz = 0, best = 0;
  for (let i = 1; i < ring.length; i++) {
    const x = ring[i][0] - ring[i - 1][0], z = ring[i][1] - ring[i - 1][1], length = Math.hypot(x, z);
    if (length > best) { dx = x / length; dz = z / length; best = length; }
  }
  if (!best) return [];
  const turned = [ring, ...holes].map(points => points.map(([x, z]) => [x * dx + z * dz, -x * dz + z * dx]));
  const along = turned[0].map(p => p[0]), low = Math.min(...along), high = Math.max(...along);
  const count = Math.max(1, Math.ceil((high - low) / fine)), rows = [];
  for (let i = 0; i <= count; i++) {
    const at = low + .1 + (high - low - .2) * i / count, cuts = [];
    for (const side of turned) for (let j = 1; j < side.length; j++) {
      const [a, u] = side[j - 1], [b, v] = side[j];
      if ((a < at) !== (b < at)) cuts.push(u + (v - u) * (at - a) / (b - a));
    }
    cuts.sort((a, b) => a - b);
    const spans = [];
    for (let j = 1; j < cuts.length; j += 2) spans.push({ from: cuts[j - 1], to: cuts[j] });
    if (spans.length) rows.push({ at, spans });
  }
  // 앞 단면과 겹치는 폭을 더해 가장 큰 쪽을 고른다. 겹치지 않는 토막으로 건너뛰는 것은 달리 길이 없을 때뿐이다.
  const shared = (a, b) => Math.min(a.to, b.to) - Math.max(a.from, b.from);
  rows.forEach(({ spans }, i) => {
    for (const span of spans) {
      span.score = span.to - span.from;
      if (!i) continue;
      const scored = rows[i - 1].spans.map(last => { const width = shared(last, span); return [last, last.score + (width > 0 ? width : width - 1e4)]; });
      [span.last, span.score] = scored.reduce((a, b) => b[1] > a[1] ? b : a);
    }
  });
  if (!rows.length) return [];
  const chain = [rows.at(-1).spans.reduce((a, b) => b.score > a.score ? b : a)];
  while (chain[0].last) chain.unshift(chain[0].last);
  // 비스듬히 잘린 끝의 첫 단면은 뾰족한 모서리라 선이 모서리에서 끝난다. 그 끝에 이음 상판이 닿으면(`joined`) 전차가 모서리로 꺾여
  // 상판 옆으로 내려가므로, 폭이 보통 단면의 절반을 되찾는 곳까지 걷는다.
  const usual = chain.map(({ from, to }) => to - from).sort((a, b) => a - b)[chain.length >> 1];
  const corner = (list, at) => {
    const wide = list.findIndex(({ from, to }) => to - from >= usual / 2);
    // 월드컵대교 북쪽처럼 넓은 상판에서 갈라진 좁은 상판은 모서리가 아니다. 상판 폭의 두 배보다 길게 좁으면 끝까지 둔다.
    if (wide <= 0 || wide * fine > usual * 2) return 0;
    const across = (list[wide].from + list[wide].to) / 2, along = rows[at(wide)].at;
    return joined([along * dx - across * dz, along * dz + across * dx]) ? wide : 0;
  };
  let first = corner(chain, i => i), last = corner(chain.toReversed(), i => chain.length - 1 - i);
  if (chain.length - first - last < 3) first = last = 0;
  chain.splice(chain.length - last, last); chain.splice(0, first);
  // 연결로가 붙어 폭이 갑자기 달라지는 곳에서는 앞뒤 단면과 함께 겹치는 자리의 가운데를 쓴다.
  const points = chain.map((span, i) => {
    let { from, to } = span;
    for (const other of [chain[i - 1], chain[i + 1]]) if (other && Math.min(to, other.to) > Math.max(from, other.from)) { from = Math.max(from, other.from); to = Math.min(to, other.to); }
    const across = (from + to) / 2, { at } = rows[first + i];
    return [at * dx - across * dz, at * dz + across * dx];
  });
  // 상판을 벗어나지 않는 만큼 멀리 건너뛰며 22m 간격으로 솎는다.
  const inside = (a, b) => {
    const pieces = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2);
    for (let i = 0; i <= pieces; i++) if (!containsPoint({ ring, holes }, [a[0] + (b[0] - a[0]) * i / pieces, a[1] + (b[1] - a[1]) * i / pieces])) return false;
    return true;
  };
  const line = [points[0]], reach = Math.max(1, Math.round(stride / fine));
  for (let i = 0; i < points.length - 1;) {
    let next = Math.min(points.length - 1, i + reach);
    while (next > i + 1 && !inside(points[i], points[next])) next--;
    line.push(points[next]);
    i = next;
  }
  return line;
}

/**
 * 상판의 한쪽 끝에 이음 상판이 둘 이상 나란히 붙으면 가운데 선은 한 이음에만 닿는다. 다른 이음으로 가는 전차는 두 이음 사이의 빈 틈을 건넌다.
 * 그런 끝에서는 이음마다 상판 안쪽 22m의 가운데 선에서 갈라져 들어가는 선을 만들고, 갈라지는 점을 가운데 선에 넣는다. `joins`는 이음의 가운데 선 [[x, z, y], …]이다.
 */
export function twinForks(lines, joins) {
  const tips = joins.flatMap(line => [[line[0], line[1]], [line.at(-1), line.at(-2)]]), made = [];
  for (const { deck, line } of lines) for (const end of [line[0], line.at(-1)]) {
    const here = tips.filter(([tip]) => Math.abs(tip[2] - (end[2] ?? NaN)) < 1 && containsPoint(deck, tip) && Math.hypot(tip[0] - end[0], tip[1] - end[1]) < deck.widthM);
    if (here.length < 2) continue;
    for (const [tip, next] of here) made.push([forkAt(line, ahead(tip, next)), tip]);
  }
  return made;
}

/**
 * 상판의 도중에 옆에서 합류하는 길. 그 끝은 가운데 선에서 몇 m 떨어져 있고, 길 잇기는 한 상판에서 끝나는 길끼리만 곧게 잇는다. 그대로 두면 전차가 상판의 먼 끝까지 가서 가운데 선을 만나 되돌아온다.
 * 길이 향하는 쪽 22m 앞에서 가운데 선과 만나는 이음 [가운데 선의 점, 길 끝]을 만든다. 상판의 끝에서 만나는 것은 `twinForks`와 길 잇기가 맡는다. `ends`는 다른 길과 이어지지 않은 끝 [끝점 [x, z, y], 그 앞의 점] 목록이다.
 * `paved(가운데 선의 점, 길 끝)`이 거짓이면 두 점 사이에 바닥이 없다. 월드컵대교 북쪽은 두 갈래 상판의 사이가 8.5m 비어 있어, 서쪽 갈래에 붙는 연결로를 동쪽 갈래의 선에 이으면 전차가 그 틈으로 떨어진다.
 */
export function sideForks(lines, ends, paved = () => true) {
  const made = [];
  for (const { deck, line } of lines) for (const [tip, next] of ends) {
    if (!(Math.abs(tip[2] - (line[0][2] ?? NaN)) < 1) || [line[0], line.at(-1)].some(end => Math.hypot(tip[0] - end[0], tip[1] - end[1]) < 2 * stride) || !containsPoint(deck, tip)) continue;
    const root = forkAt(line, ahead(tip, next), fine);
    if (paved(root, tip)) made.push([root, tip]);
  }
  return made;
}

/** 선 `lines`의 끝 가운데 다른 선의 점과 만나지 않는 것. `heightAt(선, 끝의 차례)`가 끝점의 높이를 낸다. 끝에 같은 점이 겹쳐 적힌 선이 있어, 방향은 1m 넘게 떨어진 첫 점에서 잰다. */
export function looseEnds(lines, heightAt) {
  const key = ([x, z]) => x.toFixed(1) + ',' + z.toFixed(1), times = new Map(), made = [];
  for (const line of lines) for (const k of new Set(line.map(key))) times.set(k, (times.get(k) ?? 0) + 1);
  for (const line of lines) for (const at of [0, line.length - 1]) {
    const [x, z] = line[at], next = (at ? line.toReversed() : line).find(point => Math.hypot(point[0] - x, point[1] - z) > 1);
    if (next && times.get(key(line[at])) === 1) made.push([[x, z, heightAt(line, at)], next]);
  }
  return made;
}

/** 길이 `tip`에서 끝날 때, 향하던 쪽으로 22m 더 간 자리. */
function ahead(tip, next) {
  const length = Math.hypot(tip[0] - next[0], tip[1] - next[1]);
  return [0, 1].map(k => tip[k] + (tip[k] - next[k]) / length * stride);
}

/** 가운데 선에서 `goal`에 가장 가까운 점. 선의 점이 `snap`보다 가까우면 그 점을 쓰고, 아니면 선에 넣는다. */
function forkAt(line, goal, snap = 0) {
  let best;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((goal[0] - a[0]) * dx + (goal[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    const at = [a[0] + dx * t, a[1] + dz * t, a[2]], gap = Math.hypot(at[0] - goal[0], at[1] - goal[1]);
    if (!best || gap < best.gap) best = { at, gap, i, t };
  }
  const own = [line[best.i - 1], line[best.i]].find((point, k) => best.t === k || Math.hypot(point[0] - best.at[0], point[1] - best.at[1]) < snap);
  if (own) return own;
  line.splice(best.i, 0, best.at);
  return best.at;
}

/** `sideForks`가 만든 이음 [가운데 선의 점, 길 끝]을 다 이은 도로망에 더한다. 이미 있는 이음은 그대로 둔다. */
export function mergeOnDeck({ nodes, edges, floors }, merges) {
  const at = ([x, z, y]) => nodes.findIndex((node, i) => Math.hypot(node[0] - x, node[1] - z) < .1 && floors[i].some(floor => Math.abs(floor - y) < 1));
  for (const [root, tip] of merges) {
    const a = at(root), b = at(tip);
    if (a < 0 || b < 0 || a === b) continue;
    const far = Math.hypot(root[0] - tip[0], root[1] - tip[1]);
    edges[a].set(b, far); edges[b].set(a, far);
  }
}
