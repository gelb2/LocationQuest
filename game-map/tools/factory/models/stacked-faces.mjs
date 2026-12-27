// 정본: [3D 에셋 생성·적층·조립](../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 색이 다른 두 면이 거의 같은 평면에 포개져 밖에서 보이는 자리를 찾는다. 게임에서는 두 색이 번갈아 나와 깜빡인다.
// 게임 재질은 앞뒤를 모두 그리므로 얇은 판의 앞면과 뒷면을 같은 자리에 두어도 깜빡인다. 그래서 면이 보는 방향은 가리지 않는다.
const axes = [0, 1, 2], area = P => P.reduce((sum, [x, y], i) => { const [u, v] = P[(i + 1) % P.length]; return sum + x * v - u * y; }, 0) / 2;
const minus = (a, b) => axes.map(i => a[i] - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** 볼록한 다각형 P에서 선분 a→b의 왼쪽만 남긴다. */
function clip(P, a, b) {
  const side = p => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), out = [];
  P.forEach((p, i) => { const q = P[(i + 1) % P.length], s = side(p), t = side(q); if (s >= 0) out.push(p); if (s * t < 0) { const k = s / (s - t); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); } });
  return out;
}

function trianglesOf(made) {
  const list = [];
  for (const part of ['wall', 'parts']) {
    const { position, color } = made[part].attributes, index = made[part].index.array;
    for (let i = 0; i < index.length; i += 3) {
      const p = axes.map(k => axes.map(q => position.array[index[i + k] * 3 + q])), u = minus(p[1], p[0]), v = minus(p[2], p[0]), n = cross(u, v), long = Math.hypot(...n); if (long < 1e-6) continue;
      const axis = axes.reduce((best, k) => Math.abs(n[k]) > Math.abs(n[best]) ? k : best, 0), normal = n.map(w => w / long * Math.sign(n[axis]));
      list.push({ p, u, v, axis, normal, d: dot(normal, p[0]), paint: part + (color ? axes.map(q => Math.round(color.array[index[i] * color.itemSize + q] * 60)) : '') });
    }
  }
  return list;
}

const compass = axes.flatMap(k => [0, 1].map(half => (k + half * 3 + .2) * Math.PI / 3)).map(turn => [Math.cos(turn) * .97, .24, Math.sin(turn) * .97]);
/** from에서 way로 나아가면 다른 면에 막히는지. 아래로 가는 선은 땅(높이 0)에 닿은 자리에서 다시 밖이 보여야 막히지 않은 것이다. */
function blocked(list, from, way) {
  const reach = way[1] < 0 ? from[1] / -way[1] : Infinity; if (reach <= .006) return true;
  const stopped = list.some(({ p, u, v }) => {
    const h = cross(way, v), det = dot(u, h); if (Math.abs(det) < 1e-9) return false;
    const s = minus(from, p[0]), a = dot(s, h) / det; if (a < 0 || a > 1) return false;
    const g = cross(s, u), b = dot(way, g) / det, t = dot(v, g) / det; return b >= 0 && a + b <= 1 && t > .006 && t < reach;
  });
  if (stopped || reach === Infinity) return stopped;
  const ground = axes.map(q => from[q] + way[q] * reach); return compass.every(out => blocked(list, ground, out));
}

/** 평면의 어느 한쪽에서라도 밖이 보이는지. 양쪽으로 수직 하나와 비스듬한 여섯 방향을 본다. */
function seen(list, at, normal) {
  const u = cross(normal, Math.abs(normal[1]) < .9 ? [0, 1, 0] : [1, 0, 0]), long = Math.hypot(...u), a = u.map(v => v / long), b = cross(normal, a), ways = [normal];
  for (let k = 0; k < 6; k++) { const turn = (k + .25) * Math.PI / 3; ways.push(axes.map(q => normal[q] * .6 + (a[q] * Math.cos(turn) + b[q] * Math.sin(turn)) * .8)); }
  return [1, -1].some(side => ways.some(way => !blocked(list, at, way.map(v => v * side))));
}

/** 겹친 평면마다 한 줄. at은 겹친 자리의 가운데, area는 ㎡, faces는 가장 넓게 겹친 두 삼각형의 꼭짓점. */
export function stackedFaces(made, { gap = .003, least = .5 } = {}) {
  const all = trianglesOf(made), ways = new Map(), found = new Map();
  for (const t of all) { const way = t.axis + ' ' + t.normal.map(v => Math.round(v * 50)); if (!ways.has(way)) ways.set(way, []); ways.get(way).push(t); }
  for (const [way, list] of ways) {
    const { axis } = list[0], [i0, i1] = axes.filter(i => i !== axis), depth = (t, x, y) => (t.d - t.normal[i0] * x - t.normal[i1] * y) / t.normal[axis];
    for (const t of list) { t.flat = t.p.map(p => [p[i0], p[i1]]); if (area(t.flat) < 0) t.flat.reverse(); const [x, y] = [0, 1].map(k => t.flat.map(p => p[k])); t.box = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)]; }
    // 방향이 조금 다른 면은 평면까지의 거리(d)가 자리마다 달라서 넉넉히 고른 뒤 겹친 자리에서 다시 잰다.
    list.sort((a, b) => a.d - b.d);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length && list[j].d - list[i].d < .5; j++) {
      const a = list[i], b = list[j]; if (a.paint === b.paint || a.box[1] <= b.box[0] || b.box[1] <= a.box[0] || a.box[3] <= b.box[2] || b.box[3] <= a.box[2]) continue;
      let shared = a.flat; for (let k = 0; k < 3 && shared.length > 2; k++) shared = clip(shared, b.flat[k], b.flat[(k + 1) % 3]);
      if (shared.length < 3) continue; const size = area(shared) / Math.abs(a.normal[axis]); if (size < 1e-3) continue;
      const [x, y] = [0, 1].map(k => shared.reduce((sum, p) => sum + p[k], 0) / shared.length); if (Math.abs(depth(a, x, y) - depth(b, x, y)) * Math.abs(a.normal[axis]) >= gap) continue;
      const at = []; at[axis] = depth(a, x, y); at[i0] = x; at[i1] = y;
      const key = `${way} ${a.d.toFixed(1)}`; if (!found.has(key)) found.set(key, []); found.get(key).push({ at, size, a, b });
    }
  }
  const total = pairs => pairs.reduce((sum, { size }) => sum + size, 0);
  return [...found.values()].flatMap(pairs => {
    if (total(pairs) < least) return []; const open = pairs.filter(({ at, a }) => seen(all, at, a.normal)), size = total(open); if (size < least) return [];
    const { a, b } = open.reduce((most, pair) => pair.size > most.size ? pair : most);
    return [{ at: axes.map(q => +(open.reduce((sum, pair) => sum + pair.at[q] * pair.size, 0) / size).toFixed(1)), area: +size.toFixed(2), faces: [a.p, b.p] }];
  }).sort((a, b) => b.area - a.area);
}
