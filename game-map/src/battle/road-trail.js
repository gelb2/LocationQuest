// 정본: [웨이브](../../../design/BATTLE-CANON.md#웨이브)
// 우리 전차가 지나온 길. 도로 자료가 끊긴 갈림길이나 도로망이 없는 다리 상판을 전차가 지나가면 적은 이 길로 따라온다.
const size = 96, gap = 12, jump = 60, join = 10, step = 1.5;

export function roadTrail() {
  const x = new Float64Array(size), y = new Float64Array(size), z = new Float64Array(size), run = new Float64Array(size), level = new Uint8Array(size);
  const links = new WeakMap();
  let laid = 0, first = 0;
  const slot = i => i % size;
  const from = () => Math.max(first, laid - size);
  return {
    /** 전차의 자리를 남긴다. 물에 들거나 멀리 옮겨지거나 고가에서 떨어지면 그 앞의 길은 따라올 수 없으므로 버린다. */
    mark(p, at, wet) {
      if (wet) { first = laid; return; }
      if (laid > first) {
        const last = slot(laid - 1), away = Math.hypot(p.x - x[last], p.z - z[last]);
        if (away > jump || y[last] - p.y > 4) first = laid;
        else if (away < gap) return;
        run[slot(laid)] = run[last] + away;
      }
      if (laid === first) run[slot(laid)] = 0;
      x[slot(laid)] = p.x; y[slot(laid)] = p.y; z[slot(laid)] = p.z; level[slot(laid)] = at;
      laid++;
    },
    clear() { first = laid; },
    /**
     * 다닐 수 없게 된 가장 늦은 자리까지 버리고, 버렸으면 참을 돌려준다. 그 뒤로 전차까지 이어진 자취는 남는다.
     * `open(x, z, y, deck)` 은 그 자리를 아직 지날 수 있는지다. `deck` 이면 전차가 상판 위로 지나간 자리다.
     */
    trim(open) {
      for (let i = laid - 1; i > from(); i--) {
        const a = slot(i - 1), b = slot(i), n = Math.max(1, Math.ceil((run[b] - run[a]) / step)), deck = level[a] > 0 && level[b] > 0;
        for (let k = 0; k <= n; k++) {
          const t = k / n;
          if (open(x[a] + (x[b] - x[a]) * t, z[a] + (z[b] - z[a]) * t, y[a] + (y[b] - y[a]) * t, deck)) continue;
          first = i;
          return true;
        }
      }
      return false;
    },
    /** 자취의 점마다 가까운 길과 그 점에서 전차까지의 거리. 찾은 길은 도로망마다 적어 둔다. */
    seeds(net, tank, bridge, viaduct, add) {
      if (laid === first) return;
      let known = links.get(net);
      if (!known) links.set(net, known = { at: new Float64Array(size).fill(-1), found: Array(size) });
      const last = slot(laid - 1), rest = run[last] + Math.hypot(tank.x - x[last], tank.z - z[last]);
      for (let i = from(); i < laid; i++) {
        const k = slot(i);
        if (known.at[k] !== i) { known.at[k] = i; known.found[k] = net.entry(x[k], z[k], level[k] === viaduct, false, level[k] === bridge); }
        const link = known.found[k];
        if (link && link.gap <= join) add(link, rest - run[k] + link.gap, i);
      }
    },
    /** 자취 바로 곁에 있는 적이 들어설 점. */
    near(p) {
      let best = join, found = -1;
      for (let i = from(); i < laid; i++) {
        const k = slot(i), away = Math.hypot(x[k] - p.x, z[k] - p.z);
        if (away < best && Math.abs(y[k] - p.y) < 3) { best = away; found = i; }
      }
      return found;
    },
    metres(i, tank) { const last = slot(laid - 1); return run[last] - run[slot(i)] + Math.hypot(tank.x - x[last], tank.z - z[last]); },
    /** `i` 번째 점부터 전차까지의 길을 `points` 뒤에 잇는다. */
    follow(i, tank, points) {
      for (let k = Math.max(i, from()); k < laid; k++) points.push([x[slot(k)], z[slot(k)]]);
      points.push([tank.x, tank.z]);
      return points;
    },
  };
}
