// 정본: [거리별로 그리는 것](../../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 부품을 쌓아 만든 모형(parts.js)을 멀리서 대신할 상자들을 모형에서 구한다. 큰 부품부터 하나씩 상자로 바꾸고, 이미 고른 상자 안에 든 것과 가는 것은 뺀다.
import * as THREE from 'three';
import { box, mostShade } from './boxes.js';
import { glows, roomLight } from './look.js';

const middle = new THREE.Vector3(), at = new THREE.Vector3(), side = new THREE.Vector3(), low = new THREE.Vector3(), high = new THREE.Vector3(), low2 = new THREE.Vector3(), high2 = new THREE.Vector3();
const upright = new THREE.Matrix4(), turned = new THREE.Matrix4();

/** 부품 하나의 꼭짓점 `from`~`end` 를 축 `basis` 로 잰 테두리. */
function measure(position, from, end, basis, least, most) {
  const m = basis.elements;
  least.setScalar(Infinity); most.setScalar(-Infinity);
  for (let i = from * 3; i < end * 3; i += 3) {
    const x = position[i], y = position[i + 1], z = position[i + 2];
    at.set(x * m[0] + y * m[1] + z * m[2], x * m[4] + y * m[5] + z * m[6], x * m[8] + y * m[9] + z * m[10]);
    least.min(at); most.max(at);
  }
  const w = most.x - least.x, h = most.y - least.y, d = most.z - least.z;
  return w * h + h * d + d * w;
}

/** 가운데에서 가장 먼 점 쪽. 기운 막대와 비스듬히 선 판의 긴 축이다. 그 축에서 `half` m 넘게 벗어난 점이 없으면 가는 막대라 비운다. */
function leaning(position, from, end, half) {
  middle.set(0, 0, 0);
  for (let i = from * 3; i < end * 3; i += 3) { middle.x += position[i]; middle.y += position[i + 1]; middle.z += position[i + 2]; }
  middle.divideScalar(end - from);
  const along = new THREE.Vector3();
  let far = 0;
  for (let i = from * 3; i < end * 3; i += 3) { at.set(position[i], position[i + 1], position[i + 2]).sub(middle); if (at.lengthSq() > far) { far = at.lengthSq(); along.copy(at); } }
  for (let i = from * 3; i < end * 3; i += 3) { at.set(position[i], position[i + 1], position[i + 2]).sub(middle); const run = at.dot(along); if (at.lengthSq() - run * run / far > half * half) return along; }
  return undefined;
}
/** 부품에서 가장 넓은 삼각형의 직각을 낀 긴 변과, 그 면이 보는 쪽. 기운 판(경사로, 비스듬한 지붕)의 축이다. */
function broadest(position, index, first, last, edge, facing) {
  const p = new THREE.Vector3(), q = new THREE.Vector3(), r = new THREE.Vector3();
  let most = 0;
  for (let i = first; i < last; i += 3) {
    p.fromArray(position, index[i] * 3); q.fromArray(position, index[i + 1] * 3); r.fromArray(position, index[i + 2] * 3);
    const area = side.copy(q).sub(p).cross(at.copy(r).sub(p)).lengthSq();
    if (area <= most * 1.0001) continue;
    most = area; facing.copy(side);
    const [, second] = [q.clone().sub(p), r.clone().sub(q), p.clone().sub(r)].sort((a, b) => b.lengthSq() - a.lengthSq());
    edge.copy(second);
  }
  return most > 0;
}
/** 부품을 가장 꼭 맞게 감싸는 상자를 찾는다: 똑바로 선 것, 바닥에서 돌린 것, 긴 쪽을 따라 기운 것, 가장 넓은 면을 따라 기운 것. */
function tight(position, from, end, along, index, first, last) {
  let least = measure(position, from, end, upright, low, high), basis = upright;
  const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3();
  const attempt = () => {
    const area = measure(position, from, end, turned.makeBasis(x, y, z), low2, high2);
    if (area < least * .98) { least = area; basis = turned.clone(); low.copy(low2); high.copy(high2); }
  };
  // 바닥에서 돌린 것은 모서리마다의 방향도 견준다. 정사각형에 가까운 부품은 가장 먼 점이 귀퉁이라 45도 어긋난다.
  const yaw = Math.atan2(along.z, along.x);
  if (Math.hypot(along.x, along.z) > 1e-3) for (const step of [0, 1, -1, .5, -.5]) { const turn = yaw + step * Math.PI / 4; x.set(Math.cos(turn), 0, Math.sin(turn)); y.set(0, 1, 0); z.crossVectors(x, y); attempt(); }
  if (Math.abs(along.y) > 1e-3) { x.copy(along).normalize(); z.crossVectors(x, side.set(0, 1, 0)); if (z.lengthSq() > 1e-6) { z.normalize(); y.crossVectors(z, x); attempt(); } }
  if (broadest(position, index, first, last, x, y)) {
    const axes = [x.clone().normalize(), y.clone().normalize()];
    axes.push(new THREE.Vector3().crossVectors(...axes));
    // 위를 보는 축이 y 다. 상자의 아랫면은 색을 따로 갖지 않는다.
    axes.sort((a, b) => Math.abs(b.y) - Math.abs(a.y));
    y.copy(axes[0]).multiplyScalar(axes[0].y < 0 ? -1 : 1); x.copy(axes[1]); z.crossVectors(x, y); attempt();
  }
  return { basis, area: least };
}

/** 위로 좁아지는 부품(더미, 갓, 박공지붕)의 아랫면에 견준 윗면의 폭과 깊이. `low`~`high` 는 방금 잰 테두리다. 윗면이 한쪽으로 쏠렸거나 아래가 더 좁으면 비운다. */
function narrowing(position, from, end, { elements: m }) {
  if (Math.abs(m[5]) < .999) return undefined;
  const tall = high.y - low.y, ends = [[Infinity, -Infinity, Infinity, -Infinity], [Infinity, -Infinity, Infinity, -Infinity]];
  for (let i = from * 3; i < end * 3; i += 3) {
    const x = position[i], y = position[i + 1], z = position[i + 2], u = x * m[0] + y * m[1] + z * m[2], v = x * m[4] + y * m[5] + z * m[6], w = x * m[8] + y * m[9] + z * m[10], part = (v - low.y) / tall, edge = part < .12 ? ends[0] : part > .88 ? ends[1] : undefined;
    if (!edge) continue;
    edge[0] = Math.min(edge[0], u); edge[1] = Math.max(edge[1], u); edge[2] = Math.min(edge[2], w); edge[3] = Math.max(edge[3], w);
  }
  const taper = [];
  for (const [k, wide, middle] of [[0, high.x - low.x, high.x + low.x], [2, high.z - low.z, high.z + low.z]]) {
    if (ends[0][k + 1] - ends[0][k] < wide * .9 || Math.abs(ends[1][k + 1] + ends[1][k] - middle) > wide * .2) return undefined;
    taper.push(Math.min(1, (ends[1][k + 1] - ends[1][k]) / wide));
  }
  return Math.min(...taper) < .85 ? taper : undefined;
}
/** 위가 `taper` 만큼 좁은 상자의 겉넓이의 반. */
const halfSurface = ({ x: w, y: h, z: d }, [u, v]) => (w * d * (1 + u * v) + d * (1 + v) * Math.hypot(h, w * (1 - u) / 2) + w * (1 + u) * Math.hypot(h, d * (1 - v) / 2)) / 2;

/** 부품의 넓이로 섞은 색, 마감, 넓이. */
function looks({ position, color, finish, index }, first, last) {
  const tone = [0, 0, 0], look = [0, 0, 0], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let area = 0;
  for (let i = first; i < last; i += 3) {
    const [p, q, r] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    a.fromArray(position, p); b.fromArray(position, q).sub(a); c.fromArray(position, r).sub(a);
    const size = b.cross(c).length() / 2;
    area += size;
    for (let k = 0; k < 3; k++) { tone[k] += size * (color[p + k] + color[q + k] + color[r + k]) / 3; look[k] += size * finish[p + k]; }
  }
  return { area, tone: tone.map(sum => sum / (area || 1)), look: look.map(sum => sum / (area || 1)) };
}

/** 상자 `inner` 의 여덟 귀퉁이가 모두 `outer` 안에 드는가. */
function inside(inner, outer) {
  for (let corner = 0; corner < 8; corner++) {
    at.set(corner & 1 ? inner.high.x : inner.low.x, corner & 2 ? inner.high.y : inner.low.y, corner & 4 ? inner.high.z : inner.low.z).applyMatrix4(inner.basis);
    for (let axis = 0; axis < 3; axis++) { side.setFromMatrixColumn(outer.basis, axis); const value = at.dot(side); if (value < outer.low.getComponent(axis) - .06 || value > outer.high.getComponent(axis) + .06) return false; }
  }
  return true;
}

/** 상자의 면을 재는 다섯 방향 [축, 쪽]과 그림 한 장의 칸 수. */
const views = [[0, 1], [0, -1], [2, 1], [2, -1], [1, 1]], grid = 256, few = 3;
const depth = new Float32Array(grid * grid), depthOfBox = new Float32Array(grid * grid), owner = new Int32Array(grid * grid), faceAt = new Int32Array(grid * grid);
const light = ([r, g, b]) => .2126 * r + .7152 * g + .0722 * b;
/** 부품의 아래쪽 0.5m에 낀 먼지의 색과, 높이 `y` 에서 섞이는 몫(parts.js 의 partDust 평균). */
const dust = [.2, .18, .155], dustAt = y => { const t = Math.min(1, Math.max(0, 1 - y * 2)); return t * t * (3 - 2 * t) * .5; };
/** 삼각형 하나를 칸으로 나눈다. 재는 점은 줄과 칸마다 조금씩 어긋나게 두어, 고르게 놓인 판재의 틈만 맞거나 빗나가지 않는다. */
function raster(ax, ay, az, bx, by, bz, cx, cy, cz, far, own, id) {
  const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (Math.abs(area) < 1e-9) return;
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)) - 1), x1 = Math.min(grid - 1, Math.floor(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy)) - 1), y1 = Math.min(grid - 1, Math.floor(Math.max(ay, by, cy)));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + (y * .618034 + .31) % 1, py = y + (x * .754878 + .17) % 1, s = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area, t = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area, w = 1 - s - t;
    if (s < 0 || t < 0 || w < 0) continue;
    const at = y * grid + x, d = s * az + t * bz + w * cz;
    if (d > far[at]) { far[at] = d; own[at] = id; }
  }
}
// 상자의 귀퉁이 번호는 x 1, y 2, z 4 를 더한 것이다. 면의 차례는 +x, -x, +z, -z, +y, -y 다.
const quads = [[1, 3, 7, 5], [0, 4, 6, 2], [4, 5, 7, 6], [0, 2, 3, 1], [2, 6, 7, 3], [0, 1, 5, 4]];
function cornersOf({ size: [w, h, d], at: [x, y, z], basis, narrow }) {
  const out = [], b = basis ?? upright.elements;
  for (let i = 0; i < 8; i++) { const [slimX, slimZ] = i & 2 ? narrow : [1, 1], u = (i & 1 ? w : -w) / 2 * slimX, v = (i & 2 ? h : -h) / 2, s = (i & 4 ? d : -d) / 2 * slimZ; out.push([x + u * b[0] + v * b[4] + s * b[8], y + u * b[1] + v * b[5] + s * b[9], z + u * b[2] + v * b[6] + s * b[10]]); }
  return out;
}

/** 상자마다 면마다, 그 자리에서 모형이 보이던 색을 받는다. 모형과 상자를 다섯 방향에서 같은 칸에 그리고, 상자의 면이 맨 앞인 칸에 보이던 모형의 색을 그 면에 모은다. 가늘어서 뺀 판재와 문살, 앞으로 나온 차양의 색도 그 뒤의 상자가 받는다.
 * 앞뒤의 색이 다른 판은 반씩 두 장으로 나눈다. 밤에 켜지는 창과 등의 빛도 상자마다 모은다. `tint` 는 모형의 재질이 색에 곱하는 평균이다. `skipped(i)` 는 색인의 `i` 번째 삼각형이 상자가 대신하지 않는 것(사람)인지 답한다. */
export function* matchSteps(boxes, { position, color, finish, index }, { skipped = () => false, tint = 1 } = {}) {
  const seen = boxes.map(() => Array.from({ length: 6 }, () => ({ hits: 0, tone: [0, 0, 0], look: [0, 0, 0], own: 0, warm: 0 }))), hull = boxes.map(cornersOf), least = [Infinity, Infinity, Infinity], most = [-Infinity, -Infinity, -Infinity];
  for (const corners of hull) for (const corner of corners) for (let k = 0; k < 3; k++) { least[k] = Math.min(least[k], corner[k]); most[k] = Math.max(most[k], corner[k]); }
  for (const [axis, way] of views) {
    const [u, v] = [0, 1, 2].filter(k => k !== axis), cell = Math.max(.02, most[u] - least[u], most[v] - least[v]) / grid * 1.001;
    depth.fill(-Infinity); depthOfBox.fill(-Infinity); owner.fill(-1); faceAt.fill(-1);
    for (let i = 0; i < index.length; i += 3) {
      if (skipped(i)) continue;
      const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3;
      raster((position[a + u] - least[u]) / cell, (position[a + v] - least[v]) / cell, position[a + axis] * way, (position[b + u] - least[u]) / cell, (position[b + v] - least[v]) / cell, position[b + axis] * way, (position[c + u] - least[u]) / cell, (position[c + v] - least[v]) / cell, position[c + axis] * way, depth, owner, a);
      if (i % 6000 === 5997) yield;
    }
    for (const [n, corners] of hull.entries()) for (const [face, quad] of quads.entries()) {
      const [a, b, c, d] = quad.map(corner => corners[corner]), put = (p, q, r) => raster((p[u] - least[u]) / cell, (p[v] - least[v]) / cell, p[axis] * way, (q[u] - least[u]) / cell, (q[v] - least[v]) / cell, q[axis] * way, (r[u] - least[u]) / cell, (r[v] - least[v]) / cell, r[axis] * way, depthOfBox, faceAt, n * 6 + face);
      put(a, b, c); put(a, c, d);
    }
    for (let at = 0; at < faceAt.length; at++) if (faceAt[at] >= 0 && owner[at] >= 0) {
      const face = seen[Math.floor(faceAt[at] / 6)][faceAt[at] % 6], p = owner[at], glow = finish?.[p + 2] ?? 0;
      // 먼지는 빛나지 않는 부품의 아래쪽에만 낀다. 방향마다 높이를 읽는 자리가 다르다.
      const worn = finish && Math.abs(glow) < .01 ? dustAt(axis === 1 ? depth[at] : least[1] + ((axis === 0 ? at % grid : Math.floor(at / grid)) + .5) * cell) : 0;
      face.hits++;
      for (let k = 0; k < 3; k++) { face.tone[k] += (color[p + k] * (1 - worn) + dust[k] * worn) * tint; if (finish) face.look[k] += finish[p + k]; }
      if (glow > 0) face.own += glow * light([color[p], color[p + 1], color[p + 2]]); else face.warm -= glow * light(roomLight);
    }
    yield;
  }
  return boxes.flatMap((own, n) => colored(own, seen[n], Boolean(finish)));
}

/** 재어 둔 면 `faces` 로 상자의 색과 면마다의 밝기를 적는다. 상자의 색은 가장 넓게 보이는 면의 것이고, 나머지 면은 그 색의 밝기만 다르다. */
function colored(own, faces, finished) {
  const mean = ({ hits, tone }) => tone.map(sum => sum / hits), shown = faces.filter(({ hits }) => hits >= few), total = shown.reduce((sum, { hits }) => sum + hits, 0);
  if (!shown.length) return [own];
  const look = [0, 1, 2].map(k => shown.reduce((sum, face) => sum + face.look[k], 0) / total);
  const paint = (own, main, lit) => {
    const tone = mean(main), base = Math.max(1e-6, light(tone)), levels = faces.slice(0, 5).map(face => face.hits >= few ? light(mean(face)) / base : undefined), known = levels.filter(level => level !== undefined), usual = known.reduce((sum, level) => sum + level, 0) / known.length;
    const shade = levels.map(level => level ?? usual), lift = Math.max(1, Math.max(...shade) / mostShade), sum = key => lit.reduce((all, face) => all + face[key], 0) / lit.reduce((all, { hits }) => all + hits, 0), [glowing, room] = [sum('own'), sum('warm')], power = glowing + room;
    // 창의 불빛과 등의 빛 가운데 센 쪽의 색으로 켠다.
    const night = power > .004 && (room > glowing ? { glow: glows.warm, power: power / light(roomLight) } : { glow: glows.own, power: power / Math.max(1e-6, lit.reduce((all, face) => all + light(face.tone), 0) / lit.reduce((all, { hits }) => all + hits, 0)) });
    return box(own.size, own.at, new THREE.Color(...tone.map(value => value * lift)), { ...finished ? { rough: look[0], metal: look[1] } : { rough: own.rough }, ...night, taper: own.narrow, shade: shade.map(level => level / lift), ...own.basis && { basis: { elements: own.basis } } });
  };
  const widest = list => list.reduce((a, b) => b.hits > a.hits ? b : a), thin = own.size.indexOf(Math.min(...own.size)), pair = [[0, 1], [4, 5], [2, 3]][thin], [a, b] = pair.map(at => faces[at]);
  const apart = thin !== 1 && own.size[thin] < Math.max(...own.size) * .3 && Math.min(a.hits, b.hits) >= few * 2 && mean(a).some((value, k) => Math.abs(value - mean(b)[k]) > .1 * Math.max(value, mean(b)[k], .02));
  if (!apart) return [paint(own, widest(shown), shown)];
  return [[a, 1], [b, -1]].map(([main, way]) => {
    const size = [...own.size], push = size[thin] / 4 * way, axis = own.basis ? own.basis.slice(thin * 4, thin * 4 + 3) : [0, 1, 2].map(k => Number(k === thin));
    size[thin] /= 2;
    return paint({ ...own, size, at: own.at.map((value, k) => value + axis[k] * push) }, main, [main]);
  });
}

/** 부품들 `parts`(Parts 나 다 지은 PartsDraft)를 대신할 상자들. 폭이 `thin` m보다 가는 부품은 빼고 `most` 개까지 고른다. 사람(`parts.figures`)은 부품으로 나누지 않고 다리, 몸, 머리로 세운다. */
export function* solidSteps(parts, { most = 72, thin = .1 } = {}) {
  const arrays = parts.arrays(), { position, index } = arrays, { starts, figures = [] } = parts, found = [], people = [], wholes = figures.filter(({ matched }) => matched), count = position.length / 3;
  let first = 0;
  for (const [i, from] of starts.entries()) {
    if (i % 200 === 199) yield;
    const end = starts[i + 1] ?? count, begin = first;
    while (first < index.length && index[first] < end) first += 3;
    const figure = figures.find(each => i >= each.from && i < each.to);
    if (figure) { if (!figure.matched) people.push([begin, first]); continue; }
    const along = end - from > 2 && leaning(position, from, end, thin / 2);
    if (!along) continue;
    const { basis, area: around } = tight(position, from, end, along, index, begin, first), size = high.clone().sub(low), sides = size.toArray().sort((a, b) => b - a);
    if (sides[1] < thin) continue;
    const look = looks(arrays, begin, first), taper = narrowing(position, from, end, basis);
    // 둥근 막대와 공은 어느 쪽에서 보아도 평균 폭이 같게 상자를 줄인다. 볼록한 것의 평균 넓이는 겉넓이를 따른다.
    const slim = sides[2] > sides[1] * .3 ? Math.min(1, Math.max(.75, look.area / (2 * (taper ? halfSurface(size, taper) : around)))) : 1;
    found.push({ basis, low: low.clone(), high: high.clone(), size, sides, slim, taper, look, seen: sides[0] * sides[1] });
  }
  found.sort((a, b) => b.seen - a.seen);
  const kept = [];
  for (const each of found) { if (kept.length === most) break; if (!kept.some(outer => inside(each, outer))) kept.push(each); }
  const boxes = kept.map(({ basis, low: from, high: to, size, sides, slim, taper, look: { tone, look } }) => {
    const spot = from.clone().add(to).divideScalar(2).applyMatrix4(basis), thinner = size.toArray().map(value => Math.max(.02, value * (value === sides[0] ? 1 : slim)));
    return box(thinner, spot.toArray(), new THREE.Color(...tone), { rough: look[0], metal: look[1], ...taper && { taper }, ...basis !== upright && { basis } });
  }).concat(wholes.flatMap(({ boxes: each }) => each));
  let at = 0;
  const skipped = people.length ? i => { if (!i) at = 0; while (at < people.length && i >= people[at][1]) at++; return at < people.length && i >= people[at][0]; } : undefined;
  return [...yield* matchSteps(boxes, arrays, { skipped }), ...figures.flatMap(({ boxes: each, matched }) => matched ? [] : each)];
}

/** 넓게 흩어 쌓은 부품들을 가운데가 든 `size` m 칸마다 가른다. 부품은 자르지 않고 자리도 옮기지 않는다. 칸마다 `solidSteps` 에 그대로 넘길 부품들과 도형을 준다. */
export function* cellPartSteps(parts, size) {
  const { index, ...whole } = parts.arrays(), { starts } = parts, count = whole.position.length / 3, cells = new Map();
  let first = 0;
  for (const [i, from] of starts.entries()) {
    if (i % 400 === 399) yield;
    const end = starts[i + 1] ?? count, begin = first;
    while (first < index.length && index[first] < end) first += 3;
    if (end === from) continue;
    let x = 0, z = 0;
    for (let at = from; at < end; at++) { x += whole.position[at * 3]; z += whole.position[at * 3 + 2]; }
    const key = Math.floor(x / (end - from) / size) + ':' + Math.floor(z / (end - from) / size);
    let cell = cells.get(key);
    if (!cell) cells.set(key, cell = { rows: [], corners: 0, faces: 0 });
    cell.rows.push([from, end, begin, first]);
    cell.corners += end - from; cell.faces += first - begin;
  }
  const made = [];
  for (const { rows, corners, faces } of cells.values()) {
    const arrays = Object.fromEntries(Object.keys(whole).map(name => [name, new Float32Array(corners * 3)])), own = new (corners > 65535 ? Uint32Array : Uint16Array)(faces), firsts = [];
    let at = 0, face = 0;
    for (const [from, end, begin, last] of rows) {
      firsts.push(at);
      for (const [name, array] of Object.entries(arrays)) for (let k = from * 3; k < end * 3; k++) array[at * 3 + k - from * 3] = whole[name][k];
      for (let k = begin; k < last; k++) own[face++] = index[k] - from + at;
      at += end - from;
    }
    const geometry = new THREE.BufferGeometry();
    for (const [name, array] of Object.entries(arrays)) geometry.setAttribute(name, new THREE.BufferAttribute(array, 3));
    made.push({ geometry: geometry.setIndex(new THREE.BufferAttribute(own, 1)), starts: firsts, arrays: () => ({ ...arrays, index: own }) });
    yield;
  }
  return made;
}
