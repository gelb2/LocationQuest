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
