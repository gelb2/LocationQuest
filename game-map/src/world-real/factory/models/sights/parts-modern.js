// 정본: [근대 건물과 관광코스의 곳](../../../../../../design/landmarks/MODERN-CANON.md)
// 이 묶음의 모형이 함께 쓰는 부위: 윤곽을 따른 벽, 아치 창, 기둥, 둥근 몸, 반구 지붕, 박공, 모임지붕, 난간, 계단.
// 새 재질은 없다. 돌·벽돌은 마감 벽(Mason.finish), 유리·금속·청동은 부품 재질 한 장이다.
import { face } from '../mason.js';
import { roomGlow } from '../curtain.js';
import { seeded } from '../../../mesh-utils.js';

export const metal = { rough: .45, metal: .45 }, painted = { rough: .7 }, cast = { rough: .42, metal: .75 };
const tau = Math.PI * 2;

/** 윤곽 [x, z]의 변마다 바깥을 보는 벽면과 길이. 도는 방향은 가리지 않는다. */
export function edges(ring, min = .25) {
  let area = 0;
  for (let i = 0; i < ring.length; i++) { const [a, b] = ring[i], [c, d] = ring[(i + 1) % ring.length]; area += a * d - c * b; }
  const out = [];
  for (let i = 0; i < ring.length; i++) {
    let p = ring[i], q = ring[(i + 1) % ring.length];
    if (area < 0) [p, q] = [q, p];
    const dx = q[0] - p[0], dz = q[1] - p[1], length = Math.hypot(dx, dz);
    if (length < min) continue;
    // (x, z)에서 반시계(넓이 > 0)로 돌면 바깥은 (dz, -dx)이고 벽면의 u는 q에서 p 쪽이다.
    const nx = dz / length, nz = -dx / length;
    out.push({ f: face(q[0], q[1], nx, nz), length, nx, nz, i, mid: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] });
  }
  return out;
}

const rectLoop = (a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]];
/** 위가 둥근 구멍. arch는 솟은 높이(폭의 반이면 반원), 0이면 네모. */
export function opening(u0, u1, y0, y1, arch = 0, n = 8) {
  if (!arch) return rectLoop(u0, u1, y0, y1);
  const c = (u0 + u1) / 2, r = (u1 - u0) / 2, spring = y1 - arch;
  return [[u0, y0], [u1, y0], ...Array.from({ length: n + 1 }, (_, i) => [c + Math.cos(i * Math.PI / n) * r, spring + Math.sin(i * Math.PI / n) * arch])];
}

/** 벽 한 면: 판에 구멍을 뚫고 안쪽에 유리와 살을 끼운다. 멀리서는 벽 위에 어두운 유리만 붙인다.
 *  holes = [{ u0, u1, y0, y1, arch, bars: [세로 살 수, 가로 살 수], door, far, blind(유리가 없는 홈), pane(문과 옆창이 함께 쓰는 유리 이름) }] */
export function wall(m, f, u0, u1, y0, y1, finish, holes = [], { depth = .25, glass = '#3c4a52', frame = '#2e3330', seed = 1, trim, sill, rim = 0, rooms = 'quiet', back = false } = {}) {
  const inside = holes.filter(h => h.u0 > u0 + .02 && h.u1 < u1 - .02 && h.y0 >= y0 - .001 && h.y1 < y1);
  const rand = seeded(Math.abs(Math.round(seed * 131)) + 7);
  // 좁은 창은 같은 높이의 유리 한 장을 뚫린 벽 뒤에 댄다. 터치 화면에서도 창 사이 벽과 창줄이 모두 남는다.
  const panes = [], grouped = new Set();
  const byHeight = new Map();
  for (const h of inside) {
    if (h.blind || h.far === false || h.tone || (!h.pane && (h.door || Math.min(h.u1 - h.u0, h.y1 - h.y0) >= 1.72))) continue;
    const key = h.pane ?? (h.y0 + '/' + h.y1);
    if (!byHeight.has(key)) byHeight.set(key, []);
    byHeight.get(key).push(h);
    grouped.add(h);
  }
  // 가운데에 큰 창이나 출입구가 있는 줄은 그 앞에서 끊는다.
  for (const holes of byHeight.values()) {
    let row;
    for (const h of holes.sort((a, b) => a.u0 - b.u0)) {
      const prev = row?.at(-1);
      if (!prev || h.u0 - prev.u1 > 2.5 ||
          inside.some(p => p.u0 >= prev.u1 && p.u1 <= h.u0 && p.y1 > h.y0 && p.y0 < h.y1)) {
        row = [];
        panes.push(row);
      }
      row.push(h);
    }
  }
  const cuts = m.fine ? inside : [...grouped];
  m.plate(f, rectLoop(u0, u1, y0, y1), cuts.map(h => opening(h.u0, h.u1, h.y0, h.y1, m.fine ? h.arch : 0)), 0, finish, { depth: m.fine ? depth : 0, eaves: y1, rim, back });
  for (const row of panes) {
    // 유리를 창틀보다 안쪽에서 넓게 물린다. 겉에서 보이는 너비와 모양은 벽의 구멍으로 정한다.
    const lo = Math.min(...row.map(h => h.u0)), hi = Math.max(...row.map(h => h.u1));
    const bottom = Math.min(...row.map(h => h.y0)), top = Math.max(...row.map(h => h.y1));
    const x = (lo + hi) / 2, y = (bottom + top) / 2;
    const rx = Math.max(1.16, (hi - lo) / 2 + .05), ry = Math.max(1.03, y - bottom + .05);
    // 옆문이 시작되는 곳까지 유리를 넓히면 문 유리와 포개진다. 칸 사이 벽의 중앙을 넘지 않는다.
    let left = u0 + .01, right = u1 - .01;
    for (const h of inside) {
      if (h.y1 <= y - ry || h.y0 >= y + ry) continue;
      if (h.u1 <= lo) left = Math.max(left, (lo + h.u1) / 2);
      if (h.u0 >= hi) right = Math.min(right, (hi + h.u0) / 2);
    }
    const start = Math.max(left, Math.min(x - rx, right - 2 * rx));
    const low = Math.max(y0 + .01, Math.min(y - ry, y1 - 2 * ry - .01));
    const glassBox = rectLoop(start, Math.min(right, start + 2 * rx), low, Math.min(y1 - .01, low + 2 * ry));
    m.leaf(f, glassBox.map(([u, v]) => [u, v, m.fine ? -depth + .02 : -.128]), glass, { rough: .14, metal: .3, glow: roomGlow(rooms, rand()) });
  }
  for (const h of inside) {
    if (h.blind) continue;
    const lit = h.door ? -.05 : roomGlow(rooms, rand());
    if (!m.fine) {
      if (h.far !== false && !grouped.has(h)) m.leaf(f, rectLoop(h.u0, h.u1, h.y0, h.y1).map(([u, y]) => [u, y, .118]), h.tone ?? glass, { rough: .2, metal: .3, glow: lit });
      continue;
    }
    if (!grouped.has(h)) m.leaf(f, opening(h.u0, h.u1, h.y0, h.y1, h.arch).map(([u, y]) => [u, y, -depth + .02]), h.tone ?? glass, { rough: .14, metal: .3, glow: lit });
    const [across, up] = h.bars ?? [1, 1], top = h.y1 - (h.arch ?? 0), t = .035, w = -depth + .06;
    for (let i = 1; i <= across; i++) { const u = h.u0 + (h.u1 - h.u0) * i / (across + 1); m.leaf(f, rectLoop(u - t, u + t, h.y0, top).map(p => [...p, w]), h.frame ?? frame, painted); }
    for (let j = 1; j <= up + (h.arch ? 1 : 0); j++) { const y = h.y0 + (top - h.y0) * j / (up + 1); m.leaf(f, rectLoop(h.u0, h.u1, y - t, y + t).map(p => [...p, w + .01]), h.frame ?? frame, painted); }
    if (trim) {
      if (h.arch) { const c = (h.u0 + h.u1) / 2, r = (h.u1 - h.u0) / 2, at = k => Array.from({ length: 9 }, (_, i) => [c + Math.cos(i * Math.PI / 8) * (r + k), h.y1 - h.arch + Math.sin(i * Math.PI / 8) * (h.arch + k)]); m.band(f, at(0), .09, at(.22), .09, trim); }
      else m.slab(f, h.u0 - .15, h.u1 + .15, h.y1, h.y1 + .24, 0, .12, trim, 'flrtu');
    }
    if (sill ?? trim) m.slab(f, h.u0 - .15, h.u1 + .15, h.y0 - .16, h.y0, 0, .14, sill ?? trim, 'flrtu');
  }
}

/** 변의 길이를 pitch 간격으로 나눈 창의 가운데 u들. */
export const spread = (u0, u1, pitch, margin = .6) => { const n = Math.max(0, Math.round((u1 - u0 - margin * 2) / pitch)); return Array.from({ length: n }, (_, i) => u0 + margin + (u1 - u0 - margin * 2) * (i + .5) / n); };
/** rows = [{ y0, y1, w, arch, bars }] 를 가운데 목록에 놓은 구멍. */
export const holesAt = (centres, rows) => centres.flatMap(c => rows.map(r => ({ ...r, u0: c - r.w / 2, u1: c + r.w / 2 })));

/** 윤곽 전체의 벽. rows는 모든 변에 같은 간격으로 놓는다. skip(edge)가 참인 변은 그리지 않는다. holes(edge)를 주면 그 변의 구멍을 직접 준다. */
export function walls(m, ring, y0, y1, finish, { pitch = 3.2, rows = [], skip, holes, margin = .5, ...options } = {}) {
  for (const e of edges(ring)) {
    if (skip?.(e)) continue;
    const given = holes?.(e) ?? holesAt(e.length > pitch * .8 + margin * 2 ? spread(0, e.length, pitch, margin) : [], rows);
    wall(m, e.f, 0, e.length, y0, y1, finish, given, { ...options, seed: (options.seed ?? 1) + e.i * 3 });
  }
}
/** 윤곽을 두르는 띠. 이어진 두 면을 같은 거리만큼 밀고 교점에서 맞댄다. */
export function belt(m, ring, y0, y1, out, finish, skip, deck, abuts) {
  const sides = edges(ring, .001);
  if (sides.length < 3) return;
  const joints = sides.map((e, i) => {
    const prev = sides[(i + sides.length - 1) % sides.length];
    const [x, z] = ring[e.i];
    if (skip?.(prev) || skip?.(e)) return null;
    const dot = prev.nx * e.nx + prev.nz * e.nz;
    // 좁은 안쪽 모서리에서 두 교점의 순서가 뒤집히지 않게 한다.
    const tangent = (prev.nx * e.nz - prev.nz * e.nx) / Math.max(.001, 1 + dot);
    const inward = e.f.ox === x && e.f.oz === z ? tangent : -tangent;
    const width = inward > 0 ? Math.min(out, .49 * Math.min(prev.length, e.length) / inward) : out;
    const k = width / Math.max(.1, 1 + dot);
    return [x + (prev.nx + e.nx) * k, z + (prev.nz + e.nz) * k];
  });
  for (const [i, e] of sides.entries()) {
    if (skip?.(e)) continue;
    const a = ring[e.i], b = ring[(e.i + 1) % ring.length];
    const end = ([x, z]) => [x + out * e.nx, z + out * e.nz];
    const j = (i + 1) % joints.length, p = joints[i] ?? end(a), q = joints[j] ?? end(b);
    const up = ([x, z]) => [x, y1, z], low = ([x, z]) => [x, y0, z];
    m.poly([low(p), low(q), up(q), up(p)], finish, [e.nx, 0, e.nz], { eaves: y1 });
    // 난간이 지붕보다 높으면 안쪽도 막는다. 더 높은 벽과 맞닿는 변에는 그 벽만 남긴다.
    if (deck < y1 && !abuts?.(e)) {
      m.poly([[a[0], deck, a[1]], [b[0], deck, b[1]], up(b), up(a)], finish, [-e.nx, 0, -e.nz]);
    }
    if (m.fine || deck < y1) m.poly([up(a), up(b), up(q), up(p)], finish, [0, 1, 0]);
    if (!m.fine) continue;
    m.poly([low(a), low(b), low(q), low(p)], finish, [0, -1, 0]);
    if (!joints[i]) m.poly([low(a), low(p), up(p), up(a)], finish, [a[0] - b[0], 0, a[1] - b[1]]);
    if (!joints[j]) m.poly([low(b), low(q), up(q), up(b)], finish, [b[0] - a[0], 0, b[1] - a[1]]);
  }
}

/** 유리·금속 재질의 다각형 한 장(모형 좌표 [x, y, z]). hint는 바깥 방향. */
export function sheet(m, points, color, finish = painted, hint = [0, 1, 0]) {
  const p = points.map(q => m.place(q)), h = [hint[0] * m.cos + hint[2] * m.sin, hint[1], -hint[0] * m.sin + hint[2] * m.cos], tri = [];
  for (let i = 2; i < p.length; i++) {
    const [a, b, c] = [p[0], p[i - 1], p[i]], q = b.map((v, k) => v - a[k]), r = c.map((v, k) => v - a[k]);
    const n = [q[1] * r[2] - q[2] * r[1], q[2] * r[0] - q[0] * r[2], q[0] * r[1] - q[1] * r[0]];
    if (Math.hypot(...n) < 1e-6) continue;
    tri.push(...a, ...(n[0] * h[0] + n[1] * h[1] + n[2] * h[2] >= 0 ? [...b, ...c] : [...c, ...b]));
  }
  if (tri.length) m.parts.flat(tri, color, finish);
}

/** 둥근(각진) 몸. r0은 아래, r1은 위 반지름. stone이면 마감 벽, 아니면 color의 부품. arc = [시작각, 끝각](0은 +x, 90°는 +z). */
export function drum(m, cx, cz, r0, r1, y0, y1, finish, { sides = 16, color, material = painted, arc = [0, tau], cap = true } = {}) {
  const n = m.fine ? sides : Math.max(5, Math.round(sides / 2.5)), a = i => arc[0] + (arc[1] - arc[0]) * i / n, at = (r, y, i) => [cx + Math.cos(a(i)) * r, y, cz + Math.sin(a(i)) * r];
  const put = (points, hint) => color ? sheet(m, points, color, material, hint) : m.poly(points, finish, hint, { eaves: y1 });
  for (let i = 0; i < n; i++) {
    const mid = (a(i) + a(i + 1)) / 2, out = [Math.cos(mid), (r0 - r1) / Math.max(.01, y1 - y0), Math.sin(mid)];
    put(r1 > .001 ? [at(r0, y0, i), at(r0, y0, i + 1), at(r1, y1, i + 1), at(r1, y1, i)] : [at(r0, y0, i), at(r0, y0, i + 1), [cx, y1, cz]], out);
    if (cap && r1 > .001) put([[cx, y1, cz], at(r1, y1, i), at(r1, y1, i + 1)], [0, 1, 0]);
  }
}
/** 반구(또는 높이 h의 둥근) 지붕. */
export function dome(m, cx, cz, r, y, h, color, { sides = 16, rings = 5, material = metal } = {}) {
  const n = m.fine ? rings : 2;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI / 2, b = (i + 1) / n * Math.PI / 2;
    drum(m, cx, cz, r * Math.cos(a), r * Math.cos(b), y + h * Math.sin(a), y + h * Math.sin(b), null, { sides, color, material, cap: false });
  }
}
/** 돌기둥: 받침, 몸, 머리. */
export function column(m, x, z, y0, y1, r, finish, { sides = 10, head = true } = {}) {
  if (!m.fine) { m.box(x - r, x + r, y0, y1, z - r, z + r, finish, 'fblr'); return; }
  if (head) { m.box(x - r * 1.35, x + r * 1.35, y0, y0 + r * .9, z - r * 1.35, z + r * 1.35, finish); m.box(x - r * 1.4, x + r * 1.4, y1 - r * .8, y1, z - r * 1.4, z + r * 1.4, finish, 'fblrtu'); }
  drum(m, x, z, r, r * .86, y0 + (head ? r * .9 : 0), y1 - (head ? r * .8 : 0), finish, { sides, cap: false });
}

/** 벽면 위의 세모 박공: 벽, 안쪽 새김 자리, 비탈 처마. */
export function pediment(m, f, u0, u1, y, rise, finish, { out = .35, inner, w = 0, thick = .32 } = {}) {
  const c = (u0 + u1) / 2;
  // 양쪽 끝에서 경사 띠가 시작되는 곳까지 박공 벽을 채운다.
  m.plate(f, [[u0 - out, y], [u1 + out, y], [c, y + rise]], [], w + .02, finish, { rim: .31, back: true });
  if (!m.fine) {
    m.slab(f, u0 - out, u1 + out, y - thick, y, w, w + out, finish, 'f');
    return;
  }
  if (inner) m.sheet(f, [[u0 + (u1 - u0) * .14, y + rise * .12, w + .05], [u1 - (u1 - u0) * .14, y + rise * .12, w + .05], [c, y + rise * .82, w + .05]], inner);
  m.slab(f, u0 - out, u1 + out, y - thick, y, w, w + out, finish, 'flrtu');
  for (const [a, b] of [[u0 - out, c], [c, u1 + out]]) {
    const ya = a === c ? y + rise : y, yb = b === c ? y + rise : y, side = [[a, ya], [b, yb]];
    m.sheet(f, [[...side[0], w + out], [...side[1], w + out], [b, yb + thick, w + out], [a, ya + thick, w + out]], finish);
    m.sheet(f, [[a, ya, w - .3], [b, yb, w - .3], [b, yb + thick, w - .3], [a, ya + thick, w - .3]], finish, [0, 0, -1]);
    const x = a === c ? b : a;
    m.slab(f, x - .008, x + .008, y, y + thick, w - .3, w + out, finish, a === c ? 'r' : 'l');
    m.sheet(f, [[a, ya + thick, w - .3], [b, yb + thick, w - .3], [b, yb + thick, w + out], [a, ya + thick, w + out]], finish, [0, 1, 0]);
    m.sheet(f, [[...side[0], w], [...side[1], w], [...side[1], w + out], [...side[0], w + out]], finish, [0, -1, 0]);
  }
}

/** 네모 지붕: 모임(hip), 맞배(gable), 우진각은 run으로 마루 길이를 정한다. along = 'x' | 'z'는 마루 방향. */
export function hipRoof(m, x0, x1, z0, z1, y, rise, color, { gable = false, material = painted, along, over = .3, end, run } = {}) {
  x0 -= over; x1 += over; z0 -= over; z1 += over;
  const axis = along ?? (x1 - x0 >= z1 - z0 ? 'x' : 'z');
  const toXYZ = axis === 'x' ? (u, v, t) => [u, v, t] : (u, v, t) => [t, v, u];
  const [a, b, l, r] = axis === 'x' ? [x0, x1, z0, z1] : [z0, z1, x0, x1];
  const mid = (l + r) / 2, peak = y + rise;
  const inset = gable ? 0 : Math.min(run ?? (r - l) / 2, (b - a) / 2 - .05);
  const left = toXYZ(a + inset, peak, mid), right = toXYZ(b - inset, peak, mid);
  for (const [edge, sign] of [[l, -1], [r, 1]]) {
    sheet(m, [toXYZ(a, y, edge), toXYZ(b, y, edge), right, left], color, material, toXYZ(0, 1, sign));
  }
  for (const [u, sign, tip] of [[a, -1, left], [b, 1, right]]) {
    if (!gable) {
      sheet(m, [toXYZ(u, y, l), toXYZ(u, y, r), tip], color, material, toXYZ(sign, 1, 0));
      continue;
    }
    // 처마가 벽 밖으로 나온 만큼 박공의 밑변도 넓어진다. 윗점은 용마루에 닿는다.
    const wall = u - sign * over;
    if (end) m.poly([toXYZ(wall, y, l), toXYZ(wall, y, r), toXYZ(wall, peak, mid)], end, toXYZ(sign, 0, 0));
    if (m.fine && over > 0) for (const edge of [l, r]) {
      const bottom = toXYZ(u, y, edge);
      // 처마의 윗판과 아랫판을 같은 평면에 두면 검은 삼각형이 겹친다.
      const down = p => [p[0], p[1] - .084, p[2]];
      const foot = toXYZ(wall, y, edge);
      sheet(m, [down(bottom), down(tip), down(toXYZ(wall, peak, mid)), down(foot)], color, material, [0, -1, 0]);
      sheet(m, [bottom, tip, down(tip), down(bottom)], color, material, toXYZ(sign, 0, 0));
      sheet(m, [bottom, foot, down(foot), down(bottom)], color, material, toXYZ(0, 0, edge === l ? -1 : 1));
      m.parts.bar(m.place(bottom), m.place(tip), .08, color, { sides: 4, ...material });
    }
  }
  if (m.fine) m.parts.bar(m.place(left), m.place(right), .16, color, { sides: 5, ...material });
}
/** 평지붕 바닥(마감 벽). ring은 [x, z] 윤곽. */
export function cover(m, ring, y, color) {
  const f = m.finish('concrete', color, .2, .25);
  m.floor(ring, y, f);
}

/** 돌 난간: 아래 턱, 동자기둥, 윗돌. 벽면 f의 u0~u1. */
export function balusters(m, f, u0, u1, y, h, finish, { pitch = .55, w0 = -.15, w1 = .2 } = {}) {
  if (!m.fine) { m.slab(f, u0, u1, y, y + h, w0, w1, finish, 'f'); return; }
  m.slab(f, u0, u1, y, y + h * .18, w0, w1, finish, 'flrt'); m.slab(f, u0, u1, y + h * .82, y + h, w0, w1 + .04, finish, 'flrtu');
  const n = Math.max(1, Math.round((u1 - u0) / pitch));
  for (let i = 0; i < n; i++) { const u = u0 + (u1 - u0) * (i + .5) / n, t = i % 8 === 0 || i === n - 1 ? .17 : .08; m.slab(f, u - t, u + t, y + h * .18, y + h * .82, w0 + .08, w1 - .08, finish, 'flr'); }
}
/** 벽면 앞의 계단: y0에서 y1까지 n단, w1에서 아래로 갈수록 바깥으로. */
export function stairs(m, f, u0, u1, y0, y1, w, finish, { n = 5, tread = .34, bottom = y0 } = {}) {
  const k = m.fine ? n : 1;
  // 한 단을 다음 단 밑까지 겹쳐 쌓으면 옆면 두 장이 같은 자리를 차지한다.
  const run = tread * n / k;
  for (let i = 0; i < k; i++) m.slab(f, u0, u1, bottom, y1 - (y1 - y0) * i / k, w + run * i, w + run * (i + 1), finish, 'flrt');
}

/** 밀폐된 평지붕 동. 구멍은 확인한 면만 지정한다. */
export function wing(m, ring, bottom, top, finish, roof, { holes, cap, lip = .3, abuts, ...details } = {}) {
  walls(m, ring, bottom, top, finish, { ...details, holes });
  cover(m, ring, top, roof);
  if (cap) belt(m, ring, top - .1, top + lip, .12, cap, undefined, top, abuts);
}

/** 가로·세로 판을 엮은 옥상 채광창. 모서리는 앞 왼쪽부터 시계 방향으로 놓는다. */
export function skylight(m, x0, x1, z0, z1, bottom, top, curb, { nx = 3, nz = 3, color = '#526269', slope = 0, frame = '#878c89', abuts = false } = {}) {
  const dw = x1 - x0, dd = z1 - z0, at = (i, j) => [x0 + dw * i, top + slope * j, z1 - dd * j];
  m.poly([[x0, bottom, z1], [x1, bottom, z1], at(1, 0), at(0, 0)], curb, [0, 0, 1]);
  if (!abuts) m.poly([[x0, bottom, z0], [x1, bottom, z0], at(1, 1), at(0, 1)], curb, [0, 0, -1]);
  for (const i of [0, 1]) m.poly([[x0 + dw * i, bottom, z0], [x0 + dw * i, bottom, z1], at(i, 0), at(i, 1)], curb, [i ? 1 : -1, 0, 0]);
  sheet(m, [at(0, 0), at(1, 0), at(1, 1), at(0, 1)], color, { rough: .23, metal: .3 });
  if (!m.fine) return;
  const rail = (a, b) => m.parts.bar(m.place(a), m.place(b), .1, frame, { sides: 4, ...metal });
  for (let i = 0; i <= nx; i++) rail(at(i / nx, 0), at(i / nx, 1));
  for (let j = 0; j <= nz; j++) rail(at(0, j / nz), at(1, j / nz));
}
