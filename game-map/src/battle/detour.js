// 정본: [웨이브](../../../design/BATTLE-CANON.md#웨이브)
// 건물에 닿았거나 앞차에 막힌 적이 자기 길로 돌아가는 짧은 우회로. 둘레를 1m 칸으로 나눠 가까운 칸부터 넓혀 간다.
const side = 96, half = side / 2, cells = side * side;
const clearance = .4; // 칸의 가운데가 건물에서 이만큼 떨어져야 지나간다
const most = 120;     // 한 틱에 넓히는 칸 수. 넓은 단지를 한 번에 뒤지면 그 프레임이 늦는다
const berth = 5;      // 다른 지상 적의 가운데에서 이만큼 비켜 간다
const nearby = 1500;  // 앞차를 비켜 갈 때 넓히는 칸 수. 둘레 20m 남짓이다. 더 뒤지면 뒤에서 기다리는 적의 차례가 늦는다
const patience = 5;   // 찾던 적이 이만큼의 틱 동안 묻지 않으면 다음 적이 쓴다
const steps = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** 건물과 물에서 `margin` 만큼 떨어져 지상 적이 지날 수 있는 자리인지. `deck` 이면 상판이나 상판과 높이가 이어지는 땅으로만 다닌다. */
export function clearAt(field, x, z, high, deck, margin) {
  const wet = field.water(x, z) === 1;
  if ((deck || wet) && !field.deckAt(x, z, high + .5) && (wet || Math.abs(field.height(x, z, high + .5) - high) > 1)) return false;
  for (const b of field.cellOf(x, z)) {
    if (b.isDeck || b.over || b.state !== 'intact') continue;
    // 외곽선까지의 거리는 상자가 가까운 건물만 잰다.
    const { box } = b;
    if (x > box[0] - margin && x < box[2] + margin && z > box[1] - margin && z < box[3] + margin && field.gap(b, x, z) < margin) return false;
  }
  return true;
}

/** 찾는 칸은 한 번만 만들어 모든 적이 나눠 쓴다. 한 번에 한 기의 우회로를 여러 틱에 나눠 찾는다. */
export function createDetour(field, enemies) {
  const back = new Int16Array(cells), goal = new Int16Array(cells), queue = new Int16Array(cells), start = half * side + half;
  const others = new Float32Array(3 * 32); // 찾기 시작할 때 둘레에 있던 적의 x, z 와 비켜 갈 거리의 제곱
  const line = Array(32).fill(undefined), heard = new Int32Array(32); // 차례를 기다리는 적과 마지막으로 물은 틱
  let owner, way, asked = -99, worked = -1, west = 0, north = 0, high = 0, deck = false, head = 0, tail = 0, count = 0;
  function open(x, z) {
    for (let k = 0; k < count; k += 3) if ((others[k] - x) ** 2 + (others[k + 1] - z) ** 2 < others[k + 2]) return false;
    return clearAt(field, x, z, high, deck, clearance);
  }
  /** 벽에 붙어 선 자리에서 첫 칸까지. 그 사이가 막히면 첫걸음에 다시 닿는다. */
  function leaves(x, z) {
    for (let t = .25; t < 1; t += .25) for (const b of field.cellOf(x, z)) if (!b.isDeck && !b.over && b.state === 'intact' && field.gap(b, west + half + (x - west - half) * t, north + half + (z - north - half) * t) === 0) return false;
    return true;
  }
  function begin(p, path, from, out) {
    owner = out; way = path;
    out.length = 0;
    back.fill(-2); goal.fill(-1);
    west = p.x - half; north = p.z - half; high = p.y; deck = Boolean(field.deckAt(p.x, p.z, p.y + .5));
    for (let k = Math.min(path.length, from + 400) - 1; k >= from; k--) {
      const i = Math.round(path[k][0] - west), j = Math.round(path[k][1] - north);
      if (i >= 0 && j >= 0 && i < side && j < side) goal[j * side + i] = k;
    }
    count = 0;
    for (const o of enemies) {
      const q = o.root.position, d = Math.hypot(q.x - p.x, q.z - p.z);
      if (q === p || !o.alive || o.kind === 'air' || d > half + berth || Math.abs(q.y - p.y) > 4 || count >= others.length) continue;
      // 이미 붙어 서 있으면 지금보다 가까워지지만 않게 한다.
      others[count++] = q.x; others[count++] = q.z; others[count++] = Math.min(berth, d) ** 2;
    }
    head = tail = 0;
    queue[tail++] = start; back[start] = -1;
  }
  /** 먼저 물은 적부터 찾는다. 못 찾은 적이 곧바로 다시 물어도 기다리던 적이 먼저다. `out` 의 차례면 줄에서 빼고 참을 돌려준다. */
  function mine(out) {
    let kept = 0, found = false;
    for (let k = 0; k < line.length && line[k]; k++) {
      if (line[k] === out) { found = true; heard[k] = field.tick; }
      if (field.tick - heard[k] >= patience) continue;
      line[kept] = line[k]; heard[kept++] = heard[k];
    }
    if (!found && kept < line.length) { line[kept] = out; heard[kept++] = field.tick; }
    const free = worked !== field.tick && (!owner || field.tick - asked >= patience) && line[0] === out;
    if (free) for (let k = 1; k <= kept; k++) { line[k - 1] = line[k]; heard[k - 1] = heard[k]; }
    line.fill(undefined, free ? kept - 1 : kept);
    return free;
  }
  /**
   * `p` 에서 `path` 의 `from` 번째부터의 점 가운데 하나로 가는 길을 `out` 에 x, z 차례로 적는다.
   * 앞차를 비켜 갈 때(`passing`)는 가까운 칸만 본다. 닿은 점의 번호를 돌려준다. 길이 없으면 -1, 아직 찾는 중이거나 다른 적의 차례면 undefined 다.
   */
  return function find(p, path, from, out, passing = false) {
    if (owner === out && field.tick - asked < patience) { if (worked === field.tick) return undefined; }
    else if (!mine(out)) return undefined;
    if (owner !== out || way !== path || field.tick - asked >= patience) begin(p, path, from, out);
    asked = worked = field.tick;
    let end = -1;
    for (let n = 0; n < most && head < tail; n++) {
      const at = queue[head++], i = at % side, j = (at - i) / side;
      if (at !== start && goal[at] >= 0) { end = at; break; }
      for (let s = 0; s < 8; s++) {
        const a = i + steps[s][0], b = j + steps[s][1], next = b * side + a;
        if (a < 0 || b < 0 || a >= side || b >= side || back[next] !== -2) continue;
        // 비스듬히 갈 때는 양옆도 비어야 모서리를 스치지 않는다.
        if (s > 3 && (back[j * side + a] === -3 || back[b * side + i] === -3)) continue;
        if (!open(west + a, north + b) || at === start && !leaves(west + a, north + b)) { back[next] = -3; continue; }
        back[next] = at; queue[tail++] = next;
      }
    }
    if (end < 0) {
      if (head < tail && !(passing && head > nearby)) return undefined;
      owner = undefined;
      return -1;
    }
    owner = undefined;
    // 끝에서 되짚으며 꺾이는 칸만 남긴다.
    let last = 0;
    for (let at = end; at !== start; at = back[at]) {
      const turn = at - back[at];
      if (turn !== last) { out.push(north + Math.floor(at / side), west + at % side); last = turn; }
    }
    out.reverse();
    return goal[end];
  };
}
