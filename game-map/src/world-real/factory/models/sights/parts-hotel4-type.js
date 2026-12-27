// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#치수와-사진)
import { ShapeUtils, Vector2 } from 'three';
import { letters } from '../letters.js';
import { steel } from './parts-hotel.js';

// letters에 없는 약자와 구두점. 한 칸의 폭과 획을 함께 적는다.
const extra = {
  '!': [.22, [[.105, .3], [.105, 1]], [[.105, .045], [.105, .075]]],
  "'": [.22, [[.08, .78], [.14, 1]]],
  '’': [.22, [[.04, .75], [.14, .9], [.14, 1]]],
  '.': [.2, [[.1, .04], [.1, .07]]],
  '&': [.85, [[.8, 0], [.21, .69], [.2, .83], [.32, 1], [.5, 1], [.62, .87], [.6, .73],
    [.14, .41], [.06, .25], [.07, .13], [.21, 0], [.39, 0], [.56, .14], [.78, .52]]],
  j: [.33, [[.22, .65], [.22, -.17], [.1, -.28], [0, -.28]], [[.22, .9], [.22, .94]]],
  q: [.6, [[.53, .65], [.53, -.28]], [[.53, .51], [.38, .66], [.18, .66], [.04, .48], [.04, .18], [.18, 0], [.38, 0], [.53, .16]]],
};

const cross = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
const point = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const key = p => Math.round(p[0] * 1e6) + '/' + Math.round(p[1] * 1e6);

/** 획의 한 변 a–b가 다른 획 안에 들어오는 구간을 찾는다. 일치하는 변은 한쪽만 남긴다. */
function overlap(a, b, quad, earlier) {
  let start = 0, end = 1;
  for (let i = 0; i < 4; i++) {
    const p = quad[i], q = quad[(i + 1) % 4], s = cross(p, q, a), t = cross(p, q, b);
    if (Math.abs(s - t) < 1e-10) {
      if (s < -1e-10) return;
      if (Math.abs(s) < 1e-10 && !earlier && (b[0] - a[0]) * (q[0] - p[0]) + (b[1] - a[1]) * (q[1] - p[1]) > 0) return;
    } else if (s > t) end = Math.min(end, s / (s - t));
    else start = Math.max(start, s / (s - t));
    if (end - start < 1e-8) return;
  }
  return [start, end];
}

/** 겹친 획을 지워 바깥선과 ㅇ·O 같은 글자의 구멍을 얻는다. */
function contours(quads) {
  const next = new Map();
  for (const [i, quad] of quads.entries()) for (let k = 0; k < 4; k++) {
    const a = quad[k], b = quad[(k + 1) % 4], cuts = [];
    for (let j = 0; j < quads.length; j++) if (i !== j) {
      const span = overlap(a, b, quads[j], i > j);
      if (span) cuts.push(span);
    }
    let t = 0;
    cuts.sort((u, v) => u[0] - v[0]);
    cuts.push([1, 1]);
    for (const [s, end] of cuts) {
      if (s > t) {
        const start = point(a, b, t), finish = point(a, b, s);
        if (key(start) !== key(finish)) next.set(key(start), [start, key(finish)]);
      }
      t = Math.max(t, end);
    }
  }
  const rings = [];
  while (next.size) {
    let id = next.keys().next().value;
    const loop = [];
    while (next.has(id)) {
      const [a, target] = next.get(id);
      next.delete(id);
      loop.push(new Vector2(...a));
      id = target;
    }
    if (loop.length >= 3) rings.push(loop);
  }
  return rings;
}

function inside(p, poly) {
  let odd = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) odd = !odd;
  }
  return odd;
}

// 금속 활자 간판은 가로획이 달린 기둥의 끝과 세로획이 끝나는 자리를 구분한다.
function serifEnds(quads, char, thick) {
  const verticals = quads.filter(([a, b]) => Math.abs(a[0] - b[0]) < .0001 && Math.abs(a[1] - b[1]) > .94);
  for (const [a, , c] of verticals) {
    const x = (a[0] + c[0]) / 2;
    const w = char === 'I' ? .255 : .128;
    for (const y of [0, 1]) {
      const cy = y + (y ? .05 : -.05) * thick;
      const d = thick * .45;
      quads.push([[x - w, cy - d], [x + w, cy - d], [x + w, cy + d], [x - w, cy + d]]);
    }
  }
}

function glyph(char, thick, fine, serif, drawing) {
  const quads = [], pen = { parts: {}, leaf: (_, pts) => fine && quads.push(pts) };
  const path = drawing ?? extra[char];
  const width = path ? path[0] : letters(pen, null, char, 0, 0, 0, 1, null, { thick, gap: 0 });
  if (!fine) return { width };
  if (serif && /^[A-Z]$/.test(char)) serifEnds(quads, char, thick);
  if (path) {
    const [, ...strokes] = path;
    for (const line of strokes) for (let i = 1; i < line.length; i++) {
      const [x, y] = line[i - 1], [u, v] = line[i], r = thick / (2 * Math.hypot(u - x, v - y));
      const a = (u - x) * r, b = (v - y) * r;
      quads.push([[x - a + b, y - a - b], [u + a + b, v - a + b], [u + a - b, v + a + b], [x - a - b, y + a - b]]);
    }
  }
  const rings = contours(quads), holes = rings.filter(loop => ShapeUtils.isClockWise(loop)), top = [];
  for (const outer of rings) if (!ShapeUtils.isClockWise(outer)) {
    const inner = holes.filter(hole => inside(hole[0], outer)), all = outer.concat(...inner);
    for (const indices of ShapeUtils.triangulateShape(outer, inner)) {
      const [a, b, c] = indices.map(i => all[i]);
      if (Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) > .000004) top.push(a, b, c);
    }
  }
  return { width, top, rings };
}

// 같은 글자를 다른 벽에 달 때 획 교차와 삼각분할을 반복하지 않는다.
// 회전과 크기는 배치할 때 적용한다. 건물별 좌표와 재질은 보관하지 않는다.
const type = new Map();
function character(char, thick, fine, serif, drawing) {
  const id = (drawing ? '[' + char + ']' : char) + (fine ? thick + (serif ? 's' : '') : 'far');
  if (type.has(id)) return type.get(id);
  const shape = glyph(char, thick, fine, serif, drawing);
  if (type.size >= 320) type.delete(type.keys().next().value);
  type.set(id, shape);
  return shape;
}

/** 벽에 닿는 입체 간판. 이어 쓴 상호는 너비와 획을 받아 통째로 조립한다. */
export function wordmark(m, f, text, u, y, w, size, color, {
  spacing = .16, thick = .09, stretch = 1, serif = false, depth = Math.min(size * .13, .2),
  drawing, edge = '#4c5154', finish = { rough: .44, metal: .3, glow: 1.12 }, far = .32,
} = {}) {
  const chars = drawing ? [character(text, thick, m.fine, false, drawing)] : [...text].map(char => character(char, thick, m.fine, serif));
  const length = (chars.reduce((n, c) => n + c.width + spacing, 0) - spacing) * size * stretch;
  let x = u - length / 2;
  const at = (u, y, z) => m.place(m.on(f, u, y, z));
  m.parts.texts?.push([at(x, y, w + depth), at(x + length, y + size, w + depth)]);
  if (!m.fine) {
    if (far) {
      const a = y + size * (.5 - far / 2), b = a + size * far, t = w + Math.min(depth, .065);
      m.leaf(f, [[x, a, t], [x + length, a, t], [x + length, b, t], [x, b, t]], color, finish);
    }
    return length;
  }
  const faces = [], edges = [];
  const atLetter = (p, d) => at(x + p.x * size * stretch, y + p.y * size, w + d);
  for (const { width, top, rings } of chars) {
    for (const p of top) faces.push(...atLetter(p, depth));
    if (depth > .03) for (const ring of rings) for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const p = atLetter(a, 0), q = atLetter(b, 0), r = atLetter(a, depth), s = atLetter(b, depth);
      edges.push(...p, ...q, ...s, ...p, ...s, ...r);
    }
    x += size * stretch * (width + spacing);
  }
  if (faces.length) m.parts.flat(faces, color, finish);
  if (edges.length) m.parts.flat(edges, edge, steel);
  return length;
}
