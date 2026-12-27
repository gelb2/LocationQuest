// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#성당과-교회의-부재)
// 벽돌과 돌로 지은 성당·교회에 되풀이되는 부위: 아치 창이 뚫린 벽, 부벽, 처마 띠, 박공, 지붕면, 십자가.
import { face } from '../mason.js';
import { arc, circle, opening, stained } from '../gothic.js';

export const lead = { rough: .55, metal: .35 }, iron = { rough: .5, metal: .55 };

/** hole = { u, h 반폭, y0, spring, rise } 아치 창, 또는 { u, y, r } 둥근 창. rise가 h와 같으면 반원 아치다. */
const pathOf = (hole, out = 0, steps = 6) => hole.r ? circle(hole.u, hole.y, hole.r + out, 16, Math.PI / 16) : opening(hole.u, hole.h, hole.y0 - (hole.foot ? out : 0), hole.spring, hole.rise, steps, out);

/** m = Mason, body = 벽 마감, trim = 창 둘레와 띠의 마감. */
export function churchParts(m, { body, trim, glass = 'aisle' }) {
  const { fine } = m, steps = fine ? 5 : 2;

  /** 창이나 문이 뚫린 벽. outline은 [u, y]의 다각형이고 반시계 방향이다. */
  const wall = (f, outline, holes, w, { finish = body, eaves, reveal = .35, ring = .28, seed = 3 } = {}) => {
    if (!fine) { m.plate(f, outline, [], w, finish, { eaves }); for (const hole of holes) { const p = pathOf(hole, 0, 2); m.leaf(f, p.map(([u, y]) => [u, y, w + .03]), hole.door ? '#4a3324' : '#3b4a55', { rough: .3, metal: .2, glow: hole.door ? 0 : .12 }); } return; }
    m.plate(f, outline, holes.map(hole => pathOf(hole, 0, steps)), w, finish, { depth: reveal, eaves });
    holes.forEach((hole, i) => {
      const inner = pathOf(hole, 0, steps), back = w - reveal + .02, tone = hole.glass ?? glass;
      if (ring && hole.ring !== 0) { const outer = pathOf(hole, hole.ring ?? ring, steps), a = hole.r ? [...inner, inner[0]] : inner, b = hole.r ? [...outer, outer[0]] : outer; m.band(f, a, w + .05, b, w + .05, trim, { eaves: null }); }
      if (hole.door) { door(f, hole, back); return; }
      if (hole.louver) { m.leaf(f, inner.map(([u, y]) => [u, y, back]), '#2b2f31', { rough: .8, metal: 0 }); for (let y = hole.y0 + .25; y < hole.spring + hole.rise * .75; y += .42) { const half = y < hole.spring ? hole.h : hole.h * Math.sqrt(Math.max(0, 1 - ((y - hole.spring) / hole.rise) ** 1.6)); m.slab(f, hole.u - half, hole.u + half, y - .05, y + .05, back, back + .16, trim, 'ft'); } return; }
      const u0 = hole.u - (hole.h ?? hole.r), u1 = hole.u + (hole.h ?? hole.r), y0 = hole.y0 ?? hole.y - hole.r, y1 = hole.r ? hole.y + hole.r : hole.spring + hole.rise, columns = hole.columns ?? Math.max(1, Math.round((u1 - u0) / .7)), rows = hole.rows ?? Math.max(2, Math.round((y1 - y0) / 1)), line = (a, b, n) => Array.from({ length: n + 1 }, (_, k) => a + (b - a) * k / n);
      stained(m, f, hole.r ? inner.toReversed() : inner, back, line(u0, u1, columns), line(y0, y1, rows), { tones: tone, split: [1, 1], seed: seed + i });
      const bar = (a, b, c, d) => m.slab(f, a, b, c, d, back, back + .1, trim, 'f');
      if (!hole.r) for (const u of line(u0, u1, columns).slice(1, -1)) bar(u - .05, u + .05, y0, hole.spring + hole.rise * .4);
    });
  };

  /** 두 짝 나무문과 위의 반달. */
  const door = (f, hole, w) => {
    const { u, h, y0, spring } = hole, wood = hole.wood ?? '#5a3a26', path = opening(u, h, y0, spring, hole.rise, steps);
    m.leaf(f, path.map(([a, b]) => [a, b, w]), wood, { rough: .75, metal: 0 });
    m.bar(f, u, y0 + (spring - y0) / 2, w + .04, [.05, spring - y0, .05], '#2c1c12', { rough: .8 }); m.slab(f, u - h, u + h, spring - .1, spring + .1, w, w + .12, trim, 'fu');
    for (const k of [-1, 1]) for (const [a, b] of [[.08, .46], [.54, .94]]) m.bar(f, u + k * h / 2, y0 + (spring - y0) * (a + b) / 2, w + .03, [h * .66, (spring - y0) * (b - a), .05], hole.panel ?? '#6d4a31', { rough: .7 });
  };

  /** 부벽: 층마다 물러나고 어깨는 빗물막이로 기운다. levels = [[높이, 깊이], ...] 아래부터, 마지막 깊이는 0. */
  const buttress = (f, u, half, y0, levels, w = 0, finish = body, cap = trim) => {
    let from = y0;
    levels.forEach(([y, deep], i) => { const next = levels[i + 1]?.[1] ?? 0, slope = Math.max(.3, (deep - next) * 1.3); m.slab(f, u - half, u + half, from, y, w, w + deep, finish, 'flr'); m.sheet(f, [[u - half, y, w + deep], [u + half, y, w + deep], [u + half, y + slope, w + next], [u - half, y + slope, w + next]], cap, [0, 1, 1]); if (fine) for (const k of [-1, 1]) m.sheet(f, [[u + k * half, y, w], [u + k * half, y, w + deep], [u + k * half, y + slope, w + next], [u + k * half, y + slope, w]], finish, [k, 0, 0]); from = y; });
  };

  /** 벽돌을 내어 쌓은 처마 띠: 작은 받침이 이어지고 위에 띠가 돈다. */
  const corbel = (f, u0, u1, y, w, { drop = .55, pitch = .7, out = .22, finish = trim } = {}) => {
    m.slab(f, u0, u1, y - drop * .4, y, w, w + out, finish, fine ? 'fut' : 'f', { eaves: null });
    if (fine) { const n = Math.max(1, Math.round((u1 - u0) / pitch)); for (let i = 0; i < n; i++) { const u = u0 + (i + .5) * (u1 - u0) / n; m.slab(f, u - pitch * .22, u + pitch * .22, y - drop, y - drop * .4, w, w + out * .75, finish, 'flru', { eaves: null }); } }
  };

  /** 모형 좌표의 지붕면 한 장(처마 두 점, 용마루 한두 점). 처마에는 두께를 준다. */
  const plane = (points, finish, hint, thick = .22) => { m.poly(points, finish, hint, { eaves: null }); if (fine && thick) { const [a, b] = points; m.poly([[a[0], a[1] - thick, a[2]], [b[0], b[1] - thick, b[2]], b, a], trim, [hint[0], 0, hint[2]], { eaves: null }); } };

  /** 라틴 십자가. at은 아래 끝의 모형 좌표, 정면은 n 방향이다. */
  const cross = ([x, y, z], tall, color = '#c8a552', [nx, nz] = [0, 1], finish = { rough: .35, metal: .75 }) => {
    const f = face(x, z, nx, nz), t = tall * .07; m.bar(f, 0, y + tall / 2, 0, [t, tall, t], color, finish); m.bar(f, 0, y + tall * .68, 0, [tall * .56, t, t], color, finish);
  };
  return { wall, door, buttress, corbel, plane, cross, arc };
}
