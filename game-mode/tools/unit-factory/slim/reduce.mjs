// 정본: [적 기종과 3면도](../../../../design/BATTLE-CANON.md#적-기종과-3면도) · 안내: [줄인 모형](../../../README.md#줄인-모형)
// 두 정점을 한 자리로 모으고, 안 보이는 면과 작은 덩이를 뺀다. 이어지지 않은 정점도 가까우면 모은다.
import { cross } from './soup.mjs';
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export function reducer(soup, kept, share, cover, { turned = .2, least = .3, gap = 0, plain = false } = {}) {
  const { pos, bin } = soup, spots = [], home = [], known = new Map(), tris = [], touching = [], planes = [], weight = [];
  const spotOf = (t, k) => { const at = t * 9 + k * 3, key = bin[t] + '|' + Math.round(pos[at] * 1e4) + ',' + Math.round(pos[at + 1] * 1e4) + ',' + Math.round(pos[at + 2] * 1e4); let s = known.get(key); if (s === undefined) { known.set(key, s = spots.length); spots.push([pos[at], pos[at + 1], pos[at + 2]]); home.push(bin[t]); touching.push(new Set()); planes.push([]); } return s; };
  const face = (a, b, c) => cross(sub(b, a), sub(c, a));
  const geo = at => { const q = new Float64Array(9); for (let k = 0; k < 3; k++) for (let i = 0; i < 3; i++) q[k * 3 + i] = spots[at[k]][i]; return q; };
  for (const t of kept) {
    const at = [0, 1, 2].map(k => spotOf(t, k)); if (at[0] === at[1] || at[1] === at[2] || at[0] === at[2]) continue;
    const f = face(...at.map(s => spots[s])), l = Math.hypot(...f); if (l < 1e-10) continue;
    for (const s of at) touching[s].add(tris.length);
    const q = geo(at); cover.draw(bin[t], q, 1);
    tris.push({ at, bin: bin[t], first: f.map(v => v / l), area: l / 2, share: share[t], from: t, on: true, q });
  }
  const lean = (s, n, d) => { for (const p of planes[s]) if (dot(p, n) > .9999 && Math.abs(p[3] - d) < 1e-4) return; planes[s].push([n[0], n[1], n[2], d]); };
  const edges = new Map();
  for (const { at, first } of tris) for (let k = 0; k < 3; k++) { const a = at[k], b = at[(k + 1) % 3], key = Math.min(a, b) + ':' + Math.max(a, b); lean(a, first, dot(first, spots[a])); if (edges.has(key)) edges.get(key).alone = false; else edges.set(key, { a, b, first, alone: true }); }
  for (const { a, b, first, alone } of edges.values()) if (alone) { const wall = cross(sub(spots[b], spots[a]), first), l = Math.hypot(...wall) || 1, side = wall.map(v => v / l); for (const s of [a, b]) lean(s, side, dot(side, spots[s])); }
  for (let s = 0; s < spots.length; s++) { let seen = 0, area = 0; for (const t of touching[s]) { seen += tris[t].share * tris[t].area; area += tris[t].area; } weight.push(Math.min(1, Math.max(least, seen / (area || 1)))); }
  const off = (s, p) => { let most = 0; for (const e of planes[s]) { const away = Math.abs(dot(e, p) - e[3]); if (away > most) most = away; } return most * weight[s]; };
  const around = s => { const near = new Set(); for (const t of touching[s]) for (const e of tris[t].at) if (e !== s) near.add(e); return near; };
  const stamp = new Int32Array(spots.length);
  let left = tris.length;
  function kill(t) { const tri = tris[t]; if (!tri.on) return; tri.on = false; left--; for (const s of tri.at) touching[s].delete(t); }
  /** a 와 b 를 p 로 모은다. */
  function gather(a, b, p, limit) {
    const out = [], into = [], moved = [], gone = [], same = new Set();
    const keepA = spots[a]; spots[a] = p;
    let ok = true;
    for (const t of new Set([...touching[a], ...touching[b]])) {
      const tri = tris[t], at = tri.at.map(s => s === b ? a : s); out.push([tri.bin, tri.q]);
      if (at[0] === at[1] || at[1] === at[2] || at[0] === at[2]) { gone.push(t); continue; }
      const f = face(...at.map(s => spots[s])), l = Math.hypot(...f);
      if (l < 1e-9) { gone.push(t); continue; }
      if (dot(f, tri.first) / l < turned) { ok = false; break; }
      const least = Math.min(...at), i = at.indexOf(least), key = [at[i], at[(i + 1) % 3], at[(i + 2) % 3]].join(); if (same.has(key)) { gone.push(t); continue; } same.add(key);
      const q = geo(at); into.push([tri.bin, q]); moved.push([t, at, q]);
    }
    if (!ok || !cover.swap(out, into, limit)) { spots[a] = keepA; return false; }
    for (const t of gone) kill(t);
    for (const [t, at, q] of moved) { tris[t].at = at; tris[t].q = q; touching[b].delete(t); touching[a].add(t); }
    weight[a] = Math.max(weight[a], weight[b]);
    for (const [x, y, z, d] of planes[b]) lean(a, [x, y, z], d);
    return true;
  }
  /** 두 정점에 모인 면들에 가장 가까운 자리. 둥근 것은 본래 모양의 바깥으로 나가 안팎의 어긋남이 고르게 나뉜다. */
  function best(a, b, mid) {
    const pull = .02; let m = [pull, 0, 0, pull, 0, pull], r = mid.map(v => v * pull);
    for (const s of [a, b]) for (const [x, y, z, d] of planes[s]) { const w = weight[s] ** 2; m[0] += w * x * x; m[1] += w * x * y; m[2] += w * x * z; m[3] += w * y * y; m[4] += w * y * z; m[5] += w * z * z; r[0] += w * x * d; r[1] += w * y * d; r[2] += w * z * d; }
    const [A, B, C, D, E, F] = m, c0 = D * F - E * E, c1 = C * E - B * F, c2 = B * E - C * D, det = A * c0 + B * c1 + C * c2; if (Math.abs(det) < 1e-12) return;
    const p = [(c0 * r[0] + c1 * r[1] + c2 * r[2]) / det, (c1 * r[0] + (A * F - C * C) * r[1] + (B * C - A * E) * r[2]) / det, (c2 * r[0] + (B * C - A * E) * r[1] + (A * D - B * B) * r[2]) / det];
    return far(p, mid) < 1.5 * far(spots[a], spots[b]) + .02 ? p : undefined;
  }
  const placesOf = (a, b) => { const A = spots[a], B = spots[b], mid = A.map((v, i) => (v + B[i]) / 2), list = [A, B, mid], p = best(a, b, mid); if (p) list.push(p); return list.map(p => [Math.max(off(a, p), off(b, p)), p]).sort((x, y) => x[0] - y[0]); };
  function squeeze(reach, most = 0) {
    const heap = [], push = j => { let i = heap.push(j) - 1; while (i) { const p = i - 1 >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let i = 0; ;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[i][0] <= heap[k][0]) break; [heap[i], heap[k]] = [heap[k], heap[i]]; i = k; } } return top; };
    const offer = (a, b) => { const places = placesOf(a, b); if (places[0][0] <= reach) push([places[0][0] + 1e-3 * far(spots[a], spots[b]), a, b, stamp[a], stamp[b], places]); };
    const cell = gap || 1, grid = new Map(), keyOf = (s, x, y, z) => home[s] + '|' + (Math.floor(spots[s][0] / cell) + x) + ',' + (Math.floor(spots[s][1] / cell) + y) + ',' + (Math.floor(spots[s][2] / cell) + z);
    const place = s => { const k = keyOf(s, 0, 0, 0); if (!grid.has(k)) grid.set(k, new Set()); grid.get(k).add(s); };
    if (gap) for (let s = 0; s < spots.length; s++) if (touching[s].size) place(s);
    const mates = s => { const out = around(s); if (gap) for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const o of grid.get(keyOf(s, x, y, z)) ?? []) if (o !== s && touching[o].size && far(spots[o], spots[s]) < gap) out.add(o); return out; };
    for (let a = 0; a < spots.length; a++) if (touching[a].size) for (const b of mates(a)) if (a < b) offer(a, b);
    while (heap.length && left > most) {
      const [, a, b, x, y, places] = pop(); if (stamp[a] !== x || stamp[b] !== y || !touching[a].size || !touching[b].size ) continue;
      if (gap) grid.get(keyOf(a, 0, 0, 0))?.delete(a);
      const done = places.some(([away, p]) => away <= reach && gather(a, b, p));
      if (gap) place(a);
      if (!done) continue;
      stamp[a]++; stamp[b]++;
      const ring = around(a); for (const s of ring) stamp[s]++;
      for (const s of [a, ...ring]) for (const w of mates(s)) if (w !== s) offer(Math.min(s, w), Math.max(s, w));
    }
    return left;
  }
  /** 정점을 조금씩 옮겨 기준의 윤곽에 맞춘다. `steps` 는 옮겨 볼 거리(m), `room` 은 처음 면에서 벗어나도 되는 거리다. */
  function polish(steps, room) {
    let moved = 0;
    for (const step of steps) for (let s = 0; s < spots.length; s++) if (touching[s].size) {
      const own = [...touching[s]], out = own.map(t => [tris[t].bin, tris[t].q]);
      let n = [0, 0, 0]; for (const t of own) n = n.map((v, i) => v + tris[t].first[i] * tris[t].area); const l = Math.hypot(...n) || 1; n = n.map(v => v / l);
      for (const way of turns(n)) {
        const keep = spots[s], p = keep.map((v, i) => v + way[i] * step);
        if (off(s, p) > room) continue;
        spots[s] = p;
        const list = own.map(t => geo(tris[t].at));
        if (own.some((t, i) => { const q = list[i], f = face([q[0], q[1], q[2]], [q[3], q[4], q[5]], [q[6], q[7], q[8]]), l = Math.hypot(...f); return l < 1e-9 || dot(f, tris[t].first) / l < turned; }) || !cover.better(out, own.map((t, i) => [tris[t].bin, list[i]]))) { spots[s] = keep; continue; }
        own.forEach((t, i) => { tris[t].q = list[i]; out[i][1] = list[i]; }); moved++; stamp[s]++;
      }
    }
    return moved;
  }
  /** 정점을 옮겨 볼 방향. `plain` 이면 면의 앞뒤로만 옮긴다. */
  const turns = n => plain ? [n, n.map(v => -v)] : [n, n.map(v => -v), [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const normalOf = s => { let n = [0, 0, 0]; for (const t of touching[s]) n = n.map((v, i) => v + tris[t].first[i] * tris[t].area); const l = Math.hypot(...n) || 1; return n.map(v => v / l); };
  /** 정점 하나를 옮겨 어긋난 칸을 줄인다. 옮겼으면 참. */
  function nudge(s, step, room, hot) {
    const own = [...touching[s]], out = own.map(t => [tris[t].bin, tris[t].q]), n = normalOf(s);
    for (const way of [n, n.map(v => -v), [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const keep = spots[s], p = keep.map((v, i) => v + way[i] * step);
      if (off(s, p) > room) continue;
      spots[s] = p;
      const list = own.map(t => geo(tris[t].at));
      if (own.some((t, i) => { const q = list[i], f = face([q[0], q[1], q[2]], [q[3], q[4], q[5]], [q[6], q[7], q[8]]), l = Math.hypot(...f); return l < 1e-9 || dot(f, tris[t].first) / l < turned; }) || !cover.better(out, own.map((t, i) => [tris[t].bin, list[i]]), hot)) { spots[s] = keep; continue; }
      own.forEach((t, i) => { tris[t].q = list[i]; }); return true;
    }
    return false;
  }
  /** 어긋남을 조금 넘기더라도 모아 본 뒤 둘레의 정점을 옮겨 되돌린다. 되돌리지 못하면 없던 일로 한다. `slip` 은 잠깐 넘겨도 되는 칸이다. */
  function force(reach, room, steps, slip) {
    const list = [], once = new Set();
    for (let a = 0; a < spots.length; a++) if (touching[a].size) for (const b of around(a)) if (a < b) { const places = placesOf(a, b); if (places[0][0] <= reach) list.push([places[0][0], a, b, places]); }
    list.sort((x, y) => x[0] - y[0]);
    let done = 0;
    for (const [, a, b] of list) {
      if (once.has(a) || once.has(b) || !touching[a].size || !touching[b].size || !around(a).has(b)) continue;
      const places = placesOf(a, b); if (places[0][0] > reach) continue;
      const before = cover.bad, base = cover.views.map(v => v.bad), ring = [a, ...around(a), ...around(b)].filter((s, i, all) => s !== b && all.indexOf(s) === i), near = new Set([a, b, ...ring].flatMap(s => [...touching[s]]));
      const kept = [...near].map(t => [t, tris[t].at, tris[t].q]), held = [a, b, ...ring].map(s => [s, spots[s]]), planesA = planes[a], weightA = weight[a];
      planes[a] = [...planesA];
      if (!places.some(([away, p]) => away <= reach && gather(a, b, p, before + slip))) { planes[a] = planesA; continue; }
      for (const step of steps) for (const s of ring) { if (cover.bad <= before) break; if (touching[s].size) while (cover.bad > before && nudge(s, step, room, cover.views.filter((v, i) => v.bad > base[i]))); }
      if (cover.bad <= before) { done++; once.add(a); for (const s of around(a)) { stamp[s]++; } continue; }
      // 없던 일로
      const out = kept.filter(([t]) => tris[t].on).map(([t]) => [tris[t].bin, tris[t].q]);
      cover.swap(out, kept.map(([t, , q]) => [tris[t].bin, q]), Infinity);
      for (const [t] of kept) if (tris[t].on) for (const s of tris[t].at) touching[s].delete(t); else { tris[t].on = true; left++; }
      for (const [t, at, q] of kept) { tris[t].at = at; tris[t].q = q; for (const s of at) touching[s].add(t); }
      for (const [s, p] of held) spots[s] = p;
      planes[a] = planesA; weight[a] = weightA;
    }
    return done;
  }
  function lumps() {
    const mark = new Int32Array(spots.length).fill(-1), out = [];
    for (let s = 0; s < spots.length; s++) if (mark[s] < 0 && touching[s].size) { const own = new Set(), line = [s]; mark[s] = out.length; while (line.length) { const a = line.pop(); for (const t of touching[a]) { own.add(t); for (const b of tris[t].at) if (mark[b] < 0) { mark[b] = out.length; line.push(b); } } } out.push([...own]); }
    return out;
  }
  function drop(list) { if (!cover.swap(list.map(t => [tris[t].bin, tris[t].q]), [])) return false; for (const t of list) kill(t); return true; }
  function now() { const ids = []; tris.forEach((t, i) => { if (t.on) ids.push(i); }); const n = ids.length, p = new Float64Array(n * 9), b = new Int32Array(n); ids.forEach((t, i) => { p.set(tris[t].q, i * 9); b[i] = tris[t].bin; }); return { ...soup, n, pos: p, bin: b, ids }; }
  /** 구울 목록. 삼각형은 원래 차례로, 정점은 처음 쓰는 차례로 적는다. */
  function baked(base) {
    const known = new Map(), out = { base, spots: [], tris: [] };
    for (const { on, at, from } of tris) if (on) { out.tris.push(from); for (const s of at) { if (!known.has(s)) { known.set(s, known.size); out.spots.push(...spots[s]); } out.tris.push(known.get(s)); } }
    return out;
  }
  return { tris, spots, baked, squeeze, polish, force, lumps, drop, now, touching, get count() { return left; } };
}
