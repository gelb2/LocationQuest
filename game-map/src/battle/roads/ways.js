// 정본: [웨이브](../../../../design/BATTLE-CANON.md#웨이브)
// 적이 전차까지 가는 길. 도로망의 가장 짧은 길과 전차가 지나온 자취를 잇는다. 찾아 둔 길과 자취를 이 파일만 갖는다.
import { field } from '../../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { reachFrom } from '../road-net.js';
import { roadTrail } from '../road-trail.js';
import { bridge, ground, levelAt, viaduct } from './level.js';

const deckAt = (x, z, y) => field.deckAt(x, z, y);

/** 전차가 지나간 자리를 적이 아직 지날 수 있는지. 물가와 건물은 `moveEnemy` 와 같은 기준이다. */
function passable(x, z, y, deck) {
  if (!field.ready2(x, z)) return true;
  if (!field.deckAt(x, z, y + .5) && (deck || field.water(x, z) === 1)) return false;
  return !field.cellOf(x, z).some(b => !b.isDeck && !b.over && b.state === 'intact' && field.gap(b, x, z) === 0);
}

export function roadWays(nets) {
  const trees = {}, chases = {}, trail = roadTrail(), trace = field.spawnTrace;
  let worn = false;
  /** 전차에서 모든 길목까지의 길. 적의 등장과 추격(`chase`)은 전차가 지나온 길도 도로에 이어 쓴다. */
  function treeOf(kind, chase = false) {
    const kept = chase ? chases : trees, net = nets.of(kind), { x, z } = tankRoot.position, tree = kept[kind], level = levelAt(tankRoot.position, deckAt);
    if (!net) return undefined;
    if (tree && !tree.old && tree.level === level && Math.hypot(tree.x - x, tree.z - z) < 20) return tree;
    const at = trace && performance.now();
    const found = reachFrom(net, x, z, level === viaduct, tree?.found ?? tree?.spare, level === bridge, chase ? add => trail.seeds(net, tankRoot.position, bridge, viaduct, add) : undefined);
    trace?.cost('tree', at);
    return kept[kind] = { x, z, level, found, spare: found ? undefined : tree?.found ?? tree?.spare };
  }
  /** 적의 자리에서 탱크까지의 길. `trailing` 은 이 적이 앞서 전차의 자취를 따랐는지다. 자취와 도로가 나란하면 길을 다시 찾을 때마다 옮겨 다니지 않게, 40m 넘게 짧아질 때만 바꾼다. */
  function route(kind, at, trailing) {
    const { x, z } = at, net = nets.of(kind), tree = treeOf(kind, true)?.found, level = levelAt(at, deckAt), from = net?.entry(x, z, level === viaduct, false, level === bridge);
    // 전차가 지나온 길 바로 곁에 있으면 그 길이 도로보다 가까울 때 그대로 따라간다.
    const beside = trail.near(at), behind = beside < 0 ? Infinity : trail.metres(beside, tankRoot.position);
    const along = () => beside < 0 ? undefined : { points: trail.follow(beside, tankRoot.position, [[x, z]]), metres: behind, trailing: true };
    if (!tree || !from || from.gap > 40) return along();
    const ends = [from.a, from.b].map(node => ({ node, all: tree.cost[node] + Math.hypot(net.at[node * 3] - from.on[0], net.at[node * 3 + 1] - from.on[1]) })).sort((p, q) => p.all - q.all);
    if (behind < ends[0].all + (trailing === undefined ? 0 : trailing ? 40 : -40) || !Number.isFinite(ends[0].all)) return along();
    const points = [[x, z], from.on];
    let last = -1;
    for (let node = ends[0].node; node >= 0; node = tree.back[node]) { points.push(net.point(node)); last = node; }
    // 도로로 가도 곁에 있는 자취의 앞선 자리로 이어지면, 되돌아갔다가 이 자리를 다시 지난다. 바로 자취를 따른다.
    if (tree.via[last] >= 0 && beside >= tree.via[last]) return along();
    if (tree.via[last] >= 0) trail.follow(tree.via[last], tankRoot.position, points);
    else points.push(tree.start.on);
    return { points, metres: ends[0].all, trailing: false };
  }
  return {
    treeOf, route,
    /** 도로망이 바뀌었다. 찾아 둔 길은 다음에 쓸 때 다시 찾는다. */
    renew(kinds) { for (const kind of kinds) for (const kept of [trees[kind], chases[kind]]) if (kept) kept.old = true; },
    /** 다리가 끊기거나 건물이 섰다. 다음 차례에 자취를 살핀다. */
    recheck() { worn = true; },
    clear() { trail.clear(); },
    /** 전차가 선 자리를 자취에 남긴다. */
    mark() {
      const { x, z } = tankRoot.position, level = levelAt(tankRoot.position, deckAt);
      trail.mark(tankRoot.position, level, level === ground && field.water(x, z) === 1);
      if (worn) {
        worn = false;
        // 끊긴 다리와 다시 선 건물 앞까지의 자취를 버린다. 그 자취로 정한 길은 도로로 다시 찾는다.
        if (trail.trim(passable)) for (const name in chases) chases[name].old = true;
      }
    },
    /** 아무 두 곳 사이의 길(자동 조종). */
    routeTo(kind, to) {
      const net = nets.of(kind), tree = treeOf(kind)?.found;
      if (!net || !tree || !Number.isFinite(tree.cost[to])) return undefined;
      const points = [];
      for (let node = to; node >= 0; node = tree.back[node]) points.push(net.point(node));
      points.push(tree.start.on);
      points.reverse();
      return { points, metres: tree.cost[to] };
    },
    entry(kind) {
      const p = tankRoot.position, level = levelAt(p, deckAt);
      return nets.of(kind)?.entry(p.x, p.z, level === viaduct, true, level === bridge);
    },
    reached(kind) { const tree = treeOf(kind)?.found; return tree && { at: nets.of(kind).at, cost: tree.cost }; },
  };
}
