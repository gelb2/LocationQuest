// 정본: [호텔 전용 모형](../../../../../../design/landmarks/HOTEL-CANON.md#부품)
// 호텔에 되풀이되는 부위: 층과 칸이 반복되는 창 격자, 유리벽, 저층부, 현관 차양, 평지붕과 옥상 설비, 간판 글자.
// 창 격자는 창마다 구멍을 뚫지 않고 칸 사이의 세로 기둥과 층 사이의 가로 띠를 통으로 세운 뒤 뒤쪽에 유리를 끼운다. 깊이는 그대로이고 삼각형은 창 하나에 여섯 안팎이다.
import { face } from '../mason.js';
import { seeded } from '../../../mesh-utils.js';
import { roomGlow } from '../curtain.js';
import { letters } from '../letters.js';

export const steel = { rough: .42, metal: .45 }, matt = { rough: .85 }, shine = { rough: .12, metal: .35, glow: -.12 }, lit = { rough: .5, metal: .1, glow: 1.1 };
export const blue = ['#4d6573', '#445b69', '#566f7d', '#4a606d'], grey = ['#4a565e', '#414c54', '#535f67', '#3b464e'], dusk = ['#38434a', '#30393f', '#424e55', '#2b3338'], bronze = ['#5a4c3e', '#4e4236', '#665747', '#473b30'], green = ['#4f6a63', '#466059', '#58746d', '#3f5751'];
const rect = (u0, u1, y0, y1, w) => [[u0, y0, w], [u1, y0, w], [u1, y1, w], [u0, y1, w]];
const hex = c => [1, 3, 5].map(at => parseInt(c.slice(at, at + 2), 16)), text = v => '#' + v.map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => { const p = hex(a), q = hex(b); return text(p.map((v, i) => v + (q[i] - v) * t)); };

/** 윤곽 [[x, z], …]을 정면은 왼쪽에서 오른쪽, 오른쪽 면은 앞에서 뒤로 가는 순서로 맞춘다. */
export function wind(ring) { const s = ring.reduce((sum, [x, z], i) => { const [p, q] = ring[(i + 1) % ring.length]; return sum + x * q - p * z; }, 0); return s < 0 ? ring : ring.toReversed(); }
/** 두 점을 잇는 벽 한 면. 바깥에서 볼 때 a가 왼쪽, b가 오른쪽이다. */
export function wall([ax, az], [bx, bz]) { const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L; return Object.assign(face(ax, az, -dz, dx), { L }); }
/** 윤곽의 면마다 벽 좌표계 하나. */
export const sides = ring => { const r = wind(ring); return r.map((p, i) => wall(p, r[(i + 1) % r.length])); };
/** 윤곽을 안으로 d만큼 들인다(음수면 밖으로). */
export function inset(ring, d) {
  const r = wind(ring), n = r.length;
  return r.map((p, i) => {
    const a = wall(r[(i + n - 1) % n], p), b = wall(p, r[(i + 1) % n]), k = 1 + a.nx * b.nx + a.nz * b.nz;
    if (k < .2) return [p[0] - b.nx * d, p[1] - b.nz * d];
    return [p[0] - (a.nx + b.nx) / k * d, p[1] - (a.nz + b.nz) / k * d];
  });
}
/** 굽은 벽의 점들: 가운데, 반지름, 각도(도, 0 = 오른쪽, 90 = 정면 바깥). */
export const arc = (cx, cz, rx, a0, a1, n, rz = rx) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]; });

/** 부품 재질의 상자를 벽면 좌표에 놓는다. sides: f 앞, l 왼쪽, r 오른쪽, t 위, u 아래. */
export function block(m, f, u0, u1, y0, y1, w0, w1, color, finish = steel, faces = 'flrt') {
  const q = (pts, out) => {
    const p = pts.map(([u, y, w]) => m.place(m.on(f, u, y, w))), o = [f.tx * out[0] + f.nx * out[2], out[1], f.tz * out[0] + f.nz * out[2]], n = [o[0] * m.cos + o[2] * m.sin, o[1], -o[0] * m.sin + o[2] * m.cos];
    const a = p[1].map((v, i) => v - p[0][i]), b = p[2].map((v, i) => v - p[0][i]), s = (a[1] * b[2] - a[2] * b[1]) * n[0] + (a[2] * b[0] - a[0] * b[2]) * n[1] + (a[0] * b[1] - a[1] * b[0]) * n[2];
    m.parts.flat((s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).flatMap(i => p[i]), color, finish);
  };
  if (faces.includes('f')) q(rect(u0, u1, y0, y1, w1), [0, 0, 1]);
  if (faces.includes('l')) q([[u0, y0, w0], [u0, y0, w1], [u0, y1, w1], [u0, y1, w0]], [-1, 0, 0]);
  if (faces.includes('r')) q([[u1, y0, w1], [u1, y0, w0], [u1, y1, w0], [u1, y1, w1]], [1, 0, 0]);
  if (faces.includes('t')) q([[u0, y1, w0], [u1, y1, w0], [u1, y1, w1], [u0, y1, w1]], [0, 1, 0]);
  if (faces.includes('u')) q([[u0, y0, w0], [u1, y0, w0], [u1, y0, w1], [u0, y0, w1]], [0, -1, 0]);
}

/**
 * 되풀이되는 창 격자 한 면. cols(또는 bay)칸 × rows(또는 storey)층.
 * w·h = 창의 폭과 높이(m), sill = 층 바닥에서 창 아래까지, depth = 창이 들어간 깊이, wall·band = 기둥과 띠의 돌 마감, bandIn = 띠가 기둥보다 들어간 깊이.
 * split = 창 하나의 유리 장수, bar = 창 아래에서 가로살까지(m), frame = 창틀 색, skip(i, j)가 참이면 그 칸은 벽이다. ends = 양 끝 벽의 폭.
 */
export function grid(m, f, u0, u1, y0, y1, { cols, bay = 3.6, rows, storey = 3.3, w = 1.8, h = 1.6, sill = .9, depth = .22, wall: stone, band = stone, bandIn = .015, tones = grey, frame = '#2f3437', line = .06, split = 1, bar = 0, skip, ends = [0, 0], plane = 0, seed = 1, rooms = 'window', room = 1, sheer = .16, finish = shine }) {
  const a = u0 + ends[0], b = u1 - ends[1]; cols ??= Math.max(1, Math.round((b - a) / bay)); rows ??= Math.max(1, Math.round((y1 - y0) / storey));
  const cw = (b - a) / cols, rh = (y1 - y0) / rows, ww = Math.min(w, cw), k = rh / storey, bottom = sill * (rows && storey ? k : 1), tall = Math.min(h * k, rh - bottom), W = plane, G = W - depth, rand = seeded(Math.abs(Math.round(seed * 131)) + 7), o = { eaves: y1 };
  if (!m.fine) {
    m.sheet(f, rect(u0, u1, y0, y1, W), stone, [0, 0, 1], o);
    const c = mix(tones[0], text(stone.tint.length ? [178, 172, 162] : [178, 172, 162]), Math.min(.85, 1 - ww / cw)), step = rows > 9 ? 2 : 1;
    for (let j = 0; j < rows; j += step) m.leaf(f, rect(a + (cw - ww) / 2, b - (cw - ww) / 2, y0 + rh * j + bottom, y0 + rh * j + bottom + tall * (step === 2 ? 1.35 : 1), W + .05), c, finish);
    return;
  }
  const us = [], left = i => a + cw * i + (cw - ww) / 2;
  if (ww < cw - .02 || ends[0] || ends[1]) for (let i = 0; i <= cols; i++) { const p = i ? left(i - 1) + ww : u0, q = i < cols ? left(i) : u1; if (q - p > .02) us.push([p, q, i > 0, i < cols]); }
  for (const [p, q, l, r] of us) { m.sheet(f, rect(p, q, y0, y1, W), stone, [0, 0, 1], o); if (l) m.slab(f, p, q, y0, y1, G, W, stone, 'l'); if (r) m.slab(f, p, q, y0, y1, G, W, stone, 'r'); }
  for (let j = 0; j <= rows; j++) { const p = j ? y0 + rh * (j - 1) + bottom + tall : y0, q = j < rows ? y0 + rh * j + bottom : y1; if (q - p > .02) m.slab(f, u0, u1, p, q, G, W - bandIn, band, `f${j < rows ? 't' : ''}${j ? 'u' : ''}`, o); }
  for (let j = 0; j < rows; j++) { let glow = 0; for (let i = 0; i < cols; i++) {
    const p = left(i), y = y0 + rh * j + bottom; if (skip?.(i, j)) { m.sheet(f, rect(p - .01, p + ww + .01, y - .01, y + tall + .01, W - .008), stone, [0, 0, 1], o); continue; }
    if (i % room === 0) glow = roomGlow(rooms, rand(), finish.glow ?? -.12);
    if (line) m.leaf(f, rect(p, p + ww, y, y + tall, G), frame, steel);
    const each = ww / split, e = line;
    for (let s = 0; s < split; s++) {
      const x0 = p + each * s + (s ? e / 2 : e), x1 = p + each * (s + 1) - (s < split - 1 ? e / 2 : e), tone = rand() < sheer ? mix(tones[Math.floor(rand() * tones.length)], '#c9c4b8', .32) : tones[Math.floor(rand() * tones.length)], g = { ...finish, glow };
      if (bar) { m.leaf(f, rect(x0, x1, y + e, y + bar - e / 2, G + .012), tone, g); m.leaf(f, rect(x0, x1, y + bar + e / 2, y + tall - e, G + .012), tone, g); } else m.leaf(f, rect(x0, x1, y + e, y + tall - e, G + .012), tone, g);
    }
  } }
}

/** 유리벽 한 면. 층마다 보이는 유리와 층 띠(spandrel 높이)를 나누고 세로살 fin(앞으로 나온 깊이)을 세운다. */
export function glazed(m, f, u0, u1, y0, y1, { cols, bay = 1.5, rows, storey = 3.6, spandrel = .9, tones = blue, dark, frame = '#8f989c', line = .06, fin = 0, finWide = .08, finColor = frame, every = 1, plane = 0, seed = 1, rooms = 'glass', room = 2, finish = shine }) {
  cols ??= Math.max(1, Math.round((u1 - u0) / bay)); rows ??= Math.max(1, Math.round((y1 - y0) / storey));
  const rand = seeded(Math.abs(Math.round(seed * 97)) + 5), W = plane, rh = (y1 - y0) / rows, low = dark ?? tones.map(t => mix(t, '#1c2226', .35)), e = line / 2;
  if (!m.fine) {
    m.leaf(f, rect(u0, u1, y0, y1, W), tones[0], finish);
    if (spandrel) for (let j = 0; j < rows; j += rows > 12 ? 2 : 1) m.leaf(f, rect(u0, u1, y0 + rh * j, y0 + rh * j + spandrel * (rows > 12 ? 1.6 : 1), W + .05), low[0], finish);
    return;
  }
  const cw = (u1 - u0) / cols; m.leaf(f, rect(u0, u1, y0, y1, W), frame, steel);
  for (let j = 0; j < rows; j++) { let glow = 0; for (let i = 0; i < cols; i++) {
    const p = u0 + cw * i + e, q = u0 + cw * (i + 1) - e, y = y0 + rh * j; if (i % room === 0) glow = roomGlow(rooms, rand(), finish.glow ?? -.12);
    if (spandrel) m.leaf(f, rect(p, q, y + e, y + spandrel - e, W + .012), low[Math.floor(rand() * low.length)], { ...finish, glow: 0 });
    m.leaf(f, rect(p, q, y + spandrel + e, y + rh - e, W + .012), tones[Math.floor(rand() * tones.length)], { ...finish, glow });
  } }
  if (fin) for (let i = 0; i <= cols; i += every) { const u = u0 + cw * i; block(m, f, u - finWide / 2, u + finWide / 2, y0, y1, W, W + fin, finColor, steel, 'flr'); }
}

/** 창 없는 벽 한 면. */
export const plain = (m, f, u0, u1, y0, y1, stone, plane = 0) => m.sheet(f, rect(u0, u1, y0, y1, plane), stone, [0, 0, 1], { eaves: y1 });
/** 벽을 두르는 띠(처마 띠, 층 띠). */
export const belt = (m, f, u0, u1, y0, y1, out, stone, faces = 'flrtu') => m.slab(f, u0, u1, y0, y1, -.02, out, stone, m.fine ? faces : 'f');

/** 평지붕: 바닥, 안쪽 난간벽, 윗면. y는 바닥, high는 난간벽 꼭대기. */
export function roof(m, ring, y, high, stone, floor, thick = .35) {
  const out = wind(ring), into = inset(out, thick);
  m.floor(into, y, floor); if (high <= y) return;
  out.forEach((p, i) => {
    const q = out[(i + 1) % out.length], a = into[i], b = into[(i + 1) % out.length];
    m.poly([[p[0], high, p[1]], [q[0], high, q[1]], [b[0], high, b[1]], [a[0], high, a[1]]], stone, [0, 1, 0]);
    if (!m.fine) return; const f = wall(p, q); m.poly([[a[0], y, a[1]], [b[0], y, b[1]], [b[0], high, b[1]], [a[0], high, a[1]]], stone, [-f.nx, 0, -f.nz]);
  });
}

/** 옥상 헬기장: 초록 네모, 흰 원과 H. 가운데 (x, z), 한 변 size. */
export function helipad(m, x, z, y, size, { base = '#5d8a66', mark = '#eef0ec', turn = 0 } = {}) {
  const c = Math.cos(turn), s = Math.sin(turn), at = (a, b) => m.place([x + a * c - b * s, y, z + a * s + b * c]), up = (h, pts) => { const p = pts.map(([a, b]) => { const v = at(a, b); v[1] += h; return v; }); return [0, 2, 1, 0, 3, 2].flatMap(i => p[i]); };
  const h = size / 2, box = (a0, a1, b0, b1) => [[a0, b0], [a1, b0], [a1, b1], [a0, b1]];
  m.parts.flat(up(.05, box(-h, h, -h, h)), base, matt);
  if (!m.fine) return;
  for (const [a0, a1, b0, b1] of [[-h, h, -h, -h + .35], [-h, h, h - .35, h], [-h, -h + .35, -h, h], [h - .35, h, -h, h], [-h * .3, -h * .18, -h * .36, h * .36], [h * .18, h * .3, -h * .36, h * .36], [-h * .18, h * .18, -h * .06, h * .06]]) m.parts.flat(up(.08, box(a0, a1, b0, b1)), mark, matt);
  const n = 28, r0 = h * .68, r1 = h * .78, tri = [];
  for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n, b = (i + 1) * 2 * Math.PI / n, p = (r, t) => [r * Math.cos(t), r * Math.sin(t)]; tri.push(...up(.08, [p(r0, a), p(r1, a), p(r1, b), p(r0, b)])); }
  m.parts.flat(tri, mark, matt);
}

/** 현관 차양: 판 하나와 앞쪽 기둥. */
export function canopy(m, f, u0, u1, y, out, { thick = .5, color = '#c9c6bd', under = '#e8dfc8', posts = 0, post = .3, postColor = color, foot = 0, finish = steel, w0 = 0 } = {}) {
  block(m, f, u0, u1, y, y + thick, w0, w0 + out, color, finish, 'flrt'); block(m, f, u0, u1, y, y, w0, w0 + out, under, { rough: .6, glow: -.7 }, 'u');
  for (let i = 0; i < posts; i++) { const u = u0 + .6 + (u1 - u0 - 1.2) * (posts > 1 ? i / (posts - 1) : .5), p = m.on(f, u, 0, w0 + out - .7); m.parts.bar(m.place([p[0], foot, p[2]]), m.place([p[0], y, p[2]]), post, postColor, { sides: m.fine ? 10 : 4, ...finish }); }
}

/** 1층의 유리문과 진열창: 문틀이 있는 큰 유리. */
export function shopfront(m, f, u0, u1, y0, y1, { bay = 2.4, tones = dusk, frame = '#3a3d3f', seed = 3, plane = -.5, door = [], bar = 2.5 } = {}) {
  const n = Math.max(1, Math.round((u1 - u0) / (m.fine ? bay : 99))), each = (u1 - u0) / n, rand = seeded(seed * 31 + 1), e = .05, warm = { rough: .15, metal: .2, glow: -.75 };
  m.leaf(f, rect(u0, u1, y0, y1, plane), frame, steel);
  for (let i = 0; i < n; i++) { const a = u0 + each * i + e, b = u0 + each * (i + 1) - e, t = tones[Math.floor(rand() * tones.length)], h = Math.min(y1 - .4, y0 + bar); m.leaf(f, rect(a, b, y0 + e, h - e, plane + .015), t, warm); if (y1 - h > .3) m.leaf(f, rect(a, b, h + e, y1 - e, plane + .015), t, warm); }
  if (m.fine) for (const u of door) { block(m, f, u - 1.5, u + 1.5, y0, y0 + 2.7, plane, plane + .7, '#6b6256', { rough: .3, metal: .6 }, 'lrt'); m.leaf(f, rect(u - 1.35, u - .05, y0 + .05, y0 + 2.55, plane + .7), tones[0], warm); m.leaf(f, rect(u + .05, u + 1.35, y0 + .05, y0 + 2.55, plane + .7), tones[0], warm); block(m, f, u - 1.5, u + 1.5, y0 + 2.55, y0 + 2.8, plane, plane + .75, '#8d8474', { rough: .3, metal: .6 }, 'ft'); }
}

const ruler = { leaf() {}, parts: {}, place: p => p, on: (_, ...p) => p };
/** 간판 글자를 가운데 u에 맞춰 단다. down이면 한 글자씩 아래로 쓴다. 멀리서 보는 모형은 글자 대신 밝은 띠 하나다. */
export function sign(m, f, words, u, y, w, size, color, { down = false, step = 1.18, far = .35, ...opts } = {}) {
  const all = [...words], long = down ? all.length * size * step : letters(ruler, f, words, 0, 0, 0, size, color, opts);
  if (!m.fine) { if (far) m.leaf(f, down ? rect(u - size * .4, u + size * .4, y - long, y, w) : rect(u - long / 2, u + long / 2, y + size * .2, y + size * (.2 + far * 1.6), w), color, { rough: .5, glow: .6 }); return long; }
  if (!down) return letters(m, f, words, u - long / 2, y, w, size, color, opts);
  all.forEach((c, i) => letters(m, f, c, u - letters(ruler, f, c, 0, 0, 0, size, color, opts) / 2 + size * .06, y - (i + 1) * size * step, w, size, color, opts));
  return long;
}
