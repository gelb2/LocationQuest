// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#절-전각의-부재)
// 전각 벽의 조각: 나무와 꽃을 새긴 문짝, 문 위의 조각판, 아래 벽화판, 합각의 상징, 지붕의 용머리.
import { seeded } from '../../../mesh-utils.js';
const paint = { rough: .7, metal: 0 };

/** 문짝의 새김: 줄기 길, 잎과 꽃의 색, 놓는 자리. 사진에서 읽은 네 가지다. */
const plants = {
  plum: { trunk: '#a24338', leaf: ['#e3a08c', '#f0dcc6', '#c86a58'], count: 26, size: .085, stems: [[[.8, 0], [.62, .3], [.42, .55], [.3, .9]], [[.62, .3], [.8, .62], [.72, .95]]] },
  pine: { trunk: '#9c3f33', leaf: ['#3fa58f', '#2f8f7c', '#57b39c'], count: 24, size: .15, stems: [[[.42, 0], [.5, .3], [.44, .62], [.55, .95]]], crane: true },
  peony: { trunk: '#7f3f31', leaf: ['#3fa58f', '#2f8f7c', '#e0a59a', '#6f86c8', '#e6c169'], count: 30, size: .1, stems: [[[.5, .02], [.45, .2], [.6, .4]], [[.5, .52], [.45, .7], [.6, .9]]] },
  bamboo: { trunk: '#3f9a7c', leaf: ['#3fa58f', '#57b39c', '#e6c9a0'], count: 24, size: .11, stems: [[[.3, 0], [.32, 1]], [[.55, 0], [.5, 1]], [[.75, 0], [.72, .85]]] },
};

/** 한 칸: 어두운 벽, 문 위의 조각판, 두 짝 문이나 창, 옆의 좁은 판, 아래의 벽화판. 높이는 모두 기단 윗면에서 잰다. */
export function carved(m, { quad, box }, f, u0, u1, floor, head, kind, c) {
  const { fine } = m, w = -.08, wall = c.wall, mid = (u0 + u1) / 2, span = u1 - u0, Y = v => floor + v, p = (u, y, d) => m.on(f, u, y, d);
  box(f, u0, u1, floor, head, w - .02, w, wall, 'f', paint);
  const { over, door, low } = kind;
  if (over) {
    const [a, b] = over.y.map(Y), n = over.n ?? 3, half = span * (over.width ?? .84) / 2, cell = half * 2 / n; box(f, mid - half - .1, mid + half + .1, a - .1, b + .1, w, w + .07, c.frame, fine ? 'flrtu' : 'f', paint);
    for (let i = 0; i < n; i++) { const x0 = mid - half + i * cell + .05, x1 = x0 + cell - .1, q = Math.min(.16, cell * .16), rand = seeded(7 + i + Math.round(mid * 10)); box(f, x0, x1, a, b, w + .07, w + .075, over.fill ?? c.blue, 'f', paint); if (!fine || kind.bare) continue; box(f, x0 + q, x1 - q, a + q, b - q, w + .08, w + .085, '#1d2329', 'f', paint);
      for (let k = 0; k < 7; k++) { const x = x0 + q + (x1 - x0 - 2 * q) * (.18 + .64 * rand()), y = a + q + (b - a - 2 * q) * (.2 + .6 * rand()), g = (.05 + .05 * rand()) * (b - a), hue = ['#cf5a45', '#3f9f86', '#e0b04c', '#e9d9c0', '#5f86c9'][k % 5]; const d = w + .1 + k * .004; quad(p(x - g * 1.5, y, d), p(x, y - g, d), p(x + g * 1.5, y, d), p(x, y + g, d), hue, paint); } }
    if (over.vents && fine) for (let i = 0; i < over.vents; i++) { const u = mid + (i - (over.vents - 1) / 2) * span * .16, y = a - .42; box(f, u - span * .06, u + span * .06, y - .11, y + .11, w, w + .03, '#5fa9c4', 'f', paint); }
  }
  if (door) {
    const [a, b] = door.y.map(Y), n = door.leaves ?? 2, half = span * (door.width ?? .7) / 2, leaf = half * 2 / n, t = .16;
    if (door.side && fine) for (const k of [-1, 1]) { const x0 = mid + k * (half + .12), x1 = mid + k * (span / 2 - .1), [s, e] = [x0, x1].sort((x, y) => x - y); for (const [q, r] of [[a, a + (b - a) * .47], [a + (b - a) * .5, b]]) box(f, s, e, q, r, w, w + .03, door.side, 'f', paint); }
    for (let i = 0; i < n; i++) {
      const x0 = mid - half + i * leaf + .012, x1 = x0 + leaf - .024; if (!fine) { box(f, x0, x1, a, b, w, w + .05, c.door, 'f', paint); box(f, x0 + t, x1 - t, a + t, b - t, w + .05, w + .055, '#2d5b52', 'f', paint); continue; }
      box(f, x0, x1, a, b, w, w + .07, c.door, 'flrtu', paint);
      // 문짝 안의 판: 노란 테 안에 살과 새김을 둔다.
      for (const [q, r, plain] of door.panels ?? [[0, 1]]) {
        const y0 = a + t + (b - a - 2 * t) * q + (q ? .06 : 0), y1 = a + t + (b - a - 2 * t) * r - (r < 1 ? .06 : 0), e = .055, z = w + .075; box(f, x0 + t, x1 - t, y0, y1, z, z, c.trim, 'f', paint); box(f, x0 + t + e, x1 - t - e, y0 + e, y1 - e, z, z + .004, plain ? c.wall : '#1f3a37', 'f', paint);
        const X0 = x0 + t + e, X1 = x1 - t - e, W = X1 - X0, H = y1 - y0 - 2 * e, B = y0 + e, d = .014;
        if (!plain) { const gap = door.gap ?? .26; for (const k of [1, -1]) for (let s = gap / 2; s < W + H; s += gap) { const o = s < H ? [0, s] : [s - H, H], z1 = s < W ? [s, 0] : [W, s - W], at = ([x, y], v) => p(k > 0 ? X0 + x : X1 - x, B + y + v, z + .01); quad(at(o, -d * 1.4), at(z1, -d * 1.4), at(z1, d * 1.4), at(o, d * 1.4), c.door, paint); } }
        const plant = plants[kind.plant]; if (!plant) continue;
        const flip = i % 2 ? -1 : 1, X = v => flip > 0 ? X0 + v * W : X1 - v * W, rand = seeded(31 + i * 7 + kind.plant.length), wide = plain ? 0 : .045;
        for (const line of plain ? [] : plant.stems) for (let k = 1; k < line.length; k++) { const [s, e2] = [line[k - 1], line[k]], g = wide * (kind.plant === 'bamboo' ? .5 : 1.2 - line[k][1] * .6) * (kind.plant === 'pine' ? 1.5 : 1); quad(p(X(s[0]) - g, B + s[1] * H, z + .02), p(X(s[0]) + g, B + s[1] * H, z + .02), p(X(e2[0]) + g * .8, B + e2[1] * H, z + .02), p(X(e2[0]) - g * .8, B + e2[1] * H, z + .02), plant.trunk, paint); }
        const count = Math.round(plant.count * (plain ? .3 : r - q > .8 ? 1 : .62));
        for (let k = 0; k < count; k++) { const v = (k + rand()) / count, base = plant.crane && !plain ? .2 : .04, x = X(.1 + .8 * rand()), y = B + (base + (.98 - base) * v) * H, g = plant.size * (.7 + .6 * rand()) * (plain ? .7 : 1), h = g * (kind.plant === 'pine' ? .6 : .8); if (y + h > B + H || y - h < B) continue; const up = z + .03 + k % 5 * .004; quad(p(Math.max(X0, x - g), y, up), p(x, y - h, up), p(Math.min(X1, x + g), y, up), p(x, y + h, up), plant.leaf[Math.floor(rand() * plant.leaf.length)], paint); }
        if (plant.crane && !plain) { quad(p(X0, B, z + .025), p(X1, B, z + .025), p(X1, B + H * .07, z + .025), p(X0, B + H * .1, z + .025), '#8d8a94', paint); const x = X(.62), y = B + H * .08; quad(p(x - .12, y, z + .035), p(x + .12, y + .02, z + .035), p(x + .09, y + .16, z + .035), p(x - .1, y + .14, z + .035), '#eef0f2', paint); quad(p(x - .1, y + .14, z + .035), p(x - .05, y + .14, z + .035), p(x - .06, y + .36, z + .035), p(x - .1, y + .36, z + .035), '#eef0f2', paint); quad(p(x + .04, y - .01, z + .036), p(x + .14, y - .02, z + .036), p(x + .13, y + .07, z + .036), p(x + .05, y + .08, z + .036), '#2f4c9c', paint); }
      }
      if (n > 1) box(f, i % 2 ? x0 + .03 : x1 - .08, i % 2 ? x0 + .08 : x1 - .03, a + (b - a) * .46, a + (b - a) * .54, w + .07, w + .1, '#22211f', 'f', paint);
    }
  }
  if (low) {
    const [a, b] = low.y.map(Y), n = low.n ?? 3, half = span * (low.width ?? .92) / 2, cell = half * 2 / n;
    for (let i = 0; i < n; i++) { const x0 = mid - half + i * cell + .05, x1 = x0 + cell - .1, rand = seeded(17 + i + Math.round(Math.abs(mid) * 31)); box(f, x0, x1, a, b, w, w + .04, c.muralFrame ?? '#c2624c', fine ? 'flrt' : 'f', paint); box(f, x0 + .05, x1 - .05, a + .05, b - .05, w + .04, w + .045, low.fill ?? '#dccdb8', 'f', paint); if (!fine || kind.bare) continue;
      for (let k = 0; k < 5; k++) { const x = x0 + (x1 - x0) * (.25 + .5 * rand()), y = a + (b - a) * (.15 + .17 * k), g = (x1 - x0) * (.13 + .1 * rand()), h = (b - a) * .09; quad(p(x - g, y - h, w + .05), p(x + g, y - h, w + .05), p(x + g * .6, y + h, w + .05), p(x - g * .6, y + h, w + .05), ['#b9a48f', '#8fa695', '#c98f78', '#a9b2ae', '#cdb277'][k], paint); } }
  }
}

/** 사진이 없는 면의 칸: 틀과 널과 문살(mark.lattice)은 두고 그림만 뺀다. */
export const bare = kind => ({ ...kind, plant: undefined, bare: true, rows: kind.rows?.map(({ mark, ...row }) => mark?.lattice ? { ...row, mark } : row) });
/** 합각의 상징을 사진에서 읽은 쪽에만 그린다. side는 오른쪽 1, 왼쪽 -1 */
export const onlyOn = (side, draw) => (at, m, f, ...rest) => { if (f.nx * side > 0) draw(at, m, f, ...rest); };

/** 조계종의 삼보륜: 금빛 고리 안의 점 셋. */
export function threeJewels({ quad, tri }, m, f, y, r, color = '#e3c33f', w = .06, ring = color) {
  const n = 24, flat = { rough: .6, metal: .1 }, at = (a, q, x0 = 0, y0 = y) => m.on(f, x0 + Math.sin(a) * q, y0 + Math.cos(a) * q, w);
  for (let i = 0; i < n; i++) { const [a, b] = [i, i + 1].map(k => k * 2 * Math.PI / n); quad(at(b, r * .82), at(a, r * .82), at(a, r), at(b, r), ring, flat); }
  for (let k = 0; k < 3; k++) { const a = k * 2 * Math.PI / 3, x = Math.sin(a) * r * .4, q = y + Math.cos(a) * r * .4; for (let i = 0; i < 10; i++) { const [s, e] = [i, i + 1].map(j => j * 2 * Math.PI / 10); tri(color, flat, m.on(f, x, q, w), at(e, r * .22, x, q), at(s, r * .22, x, q)); } }
}

/** 둥근 고리. 안쪽 무늬가 사진에서 읽히지 않는 합각에 쓴다. fill을 주면 안을 그 색으로 메운다. */
export function hoop({ quad, tri }, m, f, y, r, thick, color, fill, w = .06) {
  const n = 24, flat = { rough: .6, metal: .1 }, at = (i, q) => m.on(f, Math.sin(i * 2 * Math.PI / n) * q, y + Math.cos(i * 2 * Math.PI / n) * q, w);
  for (let i = 0; i < n; i++) { quad(at(i + 1, r - thick), at(i, r - thick), at(i, r), at(i + 1, r), color, flat); if (fill) tri(fill, flat, m.on(f, 0, y, w), at(i + 1, r - thick), at(i, r - thick)); }
}

/** 마루 끝의 용머리: 뭉툭한 주둥이와 아래턱, 뒤로 부채처럼 두른 갈기, 짧고 굵은 뿔 둘. f의 바깥쪽을 본다. */
export function dragon({ quad, tri }, m, f, y, s, hue = '#33393c') {
  const p = (u, h, w) => m.on(f, u * s, y + h * s, w * s), slab = (line, u0, u1) => { for (const k of [u0, u1]) for (let i = 2; i < line.length; i++) tri(hue, paint, p(k, ...line[0]), p(k, ...line[i - 1]), p(k, ...line[i])); line.forEach((a, i) => { const b = line[(i + 1) % line.length]; quad(p(u0, ...a), p(u1, ...a), p(u1, ...b), p(u0, ...b), hue, paint); }); };
  slab([[0, -.2], [0, .2], [.2, .34], [.52, .26], [.62, -.02], [.4, -.2]], -.21, .21); // 머리
  slab([[.22, .26], [.24, .52], [.36, .54], [.44, .44], [.42, .22]], -.16, .16); slab([[0, .18], [0, .46], [.1, .48], [.16, .2]], -.14, .14); // 주둥이와 아래턱
  slab([[0, -.12], [.3, -.1], [.62, -.14], [.7, -.3], [.58, -.36], [.56, -.5], [.4, -.48], [.3, -.6], [.16, -.52], [0, -.56]], -.13, .13); // 갈기
  for (const k of [-.11, .11]) slab([[.56, .02], [.88, -.1], [.92, -.02], [.62, .16]], k - .04, k + .04); // 뿔
}
