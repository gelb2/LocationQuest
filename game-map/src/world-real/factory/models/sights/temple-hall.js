// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#절-전각의-부재)
// 절의 전각 하나를 부재로 짓는다: 기단과 계단, 초석과 기둥, 창방과 평방, 공포, 겹처마, 기와지붕과 마루, 창호, 현판.
// 전각마다 다른 칸 수, 기둥 높이, 출목 수, 지붕 모양, 창호, 색은 spec이 정한다. 모형 좌표는 전각의 가운데가 원점이고 z가 정면 바깥쪽이다.
import { face } from '../mason.js';
import { letters } from '../letters.js';
import { plaque } from './plaque.js';
import { carved, dragon } from './temple-carved.js';

const matt = { rough: .86, metal: 0 }, paint = { rough: .7, metal: 0 };
export const dancheong = { green: '#3c7a66', red: '#96402f', blue: '#30608a', yellow: '#cf9f45', white: '#e4dcc4', post: '#7c3526', board: '#6a2f22', rafter: '#4f7d62', rafterEnd: '#d8c58d', eave: '#55301f', panel: '#c9a765' };

const fan = points => points.slice(2).flatMap((p, i) => [points[0], points[i + 1], p]);
const wideEnough = (a, b, c) => { const u = [0, 1, 2].map(i => b[i] - a[i]), v = [0, 1, 2].map(i => c[i] - a[i]); return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) > 1e-5; };
/** 볼록 다각형에서 x가 lo와 hi 사이인 부분. 남는 것이 없으면 빈 배열이다. */
function within(points, lo, hi) {
  for (const [edge, k] of [[lo, 1], [hi, -1]]) {
    const out = []; points.forEach((p, i) => { const q = points[(i + 1) % points.length], a = (p[0] - edge) * k, b = (q[0] - edge) * k; if (a >= 0) out.push(p); if (a * b < 0) { const t = a / (a - b); out.push([edge, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]); } }); points = out;
  }
  const kept = points.filter((p, i) => { const q = points[(i + 1) % points.length]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-3; });
  return kept.length > 2 && kept.slice(2).every((p, i) => wideEnough(kept[0], kept[i + 1], p)) ? kept : [];
}
/** 한 모형 안에서 자리와 방향을 옮겨 짓는 채. span = [왼쪽, 오른쪽]을 주면 그 x 사이만 남긴다(지붕이 벽에서 끊기는 채). */
export function room(m, at, turn = 0, span) {
  const own = Object.create(m), [c, s] = [Math.cos(turn), Math.sin(turn)]; Object.assign(own, { at: m.place(at), cos: m.cos * c - m.sin * s, sin: m.sin * c + m.cos * s, slide: 0 });
  if (span) { own.keep = points => within(points, ...span); own.poly = (points, ...rest) => { const kept = own.keep(points); if (kept.length) m.poly.call(own, kept, ...rest); }; }
  return own;
}

/** 색마다 면을 모아 두었다가 한 번에 부품으로 넘긴다. 점은 모형 좌표다. */
export function brush(m) {
  const held = new Map();
  const tri = (color, finish, ...given) => { const points = m.keep ? fan(m.keep(given)) : given; if (!points.length) return; const key = color + (finish.rough ?? '') + (finish.metal ?? '') + (finish.glow ?? ''); if (!held.has(key)) held.set(key, { color, finish, at: [] }); const { at } = held.get(key); for (const p of points) at.push(...m.place(p)); };
  const quad = (a, b, c, d, color, finish = matt) => { tri(color, finish, a, b, c); tri(color, finish, a, c, d); };
  /** 벽면 좌표의 상자. sides는 그릴 면: f 앞, b 뒤, l 왼쪽, r 오른쪽, t 위, u 아래. */
  const box = (f, u0, u1, y0, y1, w0, w1, color, sides = 'flrtu', finish = matt) => {
    const p = (u, y, w) => m.on(f, u, y, w);
    if (sides.includes('f')) quad(p(u0, y0, w1), p(u1, y0, w1), p(u1, y1, w1), p(u0, y1, w1), color, finish);
    if (sides.includes('b')) quad(p(u1, y0, w0), p(u0, y0, w0), p(u0, y1, w0), p(u1, y1, w0), color, finish);
    if (sides.includes('l')) quad(p(u0, y0, w0), p(u0, y0, w1), p(u0, y1, w1), p(u0, y1, w0), color, finish);
    if (sides.includes('r')) quad(p(u1, y0, w1), p(u1, y0, w0), p(u1, y1, w0), p(u1, y1, w1), color, finish);
    if (sides.includes('t')) quad(p(u0, y1, w1), p(u1, y1, w1), p(u1, y1, w0), p(u0, y1, w0), color, finish);
    if (sides.includes('u')) quad(p(u0, y0, w0), p(u1, y0, w0), p(u1, y0, w1), p(u0, y0, w1), color, finish);
  };
  const flush = () => { for (const { color, finish, at } of held.values()) m.parts.flat(at, color, finish); held.clear(); };
  return { tri, quad, box, flush };
}

const sum = list => list.reduce((a, b) => a + b, 0);
/** 칸 너비의 목록을 가운데가 0인 기둥 자리로. */
const stops = widths => widths.reduce((out, w) => [...out, out.at(-1) + w], [-sum(widths) / 2]);

/**
 * spec: front·side 칸 너비(m), base 기단, post 기둥, tie 창방과 평방의 높이, bracket 공포, roof 지붕, doors 면마다의 창호(앞, 오른쪽, 뒤, 왼쪽), sign 현판, color 단청.
 * 돌려주는 값은 처마와 용마루의 높이다.
 */
export function hall(m, spec) {
  const { front, side, base, post, tie = .62, bracket = { steps: 0, step: .4, rise: .3, gap: 1.6 }, roof, doors, color } = spec, c = { ...dancheong, ...color }, { fine } = m;
  const L = sum(front) / 2, W = sum(side) / 2, at = brush(m), { quad, box, tri } = at;
  const floor = base.h, foot = floor + (post.stone ?? .25), head = floor + post.tall, plate = head + tie;
  const under = plate + bracket.steps * bracket.rise + (bracket.steps ? .34 : .1); // 서까래가 얹히는 높이
  const { out } = roof, walls = [[face(0, W, 0, 1), L, front], [face(L, 0, 1, 0), W, side], [face(0, -W, 0, -1), L, front.toReversed()], [face(-L, 0, -1, 0), W, side.toReversed()]];
  const gabled = roof.kind === 'matbae', long = gabled ? L + roof.over : L + out, wide = W + out;
  // 처마 끝의 높이는 기둥 위에서 서까래 물매만큼 내려온다. curl은 추녀 쪽이 들리는 높이(앙곡)다.
  const thick = .3, drop = roof.drop ?? out * .3, eaveY = under + thick - drop, rise = roof.rise + drop;
  // 지붕면: t는 처마 0에서 용마루 1, s는 가운데 0에서 추녀 ±1. 팔작은 t = hip에서 옆지붕이 끝나고 합각이 시작된다.
  const hipEnd = gabled ? 0 : roof.kind === 'paljak' ? roof.hip ?? .5 : 1, ridge = gabled ? long : roof.ridge ?? long - wide * hipEnd, top = eaveY + rise, sweep = roof.sweep ?? 3;
  const reach = t => hipEnd ? long + (ridge - long) * Math.min(1, t / hipEnd) : long, level = (s, t) => eaveY + rise * (.6 * t + .4 * t * t) + roof.curl * Math.abs(s) ** sweep * (gabled ? .35 + .65 * (1 - t) ** 2 : (1 - t) ** 2);
  // belly면 처마 밑면이 기와면보다 완만하다. 외목도리 위에서 밑면이 도리에 닿도록 처마 끝에서 잰 거리만큼 더 내린다.
  const hung = out - bracket.steps * bracket.step, slack = roof.belly ? Math.max(0, level(0, hung / wide) - .32 - under) / hung : 0, sag = d => slack * Math.min(d, out);
  const tile = m.finish('roof-tile', roof.tile ?? '#43494d', .25, .4);

  // ── 기단과 계단
  const stone = m.finish(base.kind ?? 'stone-large', base.color ?? '#b9b2a4', .35, .5), cap = m.finish('stone', base.cap ?? '#c8c2b5', .3, .4), outs = Array.isArray(base.out) ? base.out : [base.out, base.out, base.out, base.out], tiers = base.tiers ?? 1, tread = base.tread ?? .9;
  // sink는 계단이 닿는 앞마당이 모형의 0보다 얼마나 낮은지, low는 기단이 땅속으로 내려가는 깊이다.
  const sink = base.sink ?? 0, low = base.low ?? sink + .6;
  if (floor > .05) {
    for (let i = 0; i < tiers; i++) { const k = (tiers - 1 - i) * tread, y0 = i ? floor * i / tiers : -low, y1 = floor * (i + 1) / tiers, r = [-L - outs[3] - k, L + outs[1] + k, -W - outs[2] - k, W + outs[0] + k], lip = [r[0] - .1, r[1] + .1, r[2] - .1, r[3] + .1]; m.block(r, y0, r, y1 - .2, stone, 'fblr'); m.block(lip, y1 - .2, lip, y1, cap, fine ? 'fblrtu' : 'fblrt', { eaves: null }); }
    for (const s of base.stairs ?? []) {
      const [f0] = walls[s.at], away = outs[s.at] + (tiers - 1) * tread, f = { ...f0, ox: f0.ox + f0.nx * away, oz: f0.oz + f0.nz * away }, tall = floor + sink, n = Math.max(2, Math.round(tall / .19)), deep = n * (s.deep ?? .32), u0 = s.u - s.width / 2, u1 = s.u + s.width / 2;
      if (fine) for (let i = 0; i < n; i++) m.slab(f, u0, u1, i ? tall * i / n - sink : -low, tall * (i + 1) / n - sink, 0, deep * (n - i) / n, cap, 'ft');
      else m.sheet(f, [[u0, -sink, deep], [u1, -sink, deep], [u1, floor, 0], [u0, floor, 0]], cap, [0, 1, 1]);
      if (s.rail === 0) continue;
      // 소맷돌
      for (const u of [u0, u1]) { const a = u - .16, b = u + .16, e = deep + .25;
        for (const [v, k] of [[a, -1], [b, 1]]) m.sheet(f, [[v, -low, 0], [v, -low, e], [v, .28 - sink, e], [v, floor + .12, 0]], cap, [k, 0, 0]);
        m.sheet(f, [[a, .28 - sink, e], [b, .28 - sink, e], [b, floor + .12, 0], [a, floor + .12, 0]], cap, [0, 1, 1]); m.sheet(f, [[a, -low, e], [b, -low, e], [b, .28 - sink, e], [a, .28 - sink, e]], cap, [0, 0, 1]); }
    }
  }

  // ── 기둥과 초석
  const xs = stops(front), zs = stops(side), columns = [...xs.flatMap(x => [[x, W], [x, -W]]), ...zs.slice(1, -1).flatMap(z => [[L, z], [-L, z]])], { r } = post, ring = fine ? 8 : 4;
  const lathe = ([x, z], y0, y1, r0, r1, hue, sides = ring) => { const p = (i, y, k) => { const a = (i + .5) * 2 * Math.PI / sides; return [x + Math.cos(a) * k, y, z + Math.sin(a) * k]; }; for (let i = 0; i < sides; i++) quad(p(i, y0, r0), p(i + 1, y0, r0), p(i + 1, y1, r1), p(i, y1, r1), hue, paint); };
  for (const p of columns) {
    if (post.round) { const at = (i, y, k) => { const a = (i + .5) * 2 * Math.PI / ring; return [p[0] + Math.cos(a) * k, y, p[1] + Math.sin(a) * k]; }; for (let i = 0; i < ring; i++) m.poly([at(i, floor, r * 1.12), at(i + 1, floor, r * 1.12), at(i + 1, foot, r * 1.04), at(i, foot, r * 1.04)], cap, [Math.cos((i + 1) * 2 * Math.PI / ring), 0, Math.sin((i + 1) * 2 * Math.PI / ring)]); }
    else if (post.stone > .4) { const k = r * 1.12, q = r * 1.02; m.block([p[0] - k, p[0] + k, p[1] - k, p[1] + k], floor, [p[0] - q, p[0] + q, p[1] - q, p[1] + q], foot, cap, fine ? 'fblrt' : 'fblr'); }
    else if (fine) lathe(p, floor, foot, r * 1.7, r * 1.25, '#a9a396');
    lathe(p, foot, plate - .2, r, r * .9, c.post);
    if (fine && post.crown) { let y = head; for (const [tall, hue] of post.crown) { lathe(p, y - tall, y, r * .96, r * .96, hue); y -= tall; } }
    if (fine && post.verse && p[1] === W) { const [a, b] = post.verse, f = face(p[0], p[1], 0, 1); box(f, -.17, .17, floor + a, floor + b, r * .9, r + .04, post.verseColor ?? '#1b1d1f', 'flrtu', paint); }
  }

  /** 칸마다 기둥 사이에 놓는 공포의 수. 옆면이 앞면과 다르면 bracket.sides에 적는다. */
  const gaps = widths => widths === walls[1][2] || widths === walls[3][2] ? bracket.sides ?? bracket.between : bracket.between;

  // ── 벽과 창호, 창방과 평방, 기둥 곁의 머리초, 포벽
  walls.forEach(([f0, half, widths], n) => {
    const back = n === 0 ? spec.porch ?? 0 : 0, f = back ? { ...f0, ox: f0.ox - f0.nx * back, oz: f0.oz - f0.nz * back } : f0, marks = stops(widths), kinds = doors[n] ?? doors[2];
    widths.forEach((w, i) => { const kind = Array.isArray(kinds) ? kinds[Math.min(i, kinds.length - 1)] : kinds; if (kind) (kind.type === 'carved' ? carved : bay)(m, at, f, marks[i] + r * .8, marks[i + 1] - r * .8, floor, head, kind, c); });
    box(f0, -half - .3, half + .3, head, head + tie * .66, -.14, .16, c.green, fine ? 'fu' : 'f', paint);
    box(f0, -half - .45, half + .45, head + tie * .66, plate, -.24, .28, c.beam ?? c.red, fine ? 'ftu' : 'f', paint);
    if (fine) widths.forEach((w, i) => { for (const [u, k] of [[marks[i], 1], [marks[i + 1], -1]]) for (const [a, b, hue] of [[.3, .52, c.white], [.52, .74, c.red], [.74, .9, c.yellow], [.9, 1.02, c.blue]]) if (b < w * .42) { const [p, q] = [u + k * a, u + k * b].sort((x, y) => x - y); box(f0, p, q, head + .03, head + tie * .63, .16, .175, hue, 'f', paint); }
      // 창방과 평방 가운데의 무늬 판: 노란 테 안의 짙은 바탕과 마름모
      const u0 = marks[i] + Math.min(1.25, w * .36), u1 = marks[i + 1] - Math.min(1.25, w * .36), low = head + tie * .06, high = head + tie * .6, mid = (low + high) / 2, e = (high - low) / 2, flat = (points, hue, d) => { for (let j = 2; j < points.length; j++) tri(hue, paint, ...[0, j - 1, j].map(q => m.on(f0, ...points[q], d))); };
      flat([[u0 - e, mid], [u0, low], [u1, low], [u1 + e, mid], [u1, high], [u0, high]], c.yellow, .17); flat([[u0 - e * .8, mid], [u0 + .02, low + .05], [u1 - .02, low + .05], [u1 + e * .8, mid], [u1 - .02, high - .05], [u0 + .02, high - .05]], c.inlay ?? '#27506e', .18);
      const n = Math.max(1, Math.round((u1 - u0) / (e * 2.4))), pitch = (u1 - u0) / n; for (let j = 0; j < n; j++) { const u = u0 + (j + .5) * pitch, d = e * .62; quad(m.on(f0, u - d, mid, .19), m.on(f0, u, mid - d, .19), m.on(f0, u + d, mid, .19), m.on(f0, u, mid + d, .19), j % 2 ? c.red : '#56a488', paint); }
      const y0 = head + tie * .72, y1 = head + tie * .94, m0 = Math.max(2, Math.round(w / .8)); for (let j = 0; j < m0; j++) box(f0, marks[i] + w * (j + .16) / m0, marks[i] + w * (j + .84) / m0, y0, y1, .28, .29, j % 2 ? c.arm ?? c.blue : c.red, 'f', paint); });
    if (bracket.steps) box(f0, -half, half, plate, level(0, out / wide) - thick - .05, -.1, .02, c.panel, 'f', paint);
    // 공포 사이 포벽에 그린 봉긋한 무늬
    if (bracket.motif && fine) widths.forEach((w, i) => { const n = (gaps(widths)?.[Math.min(i, widths.length - 1 - i)] ?? 0) + 1; for (let k = 0; k < n; k++) { const u = marks[i] + w * (k + .5) / n, e = Math.min(.42, w / n * .32), y = plate + .06, h = Math.min(.62, bracket.steps * bracket.rise * .75); for (const [q, hue, d] of [[1, bracket.motif[0], .03], [.72, bracket.motif[1], .04]]) { const p = [[-e, 0], [e, 0], [e * .8, h * .5], [e * .34, h * .7], [0, h], [-e * .34, h * .7], [-e * .8, h * .5]].map(([a, b]) => m.on(f0, u + a * q, y + b * q, d)); for (let j = 2; j < p.length; j++) tri(hue, paint, p[0], p[j - 1], p[j]); } } });
  });

  /** 외목도리와 처마 밑 개판 사이의 틈을 추녀 쪽으로 높아지는 널로 막는다. */
  const closeEave = (f, half, w) => { const along = Math.abs(f.nz) > .5, edge = along ? long : wide, n = fine ? 10 : 4, y = u => { const t = (out - w) / (along ? wide : gabled ? wide : (long - ridge) / hipEnd); return level(Math.max(-1, Math.min(1, u / Math.max(.1, edge - (out - w)))), t) - .17 - sag(out - w); }; if (gabled && !along) return; for (let i = 0; i < n; i++) { const [a, b] = [i, i + 1].map(k => -half + 2 * half * k / n); quad(m.on(f, a, under - .02, w), m.on(f, b, under - .02, w), m.on(f, b, Math.max(under, y(b)), w), m.on(f, a, Math.max(under, y(a)), w), c.soffit ?? c.board, paint); } };

  // ── 공포: 기둥 위와 기둥 사이에 놓고 귀에는 대각선으로 하나 더 놓는다.
  const { steps, step, rise: lift, tongue = .075 } = bracket;
  if (steps) {
    const set = (f, u, k = 1) => {
      box(f, u - .24, u + .24, plate, plate + .26, -.24, .26, c.red, 'flr', paint);
      for (let i = 0; i < steps; i++) {
        const y = plate + .24 + i * lift, w = ((i + 1) * step + .2) * k, tip = Math.min(.36, step * .8) * k, h = lift * .74, hue = i % 2 ? c.arm ?? c.blue : c.green, line = [[0, y], [w - tip, y], [w, y + h * .75], [w - tip * .5, y + h], [0, y + h]];
        for (const v of [-tongue, tongue]) { const p = line.map(([a, b]) => m.on(f, u + v, b, a)); tri(hue, paint, p[0], p[1], p[2]); tri(hue, paint, p[0], p[2], p[3]); tri(hue, paint, p[0], p[3], p[4]); }
        quad(m.on(f, u - tongue, y, 0), m.on(f, u + tongue, y, 0), m.on(f, u + tongue, y, w - tip), m.on(f, u - tongue, y, w - tip), c.white, paint);
        quad(m.on(f, u - tongue, y, w - tip), m.on(f, u + tongue, y, w - tip), m.on(f, u + tongue, y + h * .75, w), m.on(f, u - tongue, y + h * .75, w), c.yellow, paint);
        if (k === 1) { const a = bracket.arm?.[i % 2] ?? (i % 2 ? .66 : .5), q = (i + 1) * step - .06; box(f, u - a, u + a, y + lift * .5, y + lift * .98, q - .06, q + .06, i % 2 ? c.green : c.red, 'fu', paint); }
      }
    };
    const last = steps * step;
    for (const [f, half, widths] of walls) {
      const marks = stops(widths); if (gabled && Math.abs(f.nx) > .5) continue; // 맞배는 앞뒤에만 공포를 놓는다.
      if (fine) for (let i = 1; i < steps; i++) { const y = plate + .3 + i * lift, a = (i - .5) * step, b = (i + .62) * step; quad(m.on(f, -half - a, y, a), m.on(f, half + a, y, a), m.on(f, half + b, y + lift * .3, b), m.on(f, -half - b, y + lift * .3, b), i % 2 ? c.soffit ?? '#2c4f45' : c.board, paint); }
      if (fine) marks.forEach((u, i) => { if (i && i < marks.length - 1) set(f, u); if (i === widths.length) return; const n = gaps(widths)?.[Math.min(i, widths.length - 1 - i)] ?? Math.max(0, Math.round(widths[i] / bracket.gap) - 1); for (let k = 1; k <= n; k++) set(f, u + widths[i] * k / (n + 1)); });
      else { const y0 = plate + .2, mid = plate + steps * lift * .55; for (const [a, b, p, q, hue] of [[0, last * .5, y0, mid, c.green], [last * .5, last, mid, under, c.blue]]) quad(m.on(f, -half - a, p, a), m.on(f, half + a, p, a), m.on(f, half + b, q, b), m.on(f, -half - b, q, b), hue, paint); }
      { const reachOut = gabled ? half + roof.over - .25 : half + last; box(f, -reachOut, reachOut, under - .3, under, last - .1, last + .12, c.purlin ?? c.red, fine ? 'fu' : 'f', paint); closeEave(f, reachOut, last); } // 외목도리
    }
    if (fine) for (const [x, z] of [[L, W], [L, -W], [-L, -W], [-L, W]]) { const [a, b] = [Math.sign(x), Math.sign(z)]; set(face(x, z, 0, b), 0); if (!gabled) { set(face(x, z, a * Math.SQRT1_2, b * Math.SQRT1_2), 0, Math.SQRT2); set(face(x, z, a, 0), 0); } }
  } else if (roof.belly) for (const [f, half] of walls) closeEave(f, half, .02);

  // ── 지붕: 네 면의 기와, 처마 밑, 서까래와 부연, 수막새
  const planes = walls.map(([f], n) => n % 2 === 0 ? { f, along: true, edge: long, perT: wide, span: reach, end: 1, w0: out } : { f, along: false, edge: wide, perT: gabled ? 0 : (long - ridge) / hipEnd, span: t => wide * (1 - t), end: hipEnd, w0: long - L });
  const rows = fine ? 7 : 3, cols = fine ? 14 : 6, spread = k => { const x = k / cols * 2 - 1; return Math.sign(x) * Math.abs(x) ** .8; };
  for (const e of planes) {
    if (gabled && !e.along) continue;
    const put = (s, t, dy = 0) => m.on(e.f, s * e.span(t), level(s, t) + dy, e.w0 - t * e.perT), n = e.along ? rows : Math.max(2, Math.round(rows * hipEnd)), up = [e.f.nx, 1, e.f.nz];
    // 합각이 시작되는 높이에서 앞뒤 지붕면의 옆선이 꺾이므로 그 줄을 격자에 넣는다.
    const ts = Array.from({ length: n + 1 }, (_, i) => i / n * e.end); if (e.along && hipEnd > 0 && hipEnd < 1 && !ts.some(t => Math.abs(t - hipEnd) < .02)) { ts.push(hipEnd); ts.sort((a, b) => a - b); }
    for (let i = 1; i < ts.length; i++) for (let j = 0; j < cols; j++) { const s0 = spread(j), s1 = spread(j + 1), [a, b] = [ts[i - 1], ts[i]]; m.poly(b === 1 && (!e.along || ridge < .05) ? [put(s0, a), put(s1, a), put(0, 1)] : [put(s0, a), put(s1, a), put(s1, b), put(s0, b)], tile, up, { eaves: null }); }
    if (!e.along && hipEnd < 1) for (let j = 0; j < cols; j++) { const s0 = spread(j), s1 = spread(j + 1), deep = -(roof.lap ?? .7) - .05, back = s => { const [x, y, z] = put(s, hipEnd); return [x + e.f.nx * deep, y + .12, z]; }; m.poly([put(s0, hipEnd), put(s1, hipEnd), back(s1), back(s0)], tile, up, { eaves: null }); }
    // 처마 밑의 개판과 처마 끝의 평고대
    const inner = e.w0 / e.perT;
    for (let j = 0; j < cols; j++) { const s0 = spread(j), s1 = spread(j + 1); for (const [a, b, p, q] of fine ? [[0, inner / 2, -.2, -.22], [inner / 2, inner, -.22, -.2]] : [[0, inner, -.2, -.55]]) { const [i, j] = [p - sag(a * e.perT), q - sag(b * e.perT)]; quad(put(s0, a, i), put(s1, a, i), put(s1, b, j), put(s0, b, j), c.eave); } quad(put(s0, 0, -.2), put(s1, 0, -.2), put(s1, 0, .06), put(s0, 0, .06), roof.edge ?? '#4b4f50'); }
    if (!fine) continue;
    const count = Math.round(2 * e.edge / (roof.rafter ?? .42)), split = roof.double === false ? 0 : .34, inside = e.span(inner) - .1;
    for (let i = 0; i <= count; i++) {
      const u = -e.edge + .12 + (2 * e.edge - .24) * i / count, hold = Math.max(-inside, Math.min(inside, u)), line = (k, dy) => { const t = inner * k, x = u + (hold - u) * k; return [x, level(Math.max(-1, Math.min(1, x / e.span(t))), t) + dy - sag(t * e.perT), e.w0 - t * e.perT]; };
      // 서까래: 둥근 나무의 아래 두 면과 마구리
      const [a, b] = [line(split, -.24), line(1, -.24)], p = (q, v, y) => m.on(e.f, q[0] + v, q[1] + y, q[2]), n = .08, o = .055, h = .13;
      quad(p(a, -n, 0), p(b, -n, 0), p(b, 0, -n * 1.7), p(a, 0, -n * 1.7), c.rafter, paint); quad(p(a, 0, -n * 1.7), p(b, 0, -n * 1.7), p(b, n, 0), p(a, n, 0), c.rafter, paint);
      quad(p(a, -n, 0), p(a, 0, -n * 1.7), p(a, n, 0), p(a, 0, .05), c.rafterEnd, paint);
      // 부연: 서까래 끝에 덧댄 네모난 나무
      if (split) { const [q, v] = [line(.02, -.2), line(split + .06, -.2)]; quad(p(q, -o, -h), p(v, -o, -h), p(v, o, -h), p(q, o, -h), c.rafter, paint); for (const k of [-o, o]) quad(p(q, k, 0), p(v, k, 0), p(v, k, -h), p(q, k, -h), c.rafter, paint); quad(p(q, -o, -h), p(q, o, -h), p(q, o, 0), p(q, -o, 0), c.rafterEnd, paint); }
      const y = level(u / e.edge, 0) + .05, g = .085, disc = (du, dy) => m.on(e.f, u + du, y + dy, e.w0 + .03); quad(disc(-g, 0), disc(0, -g), disc(g, 0), disc(0, g), '#7f8482');
    }
  }

  // ── 마루: 용마루, 내림마루, 추녀마루. 옆면과 덮은 기와를 그린다.
  const crest = (points, thickness, tall, foot = q => q[1] - .1) => {
    const hue = roof.crest ?? '#6d7271', cover = '#3a3f42', offset = (a, b) => { const d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [-(b[2] - a[2]) / d * thickness / 2, (b[0] - a[0]) / d * thickness / 2]; };
    for (let i = 1; i < points.length; i++) { const [a, b] = [points[i - 1], points[i]], [nx, nz] = offset(a, b), p = (q, k, y) => [q[0] + nx * k, q[1] + y, q[2] + nz * k];
      for (const k of [-1, 1]) { quad(p(a, k, foot(a) - a[1]), p(b, k, foot(b) - b[1]), p(b, k, tall), p(a, k, tall), hue); quad(p(a, k * 1.25, tall), p(b, k * 1.25, tall), p(b, 0, tall + .14), p(a, 0, tall + .14), cover); } }
    if (fine) for (const [q, o] of [[points[0], points[1]], [points.at(-1), points.at(-2)]]) { const [nx, nz] = offset(q, o); quad([q[0] - nx, q[1] - .1, q[2] - nz], [q[0] + nx, q[1] - .1, q[2] + nz], [q[0] + nx, q[1] + tall, q[2] + nz], [q[0] - nx, q[1] + tall, q[2] - nz], hue); }
  };
  // slim은 작은 전각의 마루를 가늘고 낮게 줄이는 비율이다.
  const big = roof.crestTall ?? .62, saddle = roof.saddle ?? .34, slim = roof.slim ?? 1, run = (count, to) => Array.from({ length: count + 1 }, (_, i) => to(i / count));
  if (ridge > .05) crest(run(fine ? 8 : 2, k => [(k * 2 - 1) * ridge, top + saddle * Math.abs(k * 2 - 1) ** 2.4, 0]), .42 * slim, big, () => top - .25);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const p = (t, dx = 0) => [x * (reach(t) - dx), level(1, t) + .02, z * wide * (1 - t)];
    if (gabled) { crest(run(fine ? 5 : 2, k => p(.04 + k * .94, .25)), .3 * slim, .3 * slim); continue; }
    if (hipEnd < 1) crest(run(fine ? 4 : 1, k => p(hipEnd + k * (1 - hipEnd) * .97, .2)), .32 * slim, .42 * slim);
    crest(run(fine ? 6 : 2, k => p(.02 + k * (hipEnd - .02))), .3 * slim, .34 * slim);
    if (roof.head && fine && !gabled) for (const [t, k, turn] of [[.05, .8, [x * Math.SQRT1_2, z * Math.SQRT1_2]], [hipEnd + .02, .72, [x * .3, z * .954]]]) { const q = p(t, .2); dragon(at, m, face(q[0], q[2], ...turn), q[1] + .36, roof.head * k); }
    if (fine) for (let i = 0; i < (roof.figures ?? 0); i++) { const q = p(.05 + i * .045), s = i ? .09 : .13; box(face(q[0], q[2], x * Math.SQRT1_2, z * Math.SQRT1_2), -s, s, q[1] + .3, q[1] + .3 + s * 4.6, -s, s, '#4b5052', 'fblr'); }
  }
  // 모임지붕 꼭대기의 절병통: [반지름, 꼭대기에서 잰 높이]의 옆모습
  if (roof.finial) for (let i = 1; i < roof.finial.length; i++) { const [[r0, y0], [r1, y1]] = [roof.finial[i - 1], roof.finial[i]]; lathe([0, 0], top + y0, top + y1, r0, r1, roof.finialColor ?? '#b9b5aa', fine ? 10 : 5); }
  // 용마루 끝의 망와와 용두
  if (ridge > .05) for (const x of [-1, 1]) { const f = face(x * (ridge - .1), 0, x, 0), y = top + saddle - .04, hue = '#3d4245'; box(f, -.2 * slim, .2 * slim, y, y + big + .28 * slim, -.3 * slim, .16 * slim, hue, 'fblrt'); if (roof.head && fine) dragon(at, m, face(x * (ridge - .35), 0, x, 0), y + big + .1, roof.head); }

  // ── 합각 또는 박공: 안쪽으로 물린 벽, 박공판, 목기연 밑면, 맞배의 풍판
  const wallAt = gabled ? L : ridge - (roof.lap ?? .7), from = gabled ? Math.max(0, 1 - W / wide) : hipEnd, slices = fine ? 6 : 2, paneOf = x => m.finish(roof.gable?.kind ?? 'wood', (x < 0 && roof.gable?.left) || (roof.gable?.color ?? '#6d3a2a'), .2, .3), depth = t => wide * (1 - t);
  if (hipEnd < 1) for (const x of [-1, 1]) {
    const pane = paneOf(x), f = face(x * wallAt, 0, x, 0), g = face(x * (gabled ? long - .12 : ridge - .06), 0, x, 0), y = t => level(gabled ? wallAt / long : 1, t) - .12;
    for (let i = 0; i < slices; i++) { const [a, b] = [i, i + 1].map(k => from + (1 - from) * k / slices); if (!i && (!gabled || roof.gable?.open)) m.sheet(f, [[-depth(a), y(a) - .9, 0], [depth(a), y(a) - .9, 0], [depth(a), y(a), 0], [-depth(a), y(a), 0]], pane, [0, 0, 1]); m.sheet(f, i === slices - 1 ? [[-depth(a), y(a), 0], [depth(a), y(a), 0], [0, y(1), 0]] : [[-depth(a), y(a), 0], [depth(a), y(a), 0], [depth(b), y(b), 0], [-depth(b), y(b), 0]], pane, [0, 0, 1]); }
    if (roof.gable?.emblem && fine) roof.gable.emblem(at, m, f, y(from) + (top - y(from)) * (roof.gable.at ?? .42), roof.gable.r ?? 1);
    const start = gabled ? 0 : hipEnd;
    for (const k of [-1, 1]) for (let i = 0; i < slices; i++) { const [a, b] = [i, i + 1].map(j => start + (1 - start) * j / slices), p = (t, dy) => m.on(g, k * depth(t), level(1, t) + dy, 0); quad(p(a, -.55), p(b, -.55), p(b, -.05), p(a, -.05), roof.gable?.barge ?? c.board, paint); if (!gabled) quad(p(a, -.55), p(b, -.55), m.on(f, k * depth(b), level(1, b) - .4, 0), m.on(f, k * depth(a), level(1, a) - .4, 0), c.eave); else if (roof.gable?.open) quad(p(a, -.3), p(b, -.3), m.on(f, k * depth(b), y(b), 0), m.on(f, k * depth(a), y(a), 0), c.eave); }
    if (gabled && fine && !roof.gable?.open) {
      // 풍판. gable.skirt = { hang 처마 밑으로 내려오는 길이, spread 옆으로 더 넓힌 길이, color }를 적으면 널 사이가 뜨지 않게 겹쳐 댄다.
      const { skirt } = roof.gable ?? {}, w = W + (skirt?.spread ?? 0), planks = Math.round(w * 2 / (skirt ? .32 : .45)), half = skirt ? w / planks + .01 : .19;
      for (let i = 0; i < planks; i++) { const u = -w + (i + .5) * 2 * w / planks; box(g, u - half, u + half, under - (skirt?.hang ?? .5), level(1, 1 - Math.abs(u) / wide) - .3, -.05, skirt && i % 2 ? .05 : -.012, skirt?.color ?? c.board, skirt && i % 2 ? 'flr' : 'f', paint); }
    }
  }

  // ── 추녀와 활주
  if (!gabled) for (const [x, z] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
    const a = [x * L, under - .15, z * W], b = [x * (long - .15), level(1, 0) - .42, z * (wide - .15)], d = Math.hypot(b[0] - a[0], b[2] - a[2]), f = face(a[0], a[2], (b[0] - a[0]) / d, (b[2] - a[2]) / d), p = (q, v, y) => m.on(f, v, q[1] + y, q === a ? 0 : d);
    for (const v of [-.13, .13]) quad(p(a, v, -.2), p(b, v, -.14), p(b, v, .22), p(a, v, .2), c.green, paint);
    quad(p(a, -.13, -.2), p(b, -.13, -.14), p(b, .13, -.14), p(a, .13, -.2), c.red, paint); quad(p(b, -.13, -.14), p(b, .13, -.14), p(b, .13, .22), p(b, -.13, .22), c.yellow, paint);
    if (roof.prop) { const { r = .12, stone = 0 } = roof.prop, k = Math.min(.8, (Math.min(...outs) - .45) / roof.out), at = [a[0] + (b[0] - a[0]) * k, a[2] + (b[2] - a[2]) * k]; if (stone) lathe(at, floor, floor + stone, r * 1.35, r * 1.1, c.stone ?? '#b9b5aa', fine ? 8 : 4); lathe(at, floor + stone, a[1] + (b[1] - a[1]) * k - .15, r, r * .85, c.post, fine ? 8 : 3); }
  }

  // ── 현판: 사진에서 읽은 글자만 spec.sign.text에 적는다. down이면 위에서 아래로 쓴다. 현판이 여럿이면 signs에 자리(u)와 벽(at: 0 앞, 1 오른쪽, 2 뒤, 3 왼쪽)을 함께 적는다.
  for (const sign of spec.signs ?? (spec.sign ? [spec.sign] : [])) {
    const g = walls[sign.at ?? 0][0], f = { ...g, ox: g.ox + (sign.u ?? 0) * g.nz, oz: g.oz - (sign.u ?? 0) * g.nx }, y = sign.y ?? head + tie * .4, w = sign.w ?? .5, sw = sign.width / 2, sh = sign.height / 2, lean = sign.lean ?? 0, on = (u, h, d) => m.on(f, u, y + h, w + d + h * lean), slate = (a, b, p, q, d, hue) => quad(on(a, p, d), on(b, p, d), on(b, q, d), on(a, q, d), hue, paint), e = sign.edge ?? .1;
    slate(-sw - e, sw + e, -sh - e, sh + e, 0, sign.frame ?? '#8a3a2c'); slate(-sw, sw, -sh, sh, .02, sign.board ?? '#17191b');
    if (fine) { for (const h of [-sh - e, sh + e]) quad(on(-sw - e, h, -.1), on(sw + e, h, -.1), on(sw + e, h, 0), on(-sw - e, h, 0), sign.frame ?? '#8a3a2c', paint); for (const u of [-sw - e, sw + e]) quad(on(u, -sh - e, -.1), on(u, -sh - e, 0), on(u, sh + e, 0), on(u, sh + e, -.1), sign.frame ?? '#8a3a2c', paint); }
    if (fine && sign.text) { const size = sign.size ?? sign.height * .72, pitch = sign.pitch ?? .14, n = [...sign.text].length, tilted = { parts: m.parts, place: q => m.place(q), on: (...q) => m.on(...q), leaf: (g, points, hue, finish) => m.leaf(g, points.map(([a, b, d]) => [a, b, d + (b - y) * lean]), hue, finish) }, look = { thick: sign.thick ?? .13, gap: pitch, finish: { rough: .5, metal: .1, glow: 0 }, strokes: plaque }, span = n * size * (1 + pitch) - size * pitch; if (sign.down) [...sign.text].forEach((char, i) => letters(tilted, f, char, -size / 2, y + span / 2 - size - i * size * (1 + pitch), w + .035, size, sign.ink ?? '#e8c25a', look)); else letters(tilted, f, sign.text, -span / 2, y - size / 2, w + .035, size, sign.ink ?? '#e8c25a', look); }
  }
  at.flush();
  return { floor, head, plate, under, eave: eaveY, top, long, wide };
}

/** 기둥 사이 한 칸: 문, 창, 벽. kind = { type, leaves, sill, over } 또는 이름. */
export function bay(m, { quad, box }, f, u0, u1, floor, head, kind, c) {
  const { type, leaves = 4, sill = 0, over = 0, fill } = typeof kind === 'string' ? { type: kind } : kind, { fine } = m, w = -.08, wood = c.door ?? '#7a4a30', paper = c.paper ?? '#d9cfb6', y0 = floor + .12, plaster = () => m.finish('stucco', fill ?? c.wall ?? '#e6dcc6', .2, .3);
  box(f, u0, u1, floor - .02, y0, -.16, .1, c.board, fine ? 'ft' : 'f', paint);
  if (type === 'open') return;
  if (type === 'wall') { m.sheet(f, [[u0, y0, w], [u1, y0, w], [u1, head, w], [u0, head, w]], plaster()); const mid = floor + (head - floor) * .34; box(f, u0, u1, mid - .13, mid + .13, w, w + .1, c.board, fine ? 'fut' : 'f', paint); return; }
  if (type === 'mural') { box(f, u0, u1, y0, head, w - .02, w, c.wall ?? '#d8c9a4', 'f', paint); const low = floor + (head - floor) * .3; box(f, u0, u1, low - .13, low + .13, w, w + .1, c.board, fine ? 'fut' : 'f', paint); box(f, u0 + .2, u1 - .2, low + .3, head - .25, w, w + .02, fill ?? '#7d9488', 'f', paint); return; }
  // 아래는 돌을 쌓고 위는 널을 댄 벽
  if (type === 'stonewall') { const { tall = 1.6, stone = 'stone', hue = '#cfc6b6', above = c.board } = kind; m.sheet(f, [[u0, y0, w], [u1, y0, w], [u1, y0 + tall, w], [u0, y0 + tall, w]], m.finish(stone, hue, .45, .6)); box(f, u0, u1, y0 + tall, head, w - .03, w - .02, above, 'f', paint); box(f, u0, u1, y0 + tall - .02, y0 + tall + .14, w - .02, w + .08, c.board, fine ? 'fut' : 'f', paint); return; }
  // 테를 두른 칠판을 줄로 쌓은 벽: rows = [{ x: [왼쪽, 오른쪽] 비율, y: [아래, 위], n, hue, frame, mark }], trim = 칸 둘레의 색 띠 [너비, 색]
  if (type === 'panels') { box(f, u0, u1, y0, head, w - .02, w, c.board, 'f', paint); let [p, q, h] = [u0, u1, head]; for (const [d, hue] of kind.trim ?? []) { for (const [a, b, y] of [[p, p + d, y0], [q - d, q, y0], [p + d, q - d, h - d]]) box(f, a, b, y, h, w, w + .06, hue, 'f', paint); p += d; q -= d; h -= d; } kind.rows.forEach(({ x: [x, X] = [0, 1], y: [a, b], n = 1, hue, frame, mark, under }, k) => { const span = u1 - u0 - .1, cell = span * (X - x) / n; for (let i = 0; i < n; i++) { const x0 = u0 + .05 + span * x + i * cell + .03, x1 = x0 + cell - .06; if (frame) box(f, x0, x1, floor + a, floor + b, w, w + .03, frame, fine ? 'flrtu' : 'f', paint); const e = frame ? .06 : 0, X0 = x0 + e, X1 = x1 - e, Y0 = floor + a + e, Y1 = floor + b - e; box(f, X0, X1, Y0, Y1, w + (under ? .01 : .03), w + (under ? .015 : .035), hue, 'f', paint); if (mark && fine) mark({ quad, box }, m, f, X0, X1, Y0, Y1, w + .04, i + k * 7 + Math.round(u0 * 3)); } }); return; }
  // 안이 들여다보이는 붉은 나무 살: 위아래 가로대 사이에 네모 살을 세우고 살 끝을 뾰족하게 깎았다.
  if (type === 'slats') { const { rails = [.3, 1.7], tip = 2.1, gap = .24, door } = kind, n = Math.round((u1 - u0) / gap), mid = (u0 + u1) / 2; for (const y of rails) box(f, u0, u1, floor + y - .07, floor + y + .07, w - .05, w + .07, c.board, fine ? 'fbut' : 'f', paint);
    for (let i = 1; i < n; i++) { const u = u0 + (u1 - u0) * i / n; box(f, u - .035, u + .035, floor + rails[0], floor + tip, w - .02, w + .05, c.board, fine ? 'fblr' : 'f', paint); if (fine) for (const d of [w - .02, w + .05]) quad(m.on(f, u - .045, floor + tip, d), m.on(f, u + .045, floor + tip, d), m.on(f, u + .02, floor + tip + .1, d), m.on(f, u, floor + tip + .17, d), c.white, paint); }
    if (door) for (const u of [mid - door / 2, mid + door / 2]) box(f, u - .06, u + .06, floor, floor + rails[1], w - .05, w + .1, c.board, fine ? 'fblr' : 'f', paint); return; }
  let top = head - over; const base = y0 + sill;
  if (sill) { m.sheet(f, [[u0, y0, w], [u1, y0, w], [u1, base, w], [u0, base, w]], plaster()); box(f, u0, u1, base - .16, base, w, w + .14, c.board, fine ? 'fut' : 'f', paint); }
  // 문 위의 교창
  if (over) { box(f, u0, u1, top - .1, top + .1, w, w + .12, c.board, fine ? 'fu' : 'f', paint); box(f, u0, u1, top + .1, head, w - .01, w, c.transom ?? paper, 'f', paint); if (c.transom && fine) lattice({ quad, box }, m, f, u0 + .08, u1 - .08, top + .16, head - .06, w + .004, 'cross', c.transomBar ?? '#8f99c9', c); else if (fine) for (let i = 1; i < leaves * 3; i++) { const u = u0 + (u1 - u0) * i / (leaves * 3); box(f, u - .025, u + .025, top + .1, head, w, w + .03, wood, 'f', paint); } }
  // 문틀을 따라 두른 색 띠: 바깥부터 [너비, 색]
  for (const [d, hue] of over ? c.surround ?? [] : []) { box(f, u0, u0 + d, base, top, w - .02, w + .06, hue, 'f', paint); box(f, u1 - d, u1, base, top, w - .02, w + .06, hue, 'f', paint); box(f, u0 + d, u1 - d, top - d, top, w - .02, w + .06, hue, 'f', paint); u0 += d; u1 -= d; top -= d; }
  box(f, u0, u1, base, top, w - .03, w - .02, type === 'plank' ? wood : paper, 'f', paint);
  const wide = (u1 - u0) / leaves, stile = .085, thick = .05;
  if (!fine) { if (type === 'plank') return; box(f, u0, u1, base, base + (top - base) * (c.lowTall ?? .3), w - .01, w, wood, 'f', paint); for (let i = 0; i <= leaves; i++) box(f, u0 + wide * i - .09, u0 + wide * i + .09, base, top, w - .01, w + .01, wood, 'f', paint); return; }
  for (let i = 0; i < leaves; i++) {
    const a = u0 + i * wide + .015, b = a + wide - .03, low = base + (type === 'window' ? .1 : (top - base) * (c.lowTall ?? .3)), v = w + thick;
    if (type === 'plank') { for (const y of [.2, .8]) box(f, a, b, base + (top - base) * y - .06, base + (top - base) * y + .06, w, v, c.board, 'fu', paint); box(f, b - .02, b + .02, base, top, w, w + .02, '#2c1a12', 'f', paint); continue; }
    for (const [p, q] of [[a, a + stile], [b - stile, b]]) box(f, p, q, base, top, w, v, wood, 'flr', paint);
    for (const [p, q] of [[base, base + .1], [low - .06, low + .06], [top - .09, top]]) box(f, a + stile, b - stile, p, q, w, v, wood, 'fu', paint);
    if (type !== 'window') box(f, a + stile, b - stile, base + .1, low - .06, w, w + .015, c.lowPanel ?? wood, 'f', paint);
    if (type !== 'window' && c.lowMotif) { const u = (a + b) / 2, y = (base + low + .04) / 2, e = Math.min((b - a) * .34, (low - base) * .3); c.lowMotif.forEach((hue, k) => { const q = e * (1 - k * .36), p = (x, h) => m.on(f, u + x * q, y + h * q * .8, w + .02 + k * .004); quad(p(-1, 0), p(0, -1), p(1, 0), p(0, 1), hue, paint); }); }
    lattice({ quad, box }, m, f, a + stile, b - stile, low + .06, top - .09, w + .012, type, c.lattice ?? wood, c);
  }
}

/** 살창 한 짝의 살. cross 빗살, flower 꽃살, grid 정자살, 그 밖은 띠살. */
export function lattice({ quad, box }, m, f, u0, u1, y0, y1, w, type, wood, c) {
  const W = u1 - u0, H = y1 - y0, t = .022;
  if (type === 'cross' || type === 'flower') {
    const gap = type === 'flower' ? .3 : .24;
    for (const k of [1, -1]) for (let s = gap / 2; s < W + H; s += gap) { const a = s < H ? [0, s] : [s - H, H], b = s < W ? [s, 0] : [W, s - W], p = ([x, y], d) => m.on(f, k > 0 ? u0 + x : u1 - x, y0 + y + d, w); quad(p(a, -t * 1.4), p(b, -t * 1.4), p(b, t * 1.4), p(a, t * 1.4), wood, paint); }
    if (type === 'flower') { const hues = c.flower ?? ['#c9563f', '#d9a94b', '#4f8f78'], g = .075; let n = 0, row = 0; for (let y = gap / 2; y < H - .06; y += gap / 2, row++) for (let x = row % 2 ? gap / 2 : gap; x < W - .06; x += gap) { const p = (a, b) => m.on(f, u0 + x + a, y0 + y + b, w + .02); quad(p(-g, 0), p(0, -g), p(g, 0), p(0, g), hues[n++ % hues.length], paint); } }
    return;
  }
  // strap = { gap 세로살 사이, bands 가로살을 모은 띠의 자리, rungs 띠마다의 가로살 수 }
  const { strap } = c, n = Math.max(2, Math.round(W / (strap?.gap ?? .13))), rungs = Math.round(H / .2); for (let i = 1; i < n; i++) { const u = u0 + W * i / n; box(f, u - t * .7, u + t * .7, y0, y1, w, w, wood, 'f', paint); }
  for (const k of type === 'grid' ? Array.from({ length: rungs - 1 }, (_, i) => (i + 1) / rungs) : strap ? strap.bands.flatMap(([a, b]) => Array.from({ length: strap.rungs }, (_, i) => a + (b - a) * (i + .5) / strap.rungs)) : [.06, .12, .47, .53, .88, .94]) { const y = y0 + H * k; box(f, u0, u1, y - t * .7, y + t * .7, w, w, wood, 'f', paint); }
}
