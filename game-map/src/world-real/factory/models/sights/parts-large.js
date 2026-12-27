// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md)
// 큰 명소 모형이 함께 쓰는 조립 부품. 좌표는 모형 자기 좌표(x 정면을 보고 오른쪽, y 위, z 정면 바깥쪽, 미터)다.
import { face } from '../mason.js';
import { curtain, pierced } from '../curtain.js';

/** 직사각 평면 [x0, x1, z0, z1]의 네 벽면과 u 범위. f 정면, b 뒤, r 오른쪽, l 왼쪽. */
export const sides = ([x0, x1, z0, z1]) => ({
  f: [face(0, z1, 0, 1), x0, x1], b: [face(0, z0, 0, -1), -x1, -x0],
  r: [face(x1, 0, 1, 0), -z1, -z0], l: [face(x0, 0, -1, 0), z0, z1],
});

const count = (from, to, pitch) => Math.max(1, Math.round((to - from) / pitch));

/** 창을 뚫은 벽 네 면. floors = [[창 아래, 창 위]], pitch 창 간격, width 창 폭. 멀리서는 층마다 유리 띠 하나다. */
export function punched(m, rect, y0, y1, finish, { floors, pitch = 3, width = 1.4, margin = 1, only = 'fbrl', depth = .25, tone = ['#34444f', '#2d3b46', '#3c4d58'], frame = '#3a4246', seed = 1 } = {}) {
  let k = 0;
  for (const [name, [f, u0, u1]] of Object.entries(sides(rect))) {
    k++;
    if (!only.includes(name)) continue;
    const n = Math.floor((u1 - u0 - margin * 2) / pitch), start = (u0 + u1 - n * pitch) / 2 + (pitch - width) / 2;
    if (!m.fine) {
      m.slab(f, u0, u1, y0, y1, 0, 0, finish, 'f');
      if (n > 0) for (const [a, b] of floors) m.leaf(f, [[start, a, .06], [start + n * pitch - pitch + width, a, .06], [start + n * pitch - pitch + width, b, .06], [start, b, .06]], tone[0], { rough: .2, metal: .3 });
      continue;
    }
    const windows = floors.flatMap(([a, b]) => Array.from({ length: Math.max(0, n) }, (_, i) => [start + i * pitch, start + i * pitch + width, a, b]));
    pierced(m, f, u0, u1, y0, y1, 0, windows, finish, { depth, tones: tone, bay: width, row: 9, frame, seed: seed + k * 31, backed: false });
  }
}

/** 벽 네 면(창 없음). */
export function shell(m, rect, y0, y1, finish, only = 'fbrl') {
  for (const [name, [f, u0, u1]] of Object.entries(sides(rect))) if (only.includes(name)) m.slab(f, u0, u1, y0, y1, 0, 0, finish, 'f', { eaves: y1 });
}

/** 평지붕. */
export function lid(m, [x0, x1, z0, z1], y, finish) { m.floor([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y, finish); }

/** 유리 커튼월 네 면. */
export function glassBox(m, rect, y0, y1, { only = 'fbrl', bay = 3, row = 3.6, tones = ['#5b7686', '#526c7c', '#64808f'], frame = '#c3c8ca', line = .1, seed = 3, finish, floor = 0, slab } = {}) {
  let k = 0;
  for (const [name, [f, u0, u1]] of Object.entries(sides(rect))) {
    k++;
    if (only.includes(name)) curtain(m, f, u0, u1, y0, y1, 0, { bay: m.fine ? bay : count(u0, u1, 24) && bay, row, tones, frame, line, seed: seed + k * 17, rooms: 'glass', ...(finish && { finish }), floor, ...(slab && { slab }) });
  }
}

const ring = (cx, cz, rx, rz, y, a) => [cx + Math.sin(a) * rx, y, cz + Math.cos(a) * rz];

/** 세운 원통·원뿔대의 옆면(돌). a0~a1은 앞(+z)에서 오른쪽으로 잰 각이다. */
export function drum(m, cx, cz, r0, r1, y0, y1, finish, n = 24, { a0 = 0, a1 = Math.PI * 2, rz0 = r0, rz1 = r1, eaves = y1, shade } = {}) {
  for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n, c = (a + b) / 2;
    m.poly([ring(cx, cz, r0, rz0, y0, a), ring(cx, cz, r0, rz0, y0, b), ring(cx, cz, r1, rz1, y1, b), ring(cx, cz, r1, rz1, y1, a)], finish, [Math.sin(c), (r0 - r1) / Math.max(.1, y1 - y0), Math.cos(c)], { eaves, shade });
  }
}

/** 유리·금속의 원통 옆면. */
export function tube(m, cx, cz, r0, r1, y0, y1, color, look, n = 24, { a0 = 0, a1 = Math.PI * 2, rz0 = r0, rz1 = r1, tones } = {}) {
  for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n, c = (a + b) / 2;
    solid(m, [ring(cx, cz, r0, rz0, y0, a), ring(cx, cz, r0, rz0, y0, b), ring(cx, cz, r1, rz1, y1, b), ring(cx, cz, r1, rz1, y1, a)], tones ? tones[i % tones.length] : color, look, [Math.sin(c), (r0 - r1) / Math.max(.1, y1 - y0), Math.cos(c)]);
  }
}

/** 유리·금속 볼록 다각형 한 장(모형 좌표). hint가 바깥 방향이다. */
export function solid(m, points, color, look, hint) {
  const p = points.map(v => m.place(v)), h = [hint[0] * m.cos + hint[2] * m.sin, hint[1], -hint[0] * m.sin + hint[2] * m.cos], tri = [];
  for (let i = 2; i < p.length; i++) {
    const [a, b, c] = [p[0], p[i - 1], p[i]], q = [0, 1, 2].map(k => b[k] - a[k]), r = [0, 1, 2].map(k => c[k] - a[k]);
    const n = [q[1] * r[2] - q[2] * r[1], q[2] * r[0] - q[0] * r[2], q[0] * r[1] - q[1] * r[0]];
    if (Math.hypot(...n) < 1e-6) continue;
    tri.push(...a, ...(n[0] * h[0] + n[1] * h[1] + n[2] * h[2] > 0 ? [...b, ...c] : [...c, ...b]));
  }
  if (tri.length) m.parts.flat(tri, color, look);
}

/** 돔·반구 지붕. 바닥 반지름 r, 높이 h. seams면 마루 살을 앞에 덧댄다. */
export function dome(m, cx, y, cz, r, h, color, look, { n = 32, rows = 8, rz = r, seam, seams = 0, tones } = {}) {
  const at = (j, a, lift = 0) => { const t = j / rows * Math.PI / 2; return [cx + Math.sin(a) * (r + lift) * Math.cos(t), y + (h + lift) * Math.sin(t), cz + Math.cos(a) * (rz + lift) * Math.cos(t)]; };
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    const a = i * 2 * Math.PI / n, b = (i + 1) * 2 * Math.PI / n, c = (a + b) / 2;
    const quad = j === rows - 1 ? [at(j, a), at(j, b), at(rows, c)] : [at(j, a), at(j, b), at(j + 1, b), at(j + 1, a)];
    solid(m, quad, tones ? tones[i % tones.length] : color, look, [Math.sin(c), j / rows + .2, Math.cos(c)]);
  }
  if (m.fine) for (let i = 0; i < seams; i++) {
    const a = i * 2 * Math.PI / seams, d = .25 / r;
    for (let j = 0; j < rows - 1; j++) solid(m, [at(j, a - d, .08), at(j, a + d, .08), at(j + 1, a + d, .08), at(j + 1, a - d, .08)], seam, look, [Math.sin(a), j / rows + .2, Math.cos(a)]);
  }
}

/** 둥근 기둥 하나. */
export function column(m, x, z, y0, y1, r, finish, n = 8) { drum(m, x, z, r, r * .88, y0, y1, finish, m.fine ? n : 3, { a0: Math.PI / 8 }); }

/** 네모 기둥(위로 조금 좁아진다). */
export function pier(m, x, z, y0, y1, w, d, finish, top = 1) { m.block([x - w / 2, x + w / 2, z - d / 2, z + d / 2], y0, [x - w * top / 2, x + w * top / 2, z - d * top / 2, z + d * top / 2], y1, finish); }

/** 정면 앞 계단: 윗변 z = z0, 앞으로 run m 나가며 h m 내려간다. */
export function stairs(m, x0, x1, z0, run, h, finish, n = 10, base = 0) {
  const k = m.fine ? n : 2;
  for (let i = 0; i < k; i++) m.box(x0, x1, base, base + h * (k - i) / k, z0 + run * i / k, z0 + run * (i + 1) / k, finish, 'flrt', { eaves: null });
}

/** 윤곽 점 [x, z]을 count개로 고르게 다시 뽑는다. */
export function resample(ring, count) {
  const len = ring.map((p, i) => Math.hypot(ring[(i + 1) % ring.length][0] - p[0], ring[(i + 1) % ring.length][1] - p[1])), total = len.reduce((a, b) => a + b, 0);
  let i = 0, past = 0;
  return Array.from({ length: count }, (_, k) => {
    const d = total * k / count;
    while (past + len[i] < d && i < ring.length - 1) past += len[i++];
    const t = (d - past) / (len[i] || 1), a = ring[i], b = ring[(i + 1) % ring.length];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  });
}

/** 점 c를 가운데로 k배 줄인 윤곽을 높이 y에 놓는다. */
export const scaled = (ring, [cx, cz], k, y) => ring.map(([x, z]) => [cx + (x - cx) * k, typeof y === 'function' ? y(x, z) : y, cz + (z - cz) * k]);

/** 두 고리를 잇는 띠(유리·금속). 바깥은 가운데에서 멀어지는 쪽, up이면 위쪽이다. */
export function hoop(m, a, b, center, color, look, { tones, up = .3 } = {}) {
  for (let i = 0; i < a.length; i++) {
    const j = (i + 1) % a.length, out = [(a[i][0] + a[j][0]) / 2 - center[0], 0, (a[i][2] + a[j][2]) / 2 - center[1]], L = Math.hypot(out[0], out[2]) || 1;
    solid(m, [a[i], a[j], b[j], b[i]], tones ? tones[i % tones.length] : color, look, [out[0] / L, up, out[2] / L]);
  }
}

/** 두 고리를 잇는 띠(돌). */
export function band(m, a, b, center, finish, { up = .1, shade } = {}) {
  for (let i = 0; i < a.length; i++) {
    const j = (i + 1) % a.length, out = [(a[i][0] + a[j][0]) / 2 - center[0], (a[i][2] + a[j][2]) / 2 - center[1]], L = Math.hypot(...out) || 1;
    m.poly([a[i], a[j], b[j], b[i]], finish, [out[0] / L, up, out[1] / L], { eaves: Math.max(a[i][1], b[i][1]), shade });
  }
}

/** 가는 강재 한 가닥. */
export function strut(m, a, b, thick, color, look = { rough: .4, metal: .6 }) { m.parts.bar(m.place(a), m.place(b), thick, color, { sides: 4, ...look }); }

/** 아래에서 위로 쌓은 고리를 한 장으로 잇는다. 첫 점을 복제하지 않아 이음선 양쪽이 같은 법선을 쓴다. */
export function roundedSkin(m, rings, color, finish, apex) {
  const first = rings[0], count = first.length, position = [], index = [];
  const reverse = first.reduce((area, [x, , z], i) => {
    const next = first[(i + 1) % count];
    return area + x * next[2] - z * next[0];
  }, 0) > 0;
  for (const ring of rings) for (let i = 0; i < count; i++) {
    position.push(...m.place(ring[reverse ? count - 1 - i : i]));
  }
  const tip = position.length / 3;
  if (apex) position.push(...m.place(apex));
  const triangle = (a, b, c) => index.push(a, b, c);
  for (let row = 0; row < rings.length; row++) for (let i = 0; i < count; i++) {
    const a = row * count + i, b = row * count + (i + 1) % count;
    if (row + 1 < rings.length) {
      triangle(a, b, b + count);
      triangle(a, b + count, a + count);
    } else if (apex) triangle(a, b, tip);
  }
  smoothSurface(m, position, index, color, finish);
}

/** 열린 지붕을 좌우로 건너는 줄끼리 잇는다. 삼각형으로 모이는 처음과 끝은 한 점만 둔다. */
export function foldedRoof(m, rows, color, finish) {
  const position = [], index = [];
  let last = 0;
  for (let k = 0; k < rows.length; k++) {
    const row = rows[k], start = position.length / 3;
    for (const p of row) position.push(...m.place(p));
    if (k > 0) {
      const count = rows[k - 1].length;
      for (let i = 1; i < Math.max(row.length, count); i++) {
        const a = last + i - 1, b = start + i - 1;
        if (count === 1) index.push(last, b, b + 1);
        else if (row.length === 1) index.push(a, start, a + 1);
        else index.push(a, b, b + 1, a, b + 1, a + 1);
      }
    }
    last = start;
  }
  smoothSurface(m, position, index, color, finish);
}

function smoothSurface(m, position, index, color, finish) {
  const normal = Array(position.length).fill(0);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2];
    const i = a * 3, j = b * 3, k = c * 3;
    const x = position[j] - position[i], y = position[j + 1] - position[i + 1], z = position[j + 2] - position[i + 2];
    const u = position[k] - position[i], v = position[k + 1] - position[i + 1], w = position[k + 2] - position[i + 2];
    for (const p of [i, j, k]) {
      normal[p] += y * w - z * v;
      normal[p + 1] += z * u - x * w;
      normal[p + 2] += x * v - y * u;
    }
  }
  // Parts.add가 다른 부품과 같은 방법으로 법선을 단위 벡터로 만들고 재질 값을 채운다.
  m.parts.add({ attributes: { position: { array: position }, normal: { array: normal } }, index: { array: index } }, undefined, color, finish);
}

/** 측량한 윤곽을 따라 양쪽 모서리를 두 번 깎고 같은 거리마다 곡면의 꼭짓점을 놓는다. */
export function curvedRing(outline, count) {
  let ring = outline;
  for (let j = 0; j < 2; j++) {
    const cut = [];
    for (let i = 0; i < ring.length; i++) {
      const [x, z] = ring[i], [u, v] = ring[(i + 1) % ring.length];
      cut.push([x * .75 + u * .25, z * .75 + v * .25], [x * .25 + u * .75, z * .25 + v * .75]);
    }
    ring = cut;
  }
  return resample(ring, count);
}

/** 굵은 뼈대 사이의 가는 창살과 사선. 곡면에 붙은 두 점을 폭이 일정한 띠로 잇는다. */
export function ribbon(m, a, b, width, out, color, finish) {
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
  const u = y * out[2] - z * out[1], v = z * out[0] - x * out[2], w = x * out[1] - y * out[0];
  const k = width / (2 * Math.hypot(u, v, w));
  if (!Number.isFinite(k)) return;
  const edge = (p, t) => [p[0] + u * t, p[1] + v * t, p[2] + w * t];
  solid(m, [edge(a, -k), edge(b, -k), edge(b, k), edge(a, k)], color, finish, out);
}

/** 정면에서 본 직사각형 유리나 금속 한 장. */
export function panel(m, f, u0, u1, y0, y1, w, color, look) {
  m.leaf(f, [[u0, y0, w], [u1, y0, w], [u1, y1, w], [u0, y1, w]], color, look);
}

/** 쌍여닫이 유리문. 양쪽 세로 틀, 문지방과 손잡이를 유리보다 앞으로 내민다. */
export function glassDoors(m, f, u0, u1, y, h, w, pairs, { tone = '#354655', steel = '#bfbdad', glow = -.32 } = {}) {
  const metal = { metal: .6, rough: .33 };
  panel(m, f, u0, u1, y, y + h, w, tone, { rough: .12, metal: .46, glow });
  if (!m.fine) return;
  const width = (u1 - u0) / (2 * pairs);
  for (let i = 0; i <= pairs * 2; i++) {
    const u = u0 + width * i;
    panel(m, f, u - .057, u + .057, y, y + h, w + .05, steel, metal);
    if (i % 2) for (const side of [-1, 1]) {
      const x = u + side * .17;
      panel(m, f, x - .038, x + .038, y + .78, y + 1.68, w + .14, steel, metal);
    }
  }
  for (const base of [y, y + h - .13]) panel(m, f, u0, u1, base, base + .13, w + .09, steel, metal);
}

/** 오목한 평면도에 맞춰 각 벽의 가로축을 잡는다. u=0은 밖에서 보아 왼쪽 끝이다. */
export function perimeter(path, draw) {
  let area = 0;
  for (let i = 0; i < path.length; i++) {
    const [x, z] = path[i], [u, v] = path[(i + 1) % path.length];
    area += x * v - z * u;
  }
  for (let i = 0; i < path.length; i++) {
    const p = path[i], q = path[(i + 1) % path.length];
    const [x, z] = area > 0 ? q : p, [u, v] = area > 0 ? p : q;
    const d = Math.hypot(u - x, v - z);
    if (d > .001) draw(face(x, z, (z - v) / d, (u - x) / d), d, i);
  }
}

/** 평면에서 오려 낸 건물 한 단. 처마와 지면에 닿는 선의 길이를 그대로 쓴다. */
export function storey(m, path, y0, y1, finish, roof, detail) {
  if (roof) m.floor(path, y1, roof);
  perimeter(path, (f, width, i) => {
    m.slab(f, 0, width, y0, y1, 0, 0, finish, 'f');
    if (detail) detail(f, width, i);
  });
}

/** 지붕의 사각 개구부. 가장자리보다 낮은 뚜껑을 두른다. */
export function roofWell(m, x, z, y, dx, dz, h, finish, cap = '#44484a') {
  const a = x - dx / 2, b = x + dx / 2, c = z - dz / 2, d = z + dz / 2;
  if (!m.fine) {
    m.box(a, b, y, y + h, c, d, finish, 'fblr');
    panelTop(m, a, b, c, d, y + h, cap);
    return;
  }
  const t = Math.min(.26, dx * .1, dz * .1);
  m.box(a, a + t, y, y + h, c, d, finish);
  m.box(b - t, b, y, y + h, c, d, finish);
  for (const w of [c, d - t]) m.box(a + t, b - t, y, y + h, w, w + t, finish, 'fbt');
  panelTop(m, a + t, b - t, c + t, d - t, y + h * .37, cap);
}

function panelTop(m, a, b, c, d, y, cap) {
  solid(m, [[a, y, c], [b, y, c], [b, y, d], [a, y, d]], cap, { rough: .47, metal: .29 }, [0, 1, 0]);
}

/** 여러 층에서 창 사이 벽이 일렬로 설 때 쓴다. 층마다 다른 창의 아래·위 높이를 지정한다.
 *  먼 모형은 유리와 세로 벽을 위아래로 잇는다. 가로 띠와 세로 벽 사이로 창 한 칸씩 보인다. */
export function windowBays(m, f, u0, u1, y0, y1, w, stone, rows, n, {
  pier = .85, depth = .39, frame = '#817d73', line = .08, mullions = 1, rail = .35,
  tones = ['#44535c', '#3b4950', '#56626b', '#33424c'], dark = -.1, lit = .31, seed = 0, sill,
} = {}) {
  const pitch = (u1 - u0) / n, inset = Math.min(pitch * .39, pier * .5);
  const metal = { metal: .54, rough: .37 }, glass = { metal: .32, rough: .18, glow: dark };
  if (!m.fine) {
    panel(m, f, u0, u1, y0, y1, w - .2, tones[0], glass);
    if (pier >= 1.01) for (let i = 1; i < n; i++) {
      const x = u0 + pitch * i;
      m.slab(f, x - inset, x + inset, y0, y1, w - .1, w - .06, stone, 'f');
    }
  } else {
    // 600m에서 좁은 창을 걷어낸 뒤에도 안쪽 벽은 보인다.
    m.slab(f, u0, u1, y0, y1, w - depth - .19, w - depth - .18, stone, 'f');
  }
  let ledge = y0;
  const stoneBand = (a, b) => {
    if (b - a < .001) return;
    m.slab(f, u0, u1, a, b, w - depth, w, stone, m.fine ? 'ftu' : 'f');
  };
  for (let j = 0; j < rows.length; j++) {
    const [a, b] = rows[j];
    stoneBand(ledge, a);
    ledge = b;
    if (!m.fine) continue;
    for (let i = 0; i <= n; i++) {
      const x = u0 + pitch * i;
      m.slab(f, Math.max(u0, x - inset), Math.min(u1, x + inset), a, b, w - depth, w, stone, 'flr');
      if (i === n) break;
      const l = x + inset, r = x + pitch - inset, z = w - depth;
      const value = (seed + (i + 1) * 773 + (j + 1) * 479 + i * j * 331) % 997;
      panel(m, f, l, r, a, b, z, tones[value % tones.length], value < 997 * lit ? { ...glass, glow: -.21 - value % 7 * .043 } : glass);
      for (let k = 1; k <= mullions; k++) {
        const u = l + (r - l) * k / (mullions + 1);
        panel(m, f, u - line / 2, u + line / 2, a, b, z + .066, frame, metal);
      }
      if (rail) {
        const h = a + (b - a) * rail;
        panel(m, f, l, r, h - line / 2, h + line / 2, z + .09, frame, metal);
      }
      if (sill) m.slab(f, l - .09, r + .09, a - .11, a + .04, z, w + .12, sill, 'flrtu');
    }
  }
  stoneBand(ledge, y1);
}

/** 항공사진에서 확인한 지붕 위 어두운 판. 긴 줄눈, 반사색과 가장자리까지 한 벌이다. */
export function roofArray(m, x0, x1, z0, z1, y, across, deep, color = '#364d5d') {
  const at = h => [[x0, h, z0], [x0, h, z1], [x1, h, z1], [x1, h, z0]];
  const metal = { metal: .42, rough: .34 }, up = [0, 1, 0];
  solid(m, at(y), color, metal, up);
  if (!m.fine) return;
  for (let i = 0; i <= across; i++) {
    const x = x0 + (x1 - x0) * i / across;
    ribbon(m, [x, y + .037, z0], [x, y + .037, z1], i === 0 || i === across ? .17 : .054, up, '#a3aeb2', metal);
  }
  for (let i = 0; i <= deep; i++) {
    const z = z0 + (z1 - z0) * i / deep;
    ribbon(m, [x0, y + .043, z], [x1, y + .043, z], i === 0 || i === deep ? .17 : .068, up, '#85939c', metal);
  }
}

/** 한가람 두 미술관의 도로 쪽 돌 박공. 안쪽 창과 바깥 경사판 사이를 비운다. */
export function gableWindow(m, f, u, stone, band, low) {
  const high = low + 6.04, frame = { rough: .42, metal: .43 };
  const tint = { rough: .19, metal: .39, glow: -.34 };
  panel(m, f, u - 3.44, u + 3.44, low, low + 1.99, .23, '#374955', tint);
  m.slab(f, u - 3.91, u + 3.91, low - .33, low, .03, 2.16, band, 'flrtu');
  for (const s of [-1, 1]) {
    const x = u + s * 3.48;
    m.slab(f, x - .29, x + .29, low, low + 3.8, -.11, 2.16, stone, 'flrt');
    const slab = [[x, low + 3.5, 0], [u, high, 0], [u, high, 2.16], [x, low + 3.5, 2.16]];
    m.sheet(f, slab, stone, [s, 1, 0]);
    m.sheet(f, slab.map(([x, y, w]) => [x, y - .55, w]), band, [-s, -1, 0]);
    m.sheet(f, [[x, low + 2.94, 2.16], [u, high - .55, 2.16], [u, high, 2.16], [x, low + 3.5, 2.16]], stone, [0, 0, 1]);
  }
  if (!m.fine) return;
  for (const i of [-3, -2, -1, 0, 1, 2, 3]) panel(m, f, u + i * 1.04 - .067, u + i * 1.04 + .067, low, low + 1.99, .33, '#8a9192', frame);
  for (const y of [low + .82, low + 1.86]) panel(m, f, u - 3.47, u + 3.47, y, y + .11, .36, '#878d8d', frame);
  for (const s of [-1, 1]) m.slab(f, u + s * 2.34 - .24, u + s * 2.34 + .24, low, low + .54, .24, 1.64, band);
}

/** 같은 자리에 이어지는 깊은 창. 세로 벽은 한 줄로, 인방과 창턱은 한 층으로 묶는다.
 *  가까운 모형만 유리 한 장씩의 반사와 불빛, 가장자리의 그늘을 더한다. */
export function recesses(m, f, a, b, rows, n, w, wall, {
  clear = 1.53, depth = .4, frame = '#6a7174', tones = ['#465661', '#344955', '#485462'],
  seed = 0, lit = .21, rail = .8, jamb = true, panes = 1, backing = true,
} = {}) {
  const dy = rows[0][0], high = rows[rows.length - 1][1], pitch = (b - a) / n;
  const radius = (pitch - Math.min(pitch - .06, clear)) / 2;
  const glass = { rough: .2, metal: .31, glow: -.13 }, metal = { rough: .4, metal: .55 };
  const glassZ = w - depth;
  if (backing || !m.fine) panel(m, f, a, b, dy, high, glassZ - .044, tones[0], glass);
  // 먼 모형에서도 세로로 이어진 돌살과 가로 띠가 서로 겹쳐 창을 나눈다.
  for (let i = 0; i <= n; i++) {
    const x = a + i * pitch;
    m.slab(f, Math.max(a, x - radius), Math.min(b, x + radius), dy, high, glassZ - .015, w, wall, m.fine ? 'flr' : 'f');
  }
  for (let j = 0; j < rows.length; j++) {
    const [lo, hi] = rows[j];
    if (j) m.slab(f, a, b, rows[j - 1][1], lo, glassZ - .016, w - .04, wall, m.fine ? 'ftu' : 'f');
    if (!m.fine) continue;
    if (jamb) {
      panel(m, f, a, b, lo, lo + .089, glassZ + .021, frame, metal);
      panel(m, f, a, b, hi - .117, hi, glassZ + .021, frame, metal);
    }
    if (rail) {
      const y = lo + (hi - lo) * rail;
      panel(m, f, a, b, y - .043, y + .043, glassZ + .057, frame, metal);
    }
    for (let i = 0; i < n; i++) {
      const x = a + pitch * i + radius, end = a + pitch * (i + 1) - radius;
      const k = (i * 829 + j * 541 + (j + 13) * i * 103 + seed) % 1031;
      panel(m, f, x, end, lo, hi, glassZ, tones[k % tones.length], k < lit * 1031 ? { ...glass, glow: -.28 - k % 11 * .024 } : glass);
      for (let l = 1; l < panes; l++) {
        const u = x + l * (end - x) / panes;
        panel(m, f, u - .061, u + .061, lo, hi, glassZ + .057, frame, metal);
      }
    }
  }
}

/** 교체하는 포스터를 제외하고 석벽에 남는 고정 틀과 걸쇠만 놓는다. */
export function displayFrame(m, f, a, b, y, h, w, trim) {
  if (!m.fine) return;
  const metal = { rough: .46, metal: .32 };
  for (const u of [a, b]) m.slab(f, u - .055, u + .055, y, h, w, w + .126, trim, 'flrt');
  for (const v of [y, h]) {
    m.slab(f, a, b, v - .049, v + .049, w, w + .147, trim, 'ftu');
    for (let i = 0; i <= 4; i++) {
      const p = a + .22 + (b - a - .44) * i / 4;
      panel(m, f, p - .061, p + .061, v - .101, v + .106, w + .176, '#666357', metal);
    }
  }
}

/** 두 처마와 용마루, 끝의 두 삼각형을 잇는다. 끝을 안으로 당기면 네 면이 모두 경사진다. */
export function pitched(m, rect, y, top, finish, {
  across = true, setback = 0, gable = finish, ridge = '#4a5356', seam = 0, pitch = .38,
} = {}) {
  const [x0, x1, z0, z1] = rect;
  const [u0, u1, v0, v1] = across ? rect : [z0, z1, x0, x1];
  const mid = (v0 + v1) / 2, rise = top - y;
  const place = (u, h, v) => across ? [u, h, v] : [v, h, u];
  const cover = { rough: .52, metal: .33 };
  const a = place(u0 + setback, top, mid), b = place(u1 - setback, top, mid);
  for (const side of [-1, 1]) {
    const v = side < 0 ? v0 : v1;
    const out = place(0, Math.abs(v - mid) / rise, side);
    m.poly([place(u0, y, v), place(u1, y, v), b, a], finish, out);
    const u = side < 0 ? u0 : u1, peak = side < 0 ? a : b;
    m.poly([place(u, y, v0), place(u, y, v1), peak], gable, place(side, setback / rise, 0));
    if (!m.fine) continue;
    if (setback) for (const edge of [v0, v1]) strut(m, place(u, y, edge), peak, .12, ridge, cover);
    if (!seam) continue;
    const n = Math.ceil(Math.hypot(mid - v, rise) / pitch);
    for (let k = 1; k < n; k++) {
      const t = k / n, h = y + t * rise + .026, d = v + (mid - v) * t;
      ribbon(m, place(u0 + t * setback, h, d), place(u1 - t * setback, h, d), .041, out, seam, cover);
    }
  }
  if (m.fine) strut(m, a, b, .17, ridge, cover);
}

/** 양쪽 원호를 위에서 잇는 뾰족아치 창. 유리는 안으로 들이고 돌 테두리의 안쪽 면을 따로 둔다. */
export function lancet(m, f, u, y, width, high, w, stone, {
  rise = width * .64, lip = .115, depth = .19, n = 4, bars = 2, mullion = true,
  frame = '#433e3b', tone = '#374455', glow = -.17, finish = { rough: .2, metal: .35, glow },
} = {}) {
  const r = width * .5, a = u - r, b = u + r, spring = high - rise;
  const metal = { rough: .45, metal: .33 }, k = m.fine ? n : 1;
  panel(m, f, a, b, y, spring, w, tone, finish);
  const arc = (s, j, inset = 0, t = 0) => {
    const v = j / k, h = rise + inset;
    // 반쪽 너비와 아치의 높이로 반지름을 구한다. 아치 정상에 두 원호를 모은다.
    const half = r + inset, radius = (h * h + half * half) / (2 * half);
    const angle = Math.atan2(h, Math.max(.001, radius - half)) * v;
    return [u + s * (j === k ? 0 : half - radius * (1 - Math.cos(angle))), spring + h * Math.sin(angle), w + t];
  };
  if (!m.fine) {
    m.leaf(f, [[a, spring, w], [b, spring, w], [u, high, w]], tone, finish);
    return;
  }
  const t = Math.min(.051, r * .081);
  for (const s of [-1, 1]) {
    const edge = u + s * r;
    m.slab(f, Math.min(edge, edge + s * lip), Math.max(edge, edge + s * lip), y, spring, w - .04, w + depth, stone, 'flr');
    panel(m, f, edge - t, edge + t, y, spring, w + .033, frame, metal);
    for (let i = 0; i < k; i++) {
      const first = arc(s, i), last = arc(s, i + 1), p = arc(s, i, 0, depth), q = arc(s, i + 1, 0, depth);
      m.leaf(f, [[u, spring, w], first, last], tone, finish);
      m.sheet(f, [first, last, q, p], stone, [-s, -.4, 0]);
      m.sheet(f, [p, q, arc(s, i + 1, lip, depth), arc(s, i, lip, depth)], stone);
    }
  }
  if (mullion) panel(m, f, u - t, u + t, y, high, w + .055, frame, metal);
  for (let j = 1; j <= bars; j++) {
    const h = y + (spring - y) * j / bars;
    panel(m, f, a, b, h - t, h + t, w + .049, frame, metal);
  }
  m.slab(f, a - lip, b + lip, y - lip, y, w - .04, w + depth + .069, stone, 'ftu');
}

/** 돌 인방 하나에 나란히 놓은 세로창. 검은 쇠틀과 흰 창살의 폭을 따로 줄 수 있다. */
export function sash(m, f, u, y, high, width, n, w, frame, {
  lip = .133, depth = .167, metal = '#332d2a', tones = ['#485565', '#303d48', '#4a545c'],
  across = 3, rows = 5, glow = -.116, bar = .026, trim = true,
} = {}) {
  const a = u - width / 2, b = u + width / 2, step = width / n;
  const iron = { metal: .32, rough: .45 };
  panel(m, f, a, b, y, high, w, tones[0], { rough: .23, metal: .26, glow });
  const d = w + depth;
  for (let i = 0; i <= n; i++) {
    const x = a + step * i, h = i === 0 || i === n ? lip * .65 : lip * .5;
    m.slab(f, x - h, x + h, y, high, w - .044, d, frame, m.fine ? 'flr' : 'f');
    if (!m.fine || !i) continue;
    const p = x - step + .5 * lip, q = x - .5 * lip, width = q - p;
    panel(m, f, p, q, y, high, w + .024, tones[i % tones.length], { rough: .19, metal: .28, glow: i % 3 ? glow : glow * .62 });
    for (let k = 0; k <= across; k++) {
      const c = p + width * k / across, t = k === 0 || k === across ? bar * 2.1 : bar * .49;
      panel(m, f, c - t, c + t, y, high, w + .051, metal, iron);
    }
    for (let k = 0; k <= rows; k++) {
      const c = y + (high - y) * k / rows;
      const t = k === 0 || k === rows ? bar * 2.1 : k === rows - 2 ? bar * 1.86 : bar * .49;
      panel(m, f, p, q, c - t, c + t, w + .069, metal, iron);
    }
  }
  if (!trim) return;
  const sides = m.fine ? 'flrtu' : 'f';
  m.slab(f, a - lip, b + lip, y - lip, y, w - .061, d + .092, frame, sides);
  m.slab(f, a - lip, b + lip, high, high + lip, w - .061, d + .041, frame, sides);
}
