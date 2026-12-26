// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import { floorJoins, land } from '../src/mapped/way-floors.js';

const near = 1.5, reach = 45, known = 100; // 상판 끝에서 안쪽으로 물러나는 거리, 길까지의 거리, 이미 이어진 길로 보는 거리(m).
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** 상판의 가운데 선이 길에 닿지 않고 끝나면 45m 안의 가장 가까운 길에 잇는다. 상판 끝에서 그 길까지 바닥을 밟고 갈 수 있을 때만 잇고, 이미 100m 안에서 이어진 길은 세지 않는다. */
export function leadOff({ nodes, edges, floors }, tip, levels, blocked = () => false) {
  const end = nodes.findIndex((node, i) => edges[i].size === 1 && floors[i].some(floor => floor !== land) && gap(node, tip) < .2);
  if (end < 0) return;
  const own = new Map([[end, 0]]);
  for (const [a, far] of own) for (const [b, length] of edges[a]) if (!own.has(b) && far + length < known) own.set(b, far + length);
  // 끝점은 상판 가장자리에 있으므로 1.5m 안쪽에서 나선다.
  const [[back, length]] = edges[end], from = nodes[end].map((v, i) => v + (nodes[back][i] - v) * Math.min(1, near / length));
  let best, least = reach;
  for (let a = 0; a < nodes.length; a++) for (const b of edges[a].keys()) {
    if (b < a || own.has(a) || own.has(b)) continue;
    const [ax, az] = nodes[a], dx = nodes[b][0] - ax, dz = nodes[b][1] - az;
    const t = Math.max(0, Math.min(1, ((from[0] - ax) * dx + (from[1] - az) * dz) / (dx * dx + dz * dz || 1))), on = [ax + dx * t, az + dz * t], away = gap(from, on);
    if (away >= least) continue;
    const there = levels(...on).filter(({ floor }) => [a, b].some(i => floors[i].some(own => own === floor || Math.abs(own - floor) < 1.5))).map(({ floor }) => floor);
    if (!there.length || !floorJoins(levels, from, on, floors[end], there)) continue;
    if (Array.from({ length: Math.ceil(away) }, (_, i) => i / away).some(k => blocked(from[0] + (on[0] - from[0]) * k, from[1] + (on[1] - from[1]) * k))) continue;
    best = { a, b, on, floor: there.at(-1) }; least = away;
  }
  if (!best) return;
  const at = nodes.push(best.on) - 1, join = (a, b) => { const far = gap(nodes[a], nodes[b]); edges[a].set(b, far); edges[b].set(a, far); };
  floors.push([best.floor]); edges.push(new Map());
  edges[best.a].delete(best.b); edges[best.b].delete(best.a);
  join(best.a, at); join(at, best.b); join(end, at);
}

/** 전차가 `a` 에서 높이 `y` 로 떠나 `b` 까지 곧게 갈 때 닿는 높이. 전투가 바닥을 고르는 방식(battle/ground.js의 height)을 1m마다 따른다: `most` 안쪽으로 높은 상판 가운데 가장 높은 것을 밟고, 없으면 땅을 밟는다. `most` 넘게 떨어지거나 2m 안에서 `most` 넘게 솟는 땅을 만나면 undefined다. 상판 사이의 4m 안쪽 틈은 넘는다. */
function drive(floorsAt, a, b, y, most) {
  const count = Math.max(1, Math.ceil(gap(a, b))), each = gap(a, b) / count, soils = [];
  const treads = i => floorsAt(a[0] + (b[0] - a[0]) * i / count, a[1] + (b[1] - a[1]) * i / count);
  const top = list => Math.max(...list.filter(it => it.floor !== land && y > it.y - most).map(it => it.y));
  // 두 끝은 길목이 가진 바닥으로 안다. 상판의 끝점은 상판 가장자리에 있어 도형 안으로 잡히지 않는다.
  for (let i = 1; i < count; i++) {
    const list = treads(i), deck = top(list), soil = list.at(-1).y;
    if (deck > -Infinity) { y = deck; soils.length = 0; continue; }
    if (!(soil === soil)) continue;
    if (y - soil > most) {
      let over = false;
      for (let k = i + 1; k < count && (k - i) * each <= 4 && !over; k++) over = top(treads(k)) > -Infinity;
      if (!over && (count - i) * each > 4) return undefined;
      continue;
    }
    soils.push(soil);
    if (soil - Math.min(y, ...soils.slice(-1 - Math.ceil(2 / each))) > most) return undefined;
    y = soil;
  }
  return y;
}

/** 한 길목에서 높이가 `most` 넘게 다른 바닥을 서로 다른 길목으로 나누고, 이음은 전차가 양쪽으로 지나갈 수 있는 것만 남긴다. 같은 찻길이어도 오르지 못하는 턱에서는 끊긴다. `floorsAt(x, z)` 는 상판에 가린 땅까지 적은 바닥이다. 끊은 이음을 돌려준다. */
export function partFloors({ nodes, edges, floors }, floorsAt, most) {
  const count = nodes.length, parts = [], cut = [];
  for (let i = 0; i < count; i++) {
    const soil = floorsAt(...nodes[i]).at(-1).y, rows = floors[i].map(floor => ({ floor, y: floor ?? soil })).sort((a, b) => a.y - b.y), groups = [];
    rows.forEach((row, k) => k && row.y - rows[k - 1].y <= most ? groups.at(-1).push(row) : groups.push([row]));
    parts.push(groups.map((own, k) => {
      const kept = own.map(row => row.floor), heights = own.map(row => row.y);
      if (!k) { floors[i] = kept; return [i, heights]; }
      edges.push(new Map()); floors.push(kept);
      return [nodes.push(nodes[i]) - 1, heights];
    }));
  }
  const old = edges.slice(0, count).map(near => [...near]);
  for (let i = 0; i < count; i++) edges[i].clear();
  const goes = (a, b, from, to) => from.some(y => { const end = drive(floorsAt, a, b, y, most); return end !== undefined && to.some(other => !(Math.abs(other - end) > most)); });
  for (let a = 0; a < count; a++) for (const [b, length] of old[a]) {
    if (b < a) continue;
    let kept = false;
    for (const [p, low] of parts[a]) for (const [q, high] of parts[b]) if (goes(nodes[a], nodes[b], low, high) && goes(nodes[b], nodes[a], high, low)) { edges[p].set(q, length); edges[q].set(p, length); kept = true; }
    if (!kept) cut.push([nodes[a], nodes[b], floors[a], floors[b]]);
  }
  return cut;
}
