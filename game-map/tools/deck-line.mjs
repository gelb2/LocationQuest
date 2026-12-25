// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import { containsPoint } from '../src/mapped/polygon-coverage.js';

const fine = 4, stride = 22;
// 갈래의 끝은 비스듬히 잘려 있어 단면 몇 개만큼 먼저 끝나거나 늦게 시작한다. 양 끝에서 이만큼까지는 다리의 끝으로 본다.
const slant = 24;

/**
 * 외곽선만 있는 다리의 가운데 길. 단면을 4m마다 잘라 상판이 이어진 토막으로 나누고, 끊기지 않고 가장 넓게 이어지는 토막의 가운데를 잇는다.
 * 본선과 연결로가 갈라진 단면에서 양 끝의 가운데를 고르면 그 사이의 빈 곳으로 길이 난다.
 */
export function deckLine({ ring, holes = [] }) {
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
  rows.forEach(({ at, spans }, i) => {
    for (const span of spans) {
      span.at = at;
      span.score = span.to - span.from;
      if (!i || at < rows[0].at + slant && !rows[i - 1].spans.some(last => shared(last, span) > 0)) continue;
      const scored = rows[i - 1].spans.map(last => { const width = shared(last, span); return [last, last.score + (width > 0 ? width : width - 1e4)]; });
      [span.last, span.score] = scored.reduce((a, b) => b[1] > a[1] ? b : a);
    }
  });
  if (!rows.length) return [];
  const ends = rows.flatMap(({ at, spans }, i) => at < rows.at(-1).at - slant ? [] : spans.filter(span => !rows[i + 1]?.spans.some(next => shared(span, next) > 0)));
  const chain = [ends.reduce((a, b) => b.score > a.score ? b : a)];
  while (chain[0].last) chain.unshift(chain[0].last);
  // 연결로가 붙어 폭이 갑자기 달라지는 곳에서는 앞뒤 단면과 함께 겹치는 자리의 가운데를 쓴다.
  const points = chain.map((span, i) => {
    let { from, to } = span;
    for (const other of [chain[i - 1], chain[i + 1]]) if (other && Math.min(to, other.to) > Math.max(from, other.from)) { from = Math.max(from, other.from); to = Math.min(to, other.to); }
    const across = (from + to) / 2, { at } = span;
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
