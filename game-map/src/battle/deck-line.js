// 정본: [웨이브](../../../design/BATTLE-CANON.md#웨이브)
// 한강 다리의 상판은 외곽만 있고 차도 선이 없는 것이 많다. 상판의 가운데 선을 차도로 만들어 적이 다리 위에 나오고 따라오게 한다.
import { containsPoint } from '../mapped/polygon-coverage.js';

const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const shortest = 60, step = 2, widest = 100;

/** 점을 지나고 `a`-`b` 에 직각인 선에서 가장 가까운 상판의 한가운데. */
function middle([x, z], a, b, onDeck, reach) {
  const length = gap(a, b), rx = -(b[1] - a[1]) / length, rz = (b[0] - a[0]) / length, at = d => onDeck(x + rx * d, z + rz * d);
  let hit;
  for (let d = 0; d <= reach && hit === undefined; d += step) hit = at(d) ? d : at(-d) ? -d : undefined;
  if (hit === undefined) return undefined;
  let low = hit, high = hit;
  while (at(low - step) && hit - low < widest) low -= step;
  while (at(high + step) && high - hit < widest) high += step;
  return [x + rx * (low + high) / 2, z + rz * (low + high) / 2];
}

/** 곧은 선이 막히거나 상판을 벗어나면(`stays` 가 거짓) 가운데 점을 상판 폭의 한가운데로 옮겨 가며 나눈다. 못 이으면 빈 값이다. */
export function bend(a, b, blocked, onDeck, stays = () => true, depth = 6) {
  const length = gap(a, b), n = Math.max(1, Math.ceil(length / 1.5));
  let bad = false;
  for (let i = 0; i <= n && !bad; i++) bad = blocked(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n);
  if (!bad && stays(a, b)) return [a, b];
  const centre = depth && length > 20 && middle([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], a, b, onDeck, length / 3);
  const first = centre && bend(a, centre, blocked, onDeck, stays, depth - 1), second = first && bend(centre, b, blocked, onDeck, stays, depth - 1);
  return second ? [...first, ...second.slice(1)] : undefined;
}

/** 두 끝을 잇는다. 가운데에 주탑이 선 상판은 `lane`(한쪽 차도의 선)을 지난다. */
function around(from, to, lane, reach) {
  if (!lane) return reach(from, to);
  const way = gap(from, lane[0]) < gap(from, lane.at(-1)) ? lane : lane.toReversed(), before = reach(from, way[0]), after = before && reach(way.at(-1), to);
  return after && [...before, ...way.slice(1, -1), ...after];
}

/** 차도 선이 없는 구간이 60m 넘게 이어지는 상판의 가운데 선. 조각 경계에서 잘린 상판은 번호로 모아 하나로 본다. */
export function deckLines(decks, roads, blocked, stays) {
  const groups = Map.groupBy(decks.filter(deck => !deck.endpoints && deck.id), deck => deck.id.split(':')[0]), out = [];
  for (const parts of groups.values()) {
    // 가운데는 자기 상판에서만 찾는다. 나란한 두 상판을 함께 보면 그 사이의 틈이 가운데가 된다.
    const points = parts.flatMap(part => part.ring), onDeck = (x, z) => parts.some(part => containsPoint(part, [x, z]));
    let a, b, far = shortest;
    for (let i = 0; i < points.length; i++) for (let k = i + 1; k < points.length; k++) { const d = gap(points[i], points[k]); if (d > far) { far = d; a = points[i]; b = points[k]; } }
    if (!a) continue;
    const inward = d => [a[0] + (b[0] - a[0]) * d / far, a[1] + (b[1] - a[1]) * d / far];
    const from = middle(inward(8), a, b, onDeck, 20), to = middle(inward(far - 8), a, b, onDeck, 20), reach = (p, q) => bend(p, q, blocked, onDeck, stays) ?? bend(p, q, blocked, onDeck);
    const line = from && to && around(from, to, parts.find(part => part.lane)?.lane, reach);
    if (!line) continue;
    const widthM = Math.max(...parts.map(part => part.widthM)), beside = [...roads, ...out];
    let bare = 0, most = 0;
    for (let i = 1; i < line.length; i++) for (let k = 0, n = Math.max(1, Math.ceil(gap(line[i - 1], line[i]) / 20)); k < n; k++) {
      const each = gap(line[i - 1], line[i]) / n, p = [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * k / n, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * k / n];
      bare = beside.some(road => road.widthM >= 9 && road.centerlines.some(each => each.some((q, j) => j && near(p, each[j - 1], q) < 12))) ? 0 : bare + each;
      most = Math.max(most, bare);
    }
    if (most > shortest) out.push({ role: 'deck', widthM, centerlines: [line] });
  }
  return out;
}

function near([x, z], [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}
