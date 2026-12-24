// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 적과 차가 쓰는 길. 작업 스레드가 숫자 배열로 묶어 넘기고, 페이지는 풀지 않고 그대로 읽는다.
// 길목과 구간마다 작은 배열을 만들면 전차가 달리는 동안 버린 메모리가 쌓인다.
const cell = 40;
const near = (x, z) => Math.floor(x / cell) * 65536 + Math.floor(z / cell);
const place = (key, mask) => (Math.imul(key, 0x9e3779b1) >>> 7) & mask;

/** 칸마다 든 번호를 한 줄로 편다. 칸은 처음 나온 차례, 번호는 넣은 차례 그대로다. */
export function packCells(cells) {
  let total = 0;
  for (const list of cells.values()) total += list.length;
  const size = 2 ** Math.ceil(Math.log2(Math.max(2, cells.size * 2))), mask = size - 1;
  const keys = new Float64Array(cells.size), from = new Uint32Array(cells.size + 1), items = new Uint32Array(total), table = new Uint32Array(size);
  let i = 0, at = 0;
  for (const [key, list] of cells) {
    keys[i] = key;
    from[i] = at;
    items.set(list, at);
    at += list.length;
    let slot = place(key, mask);
    while (table[slot]) slot = slot + 1 & mask;
    table[slot] = ++i;
  }
  from[i] = at;
  return { keys, from, items, table };
}

/** `key` 칸의 차례. 없으면 -1이다. */
export function cellAt({ keys, table }, key) {
  const mask = table.length - 1;
  for (let slot = place(key, mask); table[slot]; slot = slot + 1 & mask) if (keys[table[slot] - 1] === key) return table[slot] - 1;
  return -1;
}

/** `nodes` 는 [x, z] 또는 고가 위의 [x, z, 높이], `links` 는 길목 둘과 길이를 셋씩 이은 목록이다. `under` 는 다리 밑을 지나는 구간의 표시다(deck-under.js). */
export function packNetwork({ nodes, links, spawns, under = new Uint8Array(links.length / 3) }) {
  const count = nodes.length, many = links.length / 3;
  const at = new Float64Array(count * 3), first = new Uint32Array(count + 1), next = new Uint32Array(many * 2), metres = new Float64Array(many * 2);
  const ends = new Uint32Array(many * 2), length = new Float64Array(many), high = new Uint8Array(many), cells = new Map(), seen = new Set();
  nodes.forEach(([x, z, y = NaN], i) => { at[i * 3] = x; at[i * 3 + 1] = z; at[i * 3 + 2] = y; });
  for (let i = 0; i < many; i++) { first[links[i * 3] + 1]++; first[links[i * 3 + 1] + 1]++; }
  for (let i = 0; i < count; i++) first[i + 1] += first[i];
  const free = first.slice();
  for (let i = 0; i < many; i++) {
    const a = ends[i * 2] = links[i * 3], b = ends[i * 2 + 1] = links[i * 3 + 1], long = length[i] = links[i * 3 + 2];
    next[free[a]] = b; metres[free[a]++] = long;
    next[free[b]] = a; metres[free[b]++] = long;
    const [ax, az] = nodes[a], [bx, bz] = nodes[b], n = Math.max(1, Math.ceil(long / cell * 2));
    seen.clear();
    for (let k = 0; k <= n; k++) seen.add(near(ax + (bx - ax) * k / n, az + (bz - az) * k / n));
    // 높이가 적힌 길목 둘을 잇는 길은 고가 위의 길이다.
    high[i] = Number(nodes[a].length > 2 && nodes[b].length > 2);
    for (const key of seen) { const list = cells.get(key); if (list) list.push(i); else cells.set(key, [i]); }
  }
  return { count, at, first, next, metres, ends, length, high, under, grid: packCells(cells), spawns };
}

/** 다른 스레드로 넘길 버퍼. */
export function networkBuffers({ grid, spawns, ...arrays }) {
  const found = [];
  for (const part of [arrays, grid, spawns, spawns?.grid]) for (const value of Object.values(part ?? {})) if (ArrayBuffer.isView(value)) found.push(value.buffer);
  return found;
}

/** 묶은 길에 찾는 함수를 붙인다. */
export function roadNetwork(packed) {
  const { at, ends, length, high, under, grid } = packed;
  let best = -1, gap = Infinity, onX = 0, onZ = 0;
  function check(edge, x, z, up, deck) {
    if (Boolean(high[edge]) !== up || deck && under[edge]) return;
    const a = ends[edge * 2] * 3, b = ends[edge * 2 + 1] * 3, ax = at[a], az = at[a + 1], dx = at[b] - ax, dz = at[b + 1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (length[edge] * length[edge] || 1))), away = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (best < 0 || away < gap) { best = edge; gap = away; onX = ax + dx * t; onZ = az + dz * t; }
  }
  return {
    ...packed,
    /** 길목의 자리. 고가 위의 길목에는 높이가 붙는다. */
    point(i) { const y = at[i * 3 + 2]; return y === y ? [at[i * 3], at[i * 3 + 1], y] : [at[i * 3], at[i * 3 + 1]]; },
    /** 점에서 가장 가까운 길 위의 자리. `up` 이면 고가 위의 길에서, 아니면 땅의 길에서 찾는다. `deck` 이면 다리 위라 그 밑을 지나는 길을 뺀다. */
    entry(x, z, up = false, beyond = false, deck = false) {
      best = -1;
      for (let ring = 0; ring < 4 && (best < 0 || gap > (ring - 1) * cell); ring++) for (let u = -ring; u <= ring; u++) for (let v = -ring; v <= ring; v++) {
        if (Math.max(Math.abs(u), Math.abs(v)) !== ring) continue;
        const found = cellAt(grid, near(x + u * cell, z + v * cell));
        if (found >= 0) for (let i = grid.from[found]; i < grid.from[found + 1]; i++) check(grid.items[i], x, z, up, deck);
      }
      if (best < 0 && beyond) for (let i = 0; i < grid.items.length; i++) check(grid.items[i], x, z, up, deck);
      return best < 0 ? undefined : { a: ends[best * 2], b: ends[best * 2 + 1], gap, on: [onX, onZ] };
    },
  };
}

// 이진 힙. 길을 찾을 때마다 비우고 다시 쓴다.
let values = new Float64Array(1024), items = new Uint32Array(1024), filled = 0;
function push(node, value) {
  if (filled === values.length) {
    const more = new Float64Array(filled * 2), wider = new Uint32Array(filled * 2);
    more.set(values); wider.set(items);
    values = more; items = wider;
  }
  let i = filled++;
  for (; i; ) { const up = i - 1 >> 1; if (values[up] <= value) break; values[i] = values[up]; items[i] = items[up]; i = up; }
  values[i] = value; items[i] = node;
}
function pop() {
  const node = items[0], value = values[--filled], last = items[filled];
  let i = 0;
  for (;;) {
    let low = i, least = value;
    for (let k = i * 2 + 1; k <= i * 2 + 2; k++) if (k < filled && values[k] < least) { low = k; least = values[k]; }
    if (low === i) break;
    values[i] = values[low]; items[i] = items[low]; i = low;
  }
  values[i] = value; items[i] = last;
  return node;
}

/** 한 점에서 모든 길목까지의 거리와 돌아갈 길목(이진 힙 다익스트라). `old` 의 배열이 크기에 맞으면 덮어쓴다. `more(add)` 는 전차가 지나온 길처럼 그 점까지의 거리를 아는 다른 출발점을 더하고, 그 출발점에서 시작한 길목은 `via` 에 번호가 남는다. */
export function reachFrom(net, x, z, up, old, deck, more) {
  const start = net.entry(x, z, up, false, deck), { count, at, first, next, metres } = net;
  if (!start && !more) return undefined;
  const room = old?.room?.cost.length >= count ? old.room : { cost: new Float64Array(Math.ceil(count * 1.25)), back: new Int32Array(Math.ceil(count * 1.25)), via: new Int32Array(Math.ceil(count * 1.25)) };
  const cost = room.cost.subarray(0, count).fill(Infinity), back = room.back.subarray(0, count).fill(-1), via = room.via.subarray(0, count).fill(-1);
  filled = 0;
  const add = (from, metres, mark) => {
    for (let i = 0; i < 2; i++) {
      const node = i ? from.b : from.a, d = metres + Math.hypot(at[node * 3] - from.on[0], at[node * 3 + 1] - from.on[1]);
      if (d < cost[node]) { cost[node] = d; via[node] = mark; push(node, d); }
    }
  };
  if (start) add(start, 0, -1);
  more?.(add);
  if (!filled) return undefined;
  while (filled) {
    const value = values[0], node = pop();
    if (value > cost[node]) continue;
    for (let i = first[node]; i < first[node + 1]; i++) {
      const to = next[i], all = value + metres[i];
      if (all < cost[to]) { cost[to] = all; back[to] = node; push(to, all); }
    }
  }
  return { start, cost, back, via, room };
}
