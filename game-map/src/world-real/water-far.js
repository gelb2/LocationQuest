// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 먼 물의 도형. 가까운 물은 삼각형마다 꼭짓점을 따로 적는다. 먼 물의 색인은 값이 같은 꼭짓점을 한 번만 가리키고, 없어도 높이, 물가 거리, 흐름이 그대로인 것을 뺀다. 꼭짓점과 셰이더는 가까운 물의 것을 쓴다.
import { ShaderMaterial } from 'three';
import { giveRooms, room, steps, takeRooms } from './span-ranks.js';

/** 한 번에 바꾸는 칸(m). 조건표의 물의 단위와 같다. */
const block = 64;
/** 뺀 자리에서 봐주는 차이: 높이(m), 물가 거리(m), 흐름(단위 벡터), 물가 선에서 벗어난 거리(m), 삼각형의 가장 작은 넓이(㎡).
 * 물의 셰이더는 흐름에 시각을 곱해(1초에 1.1m) 줄무늬의 자리를 정하므로 흐름의 차이는 시간이 갈수록 커진다. 이 값이면 한 시간 뒤에도 4cm다. */
const slack = { height: .06, bank: .05, flow: 1e-5, line: .002, area: .01 };
/** 한 꼭짓점을 둘러싼 삼각형의 상한과, 한 걸음에 읽는 삼각형 수. */
const around = 24, bulk = 4000;

const paints = new WeakMap();
/** 물의 재질에 먼 물의 재질을 붙인다. 셰이더 글과 값 묶음이 같은 객체라 프로그램이 늘지 않고, 거울과 빛과 시각도 함께 바뀐다. */
export function paintFarWater(material) {
  const { uniforms, vertexShader, fragmentShader, defines, lights, clipping, side } = material;
  const own = new ShaderMaterial({ name: 'Impostor water', uniforms, vertexShader, fragmentShader, defines, lights, clipping, side });
  material.addEventListener('dispose', () => own.dispose());
  paints.set(material, { kind: 'water', refresh() {}, fades: () => false, pick: () => own });
}
export const farWaterOf = material => paints.get(material);

/** 칸으로 나눈 물(part-spans.js)의 `spans` 뒤에 먼 물의 구간을 잇는다. `spans.far` 의 `from` 은 먼 구간이 시작하는 번호, `of` 는 가까운 칸마다 저를 대신하는 먼 구간, `on` 은 이번에 고른 먼 구간이다.
 * 셰이더가 셈할 꼭짓점이 하나도 줄지 않는 칸에는 먼 구간을 만들지 않는다. */
export function* farWaterSteps(geometry, spans) {
  const { bankDistance, current } = geometry.attributes;
  if (!bankDistance || !current) return;
  const store = takeRooms();
  try { yield* thinSteps(geometry, spans, store); } finally { giveRooms(store); }
}

// 꼭짓점 하나를 빼는 동안만 쓰는 자리. 그 사이에는 쉬지 않는다.
const nodes = new Int32Array(around), path = new Int32Array(around + 1), order = new Int32Array(around);
const pins = [], places = [], found = { at: -1 };
/** 두 상자(서, 북, 동, 남)를 함께 감싸는 상자. */
const joined = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];

function* thinSteps(geometry, spans, store) {
  const { position: { array: P }, bankDistance: { array: B }, current: { array: C } } = geometry.attributes, near = geometry.index.array, total = near.length, n = B.length, tris = total / 3;
  const take = (name, Type, length) => room('water ' + name, Type, length, store), blank = (name, Type, length, value) => take(name, Type, length).fill(value, 0, length);
  let size = 1024;
  while (size < n * 2) size *= 2;
  const mask = size - 1, table = blank('table', Uint32Array, size, 0), tri = take('tri', Uint32Array, total), fixed = blank('fixed', Uint8Array, n, 0), hung = blank('hung', Uint8Array, n, 0), home = blank('home', Int32Array, n, -1);
  const upright = take('upright', Uint8Array, tris), dead = blank('dead', Uint8Array, tris, 0), head = blank('head', Int32Array, n, -1), next = take('next', Int32Array, total);
  // 원래 변의 가운데와 뺀 꼭짓점. 도형을 바꿀 때마다 그 자리의 값이 원래와 같은지 다시 본다.
  const pinHead = blank('pinHead', Int32Array, tris, -1), pinNext = take('pinNext', Int32Array, total + n), pinA = take('pinA', Uint32Array, total + n), pinB = take('pinB', Uint32Array, total + n), thin = take('thin', Uint32Array, total);
  const drops = [];
  let pinned = 0;
  const cross = (a, b, c) => (P[b * 3] - P[a * 3]) * (P[c * 3 + 1] - P[a * 3 + 1]) - (P[b * 3 + 1] - P[a * 3 + 1]) * (P[c * 3] - P[a * 3]);
  const together = (u, v) => P[u * 3] === P[v * 3] && P[u * 3 + 1] === P[v * 3 + 1];
  const alike = (u, v) => P[u * 3 + 2] === P[v * 3 + 2] && B[u] === B[v] && C[u * 2] === C[v * 2] && C[u * 2 + 1] === C[v * 2 + 1];

  /** 값이 모두 같은 꼭짓점을 한 번호로 부른다. 같은 자리에 장막이나 다른 물이 닿은 꼭짓점은 빼지 않는다. */
  function weld(v, curtain) {
    const mixed = Math.imul(P[v * 3] * 256 | 0, 0x9e3779b1) ^ Math.imul(P[v * 3 + 1] * 256 | 0, 0x85ebca6b);
    let slot = (mixed ^ mixed >>> 15) & mask, met = false, known = false;
    for (; table[slot]; slot = slot + 1 & mask) {
      const u = table[slot] - 1;
      if (!together(u, v)) continue;
      if (!curtain && !hung[u] && alike(u, v)) return u;
      fixed[u] = 1; met = true;
      if (hung[u]) known = true;
    }
    if (curtain && known) return v;
    table[slot] = v + 1; hung[v] = curtain ? 1 : 0; if (met) fixed[v] = 1;
    return v;
  }
  function read(t, end) {
    for (; t < end; t++) {
      const a = near[t * 3], b = near[t * 3 + 1], c = near[t * 3 + 2], curtain = cross(a, b, c) === 0;
      upright[t] = curtain ? 1 : 0;
      tri[t * 3] = weld(a, curtain); tri[t * 3 + 1] = weld(b, curtain); tri[t * 3 + 2] = weld(c, curtain);
      if (!curtain) continue;
      const far = together(a, b) ? c : b, k = drops.length;
      if (!k || !(together(drops[k - 2], a) && together(drops[k - 1], far) || together(drops[k - 2], far) && together(drops[k - 1], a))) drops.push(a, far);
    }
  }
  for (let t = 0; t < tris; t += bulk) { read(t, Math.min(tris, t + bulk)); yield; }

  const blocks = new Map();
  for (let i = 0; i < spans.count; i++) {
    const v = near[spans.start[i]], key = Math.floor(P[v * 3] / block) * 4096 + Math.floor(-P[v * 3 + 1] / block);
    let one = blocks.get(key);
    if (!one) blocks.set(key, one = { number: blocks.size, cells: [], own: [], box: [Infinity, Infinity, -Infinity, -Infinity] });
    one.cells.push(i);
    one.box = joined(one.box, [0, 2, 3, 5].map(k => spans.boxes[i * 6 + k]));
  }
  const spanEnd = i => (spans.start[i] + spans.sizes[i * steps]) / 3, lots = [...blocks.values()];
  let done = 0;
  // 64m 금에 걸친 작은 물을 한 도형으로 잇는다. 꼭짓점을 함께 쓰고, 합친 상자의 두 변이 64m를 넘지 않는 칸끼리만 잇는다.
  const pairs = new Set(), parent = lots.map((_, i) => i), rootOf = i => { while (parent[i] !== i) i = parent[i]; return i; };
  function meet(number, t, end) {
    for (; t < end; t++) if (!upright[t]) for (let k = 0; k < 3; k++) {
      const v = tri[t * 3 + k], first = home[v];
      if (first < 0) home[v] = number; else if (first !== number) pairs.add(first * lots.length + number);
    }
  }
  for (const { number, cells } of lots) for (const i of cells) {
    meet(number, spans.start[i] / 3, spanEnd(i));
    if ((done += spans.sizes[i * steps]) > bulk * 3) { done = 0; yield; }
  }
  for (const pair of pairs) {
    const a = rootOf(Math.floor(pair / lots.length)), b = rootOf(pair % lots.length), box = joined(lots[a].box, lots[b].box);
    if (a === b || Math.max(box[2] - box[0], box[3] - box[1]) > block) continue;
    lots[a].box = box; lots[a].cells.push(...lots[b].cells); lots[b].cells = []; parent[b] = a;
  }
  home.fill(-1, 0, n);
  /** 따로 바뀌는 두 도형이 함께 쓰는 꼭짓점은 빼지 않는다. 한쪽만 먼 도형이어도 변이 맞는다. */
  function settle({ number, own }, t, end) {
    for (; t < end; t++) if (!upright[t]) for (let k = 0; k < 3; k++) {
      const node = t * 3 + k, v = tri[node], w = tri[t * 3 + (k + 1) % 3];
      if (home[v] < 0) { home[v] = number; own.push(v); } else if (home[v] !== number) fixed[v] = 1;
      next[node] = head[v]; head[v] = node;
      if (v < w) pin(t, pinned++, v, w);
    }
  }
  function pin(t, p, a, b) { pinA[p] = a; pinB[p] = b; pinNext[p] = pinHead[t]; pinHead[t] = p; }
  done = 0;
  for (const one of lots) for (const i of one.cells) {
    settle(one, spans.start[i] / 3, spanEnd(i));
    if ((done += spans.sizes[i * steps]) > bulk * 3) { done = 0; yield; }
  }

  /** 꼭짓점 `v` 가 `a`-`b` 를 이은 선 위에 있는가. */
  function between(v, a, b, room) {
    const dx = P[b * 3] - P[a * 3], dz = P[b * 3 + 1] - P[a * 3 + 1], long = dx * dx + dz * dz, x = P[v * 3] - P[a * 3], z = P[v * 3 + 1] - P[a * 3 + 1], along = x * dx + z * dz;
    return long > 0 && along >= 0 && along <= long && Math.abs(x * dz - z * dx) <= room * Math.sqrt(long);
  }
  function onDrop(v) { for (let k = 0; k < drops.length; k += 2) if (between(v, drops[k], drops[k + 1], .05)) return true; return false; }

  /** 자리 `p` 가 새 삼각형들 가운데 어디에 드는지 찾고 값이 원래와 같은지 본다. */
  function fits(p, u, count) {
    const a = pinA[p], b = pinB[p], x = (P[a * 3] + P[b * 3]) / 2, y = (P[a * 3 + 1] + P[b * 3 + 1]) / 2;
    let best = -Infinity, wu = 0, ws = 0, wt = 0, s0 = 0, t0 = 0;
    for (let i = 0; i < count; i++) {
      const node = nodes[i], t = node - node % 3, s = tri[t + (node + 1) % 3], e = tri[t + (node + 2) % 3];
      if (s === u || e === u) continue;
      const ux = P[u * 3] - x, uy = P[u * 3 + 1] - y, sx = P[s * 3] - x, sy = P[s * 3 + 1] - y, ex = P[e * 3] - x, ey = P[e * 3 + 1] - y, whole = cross(u, s, e), sign = Math.sign(whole);
      const fu = sx * ey - sy * ex, fs = ex * uy - ey * ux, ft = ux * sy - uy * sx;
      const inside = Math.min(fu * sign / Math.hypot(ex - sx, ey - sy), fs * sign / Math.hypot(ux - ex, uy - ey), ft * sign / Math.hypot(sx - ux, sy - uy));
      if (inside <= best) continue;
      best = inside; found.at = node; wu = fu / whole; ws = fs / whole; wt = ft / whole; s0 = s; t0 = e;
    }
    if (best < -slack.line * 2) return false;
    const mixed = (array, wide, at) => array[u * wide + at] * wu + array[s0 * wide + at] * ws + array[t0 * wide + at] * wt, first = (array, wide, at) => (array[a * wide + at] + array[b * wide + at]) / 2;
    return Math.abs(mixed(P, 3, 2) - first(P, 3, 2)) <= slack.height && Math.abs(mixed(B, 1, 0) - first(B, 1, 0)) <= slack.bank
      && Math.abs(mixed(C, 2, 0) - first(C, 2, 0)) <= slack.flow && Math.abs(mixed(C, 2, 1) - first(C, 2, 1)) <= slack.flow;
  }

  /** 둘러싼 꼭짓점을 차례대로 `path` 에 적는다. 물가의 꼭짓점이면 2, 안쪽이면 1, 한 바퀴로 이어지지 않으면 0 이다. */
  function walk(count) {
    const from = i => tri[nodes[i] - nodes[i] % 3 + (nodes[i] + 1) % 3], to = i => tri[nodes[i] - nodes[i] % 3 + (nodes[i] + 2) % 3];
    let start = -1;
    for (let i = 0; i < count; i++) {
      let led = false;
      for (let k = 0; k < count && !led; k++) led = to(k) === from(i);
      if (!led) { if (start >= 0) return 0; start = i; }
    }
    const open = start >= 0;
    let at = open ? start : 0;
    order.fill(0, 0, count);
    for (let k = 0; k < count; k++) {
      if (at < 0 || order[at]) return 0;
      order[at] = 1; path[k] = from(at);
      const end = to(at);
      path[k + 1] = end;
      at = -1;
      for (let i = 0; i < count && at < 0; i++) if (from(i) === end) at = i;
    }
    if (open) return at < 0 ? 2 : 0;
    return path[count] === path[0] ? 1 : 0;
  }

  /** 꼭짓점 `v` 를 이웃으로 옮겨 삼각형을 줄인다. 뒤집히거나 값이 달라지면 그대로 둔다. */
  function drop(v) {
    let count = 0;
    for (let node = head[v]; node >= 0; node = next[node]) {
      if (dead[(node - node % 3) / 3]) continue;
      if (count === around) return false;
      nodes[count++] = node;
    }
    if (count < 2) return false;
    const kind = walk(count);
    if (!kind) return false;
    if (kind === 2 && (!between(v, path[0], path[count], slack.line) || onDrop(v))) return false;
    pins.length = 0;
    for (let i = 0; i < count; i++) for (let p = pinHead[(nodes[i] - nodes[i] % 3) / 3]; p >= 0; p = pinNext[p]) pins.push(p);
    // 뺄 꼭짓점의 자리도 본다. 빼지 못하면 번호를 돌려준다.
    pinA[pinned] = pinB[pinned] = v; pins.push(pinned);
    for (let k = 0; k <= (kind === 2 ? count : count - 1); k += kind === 2 ? count : 1) {
      const u = path[k];
      let good = true;
      for (let i = 0; i < count && good; i++) {
        const node = nodes[i], t = node - node % 3, a = tri[t + (node + 1) % 3], b = tri[t + (node + 2) % 3];
        if (a !== u && b !== u) good = cross(u, a, b) * Math.sign(cross(v, a, b)) > slack.area * 2;
      }
      places.length = 0;
      for (let i = 0; i < pins.length && good; i++) { good = fits(pins[i], u, count); places.push(found.at); }
      if (!good) continue;
      for (let i = 0; i < count; i++) {
        const node = nodes[i], t = node - node % 3;
        pinHead[t / 3] = -1;
        if (tri[t + (node + 1) % 3] === u || tri[t + (node + 2) % 3] === u) { dead[t / 3] = 1; continue; }
        tri[node] = u; next[node] = head[u]; head[u] = node;
      }
      pinned++;
      for (let i = 0; i < pins.length; i++) { const t = (places[i] - places[i] % 3) / 3; pinNext[pins[i]] = pinHead[t]; pinHead[t] = pins[i]; }
      head[v] = -1; fixed[v] = 1;
      return true;
    }
    return false;
  }

  const { count } = spans, of = new Uint16Array(count).fill(65535), starts = [], counts = [], boxes = [];
  let used = 0;
  for (const { number, cells, own } of lots) {
    if (!cells.length) continue;
    for (let turn = 0, some = true; some && turn < 6; turn++) {
      some = false;
      for (const v of own) if (!fixed[v] && drop(v)) some = true;
      yield;
    }
    const from = used, box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    // 셰이더가 셈할 꼭짓점의 수. 가까운 도형은 귀퉁이마다 하나이고, 먼 도형은 `home` 에 표시한 것을 다시 세지 않는다.
    let before = 0, after = 0;
    const seen = -2 - number;
    for (const i of cells) for (let t = spans.start[i] / 3; t < spanEnd(i); t++) {
      before += 3;
      if (dead[t]) continue;
      for (let k = 0; k < 3; k++) {
        const v = thin[used++] = upright[t] ? near[t * 3 + k] : tri[t * 3 + k], x = P[v * 3], y = P[v * 3 + 2], z = -P[v * 3 + 1];
        if (upright[t]) after++; else if (home[v] !== seen) { home[v] = seen; after++; }
        box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.min(box[2], z);
        box[3] = Math.max(box[3], x); box[4] = Math.max(box[4], y); box[5] = Math.max(box[5], z);
      }
    }
    if (after >= before) { used = from; continue; }
    for (const i of cells) of[i] = starts.length;
    starts.push(total + from); counts.push(used - from); boxes.push(...box);
  }
  if (!starts.length) return;
  const all = count + starts.length, start = new Uint32Array(all), sizes = new Uint32Array(all * steps), around6 = new Float32Array(all * 6), index = new near.constructor(total + used);
  start.set(spans.start); start.set(starts, count);
  sizes.set(spans.sizes);
  for (let i = 0; i < counts.length; i++) sizes[(count + i) * steps] = counts[i];
  around6.set(spans.boxes); around6.set(boxes, count * 6);
  index.set(near); index.set(thin.subarray(0, used), total);
  geometry.index.array = index; geometry.index.count = index.length;
  // 구간을 고르지 않고 통째로 그리는 길에서는 가까운 물만 나온다.
  geometry.setDrawRange(0, total);
  Object.assign(spans, { count: all, start, sizes, boxes: around6, drawn: total, far: { from: count, of, on: new Uint8Array(starts.length) } });
}
