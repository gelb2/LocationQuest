// 정본: [내 전차를 그리는 법](../../../design/RENDERING-STRATEGY-CANON.md#내-전차를-그리는-법)
// 정점을 새로 만들지 않고 이웃한 정점으로 모아 삼각형을 줄인다. 평평한 면은 제 방향과 무늬를 그대로 가져 밝기가 바뀌지 않는다.

const cross = (a, b, c) => {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** 모은 뒤의 면이 원래 면에서 이보다 많이 돌면(코사인) 모으지 않는다. */
const turned = .35;
/** 거의 보이지 않는 자리의 어긋남을 이만큼까지 낮게 본다. */
const least = .3;

/** `position`, `normal`, `uv`, `line`(정점의 재질 번호)은 정점의 값, `index` 는 원래 삼각형, `kept` 는 남길 삼각형의 번호, `share` 는 삼각형이 화면에 나오는 몫(0~1), `reach` 는 원래 면에서 벗어나도 되는 거리(m)다.
 * 남은 삼각형을 [꼭짓점, 꼭짓점, 꼭짓점, 원래 삼각형] 으로 준다. */
export function simplify({ position, normal, uv, line }, index, kept, share, reach) {
  const known = new Map(), spots = [], wedges = [], tris = [], planes = [], touching = [];
  function spotOf(i) {
    const point = [position[i * 3], position[i * 3 + 1], position[i * 3 + 2]], key = point.map(v => Math.round(v * 1e5)).join() + '|' + line?.[i];
    let spot = known.get(key);
    if (spot === undefined) { spot = spots.length; known.set(key, spot); spots.push(point); wedges.push([]); planes.push([]); touching.push(new Set()); }
    if (!wedges[spot].includes(i)) wedges[spot].push(i);
    return spot;
  }
  const same = (a, b) => [0, 1, 2].every(k => Math.abs(normal[a * 3 + k] - normal[b * 3 + k]) < 1e-3);
  for (const t of kept) {
    const own = [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]], at = own.map(spotOf);
    if (at[0] === at[1] || at[1] === at[2] || at[0] === at[2]) continue;
    const face = cross(...at.map(spot => spots[spot])), size = Math.hypot(...face);
    if (size < 1e-10) continue;
    for (const spot of at) touching[spot].add(tris.length);
    tris.push({ at, own, first: face.map(v => v / size), flat: same(own[0], own[1]) && same(own[0], own[2]), area: size / 2, share: share(t), from: t });
  }
  function lean(spot, n, d) {
    for (const plane of planes[spot]) if (dot(plane, n) > .99999 && Math.abs(plane[3] - d) < 1e-5) return;
    planes[spot].push([n[0], n[1], n[2], d]);
  }
  const edges = new Map();
  for (const { at, first } of tris) for (let k = 0; k < 3; k++) {
    const a = at[k], b = at[(k + 1) % 3], key = Math.min(a, b) + ':' + Math.max(a, b);
    lean(a, first, dot(first, spots[a]));
    if (edges.has(key)) edges.get(key).alone = false; else edges.set(key, { a, b, first, alone: true });
  }
  // 이웃이 없는 모서리는 면을 따라서도 물러나지 않게 붙든다.
  for (const { a, b, first, alone } of edges.values()) if (alone) {
    const wall = cross([0, 0, 0], spots[b].map((v, k) => v - spots[a][k]), first), size = Math.hypot(...wall) || 1, side = wall.map(v => v / size);
    for (const spot of [a, b]) lean(spot, side, dot(side, spots[spot]));
  }
  const weight = spots.map((_, spot) => {
    let seen = 0, area = 0;
    for (const t of touching[spot]) { seen += tris[t].share * tris[t].area; area += tris[t].area; }
    return Math.min(1, Math.max(least, seen / (area || 1)));
  });
  /** `u` 를 `v` 로 옮길 때 원래 면에서 벗어나는 가장 큰 거리. 한도를 넘으면 무한이다. */
  function strays(u, v) {
    let most = 0;
    for (const plane of planes[u]) { const away = weight[u] * Math.abs(dot(plane, spots[v]) - plane[3]); if (away > reach) return Infinity; if (away > most) most = away; }
    return most;
  }
  function around(spot) { const near = new Set(); for (const t of touching[spot]) for (const each of tris[t].at) if (each !== spot) near.add(each); return near; }
  function allowed(u, v) {
    const beside = around(v);
    let shared = 0, sides = 0;
    for (const spot of around(u)) if (beside.has(spot)) shared++;
    for (const t of touching[u]) if (tris[t].at.includes(v)) sides++;
    if (shared > sides) return false;
    for (const t of touching[u]) {
      const { at, first } = tris[t];
      if (at.includes(v)) continue;
      const face = cross(...at.map(spot => spots[spot === u ? v : spot])), size = Math.hypot(...face);
      if (size < 1e-9 || dot(face, first) / size < turned) return false;
    }
    return true;
  }
  /** 둥근 면의 꼭짓점은 방향과 무늬가 가장 가까운 정점을 읽는다. */
  function wedge(old, u, v) {
    let best = wedges[v][0], low = Infinity;
    for (const each of wedges[v]) {
      const bend = 1 - [0, 1, 2].reduce((sum, k) => sum + normal[old * 3 + k] * normal[each * 3 + k], 0);
      const slip = Math.hypot(uv[each * 2] - uv[old * 2], uv[each * 2 + 1] - uv[old * 2 + 1]) - apart(spots[u], spots[v]), score = bend + .5 * Math.max(0, slip);
      if (score < low) { low = score; best = each; }
    }
    return best;
  }
  function gather(u, v) {
    for (const t of [...touching[u]]) {
      const tri = tris[t];
      if (tri.at.includes(v)) { for (const spot of tri.at) touching[spot].delete(t); tri.gone = true; continue; }
      const k = tri.at.indexOf(u);
      tri.own[k] = tri.flat ? wedges[v][0] : wedge(tri.own[k], u, v);
      tri.at[k] = v;
      touching[v].add(t);
    }
    touching[u].clear();
    weight[v] = Math.max(weight[u], weight[v]);
    for (const [a, b, c, d] of planes[u]) lean(v, [a, b, c], d);
  }
  for (;;) {
    const list = [];
    for (let u = 0; u < spots.length; u++) if (touching[u].size) for (const v of around(u)) { const away = strays(u, v); if (away <= reach) list.push([away + 1e-6 * apart(spots[u], spots[v]), u, v]); }
    list.sort((a, b) => a[0] - b[0]);
    const busy = new Set(), most = Math.max(200, list.length / 6);
    let done = 0;
    for (const [, u, v] of list) {
      if (busy.has(u) || busy.has(v) || !touching[u].size || !touching[v].size || strays(u, v) > reach || !allowed(u, v)) continue;
      for (const spot of around(u)) busy.add(spot);
      busy.add(u); busy.add(v);
      gather(u, v);
      if (++done >= most) break;
    }
    if (!done) break;
  }
  return tris.filter(({ gone }) => !gone).map(({ own, from }) => [...own, from]);
}
