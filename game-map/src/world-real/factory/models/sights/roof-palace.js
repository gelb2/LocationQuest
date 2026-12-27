// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#부품)
import * as THREE from 'three';
import { face } from '../mason.js';
import { flat, lerp, mix, range } from './timber-palace.js';

/** 절병통의 단면. 높이와 반지름을 m로 넣고 마지막 반지름은 0으로 닫는다.
 * 이웃한 두 띠의 물매를 따라 빛을 받는다. 꽃잎은 팔우정의 아래 두 마디에만 새긴다.
 */
export function finial(m, base, profile, { color = '#55595b', petals = 0, metal = 0 } = {}) {
  const { parts } = m, c = new THREE.Color(color), n = m.fine ? (petals ? petals * 3 : 14) : 6;
  const section = m.fine ? profile : profile.filter(([, , keep]) => keep);
  const origin = parts.position.length / 3;
  section.forEach(([y, radius, , flute = 0], i) => {
    const [h, r] = section[Math.max(i - 1, 0)], [k, s] = section[Math.min(i + 1, section.length - 1)];
    const start = origin + i * n, lower = start - n;
    for (let j = 0; j < (radius ? n : 1); j++) {
      const angle = j * Math.PI * 2 / n, x = Math.cos(angle), z = Math.sin(angle);
      const crest = m.fine ? flute : 0, wave = petals * angle, width = radius + crest * Math.cos(wave);
      const p = m.place([width * x, base + y, width * z]), slope = (r - s) / (k - h);
      const twist = width ? crest * petals * Math.sin(wave) / width : 0;
      const inv = 1 / Math.hypot(1, slope, twist), a = (x - z * twist) * inv, b = (z + x * twist) * inv;
      parts.position.push(...p);
      if (radius) parts.normal.push(a * m.cos + b * m.sin, slope * inv, b * m.cos - a * m.sin);
      else parts.normal.push(0, 1, 0);
      parts.color.push(c.r, c.g, c.b);
      parts.finish.push(metal ? .46 : .73, metal, 0);
    }
    if (i) for (let j = 0; j < n; j++) {
      const t = (j + 1) % n;
      parts.index.push(lower + j, radius ? start + j : start, lower + t);
      if (radius) parts.index.push(lower + t, start + j, start + t);
    }
  });
}

/** 마감 배열로 그리는 부드러운 겉면(기와 지붕). grid[줄][칸] = [x, y, z, 가로 m, 물매를 따라 올라온 비율]. */
export function skin(m, grid, finish) {
  const { wall } = m, rows = grid.length, cols = grid[0].length, [tw] = wall.tiles[finish.layer], P = grid.map(row => row.map(p => m.place(p))), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], start = wall.position.length / 3;
  for (let i = 0; i < rows; i++) for (let k = 0; k < cols; k++) {
    let u = sub(P[i][Math.min(cols - 1, k + 1)], P[i][Math.max(0, k - 1)]); const v = sub(P[Math.min(rows - 1, i + 1)][k], P[Math.max(0, i - 1)][k]);
    if (Math.hypot(...u) < 1e-4) u = sub(P[Math.max(0, i - 1)][Math.min(cols - 1, k + 1)], P[Math.max(0, i - 1)][Math.max(0, k - 1)]);
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const s = Math.hypot(...n) * (n[1] < 0 ? -1 : 1) || 1; n = n.map(q => q / s);
    // 기존 4m 기와 무늬 한 줄 안에서만 물매 방향으로 이동한다. 가로 좌표는 합각 경계에서도 실거리다.
    wall.position.push(...P[i][k]); wall.normal.push(...n); wall.uv.push(grid[i][k][3] / tw, (.26 + .48 * grid[i][k][4]) / 11); wall.color.push(...finish.tint); wall.slot.push(finish.layer, finish.wear, finish.dirt, 40);
  }
  const stat = wall.parts.body ??= { tris: 0, area: 0 };
  for (let i = 1; i < rows; i++) for (let k = 1; k < cols; k++) {
    const at = (r, c) => start + r * cols + c, q = [[i - 1, k - 1], [i - 1, k], [i, k], [i, k - 1]];
    for (const t of [[0, 1, 2], [0, 2, 3]]) {
      const [a, b, c] = t.map(j => P[q[j][0]][q[j][1]]), u = sub(b, a), v = sub(c, a), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], area = Math.hypot(...n) / 2;
      if (area < 1e-5) continue;
      const ids = t.map(j => at(...q[j])); wall.index.push(...(n[1] >= 0 ? ids : [ids[0], ids[2], ids[1]])); stat.tris++; stat.area += area;
    }
  }
}

/** 길을 따라 선 마루(용마루·내림마루·추녀마루). points는 바닥 가운데, width·height는 두께와 높이, across는 옆 방향 [x, z]. */
export function ridge(m, points, width, height, finish, { ends = true, cap } = {}) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = -(b[2] - a[2]) / L * width / 2, nz = (b[0] - a[0]) / L * width / 2, h0 = height[0] ?? height, h1 = height[1] ?? height, n = points.length - 1, ha = lerp(h0, h1, (i - 1) / n), hb = lerp(h0, h1, i / n), up = (p, s, h) => [p[0] + nx * s, p[1] + h, p[2] + nz * s];
    for (const s of [1, -1]) m.poly([up(a, s, -.25), up(b, s, -.25), up(b, s, hb), up(a, s, ha)], finish, [nx * s, 0, nz * s]);
    m.poly([up(a, 1, ha), up(b, 1, hb), up(b, -1, hb), up(a, -1, ha)], cap ?? finish, [0, 1, 0]);
    if (ends && (i === 1 || i === n)) for (const [p, h, d] of [i === 1 ? [a, ha, -1] : undefined, i === n ? [b, hb, 1] : undefined].filter(Boolean)) m.poly([up(p, 1, -.25), up(p, -1, -.25), up(p, -1, h), up(p, 1, h)], finish, [(b[0] - a[0]) * d, 0, (b[2] - a[2]) * d]);
  }
}

/** 옆모습을 따라 앞뒤 두께를 달리 준다. 코끝과 뿔은 양쪽이 한 점에서 만난다. */
export function figure(m, [x, y, z], [dx, dz], outline, size, thick, hex, faces) {
  const L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
  const at = ([a, b, w = 1], sign) => {
    const h = sign * w * thick / 2;
    return [x + ux * a * size - uz * h, y + b * size, z + uz * a * size + ux * h];
  };
  // 각 꼭짓점을 한 번만 넣고 만나는 면의 법선을 더한다. 굽고 얇은 점토 모서리가 빛을 부드럽게 받는다.
  const { position, normal, index, color, finish } = m.parts, first = position.length, tint = new THREE.Color(hex);
  const vertex = p => {
    const i = position.length / 3;
    position.push(...m.place(p));
    normal.push(0, 0, 0);
    color.push(tint.r, tint.g, tint.b);
    finish.push(.82, 0, 0);
    return i;
  };
  const front = outline.map(p => vertex(at(p, 1))), back = outline.map((p, i) => p[2] === 0 ? front[i] : vertex(at(p, -1)));
  const u = new THREE.Vector3(), v = new THREE.Vector3(), p = new THREE.Vector3(), n = new THREE.Vector3();
  const triangle = (a, b, c) => {
    if (a === b || b === c || c === a) return;
    p.fromArray(position, a * 3);
    u.fromArray(position, b * 3).sub(p);
    v.fromArray(position, c * 3).sub(p);
    n.crossVectors(u, v);
    if (n.lengthSq() < 1e-16) return;
    // 넓은 뺨을 가로지르는 대각선이 드러나지 않게 꼭짓점의 내각으로 가중한다.
    const alpha = u.angleTo(v), beta = v.sub(u).angleTo(u.negate());
    n.normalize();
    index.push(a, b, c);
    add(a, alpha);
    add(b, beta);
    add(c, Math.PI - alpha - beta);
  };
  const add = (i, angle) => {
    normal[i * 3] += n.x * angle;
    normal[i * 3 + 1] += n.y * angle;
    normal[i * 3 + 2] += n.z * angle;
  };
  const tris = faces ?? THREE.ShapeUtils.triangulateShape(outline.map(([a, b]) => new THREE.Vector2(a, b)), []);
  for (const [i, j, k] of tris) {
    triangle(front[i], front[j], front[k]);
    triangle(back[k], back[j], back[i]);
  }
  for (let i = 0; i < outline.length; i++) {
    const j = (i + 1) % outline.length;
    triangle(front[i], back[i], back[j]);
    triangle(front[i], back[j], front[j]);
  }
  for (let i = first; i < normal.length; i += 3) n.fromArray(normal, i).normalize().toArray(normal, i);
}

/**
 * 지붕의 꼴. 네모 지붕은 앞뒤와 양옆 네 면, 모임지붕은 sides개의 면이다.
 * X·Z = 처마 끝까지의 반폭과 반깊이, y = 처마 끝(가운데) 높이, rise = 처마에서 마루까지, run = 처마에서 마루까지의 수평 거리(기본 Z),
 * ridgeLength는 양 끝 사이 거리, gableDepth는 양쪽 추녀마루가 합각 밑에서 갈라지는 앞뒤 거리다. 둘 다 수평 투영 길이다.
 * hip = 옆면이 안으로 드는 비율(1이면 추녀마루가 45도), gable = 합각이 시작되는 깊이(1이면 우진각), curl·sweep = 귀솟음과 안허리, bend = 용마루 양끝의 솟음, sag = 물매의 휘어짐.
 */
export function roofShape({ X, Z, y, rise, run = Z, hip = 1, gable = 1, ridgeLength, gableDepth, gableWidth, bare = false, curl = .6, sweep = .35, bend = .25, sag = .36, over = .45, sides, power = 2.4, join, corners }) {
  // 항공 사진에서 잰 전각은 두 길이로 추녀마루의 기울기를 구한다. 용마루는 기와 끝에서 양쪽으로 10cm씩 들어간다.
  if (gableDepth !== undefined) gable = (Z - gableDepth / 2) / run;
  if (gableWidth !== undefined) hip = (X - gableWidth / 2) / (run * gable);
  if (ridgeLength !== undefined) hip = (X + (gable < 1 ? over : 0) - .1 - ridgeLength / 2) / (run * gable);
  const fade = gable || 1, ease = d => (1 - Math.min(1, Math.max(0, d) / fade)) ** 2, k = sides ? Math.tan(Math.PI / sides) : 1;
  // 무량각은 꼭대기에서 물매가 완만해지며 앞면과 뒷면이 한 곡면을 이룬다.
  const arc = bare ? Math.min(.42 / run, (1 - gable) * .3) : 0;
  const profile = d => arc ? d - Math.max(0, d - 1 + arc) ** 2 / (2 * arc) : d;
  const climb = d => { const t = profile(d); return rise * ((1 - sag) * t + sag * t * t); };
  const make = (nx, nz, half, out, end, near) => {
    const f = face(0, 0, nx, nz), open = join && near ? join.sign * nz : 0;
    // 꺾인 지붕의 안골과 바깥 추녀는 두 채가 같은 높이에서 상대편 물매 끝을 잇는다.
    // axis는 용마루의 교점까지 거리, run은 상대 지붕의 반폭, side는 날개가 뻗는 방향이다.
    const junction = t => near && corners?.[Math.sign(t) * nz];
    const at = (t, d, free) => {
      const e = free ? 0 : ease(d), c = Math.abs(t) ** power;
      const link = junction(t);
      if (link) {
        const outside = link.side !== nz, r = outside ? (1 - d) ** 2 * c : 0;
        const reach = link.axis + (outside ? 1 : -1) * link.run * (1 - d);
        return [t * reach + Math.sign(t) * sweep * r, y + climb(d) + curl * r, out(d) + sweep * r];
      }
      if (open * t > 0) {
        const cut = join.axis - join.run * (1 - d) + .35;
        return [t * cut, y + climb(d), out(d)];
      }
      const h = free ?? half(d), corner = free ? bend * t * t * Math.max(0, profile(d) - gable) / (profile(1) - gable || 1) : 0;
      return [t * h + Math.sign(t) * c * sweep * k * e, y + climb(d) + curl * c * e + corner, out(d) + c * sweep * e];
    };
    return { f, at, half, out, end, near, open, junction, omit: join?.sign === nx || !!corners?.[nx] };
  };
  if (sides) return { faces: range(sides, i => { const a = Math.PI / 2 + i * 2 * Math.PI / sides; return make(Math.cos(a), Math.sin(a), d => (Z - run * d) * k, d => Z - run * d, 1, true); }), climb, X, Z, y, rise, run, gable: 1, sides, curl, top: y + rise };
  const wide = d => X - hip * run * d, deep = d => Z - run * d, free = gable < 1 ? wide(gable) + over : undefined;
  return { faces: [make(0, 1, wide, deep, 1, true), make(0, -1, wide, deep, 1, true), ...(gable > 0 ? [make(1, 0, deep, wide, gable, false), make(-1, 0, deep, wide, gable, false)] : [])], climb, X, Z, y, rise, run, gable, hip, free, over, curl, bend, join, corners, arc, top: y + climb(1), wide, deep };
}

// 기와의 첫 줄과 처마 윗단은 추녀의 곡선 위에서 같은 점을 쓴다.
const edgeCount = (fine, half, corners) => {
  const n = fine ? Math.max(5, Math.min(9, Math.ceil(half / 1.75))) : 4;
  // 좌우가 다른 물매는 한가운데에 꼭짓점을 두어 양쪽이 정확히 맞물리게 한다.
  return corners ? n + n % 2 : n;
};
const edgeAt = u => Math.sin(u * Math.PI / 2) * .35 + u * .65;

/** 기와 면. d1까지만 덮으면 아래층 지붕이다. */
export function tiles(m, R, finish, d1 = 1) {
  // 낮은 층과 합각 위의 짧은 물매는 네 줄과 세 줄로 나눈다. 추녀선의 점은 따로 지킨다.
  const rows = m.fine ? R.rise <= 3.5 ? 4 : 5 : 3;
  const short = m.fine ? 3 : 2;
  const patch = (side, from, to, n, free) => {
    const line = [], cols = edgeCount(m.fine, free ?? side.half(from), R.corners);
    const roundTop = free && R.arc, end = roundTop ? 1 - R.arc : to;
    const row = d => range(cols + 1, c => {
      const t = edgeAt(c / cols * 2 - 1), p = side.at(t, d, free);
      return [...m.on(side.f, p[0], p[1], p[2]), R.arc && side.f.nz === -1 ? -p[0] : p[0], d];
    });
    for (let i = 0; i <= n; i++) line.push(row(lerp(from, end, i / n)));
    if (roundTop) {
      if (m.fine) line.push(row(1 - R.arc / 2));
      line.push(row(1));
      // 이음새 양쪽에서 기왓골 좌표와 법선을 공유한다. 가운데 줄은 한 번만 쓴다.
      for (let i = line.length - 2; i >= 0; i--) line.push(line[i].map(([x, y, z, u, v]) => [x, y, -z, u, v]));
    }
    skin(m, line, finish);
  };
  for (const side of R.faces) {
    if (side.omit) continue;
    const stop = Math.min(d1, side.end, R.gable || 1);
    if (R.gable > 0) patch(side, 0, stop, stop < .7 ? short : rows);
    if (side.near && R.gable < 1 && d1 === 1 && (!R.arc || side.f.nz === 1)) patch(side, R.gable, 1, R.gable ? short : rows, R.free);
  }
}

/** 합각벽과 박공. 맞배지붕(gable 0)은 풍판이 된다. */
export function gables(m, R, paint, { board = 'wood', set = .3, down = 0 } = {}) {
  if (R.sides || R.gable >= 1) return;
  const x0 = R.gable ? R.free - R.over : board === 'brick' ? R.X + .72 : R.free;
  const fin = board === 'brick' ? m.finish('long-brick', '#8a6f5e', .3, .3) : undefined;
  // 강녕전 합각은 가운데 물매보다 양끝이 높다. 곡와를 이은 줄마다 판벽과 박공널 자리에서 기와의 높이를 읽는다.
  const curved = board === 'curved' && R.arc, rows = m.fine ? 3 : 2;
  const n = curved ? rows + (m.fine ? 2 : 1) : m.fine ? 5 : 2;
  const at = i => !curved ? lerp(R.gable, 1, i / n)
    : i <= rows ? lerp(R.gable, 1 - R.arc, i / rows) : i === n ? 1 : 1 - R.arc / 2;
  const y = (d, x = x0) => curved ? R.faces[0].at(x / R.free, d, R.free)[1] : R.y + R.climb(d);
  for (const s of [1, -1]) {
    if (R.join?.sign === s || R.corners?.[s]) continue;
    // 합각 판벽을 널 두께만큼 물려 내림마루 안쪽 면과 떼어 놓는다. 원경에서는 마루를 한 줄로 잇는다.
    const x = s * (x0 - (R.gable ? .024 : set)), base = R.gable ? y(R.gable) - .1 : R.y - down;
    for (let i = 0; i < n; i++) for (const q of [1, -1]) {
      const a = at(i), b = at(i + 1), p = [[x, base, q * R.deep(a)], [x, base, q * R.deep(b)], [x, y(b), q * R.deep(b)], [x, y(a), q * R.deep(a)]];
      if (fin) m.poly(p, fin, [s, 0, 0]); else flat(m, p, paint.gableBoard ?? paint.board);
      // 박공널: 지붕 끝 바로 안쪽에 물매를 따라 붙는 널.
      const w = s * (R.free - .06), h = paint.gableTrim ?? .5, z0 = q * R.deep(a), z1 = q * R.deep(b);
      const ya = y(a, w), yb = y(b, w);
      flat(m, [[w, ya - h, z0], [w, yb - h, z1], [w, yb - .04, z1], [w, ya - .04, z0]], paint.post);
      if (m.fine || !R.gable) flat(m, [[w, ya - h, z0], [w, yb - h, z1], [x, y(b) - h * .8, z1], [x, y(a) - h * .8, z0]], paint.soffit);
    }
    if (m.fine && !fin) for (let z = -R.deep(R.gable) * .85; z < R.deep(R.gable) * .86; z += .62) { const d = 1 - Math.abs(z) / R.run; if (y(d) - .5 > base) flat(m, [[x + s * .04, base, z - .05], [x + s * .04, base, z + .05], [x + s * .04, y(d) - .5, z + .05], [x + s * .04, y(d) - .5, z - .05]], paint.board === paint.post ? paint.soffit : paint.post); }
  }
}

// 처마에서 보이는 막새의 반원, 서까래의 둥근 단면과 부연의 정방형 단면.
// 기와 끝은 큰 지붕의 긴 줄에서도 한 골에 하나씩 둔다.
const LOW_STOP = [[-1, -.95], [1, -.95], [.71, .32], [-.71, .32]];
const STOP = [[-1, -.95], [1, -.95], [.92, .05], [0, .6], [-.92, .05]];
const ROUND = range(8, i => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
const SMALL = range(6, i => [Math.cos((i + .5) * Math.PI / 3), Math.sin((i + .5) * Math.PI / 3)]);

/** 서까래. 위쪽은 개판에 물리고 아래쪽만 내민다. 긴 행각은 단면 여섯 변에 아랫면 한 장이다. */
export function roundRafter(m, f, a, b, r, paint, small = false) {
  const at = (p, u, v, out = 0) => m.on(f, p[0] + u * r, p[1] + (v - .76) * r, p[2] + out);
  const arc = small || r >= .097 ? SMALL : ROUND;
  flat(m, arc.map(([u, v]) => at(b, u, v, .018)), paint.tip);
  const span = (x, y, z, w) => flat(m, [at(a, x, y), at(b, x, y, .018), at(b, z, w, .018), at(a, z, w)], paint.rafter);
  if (small) span(-1, -.8, 1, -.8);
  else if (arc === SMALL) {
    // 반지름이 큰 서까래의 아랫면은 양끝 법선을 달리 주어 빛을 둥글게 받는다.
    const start = m.parts.normal.length, dx = f.tx * m.cos + f.tz * m.sin, dz = f.tz * m.cos - f.tx * m.sin;
    span(-.866, -.81, .866, -.81);
    const n = m.parts.normal;
    for (let j = start; j < n.length; j += 3) {
      const side = j - start < 6 ? -1 : 1;
      n[j] = n[j] * .8 + side * dx * .6;
      n[j + 1] *= .8;
      n[j + 2] = n[j + 2] * .8 + side * dz * .6;
      const l = Math.hypot(n[j], n[j + 1], n[j + 2]);
      n[j] /= l; n[j + 1] /= l; n[j + 2] /= l;
    }
  }
  else {
    span(-1, 0, -.6, -.81);
    span(-.6, -.81, .6, -.81);
    span(.6, -.81, 1, 0);
  }
}

function squareRafter(m, f, a, b, r, shaft, tip) {
  const at = (p, s, t) => m.on(f, p[0] + s * r, p[1] - t * r, p[2]);
  flat(m, [at(a, -1, 2), at(b, -1, 2), at(b, 1, 2), at(a, 1, 2)], shaft);
  flat(m, [at(b, -1, 2), at(b, 1, 2), at(b, 1, 0), at(b, -1, 0)], tip);
}

/** 처마 끝의 기와 두께와 막새, 처마 밑 널과 서까래. body = 처마가 앉는 외목도리의 [반폭, 반깊이, 높이]. double이면 겹처마(부연)다. */
export function eaves(m, R, body, paint, { double = true, pitch = .46, lowStop = false, thick = .3, rafters = true, crossed = false, square = false } = {}) {
  const [bx, bz, by] = body;
  R.faces.forEach((side, index) => {
    const { f } = side, inHalf = R.sides ? bz * Math.tan(Math.PI / R.sides) : index < 2 ? bx : bz, inOut = R.sides || index < 2 ? bz : bx, outHalf = side.half(0), cols = edgeCount(m.fine, R.gable === 0 ? R.free : outHalf, R.corners);
    if (side.omit || R.gable === 0 && index > 1) return;
    const cut = crossed && side.near ? inOut / inHalf : 0;
    const gap = crossed && side.near ? R.Z / R.X : 0;
    const edge = t => side.at(t, 0, R.gable === 0 ? R.free : undefined);
    const fold = R.join ? Math.min(inHalf, R.join.axis - R.join.run + outHalf - inHalf + .35) : inHalf;
    const inside = t => {
      const link = side.junction(t);
      if (link) return t * (link.axis - f.nz * link.side * (link.run - (R.Z - inOut)));
      if (side.open * t > 0) return t * fold;
      return gap ? Math.sign(t) * lerp(cut, 1, (Math.abs(t) - gap) / (1 - gap)) * inHalf : t * (R.gable === 0 ? R.free : inHalf);
    };
    const inner = t => [inside(t), by, inOut], drop = R.gable === 0 ? 0 : .1 * (outHalf - inHalf) / 4 + .12;
    const low = t => {
      const p = edge(t), link = side.junction(t);
      // 골추녀 끝에서는 두 쪽 모두 같은 거리만큼 안으로 들인다.
      const cutback = gap ? Math.sign(t) * (1 - Math.abs(t)) / (1 - gap) : link ? -t * f.nz * link.side : 0;
      return [p[0] - cutback * .08, p[1] - thick, p[2] - .08];
    };
    const midway = t => { const p = mix(inner(t), low(t), double ? .62 : 1); return [p[0], p[1] - (double ? drop : 0), p[2]]; };
    const on = p => m.on(f, p[0], p[1], p[2]);
    const ranges = gap ? [[-1, -gap], [gap, 1]] : [[-1, 1]];
    const sample = (l, h, i) => lerp(l, h, (edgeAt(i / cols * 2 - 1) + 1) / 2);
    const strip = (a, b, hex) => {
      for (const [l, h] of ranges) for (let i = 0; i < cols; i++) {
        const t0 = sample(l, h, i), t1 = sample(l, h, i + 1);
        flat(m, [on(a(t0)), on(a(t1)), on(b(t1)), on(b(t0))], hex);
      }
    };
    if (!m.fine) {
      strip(edge, low, paint.eave);
      strip(inner, low, paint.soffit);
      return;
    }
    const face0 = t => { const p = edge(t); return [p[0], p[1] - thick * .55, p[2]]; };
    strip(edge, face0, paint.eave); strip(face0, low, paint.post); strip(inner, midway, paint.soffit); if (double) { const rim = t => { const p = midway(t); return [p[0], p[1] + .16, p[2]]; }; strip(midway, rim, paint.post); strip(rim, low, paint.soffit); }
    if (!rafters) return;
    const linked = u => side.junction(u) || side.open * u > 0;
    const start = linked(-1) ? edge(-1)[0] : -outHalf, end = linked(1) ? edge(1)[0] : outHalf;
    const n = Math.max(1, Math.round((end - start) / pitch)), reach = outHalf - inHalf;
    for (let i = 0; i <= n; i++) {
      const t = lerp(start, end, i / n);
      const u = (side.open || R.corners ? t / (t < 0 ? -start : end) : i / n * 2 - 1) * .985;
      const tuck = (R.gable === 0 ? 1 : Math.min(1, inHalf * .86 / (Math.abs(u) * outHalf || 1))), foot = Math.abs(u) * outHalf < inHalf * .86 || R.gable === 0 ? u * outHalf : Math.sign(u) * (inHalf * .86 + (Math.abs(u) * outHalf - inHalf * .86) * .14 * inHalf / (reach + .14 * inHalf));
      if (gap && (Math.abs(u) - gap) * outHalf < pitch * .45) continue;
      const e = low(u), a = [gap || linked(u) ? inner(u)[0] : foot, by - .02, inOut], c = midway(u), k = gap || linked(u) ? c[0] : tuck < 1 ? lerp(foot, e[0], .62) : e[0], b = [double ? k : e[0], double ? c[1] - .02 : e[1], double ? c[2] : e[2]], r = Math.min(.1, pitch * .2);
      if (square) squareRafter(m, f, a, b, r, paint.rafter, paint.tip);
      else roundRafter(m, f, a, b, r, paint);
      if (double) {
        const g = [b[0], b[1] + .12, b[2] - .03], h = [e[0], e[1] + .04, e[2] + .04];
        squareRafter(m, f, g, h, r * .82, paint.flying, paint.dot);
      }
      const [x, y, z] = edge(u), o = Math.min(.1, pitch * .21);
      flat(m, (lowStop ? LOW_STOP : STOP).map(([a, b]) => m.on(f, x + o * a, y + o * b, z + .022)), paint.disc);
    }
  });
}

/** 천추전의 용두 앞과 만춘전 용마루 끝을 막는 망와. 머리와 달리 얇은 드림새가 박공 쪽을 본다. */
function ridgeTile(m, [x, y, z], sign, height, width, paint, head) {
  const h = y + height, r = width * .59;
  const cap = [[-r, -height], [r, -height], [r, .01], [.8 * r, .09], [.48 * r, .14],
    [0, .16], [-.48 * r, .14], [-.8 * r, .09], [-r, .01]];
  if (m.fine) {
    figure(m, [x + sign * .025, h, z], [0, 1], cap, 1, .075, paint.ridge);
    const arc = q => [x + sign * .067, h + q[1], z + q[0]];
    for (let i = 2; i < 8; i++) {
      const lip = ([u, v]) => arc([.88 * u, v - .021]);
      flat(m, [arc(cap[i]), arc(cap[i + 1]), lip(cap[i + 1]), lip(cap[i])], paint.disc);
    }
    if (head) figure(m, [x - sign * .41, h - .022, z], [sign, 0], HEAD, .63, width * .79, paint.ridge, JAW);
  } else {
    flat(m, [0, 1, 2, 3, 5, 7, 8].map(i => [x + sign * .04, h + cap[i][1], z + cap[i][0]]), paint.ridge);
    if (head) flat(m, [[-.72, -.02], [-.51, .32], [-.32, .25], [-.06, .1], [-.1, -.06]].map(([u, v]) => [x + sign * u, h + v, z]), paint.ridge);
  }
}

/** 집옥재의 치미. 두꺼운 아래턱이 용마루를 물고 몸통 위쪽이 안으로 휜다. */
function chiwen(m, [x, y, z], sign, height, span, width, paint) {
  const outline = [[-.56, -.02], [-.34, -.11], [-.07, -.18], [-.06, -.42], [.13, -height / span],
    [.24, -.23], [.265, .14], [.21, .38], [.05, .56], [-.19, .63], [-.32, .58],
    [-.14, .51], [-.04, .42], [-.06, .34], [-.19, .32], [-.24, .39], [-.27, .29],
    [-.46, .22], [-.55, .12], [-.49, .07], [-.27, .085]];
  const at = ([u, v], d = 0) => [x + sign * u * span, y + height + v * span, z + d];
  if (!m.fine) {
    flat(m, [0, 4, 5, 6, 13, 17].map(i => at(outline[i])), paint.ridge);
    flat(m, [6, 7, 8, 12, 13].map(i => at(outline[i])), paint.ridge);
    flat(m, [8, 9, 10, 11, 12].map(i => at(outline[i])), paint.ridge);
    return;
  }
  figure(m, [x, y + height, z], [sign, 0], outline, span, width * 1.12, paint.ridge);
  for (const s of [-1, 1]) {
    const relief = (points, hex) => flat(m, points.map(p => at(p, s * width * .578)), hex);
    relief([[-.36, .175], [-.25, .158], [-.11, .235], [-.24, .207]], paint.eave);
    relief([[-.294, .125], [-.265, .1], [-.236, .125], [-.265, .147]], paint.disc);
    relief([[-.29, .08], [-.08, .03], [0, .12], [-.09, .071]], paint.eave);
    for (let k = 0; k < 3; k++) {
      const b = .16 + k * .085;
      relief([[.02, b], [.17, b + .025], [.17, b + .052], [.09, b + .043]], paint.eave);
    }
  }
}

/** 용마루를 감싸는 취두. 마루 끝을 원점으로 높이는 양성바름의 윗면에서 잰다. */
function chwi(m, [x, y, z], sign, height, span, width, paint, variant) {
  if (variant === 'chiwen') return chiwen(m, [x, y, z], sign, height, span, width, paint);
  const tip = variant === 'curl' ? [-.17, .54] : [.18, .55];
  const edge = [[-.69, -.12], [-.2, -.26], [.08, -height / span], [.24, -.28],
    [.23, .12], tip, [-.06, .46], [-.19, .27], [-.46, .23], [-.63, .08]];
  if (m.fine) {
    figure(m, [x, y + height, z], [sign, 0], edge, span, width * .64, paint.ridge);
    for (const d of [1, -1]) {
      const arc = [[-.56, -.052], [-.06, -.12], [.12, .06], [-.03, -.043], [-.51, .018]];
      flat(m, arc.map(([u, v]) => [x + sign * u * span, y + height + v * span, z + d * width * .34]), paint.eave);
    }
  } else {
    flat(m, [[-.65, -.07], [.08, -height / span], [.22, .13], tip, [-.31, .25]].map(([u, v]) => [x + sign * u * span, y + height + v * span, z]), paint.ridge);
  }
}

const HEAD = [[-.56, -.15, .72], [.34, -.18, .74], [.58, -.04, .56], [.42, .03, .76],
  [.68, .21, .62], [.4, .27, 1], [.22, .46, .8], [-.16, .55, 0], [-.07, .37, .76], [-.42, .21, 0]];
const JAW = [[0, 1, 3], [1, 2, 3], [3, 4, 5], [3, 5, 8], [5, 6, 8], [6, 7, 8], [0, 3, 8], [0, 8, 9]];

// 잡상은 맨 앞의 관모, 앉은 자세의 무릎, 엎드린 자세의 등과 주둥이로 실루엣이 갈린다.
const GUARD = [[-.3, -.07, .91], [.33, -.05, .9], [.3, .26, .76], [.08, .51, .8],
  [.28, .74, .5], [.19, 1, .65], [-.16, .97, .65], [-.12, .65, .71], [-.29, .41, 1]];
const ROBE = [[0, 1, 8], [1, 2, 8], [2, 3, 8], [8, 3, 7], [3, 4, 7], [4, 5, 7], [5, 6, 7]];
const SEATED = [[-.42, -.07, .9], [.29, -.07, 1], [.2, .35, .89], [.46, .54, 0],
  [.09, .87, .48], [-.1, .45, 0], [-.39, .33, 0]];
const LOW = [[-.46, -.08, .81], [.42, -.07, .79], [.32, .3, .87], [.55, .42, 0],
  [.17, .62, .79], [-.1, .31, 0], [-.39, .43, 0]];
const BACK = [[0, 1, 2], [0, 2, 5], [5, 6, 0], [5, 2, 4], [2, 3, 4]];

const OPEN_JAW = [[-.36, -.01], [.3, -.01], [.44, .08], [.48, .15], [.39, .14], [.35, .21],
  [.31, .14], [.16, .21], [.1, .32], [.17, .37], [.36, .42], [.39, .34], [.45, .45],
  [.52, .39], [.57, .53], [.55, .63], [.49, .66], [.13, .56], [.08, .65],
  [-.03, .65], [-.08, .57], [-.18, .64], [-.2, .7], [-.31, .69],
  [-.38, .786, .66], [-.47, .8, .61], [-.52, .74, .75], [-.48, .62], [-.53, .5], [-.5, .28]];

// 영화당의 내림마루 끝. 이마의 뿔과 열린 턱, 콧방울, 회반죽 받침을 각각 낮고 얇게 만든다.
function smallHead(m, path, height, width, size, paint) {
  const [a, b] = path, dz = Math.sign(a[2]), slope = (a[1] - b[1]) / Math.abs(a[2] - b[2]);
  const d = size * .69, pos = [a[0], a[1] + height - slope * d, a[2] - dz * d];
  const carve = (q, t, color) => figure(m, pos, [0, dz], q.map(([u, v, w]) => [u, v + slope * u * (1 - Math.min(1, v * 1.35) * .55), w]), size, t, color);
  carve([[-.55, -.16], [.51, -.16], [.41, .05], [-.45, .05]], width * .91, '#d7d2c3');
  carve(OPEN_JAW, width * .67, paint.ridge);
  for (const [u, v, r] of [[-.077, .499, .087], [.434, .555, .056]]) {
    const ring = range(8, i => [u + r * Math.cos(i * Math.PI / 4), v + r * Math.sin(i * Math.PI / 4)]);
    carve(ring, width * .738, paint.disc);
    carve(ring.map(([x, y]) => [lerp(u, x, .62), lerp(v, y, .62)]), width * .772, '#383838');
  }
}

/** 마루의 꺾이는 점 사이에서 각각의 발밑 높이와 물매를 찾는다. */
function procession(m, path, low, high, width, beasts, dragon, paint, open = false) {
  if (!m.fine || !(beasts || dragon)) return;
  const spans = [0], n = path.length - 1;
  for (let i = 1; i <= n; i++) spans.push(spans[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][2] - path[i - 1][2]));
  const step = Math.min(.56, spans[n] * .77 / (beasts + 1.45)), size = Math.min(.5, step * .93);
  const set = (u, shape, faces, scale, thickness, color) => {
    const i = Math.max(1, spans.findIndex(v => v >= u)), run = spans[i] - spans[i - 1];
    if (run < .001) return;
    const a = path[i - 1], b = path[i], t = (u - spans[i - 1]) / run, p = mix(a, b, t);
    const slope = (a[1] - b[1] - (high - low) / n) / run;
    p[1] += lerp(low, high, (i - 1 + t) / n);
    const profile = shape.map(([x, y, w]) => [x, y + slope * x, w]);
    figure(m, p, [a[0] - b[0], a[2] - b[2]], profile, scale, thickness, color, faces);
  };
  for (let i = 0; i < beasts; i++) {
    const shape = i === 0 ? GUARD : i % 2 ? SEATED : LOW;
    set((i + .83) * step, shape, i ? BACK : ROBE, size, Math.min(width * .58, size * .51), paint.beast);
  }
  if (dragon) {
    // 짧은 마루에서 용두의 코와 마지막 잡상의 등이 닿지 않게 간격을 둔다.
    const at = beasts ? step * (beasts + 1.32) : step * 1.22;
    const size = Math.min(step * 1.42, dragon);
    set(Math.min(spans[n] * .86, at), open ? OPEN_JAW : HEAD, open ? undefined : JAW, size, width * .75, paint.ridge);
  }
}

/** 마루와 장식. white면 양성바름, beasts = 추녀마루의 잡상 수, eagle = 취두 폭의 기준 길이. */
export function crests(m, R, paint, { white = true, beasts = 0, eagle = 0, upper = true, d1 = 1, width = .42, height = .75, dragon = beasts ? .85 : 0, bare = false, variant, rake, crossing = false } = {}) {
  const skinOf = white ? m.finish('stucco', '#cfcabd', .25, .35) : m.finish('stucco', '#6c7072', .4, .5), [front, back] = R.faces, n = m.fine ? 6 : 2;
  if (R.sides) {
    for (const side of R.faces) {
      const p = range(n + 1, i => { const q = side.at(1, i / n * .97); return m.on(side.f, q[0], q[1] - .05, q[2]); });
      ridge(m, p, width * .7, height * .45, skinOf);
      procession(m, p, height * .45, height * .45, width, beasts, 0, paint);
    }
    return;
  }
  const hipTop = Math.min(d1, R.gable), topHalf = R.gable < 1 ? R.free : R.wide(1);
  if (upper && d1 === 1) {
    if (!bare) {
      const line = range(n + 1, i => {
        const t = i / n * 2 - 1;
        const link = R.corners?.[Math.sign(t)];
        if (link) return [t * link.axis, R.top - .08, 0];
        if (R.join?.sign * t > 0) return [t * R.join.axis, R.top - .08, 0];
        return [t * (topHalf - .1), R.top - .08 + R.bend * t * t * (R.gable < 1 ? 1 : .4), 0];
      });
      const size = width * 1.05;
      if (crossing) {
        // 십자 용마루의 한 쌍만 가로 마루 옆면에서 끊어 절병통 아래를 한 겹으로 덮는다.
        const mid = n / 2, split = s => [s * (size / 2 - .002), line[mid][1], 0];
        ridge(m, [...line.slice(0, mid), split(-1)], size, height, skinOf);
        ridge(m, [split(1), ...line.slice(mid + 1)], size, height, skinOf);
      } else ridge(m, line, size, height, skinOf);
      for (const sign of [-1, 1]) {
        if (R.join?.sign === sign || R.corners?.[sign]) continue;
        const end = line[sign > 0 ? n : 0];
        if (variant === 'head' || variant === 'tile') ridgeTile(m, end, sign, height, width, paint, variant === 'head');
        else if (eagle) chwi(m, end, sign, height, eagle, width, paint, variant);
      }
    }
    if (R.gable < 1) for (const side of [front, back]) for (const s of [1, -1]) {
      if (side.open === s || side.junction(s)) continue;
      // 맞배 내림마루는 처마 끝보다 짧다. 중심 간격과 앞뒤 길이는 회칠한 부분에서 잰다.
      const start = rake ? (R.Z - rake.depth / 2) / R.run : R.gable || .06;
      const x = rake ? rake.span / 2 : R.free - .28;
      const p = range(4, i => {
        const q = side.at(s, lerp(start, .985, i / 3), R.free);
        return m.on(side.f, s * x, q[1] - .05, q[2]);
      });
      ridge(m, m.fine ? p : [p[0], p[3]], width * .8, height * .6, skinOf);
      if (variant === 'rakeHead' && dragon) {
        if (m.fine) smallHead(m, p, height * .6, width, dragon, paint);
        continue;
      }
      const rakeHead = variant === 'head' ? .53 : dragon * .9;
      if (rakeHead) procession(m, p, height * .6, height * .6, width, 0, rakeHead, paint, variant === 'open');
    }
  }
  if (R.gable > 0) for (const side of [front, back]) for (const s of [1, -1]) {
    const link = side.junction(s);
    if (link && (!link.hip || link.side === side.f.nz)) continue;
    if (link) {
      // 바깥 추녀마루는 한 번만 올린다. 안골은 빗물이 빠지는 자리다.
      const ds = range(n + 1, i => i * 2 <= n ? R.gable * i * 2 / n : lerp(R.gable, 1, i * 2 / n - 1));
      const p = ds.map(d => { const q = side.at(s, d); return m.on(side.f, q[0], q[1] - .05, q[2]); });
      ridge(m, p, width * .8, [height * .42, height * .6], skinOf);
      if (link.beasts) procession(m, p, height * .42, height * .6, width, link.beasts, dragon, paint);
      continue;
    }
    if (side.open === s) continue;
    const p = range(n + 1, i => { const q = side.at(s, lerp(.01, hipTop, i / n)); return m.on(side.f, q[0], q[1] - .05, q[2]); });
    ridge(m, p, width * .8, [height * .42, height * .6], skinOf);
    procession(m, p, height * .42, height * .6, width, beasts, variant === 'rakeHead' ? 0 : dragon, paint, variant === 'open');
  }
}

/** 행각 밖으로 뻗은 누각의 지붕. 안쪽 끝은 본채 물매에 사선으로 닿고 밖에만 합각이 생긴다. */
export function wingRoof(m, length, half, y, rise, paint) {
  const mat = m.finish('roof-tile', '#555b60', .35, .4), cap = m.finish('stucco', '#63696d', .4, .5);
  const h = t => y + rise * t * (.7 + .3 * t), g = .58, hip = d => length - half * d;
  const rows = m.fine ? [0, .2, .4, g, .81, 1] : [0, g, 1], sides = [-1, 1];
  const rim = (a, b, f, u0, u1) => {
    flat(m, [a, b, [b[0], y - .26, b[2]], [a[0], y - .26, a[2]]], paint.eave);
    const low = u => m.on(f, u, y - .26, 0), high = u => m.on(f, u, y, -1.65);
    flat(m, [low(u0), low(u1), high(u1), high(u0)], paint.soffit);
    if (m.fine) for (let u = u0 + .24; u < u1; u += .6) roundRafter(m, f, [u, y, -1.65], [u, y - .26, 0], .084, paint, true);
  };
  for (const s of sides) {
    const z = d => s * half * (1 - d);
    const point = d => [hip(d), h(d), z(d)];
    skin(m, rows.map(d => {
      const a = half * (1 - d) - .12, b = hip(Math.min(g, d));
      return [[a, h(d), z(d), a, d], [b, h(d), z(d), b, d]];
    }), mat);
    const end = rows.filter(d => d <= g);
    ridge(m, end.map(point), .29, .27, cap);
    const top = rows.filter(d => d >= g), x = hip(g);
    for (let k = 1; k < top.length; k++) {
      const a = top[k - 1], b = top[k];
      flat(m, [[x, h(g) - .12, z(a)], [x, h(g) - .12, z(b)], [x, h(b), z(b)], [x, h(a), z(a)]], paint.board);
      ridge(m, [[x, h(a), z(a)], [x, h(b), z(b)]], .23, .21, cap, { ends: false });
    }
    rim([half, y, z(0)], point(0), face(0, z(0), 0, s), s > 0 ? half : -length, s > 0 ? length : -half);
  }
  skin(m, rows.filter(d => d <= g).map(d => sides.map(s => {
    const z = s * half * (1 - d);
    return [hip(d), h(d), z, z, d];
  })), mat);
  rim([length, y, -half], [length, y, half], face(length, 0, 1, 0), -half, half);
  ridge(m, [[0, h(1), 0], [hip(g) + .32, h(1), 0]], .32, .32, cap);
}
