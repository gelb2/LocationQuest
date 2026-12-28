// 정본: [유닛의 그림자](../../../../design/BATTLE-CANON.md#유닛의-그림자)
// 그림자만 드리우는 도형을 줄인다. 해의 여러 방향에서 본 그림자가 가장 적게 달라지는 차례로 모서리를 접고 면을 뺀 뒤, 남은 꼭짓점을 옮겨 본래 그림자에 맞춘다.
/** `views` 는 [무리마다의 3×4 행렬 목록, 해가 비추는 방향]의 목록, `texel` 은 견주는 그림의 한 칸(m)이다. */
export function compare(target, views, texel) {
  const pics = views.map(([poses, dir]) => {
    const l = Math.hypot(...dir), d = dir.map(v => v / l), a = Math.abs(d[1]) < .99 ? [0, 1, 0] : [1, 0, 0];
    let u = [a[1] * d[2] - a[2] * d[1], a[2] * d[0] - a[0] * d[2], a[0] * d[1] - a[1] * d[0]]; const m = Math.hypot(...u); u = u.map(v => v / m / texel);
    const w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    // 무리의 좌표에서 바로 그림의 자리로
    const maps = poses.map(e => [u, w].map(r => [r[0] * e[0] + r[1] * e[4] + r[2] * e[8], r[0] * e[1] + r[1] * e[5] + r[2] * e[9], r[0] * e[2] + r[1] * e[6] + r[2] * e[10], r[0] * e[3] + r[1] * e[7] + r[2] * e[11]]));
    return { maps, x0: 0, y0: 0, wide: 0, high: 0 };
  });
  const at = (pic, v) => { const [r, s] = pic.maps[v[3]]; return [r[0] * v[0] + r[1] * v[1] + r[2] * v[2] + r[3] - pic.x0, s[0] * v[0] + s[1] * v[1] + s[2] * v[2] + s[3] - pic.y0]; };
  for (const pic of pics) {
    let lo = [1e9, 1e9], hi = [-1e9, -1e9];
    for (const t of target) for (const v of t) { const p = at(pic, v); for (let k = 0; k < 2; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } }
    pic.x0 = Math.floor(lo[0]) - 6; pic.y0 = Math.floor(lo[1]) - 6; pic.wide = Math.ceil(hi[0]) + 6 - pic.x0; pic.high = Math.ceil(hi[1]) + 6 - pic.y0;
    pic.want = new Uint8Array(pic.wide * pic.high); pic.count = new Int16Array(pic.wide * pic.high);
  }
  /** 세모가 덮는 칸마다 부른다. */
  function fill(pic, t, each) {
    const [a, b, c] = [at(pic, t[0]), at(pic, t[1]), at(pic, t[2])], area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-9) return;
    const [p, q, r] = area > 0 ? [a, b, c] : [a, c, b], y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - .5)), y1 = Math.min(pic.high - 1, Math.floor(Math.max(a[1], b[1], c[1]) - .5));
    for (let y = y0; y <= y1; y++) {
      const Y = y + .5; let left = -Infinity, right = Infinity;
      for (const [s, e] of [[p, q], [q, r], [r, p]]) {
        const dy = e[1] - s[1], dx = e[0] - s[0], k = dy ? s[0] + (Y - s[1]) / dy * dx : 0;
        if (dy > 0) right = Math.min(right, k); else if (dy < 0) left = Math.max(left, k); else if (dx * (Y - s[1]) < 0) right = -Infinity;
      }
      const x0 = Math.max(0, Math.ceil(left - .5)), x1 = Math.min(pic.wide - 1, Math.ceil(right - .5) - 1);
      for (let x = x0, i = y * pic.wide + x0; x <= x1; x++, i++) each(i);
    }
  }
  let whole = 0;
  for (const pic of pics) { for (const t of target) fill(pic, t, i => { pic.want[i] = 1; }); for (const v of pic.want) whole += v; }
  let wrong = whole;
  /** 세모들을 빼고 더한다. 틀린 칸의 변화를 돌려준다. */
  function change(out, into) {
    let by = 0;
    for (const pic of pics) {
      const { count, want } = pic;
      for (const t of out) fill(pic, t, i => { if (!--count[i]) by += want[i] ? 1 : -1; });
      for (const t of into) fill(pic, t, i => { if (!count[i]++) by += want[i] ? -1 : 1; });
    }
    wrong += by; return by;
  }
  const test = (out, into) => { const by = change(out, into); change(into, out); return by; };
  return { change, test, share: () => wrong / whole, pics, fill, at };
}

const span = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** `shape` 는 세모의 목록이고 세모는 [x, y, z, 무리] 셋이다. `most` 개가 될 때까지 줄인다. */
export function shrink(shape, most, views, { texel = .12, target = shape, polish = 3 } = {}) {
  const S = compare(target, views, texel);
  // 같은 무리에서 같은 자리의 꼭짓점을 하나로
  const verts = [], seen = new Map(), tris = [];
  for (const t of shape) { const ids = t.map(v => { const key = v.map((n, k) => k < 3 ? Math.round(n * 500) : n).join(); if (!seen.has(key)) { seen.set(key, verts.length); verts.push([...v]); } return seen.get(key); }); if (new Set(ids).size === 3) tris.push(ids); }
  const alive = new Set(tris.keys()), of = verts.map(() => new Set());
  tris.forEach((t, i) => t.forEach(v => of[v].add(i)));
  const geo = i => tris[i].map(v => verts[v]);
  S.change([], [...alive].map(geo));
  const first = S.share();
  // 할 일: 모서리 접기 [a, b], 면 빼기 [i]
  const stamp = verts.map(() => 0), heap = [];
  const push = job => { let i = heap.push(job) - 1; while (i) { const p = i - 1 >> 1; if (heap[p].cost <= heap[i].cost) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let i = 0; ;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1].cost < heap[k].cost) k++; if (heap[i].cost <= heap[k].cost) break; [heap[i], heap[k]] = [heap[k], heap[i]]; i = k; } } return top; };
  function plan(job) {
    if (job.face !== undefined) { if (!alive.has(job.face)) return; job.gone = 1; job.cost = S.test([geo(job.face)], []) + .02; return job; }
    const { a, b } = job; if (!of[a].size || !of[b].size) return;
    const near = new Set([...of[a], ...of[b]]), gone = [...near].filter(i => tris[i].includes(a) && tris[i].includes(b)), stay = [...near].filter(i => !gone.includes(i));
    if (!gone.length) return;
    const out = [...near].map(geo), A = verts[a], B = verts[b]; let best;
    for (const p of [A, B, A.map((v, k) => k < 3 ? (v + B[k]) / 2 : v)]) {
      const into = stay.map(i => tris[i].map(v => v === a || v === b ? p : verts[v])), by = S.test(out, into);
      if (!best || by < best.by) best = { by, p };
    }
    job.p = [...best.p]; job.gone = gone.length; job.cost = (best.by + span(A, B) * .5) / gone.length; return job;
  }
  const mark = job => { job.stamp = job.face !== undefined ? tris[job.face].reduce((s, v) => s + stamp[v], 0) : stamp[job.a] + stamp[job.b]; return job; };
  const edges = new Set(), key = (a, b) => a < b ? a + ',' + b : b + ',' + a;
  const offer = i => { const t = tris[i]; for (let k = 0; k < 3; k++) { const id = key(t[k], t[(k + 1) % 3]); if (edges.has(id)) continue; edges.add(id); const [a, b] = id.split(',').map(Number), job = plan({ a, b }); if (job) push(mark(job)); } };
  for (const i of alive) { offer(i); push(mark(plan({ face: i }))); }
  while (alive.size > most && heap.length) {
    const job = pop(), now = job.face !== undefined ? alive.has(job.face) && tris[job.face].reduce((s, v) => s + stamp[v], 0) : stamp[job.a] + stamp[job.b];
    if (now === false) continue;
    const before = job.cost;
    if (!plan(job)) continue;
    if (job.cost > before + 1e-6 && heap.length && job.cost > heap[0].cost) { push(mark(job)); continue; }
    if (job.face !== undefined) { S.change([geo(job.face)], []); alive.delete(job.face); for (const v of tris[job.face]) { of[v].delete(job.face); stamp[v]++; } continue; }
    const { a, b, p } = job, near = [...new Set([...of[a], ...of[b]])];
    S.change(near.map(geo), []);
    verts[a] = p; edges.delete(key(a, b));
    for (const i of [...of[b]]) { of[b].delete(i); if (tris[i].includes(a)) { alive.delete(i); for (const v of tris[i]) of[v].delete(i); } else { tris[i] = tris[i].map(v => v === b ? a : v); of[a].add(i); } }
    const left = near.filter(i => alive.has(i));
    // 같은 세 꼭짓점을 쓰는 면이 둘이면 하나만 둔다
    const same = new Map(); for (const i of [...left]) { const id = [...tris[i]].sort((x, y) => x - y).join(); if (same.has(id)) { alive.delete(i); for (const v of tris[i]) of[v].delete(i); left.splice(left.indexOf(i), 1); } else same.set(id, i); }
    S.change([], left.map(geo));
    stamp[a]++; stamp[b]++;
    for (const i of left) { for (const v of tris[i]) if (v !== a) edges.delete(key(a, v)); }
    for (const i of left) offer(i);
  }
  // 남은 꼭짓점을 옮겨 가며 더 맞춘다
  const used = verts.map((_, v) => v).filter(v => of[v].size);
  for (let round = 0; round < polish; round++) for (const step of [.4, .2, .1, .05]) for (const v of used) for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
    const out = [...of[v]].map(geo), keep = verts[v], moved = [...keep]; moved[k] += s * step;
    const into = [...of[v]].map(i => tris[i].map(q => q === v ? moved : verts[q]));
    if (S.change(out, into) < 0) verts[v] = moved; else S.change(into, out);
  }
  return { shape: [...alive].map(geo), share: S.share(), first };
}
