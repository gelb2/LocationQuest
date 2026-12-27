// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#새남터-순교성지-기념성당)
// 새남터 순교성지 기념성당(1987): 돌기둥 위에 올린 두 겹 기와지붕의 성당. 세 방향 합각이 만나는 자리에 삼층 탑이 서고 꼭대기에 십자가가 있다.
// 원점은 대조표 윤곽의 가운데, 철길을 보는 긴 면(남동쪽)이 +z, 본당 입구가 있는 이촌로 쪽(북동쪽)이 +x다. 자리와 높이는 사진 네 장에서 함께 푼 카메라로 재었다. 높이 0은 돌기둥이 선 바닥이다.
import { Mason, face } from '../mason.js';
import { letters } from '../letters.js';
import { brush, room } from './temple-hall.js';
import { spun, turned } from './round-parts.js';

const lerp = (a, b, t) => a + (b - a) * t, S = [-1, 1], matt = { rough: .86, metal: 0 }, paint = { rough: .7, metal: 0 };
const B = 4.48, MID = 5.57, NARROW = 3.09; // 칸 너비: 긴 면 아홉 칸, 짧은 면 가운데 칸, 아래층 모서리의 좁은 칸
const X = 4.5 * B, Z = 2 * B + MID / 2, LX = X + NARROW, LZ = Z + NARROW, BX = LX + 1.15, BZ = LZ + 1.15, FLOOR = 4.55, UNDER = 3.55, RAIL = 5.3;
const TOWER = 13.1, FOOT = 16.4, HIGH = 5.8, LOW = 4.4; // 탑의 자리, 합각이 서는 높이, 큰 지붕과 작은 합각의 높이
const bow = t => .8 * t + .2 * t * t, unbow = p => (Math.sqrt(.64 + .8 * Math.max(0, p)) - .8) / .4;
const hue = { cream: '#dccfa4', soffit: '#a8966d', rafter: '#cbb98a', end: '#d6d3c7', plaster: '#dad8d0', dark: '#2b3033', tile: '#45413e', slate: '#474a53', board: '#73402a', ink: '#2b1c15', rail: '#a9aca6' };
const BASE = -.95, EDGE = 17.6, mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), drop = (p, y) => [p[0], p[1] - y, p[2]]; // 마당 바닥과 단의 앞선
const longStops = [-LX, ...Array.from({ length: 10 }, (_, i) => (i - 4.5) * B), LX], shortStops = [-LZ, -Z, -MID / 2 - B, -MID / 2, MID / 2, MID / 2 + B, Z, LZ];

export function saenamteo(lib, options) {
  const m = new Mason(lib, options), { fine } = m, at = brush(m), { quad, box, tri } = at;
  const tile = m.finish('roof-tile', hue.tile, .3, .45), cream = m.finish('stucco', hue.cream, .3, .45), granite = m.finish('stone-large', '#a9a9a3', .35, .5), brick = m.finish('brick', hue.slate, .2, .3), white = m.finish('tile', '#eef0ec', .15, .25), plain = { eaves: null };
  const faces = [[face(0, 1, 0, 1), 1], [face(1, 0, 1, 0), 0], [face(0, -1, 0, -1), 1], [face(-1, 0, -1, 0), 0]]; // [면, 긴 면인가]
  const wall = (n, away) => { const [f] = faces[n]; return face(f.nx * away, f.nz * away, f.nx, f.nz); };

  podium(); lower(); upper(); mainRoof(); tower(); stairs(); if (fine) statue();
  at.flush();
  return m.build('saenamteo-church');

  /** 네 모서리가 들린 처마지붕. 안쪽 네모 [ix, iz]의 높이 yi에서 처마 [ox, oz]로 내려온다. ye는 처마 가운데, tip은 추녀 끝, under는 벽 [wx, wz]에 서까래가 얹히는 높이. */
  function skirt({ cx = 0, ix, iz, yi, ox, oz, ye, tip, wx, wz, under, rows = 3, cols = 10, step = .78, inside = 0 }) {
    const sides = [[0, ix, iz, ox, oz, wx, wz], [1, iz, ix, oz, ox, wz, wx], [2, ix, iz, ox, oz, wx, wz], [3, iz, ix, oz, ox, wz, wx]], n = fine ? cols : 4, k = fine ? rows : 1, spread = j => { const x = j / n * 2 - 1; return Math.sign(x) * Math.abs(x) ** .8; };
    for (const [side, ia, ib, oa, ob, wa, wb] of sides) {
      const f = { ...wall(side, 0), ox: cx }, put = (s, t, dy = 0) => { const curl = Math.abs(s) ** 3; return m.on(f, s * lerp(oa, ia, t), lerp(ye, yi, bow(t)) + (tip - ye) * curl * (1 - t) ** 2 + dy, lerp(ob - .4 + .4 * curl, ib, t)); }, root = u => m.on(f, u, under, wb);
      for (let j = 0; j < n; j++) {
        const [a, b] = [spread(j), spread(j + 1)], [ea, eb, ra, rb] = [put(a, 0, -.24), put(b, 0, -.24), root(a * wa), root(b * wa)]; quad(ea, eb, put(b, 0, .05), put(a, 0, .05), '#55534f');
        for (let i = 0; i < k; i++) m.poly([put(a, i / k), put(b, i / k), ...(ia < .01 && i === k - 1 ? [put(0, 1)] : [put(b, (i + 1) / k), put(a, (i + 1) / k)])], tile, [f.nx, 1, f.nz], plain);
        if (!fine) { quad(ea, eb, rb, ra, hue.soffit); continue; }
        const [ma, mb] = [mix(ea, ra, .42), mix(eb, rb, .42)]; quad(ea, eb, mb, ma, hue.soffit); quad(ma, mb, drop(mb, .17), drop(ma, .17), hue.soffit); quad(drop(ma, .17), drop(mb, .17), rb, ra, hue.soffit);
      }
      if (!fine) continue;
      // 겹처마: 벽에서 나온 둥근 서까래와 그 위에 얹은 네모난 부연. 마구리는 흰 칠.
      const count = Math.round(2 * oa / step), wide = (p, d, y) => [p[0] + f.tx * d, p[1] - y, p[2] + f.tz * d];
      for (let i = 0; i <= count; i++) {
        const u = -oa + .15 + (2 * oa - .3) * i / count, p = put(u / oa, .012, -.24), q = root(Math.max(-wa + .1, Math.min(wa - .1, u))), stem = (t0, t1, w, y0, y1) => { const [a, b] = [mix(p, q, t0), mix(p, q, t1)]; quad(wide(a, -w, y1), wide(a, w, y1), wide(b, w, y1), wide(b, -w, y1), hue.rafter, paint); quad(wide(a, -w, y1), wide(a, w, y1), wide(a, w, y0), wide(a, -w, y0), hue.end, paint); };
        stem(0, .42, .07, 0, .15); stem(.36, 1, .09, .16, .34); const e = put(u / oa, -.004, .05), g = (d, y) => [e[0] + f.tx * d, e[1] + y, e[2] + f.tz * d]; quad(g(-.11, 0), g(0, -.1), g(.11, 0), g(0, .1), '#7b7c79');
      }
    }
    for (const x of S) for (const z of S) {
      const p = t => [cx + x * lerp(ox, ix, t), lerp(ye, yi, bow(t)) + (tip - ye) * (1 - t) ** 2, z * lerp(oz, iz, t)]; ridge(Array.from({ length: fine ? 5 : 2 }, (_, i, l = fine ? 4 : 1) => p(.02 + i / l * (.98 - inside))), .3, step < .6 ? .34 : .5, 0, .16); if (!fine) continue;
      const tail = drop(p(.02), .1), heel = [cx + x * (wx - .1), under + .1, z * (wz - .1)]; beam(mix(tail, heel, .4), heel, .34, .62, .26); beam(tail, mix(tail, heel, .7), .3, .5);
    }
  }

  /** 추녀와 사래: a가 바깥 끝. 끝의 마구리는 흰 칠. */
  function beam(a, b, thick, tall, sink = 0) {
    const L = Math.hypot(a[0] - b[0], a[2] - b[2]), nx = -(a[2] - b[2]) / L * thick / 2, nz = (a[0] - b[0]) / L * thick / 2, p = (q, k, y) => [q[0] + nx * k, q[1] - y, q[2] + nz * k], low = sink + tall;
    for (const k of S) quad(p(a, k, low * .82), p(b, k, low), p(b, k, 0), p(a, k, sink), hue.cream, paint); quad(p(a, -1, low * .82), p(a, 1, low * .82), p(b, 1, low), p(b, -1, low), hue.rafter, paint); quad(p(a, -1, low * .82), p(a, 1, low * .82), p(a, 1, sink), p(a, -1, sink), hue.end, paint);
  }

  /** 흰 회를 바른 마루. lift는 끝이 들리는 높이. */
  function ridge(points, thick, tall, sink = 0, cap = .16) {
    for (let i = 1; i < points.length; i++) { const [a, b] = [points[i - 1], points[i]], L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = -(b[2] - a[2]) / L * thick / 2, nz = (b[0] - a[0]) / L * thick / 2, p = (q, k, y) => [q[0] + nx * k, q[1] + y, q[2] + nz * k]; for (const k of S) { quad(p(a, k, -.12 - sink), p(b, k, -.12 - sink), p(b, k, tall), p(a, k, tall), hue.plaster); quad(p(a, k * 1.2, tall), p(b, k * 1.2, tall), p(b, 0, tall + cap), p(a, 0, tall + cap), '#4d4b48'); } }
    for (const [q, o] of [[points[0], points[1]], [points.at(-1), points.at(-2)]]) { const L = Math.hypot(o[0] - q[0], o[2] - q[2]) || 1, nx = -(o[2] - q[2]) / L * thick / 2, nz = (o[0] - q[0]) / L * thick / 2; quad([q[0] - nx, q[1] - .12, q[2] - nz], [q[0] + nx, q[1] - .12, q[2] + nz], [q[0] + nx, q[1] + tall, q[2] + nz], [q[0] - nx, q[1] + tall, q[2] - nz], hue.plaster); }
  }

  function podium() {
    const stone = m.finish('stone', '#9d9b93', .35, .5), glass = '#2f3a3f', shine = { rough: .25, metal: .3 }; m.block([-BX, BX, -BZ, EDGE], BASE - .4, [-BX, BX, -BZ, EDGE], 0, stone, 'fblrt', plain); if (fine) for (let i = 0; i < 5; i++) m.box(8.6, 15.6, BASE - .4, -.16 * (i + 1), EDGE, EDGE + .34 * (i + 1), stone, 'flrt', plain);
    // 남동쪽 오른쪽 반과 북서쪽은 기둥 바로 뒤가 유리벽이고, 남동쪽 왼쪽 반은 안으로 물러난 회벽이다.
    const panes = (f, a, b) => { m.sheet(f, [[a, -.1, 0], [b, -.1, 0], [b, UNDER, 0], [a, UNDER, 0]], cream); box(f, a, b, .1, UNDER - .2, 0, .06, glass, 'f', shine); if (!fine) return; const n = Math.round((b - a) / 1.49); for (let i = 0; i <= n; i++) { const u = a + (b - a) * i / n; box(f, u - .05, u + .05, .1, UNDER - .2, .06, .13, '#4e575b', 'flr', paint); } box(f, a, b, 2.3, 2.48, .06, .13, '#8d8f8b', 'ft', paint); };
    const flat = (f, a, b, finish) => m.sheet(f, [[a, -.1, 0], [b, -.1, 0], [b, UNDER, 0], [a, UNDER, 0]], finish), back = wall(0, LZ - 2.7); panes(wall(0, LZ - .35), 2.3, LX - .3); panes(wall(2, LZ - .35), -LX + .3, LX - .3); flat(back, -LX + .3, 2.3, cream); flat(face(2.3, LZ - 1.5, -1, 0), -1.2, 1.2, cream); flat(wall(1, LX - .35), -LZ + .3, LZ - .3, brick); flat(wall(3, LX - .35), -LZ + .3, LZ - .3, cream);
    if (fine) for (const u of [-18.2, -13.7, -9.2]) box(back, u - 1.3, u + 1.3, .9, 2.5, 0, .05, '#333c41', 'f', shine);
    for (const [x, z] of [...longStops.flatMap(x => S.map(z => [x, z * LZ])), ...shortStops.slice(1, -1).flatMap(z => S.map(x => [x * LX, z]))]) if (fine) m.block([x - .54, x + .54, z - .54, z + .54], -.1, [x - .42, x + .42, z - .42, z + .42], UNDER, granite, 'fblr', plain); else if (Math.abs(x) < 24 && z > 0) box(face(x, z, 0, 1), -.5, .5, 0, UNDER, 0, .5, '#a9a9a3', 'f');
    // 마루 밖으로 내민 띠와 난간
    m.block([-BX, BX, -BZ, BZ], UNDER, [-BX, BX, -BZ, BZ], FLOOR, cream, 'fblrtu', plain);
    for (const n of [0, 1, 2, 3]) { const long = faces[n][1], f = wall(n, long ? BZ : BX), half = long ? BX : BZ; for (const [a, b] of n === 0 || n === 2 ? [[-half, -2.3], [2.3, half]] : n === 1 ? [[-half, -9.3], [9.3, half]] : [[-half, half]]) rail(f, a, b, FLOOR, n !== 3); }
  }

  /** 돌난간: 크림색 손잡이, 촘촘한 돌동자, 그 밑의 흰 띠. seen이면 사진에서 본 붉은 십자 무늬를 띠에 넣는다. */
  function rail(f, a, b, y, seen = true) {
    box(f, a, b, RAIL - .13, RAIL, -.2, .02, hue.cream, fine ? 'fbt' : 'f', paint); box(f, a, b, y - .32, y + (fine ? .1 : .4), -.12, .02, '#c9c8c0', 'ft', paint); if (!fine) return;
    const n = Math.max(1, Math.round((b - a) / .62)); for (let i = 0; i <= n; i++) { const u = a + (b - a) * i / n; box(f, u - .1, u + .1, y - .02, RAIL - .1, -.13, .05, hue.rail, i % 4 ? 'f' : 'fb', paint); if (!seen || i === n) continue; const c = u + (b - a) / n / 2; box(f, c - .035, c + .035, y - .24, y - .02, .02, .025, '#7d3a3c', 'f', matt); box(f, c - .11, c + .11, y - .165, y - .095, .02, .025, '#7d3a3c', 'f', matt); }
  }

  function column(x, z, y0, y1, r, corner = false) { if (fine) turned(m, [x, z], [[r, y0], [r * .94, y1]], corner ? 10 : 8, cream, { eaves: y1 }); else box(face(x, z, Math.abs(x) >= Math.abs(z) * 1.5 ? Math.sign(x) : 0, Math.abs(x) >= Math.abs(z) * 1.5 ? 0 : Math.sign(z)), -r, r, y0, y1, 0, r, hue.cream, 'f'); }

  /** 아래층: 검은 벽돌판을 흰 테로 두른 칸. 남동쪽과 북서쪽은 가운데 칸이 문, 북동쪽은 가운데 세 칸이 본당 입구다. */
  function lower() {
    const head = 7.62, top = 8.75;
    for (const n of [0, 1, 2, 3]) {
      const long = faces[n][1], f = wall(n, long ? LZ : LX), stops = long ? longStops : shortStops, half = stops.at(-1); m.sheet(f, [[-half, FLOOR, -.12], [half, FLOOR, -.12], [half, top, -.12], [-half, top, -.12]], cream);
      box(f, -half, half, head, head + .42, -.12, .16, hue.cream, fine ? 'ftu' : 'f', matt); if (fine) box(f, -half, half, head + .5, head + .76, -.12, .3, hue.rafter, 'fu', matt);
      if (!fine) { const open = n === 1 ? 7.2 : 0; if (open) box(f, -open, open, FLOOR, head, -.1, -.09, '#2a2926', 'f'); for (const [a, b] of open ? [[-half, -open], [open, half]] : [[-half, half]]) box(f, a + .5, b - .5, FLOOR + .1, head - .1, -.08, -.07, hue.slate, 'f'); for (let i = 1; i < stops.length - 1; i++) box(f, stops[i] - .36, stops[i] + .36, FLOOR, head, -.05, .2, hue.cream, 'f'); continue; }
      for (let i = 1; i < stops.length; i++) {
        const [a, b] = [stops[i - 1] + .5, stops[i] - .5], c = (stops[i - 1] + stops[i]) / 2, mid = Math.abs(c) < .1, enter = n === 1 && Math.abs(c) < 5.2;
        if (enter) { box(f, a - .05, b + .05, FLOOR + .15, head, -.12, -.1, '#22221f', 'f'); if (mid) { box(f, a + .1, b - .1, FLOOR + .15, head - .1, -.1, -.06, '#58686c', 'f', { rough: .25, metal: .3 }); for (const u of [a + .1, -.95, 0, .95, b - .1]) box(f, u - .05, u + .05, FLOOR + .15, head - .1, -.06, 0, '#d2d3cf', 'flr', paint); box(f, a + .1, b - .1, 6.65, 6.78, -.06, 0, '#d2d3cf', 'fu', paint); } else box(f, c * .97 - .55, c * .97 + .45, FLOOR + .15, head, -.1, -.02, hue.cream, 'flr'); continue; }
        if (mid && long && n !== 3) { box(f, a, b, FLOOR, 6.75, -.12, .02, '#d9d5c6', 'f', paint); box(f, a + .22, b - .22, FLOOR, 6.52, .02, .04, n ? '#8c8676' : '#23272a', 'f', paint); continue; }
        // 흰 테와 벽돌판
        box(f, a, b, FLOOR + .1, head - .08, -.12, -.04, '#d9d8d0', 'f', paint); m.sheet(f, [[a + .11, FLOOR + .2, -.03], [b - .11, FLOOR + .2, -.03], [b - .11, head - .2, -.03], [a + .11, head - .2, -.03]], brick);
      }
      for (const u of stops.slice(1, -1)) { const [x, , z] = m.on(f, u, 0, 0); column(x, z, FLOOR, head + .1, .4); box(f, u - .18, u + .18, head + .1, head + .72, .1, .66, hue.cream, 'flru', matt); box(f, u - .15, u + .15, head + .44, head + .72, .66, 1.05, hue.cream, 'flru', matt); }
    }
    for (const x of S) for (const z of S) column(x * LX, z * LZ, FLOOR, 8.35, .5, true);
    if (fine) sign(); skirt({ ix: X, iz: Z, yi: 10.95, ox: 27.1, oz: 18.7, ye: 8.4, tip: 10.2, wx: LX, wz: LZ, under: 8.4, cols: 12, inside: .02 });
  }

  /** 남동쪽 문 위의 나무 현판과 띠에 붙은 글자. 사진에서 읽은 것만 적었다. */
  function sign() {
    const f = wall(0, LZ), g = (u, y) => m.on(f, u, y, .55 + (y - 6.7) * .28), edge = [[-1.5, 6.72], [1.7, 6.72], [1.7, 7.72], [-1.5, 7.72]].map(p => g(...p)); quad(...edge, hue.board, paint); for (let i = 0; i < 4; i++) { const [a, b] = [edge[i], edge[(i + 1) % 4]], back = p => [p[0], p[1], p[2] - .12]; quad(a, b, back(b), back(a), '#4d2a1c', paint); }
    const tilt = { parts: m.parts, place: q => m.place(q), on: (...q) => m.on(...q), leaf: (h, points, color, finish) => m.leaf(h, points.map(([a, b, d]) => [a, b, d + (b - 6.7) * .28]), color, finish) }; letters(tilt, f, '천주교', -1.12, 6.92, .58, .6, hue.ink, { thick: .14, gap: .42 });
    const band = (away, n, text, u, size, gap) => letters(m, wall(n, away), text, u, 3.72, .03, size, '#35332f', { thick: .15, gap });
    band(BZ, 0, '순교성지', -13.45, .6, 1.3); band(BZ, 0, '기념성당', 8.75, .6, 1.3); band(18.8, 0, '새남터', -1.75, .6, .95);
    for (const [text, u] of [['천주교', -5.6], ['순교성지', -3.15], ['새남터', .1], ['기념성당', 2.6]]) band(31.2, 1, text, u, .58, .24);
  }

  /** 위층: 짙은 살창을 두른 낮은 벽. */
  function upper() {
    const base = 10.8, sill = 11.45, head = 12.72, top = 14.1;
    for (const n of [0, 1, 2, 3]) {
      const long = faces[n][1], f = wall(n, long ? Z : X), stops = long ? longStops.slice(1, -1) : shortStops.slice(1, -1), half = stops.at(-1); m.sheet(f, [[-half, base, 0], [half, base, 0], [half, top, 0], [-half, top, 0]], cream);
      box(f, -half, half, sill - .5, sill, 0, .08, '#c6c1b2', fine ? 'ft' : 'f', matt); if (!fine) { box(f, -half + .4, half - .4, sill, head, .04, .05, hue.dark, 'f'); continue; } box(f, -half, half, head + .12, head + .4, 0, .2, hue.cream, 'ftu', matt); box(f, -half, half, head + .72, head + 1, 0, .3, hue.rafter, 'fu', matt);
      for (let i = 1; i < stops.length; i++) { const [a, b] = [stops[i - 1] + .36, stops[i] - .36]; box(f, a, b, sill, head + .05, 0, .05, '#d9d8d0', 'f', paint); box(f, a + .1, b - .1, sill + .06, head - .06, .05, .06, hue.dark, 'f', { rough: .5, metal: .2 }); for (let u = a + .7; u < b - .4; u += .62) box(f, u - .025, u + .025, sill + .06, head - .06, .06, .09, '#4d5458', 'f', paint); box(f, a + .1, b - .1, (sill + head) / 2 - .025, (sill + head) / 2 + .025, .06, .09, '#4d5458', 'f', paint); }
      for (const u of stops) { box(f, u - .24, u + .24, base, head + .72, 0, .26, hue.cream, 'flr', matt); box(f, u - .16, u + .16, head + .4, head + 1, .26, .85, hue.cream, 'flru', matt); }
    }
  }

  /** 위 지붕: 처마를 두른 팔작지붕. 앞쪽 끝에서 옆으로도 합각이 나와 세 합각이 탑 밑에서 만난다. */
  function mainRoof() {
    const iz = 9.8, x0 = -17.9, x1 = 18.2, h = (x1 - x0) / 2; skirt({ cx: (x0 + x1) / 2, ix: h, iz, yi: FOOT, ox: 24.8, oz: 16.4, ye: 13.95, tip: 15.75, wx: X, wz: Z, under: 13.78, cols: 12, inside: .02 });
    const rows = fine ? 5 : 2, lap = .75, up = (t, tall) => FOOT + tall * bow(t), half = 5.1, front = 5.9;
    for (const s of S) {
      // 큰 지붕면: 오른쪽 끝은 옆 합각 지붕과 만나는 골이다.
      const edge = t => TOWER - half * (1 - Math.min(1, unbow(bow(t) * HIGH / LOW))), p = (x, t) => [x, up(t, HIGH), s * iz * (1 - t)], level = Array.from({ length: rows + 1 }, (_, i) => i / rows);
      for (let i = 0; i < rows; i++) for (let j = 0, n = fine ? 5 : 2; j < n; j++) { const q = (k, t) => lerp(x0 - lap, edge(t), k / n); m.poly([p(q(j, level[i]), level[i]), p(q(j + 1, level[i]), level[i]), p(q(j + 1, level[i + 1]), level[i + 1]), p(q(j, level[i + 1]), level[i + 1])], tile, [0, 1, s], plain); }
      // 옆 합각의 두 지붕면과 앞 합각의 지붕면
      for (let i = 0; i < rows; i++) {
        const [a, b] = [level[i], level[i + 1]], y = t => up(t, LOW), left = t => TOWER - half * (1 - t), right = t => TOWER + half * (1 - t), valley = t => iz * (1 - unbow(bow(t) * LOW / HIGH)), meet = t => front * (1 - t), out = iz + lap;
        m.poly([[left(a), y(a), s * out], [left(b), y(b), s * out], [left(b), y(b), s * valley(b)], [left(a), y(a), s * valley(a)]], tile, [-1, 1, 0], plain); m.poly([[right(a), y(a), s * out], [right(b), y(b), s * out], [right(b), y(b), s * meet(b)], [right(a), y(a), s * meet(a)]], tile, [1, 1, 0], plain); m.poly([[x1 + lap, y(a), s * meet(a)], [x1 + lap, y(b), s * meet(b)], [right(b), y(b), s * meet(b)], [right(a), y(a), s * meet(a)]], tile, [0, 1, s], plain);
      }
      gable(face(TOWER, s * iz, 0, s), half, LOW, lap, s > 0); ridge([[TOWER, FOOT + LOW, s * (iz + lap)], [TOWER, FOOT + LOW - .28, s * (iz - 1.6)], [TOWER, FOOT + LOW - .3, s * 3]], .4, .72);
    }
    gable(face(x1, 0, 1, 0), front, LOW, lap, true); ridge([[x1 + lap, FOOT + LOW, 0], [x1 - 1, FOOT + LOW - .25, 0], [TOWER + 3, FOOT + LOW - .28, 0]], .4, .72);
    gable(face(x0, 0, -1, 0), iz, HIGH, lap, false); const n = fine ? 6 : 2; ridge(Array.from({ length: n + 1 }, (_, i) => { const k = i / n; return [lerp(x0 - lap, TOWER - 3, k), FOOT + HIGH + .85 * (1 - k) ** 3 - .05, 0]; }), .45, .75, .8);
    for (const [x, z, a, b, y] of [[x0 - lap, 0, -1, 0, FOOT + HIGH + .8], [x1 + lap, 0, 1, 0, FOOT + LOW], [TOWER, iz + lap, 0, 1, FOOT + LOW], [TOWER, -iz - lap, 0, -1, FOOT + LOW]]) { const f = face(x, z, a, b), dark = '#393c3f'; box(f, -.24, .24, y + .1, y + 1.25, -.35, .06, dark, 'fblr'); if (fine) { tri(dark, matt, m.on(f, -.24, y + 1.25, .06), m.on(f, .24, y + 1.25, .06), m.on(f, 0, y + 1.75, .28)); for (const s of S) tri(dark, matt, m.on(f, s * .24, y + 1.25, .06), m.on(f, s * .24, y + 1.25, -.35), m.on(f, 0, y + 1.75, .28)); tri(dark, matt, m.on(f, -.24, y + 1.25, -.35), m.on(f, .24, y + 1.25, -.35), m.on(f, 0, y + 1.75, .28)); } }
  }

  /** 합각: 흰 타일 벽, 크림색 박공, 내림마루. seen이면 사진에서 본 둥근 문장을 단다. */
  function gable(f, half, tall, lap, seen) {
    const n = fine ? 5 : 2, y = t => FOOT + tall * bow(t), u = t => half * (1 - t), base = FOOT - .9, on = (a, b, w) => m.on(f, a, b, w);
    for (let i = 0; i < n; i++) { const [a, b] = [i / n, (i + 1) / n], pane = [[-u(a), i ? y(a) - .1 : base, 0], [u(a), i ? y(a) - .1 : base, 0], ...(b === 1 ? [[0, y(1) - .1, 0]] : [[u(b), y(b) - .1, 0], [-u(b), y(b) - .1, 0]])]; m.sheet(f, pane, white); if (!i) for (const s of S) m.sheet(f, [[s * u(0), base, 0], [s * u(0), y(0) - .1, 0], [s * u(b), y(b) - .1, 0]], white);
      for (const s of S) { quad(on(s * u(a), y(a) - .24, lap), on(s * u(b), y(b) - .24, lap), on(s * u(b), y(b) + .06, lap), on(s * u(a), y(a) + .06, lap), '#55534f'); if (!fine) continue; quad(on(s * u(a), y(a) - .24, 0), on(s * u(b), y(b) - .24, 0), on(s * u(b), y(b) - .24, lap), on(s * u(a), y(a) - .24, lap), hue.soffit); quad(on(s * u(a), y(a) - 1.15, .08), on(s * u(b), Math.min(y(b) - .1, y(b) - 1.15 + (b === 1 ? .1 : 0)), .08), on(s * u(b), y(b) - .1, .08), on(s * u(a), y(a) - .1, .08), hue.cream, paint); } }
    if (fine) for (const s of S) for (let i = 1, k = Math.round(half * 1.9); i < k; i++) { const t = i / k, d = .07 / half, [p, q] = [t - d, t + d], h = (r, e, w) => on(s * u(r), y(r) - e, w); quad(h(p, .4, lap - .12), h(q, .4, lap - .12), h(q, .24, lap - .12), h(p, .24, lap - .12), hue.end, paint); quad(h(p, .4, .08), h(q, .4, .08), h(q, .4, lap - .12), h(p, .4, lap - .12), hue.rafter, paint); }
    for (const s of S) ridge(Array.from({ length: n + 1 }, (_, i) => { const t = .02 + i / n * .96; return on(s * u(t), y(t), lap - .3); }), .4, fine ? .55 : .5, .1);
    if (seen && fine) emblem(f, FOOT + 1.25);
  }

  /** 합각의 둥근 문장: 월계수 가지, 회갈색 고리, 가운데 붉은 십자. */
  function emblem(f, y) {
    const disc = (r, n = 20) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * Math.PI * 2) * r, y + Math.sin(i / n * Math.PI * 2) * r]), leaf = (points, w, color) => m.leaf(f, points.map(([a, b]) => [a, b, w]), color, matt);
    leaf(disc(.98), .1, '#3a4243'); leaf(disc(.94), .11, '#dfe3df'); leaf(disc(.68), .12, '#6f6555'); leaf(disc(.63), .13, '#a89c84'); leaf(disc(.58), .14, '#6f6555'); leaf(disc(.5), .15, '#a89c84'); leaf(disc(.46), .16, '#9a8e78');
    for (let i = 0; i < 18; i++) { const a = (i + .5) / 18 * Math.PI * 2, r = .81, c = Math.cos(a), s = Math.sin(a), p = (d, e) => [c * (r + d) - s * e, y + s * (r + d) + c * e]; leaf([p(-.06, 0), p(0, -.12), p(.06, 0), p(0, .12)], .125, '#6d8b83'); }
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), p = (d, e) => [c * d - s * e, y + s * d + c * e]; leaf([p(0, -.04), p(.43, -.17), p(.45, 0), p(.43, .17), p(0, .04)], .17, '#8a4049'); }
  }

  /** 삼층 탑: 까치발이 받친 난간, 층마다 작아지는 네모지붕, 십자가. */
  function tower() {
    const T = room(m, [TOWER, 0, 0]), b = brush(T), put = (n, away) => { const [f] = faces[n]; return face(f.nx * away, f.nz * away, f.nx, f.nz); }, H = 4.69, w = 3.3, sq = (r, y0, y1, finish, sides = 'fblr') => T.block([-r, r, -r, r], y0, [-r, r, -r, r], y1, finish, sides, plain);
    sq(2.7, 15.5, 20.9, m.finish('stucco', '#3b3f41', .2, .3)); sq(H, 20.9, 21.55, cream, 'fblrtu');
    for (const n of [0, 1, 2, 3]) {
      const f = put(n, w), g = put(n, H); { const step = fine ? .42 : 9, count = Math.round(2 * H / step), hueRail = '#d8d6cc'; b.box(g, -H, H, 22.16, 22.3, -.18, 0, hueRail, fine ? 'fbt' : 'f', paint); if (fine) for (let i = 0; i <= count; i++) { const u = -H + 2 * H * i / count; b.box(g, u - .07, u + .07, 21.55, 22.16, -.12, -.06, hueRail, 'fb', paint); } else b.box(g, -H, H, 21.55, 21.9, -.1, -.09, hueRail, 'f', paint); }
      T.sheet(f, [[-w, 21.55, -.3], [w, 21.55, -.3], [w, 25.4, -.3], [-w, 25.4, -.3]], cream); b.box(f, -w + .3, w - .3, 21.7, 24.35, -.3, -.28, hue.dark, 'f', { rough: .5, metal: .2 });
      for (const u of [-w, -1.95, 1.95, w]) { b.box(f, u - .26, u + .26, 21.55, 25.15, -.4, .02, hue.cream, fine ? 'flr' : 'f'); if (!fine) continue; b.box(f, u - .24, u + .24, 15.8, 20.9, -.46, 0, hue.cream, 'flr'); for (const [d, y] of [[.45, 19.3], [.85, 19.95], [1.2, 20.45]]) b.box(f, u - .17, u + .17, y, 20.9, d - .45, d, hue.cream, 'flru'); }
      if (fine) { b.box(f, -w, w, 24.35, 24.6, -.3, .06, hue.cream, 'fu'); for (const u of [-.65, .65]) b.box(f, u - .05, u + .05, 21.7, 24.35, -.28, -.2, '#4d5458', 'flr', paint); }
      for (const [r, y0, y1, s0, s1] of [[2.32, 26.4, 28.6, 26.95, 27.9], [1.7, 29.9, 32, 30.35, 31.3]]) { const k = put(n, r); T.sheet(k, [[-r, y0, 0], [r, y0, 0], [r, y1, 0], [-r, y1, 0]], cream); b.box(k, -r + .5, r - .5, s0, s1, 0, .02, hue.dark, 'f', { rough: .5, metal: .2 }); if (fine) { for (const u of [-r + .16, r - .16]) b.box(k, u - .16, u + .16, y0, y1, 0, .14, hue.cream, 'flr'); b.box(k, -r, r, s1 + .06, s1 + .26, 0, .16, hue.cream, 'fu'); } }
    }
    b.flush();
    const roof = (r, inner, ye, tip, yi, wallAt, under) => skirt({ cx: TOWER, ix: inner, iz: inner, yi, ox: r, oz: r, ye, tip, wx: wallAt, wz: wallAt, under, cols: 6, step: .55 }); roof(5.66, 2.35, 25.3, 26.35, 26.65, w, 25.2); roof(4.97, 1.72, 28.5, 29.85, 30.1, 2.32, 28.38); roof(4.16, .2, 31.9, 33.3, 34.6, 1.7, 31.78);
    spun(m, [TOWER, 0], [[.5, 34.4], [.5, 34.75], [.28, 34.9], [.42, 35.15], [.18, 35.4], [.3, 35.6], [.08, 35.85]], fine ? 10 : 5, '#5c5f5e', matt);
    const c = face(TOWER, 0, 1, 0), steel = { rough: .4, metal: .5 }; m.bar(c, 0, 37.5, 0, [.17, 3.5, .17], '#b9bec0', steel); m.bar(c, 0, 38.2, 0, [1.85, .17, .17], '#b9bec0', steel); if (fine) for (const u of [-.93, .93]) m.bar(c, u, 38.2, 0, [.06, .27, .27], '#b9bec0', steel); if (fine) m.bar(c, 0, 39.2, 0, [.27, .06, .27], '#b9bec0', steel);
  }

  /** 남동쪽 문 앞의 두 갈래 계단과 북동쪽 마당의 넓은 단, 그 양 끝의 계단. */
  function stairs() {
    m.block([-2.3, 2.3, BZ, 18.8], UNDER, [-2.3, 2.3, BZ, 18.8], FLOOR, cream, 'flrtu', plain); rail(face(0, 18.8, 0, 1), -2.3, 2.3, FLOOR);
    m.block([BX, 31.2, -9.3, 9.3], UNDER, [BX, 31.2, -9.3, 9.3], FLOOR, cream, 'fbru', plain); m.floor([[BX, -9.3], [31.2, -9.3], [31.2, 9.3], [BX, 9.3]], FLOOR, m.finish('stone', '#aaa595', .35, .5)); rail(face(31.2, 0, 1, 0), -9.3, 9.3, FLOOR); for (const s of S) rail(face(25.4, s * 9.3, 0, s), -1, 1, FLOOR);
    m.block([BX - 1.4, 29.6, -7.3, 7.3], BASE - .4, [BX - 1.4, 29.6, -7.3, 7.3], 1, brick, 'fbr', plain); m.block([BX - 1.4, 29.6, -7.3, 7.3], 1, [BX - 1.4, 29.6, -7.3, 7.3], UNDER, m.finish('stucco', '#d6d5cc', .3, .4), 'fbr', plain); for (const z of [-8.4, -2.8, 2.8, 8.4]) for (const x of [30.4]) m.block([x - .66, x + .66, z - .66, z + .66], BASE - .4, [x - .5, x + .5, z - .5, z + .5], UNDER, granite, 'fblr', plain);
    for (const [spot, turn, wide, mid, runs] of [[[2.3, 0, BZ + .5], 0, 2.2, 1.7, [4.1, 1.1, 3.9]], [[-2.3, 0, BZ + 2.7], Math.PI, 2.2, 1.7, [4.1, 1.1, 3.9]], [[30.7, 0, 9.1], -Math.PI / 2, 4.17, 1.49, [6.16, 1.54, 4.32]], [[26.53, 0, -9.1], Math.PI / 2, 4.17, 1.49, [6.16, 1.54, 4.32]]]) flight(room(m, spot, turn), wide, mid, runs);
  }

  /** 계단참 하나를 둔 곧은 계단. +x로 내려간다. 높이와 너비는 북쪽 계단의 난간 기둥 여덟 자리에서 풀었다. */
  function flight(r, wide, half, [a, flat, c]) {
    const b = brush(r), stone = '#aeada5', path = [[0, FLOOR], [a, half], [a + flat, half], [a + flat + c, BASE]], finish = m.finish('stone', '#a6a49b', .35, .5);
    for (let i = 1; i < 4; i++) {
      const [[x0, y0], [x1, y1]] = [path[i - 1], path[i]], n = i === 2 || !fine ? 1 : i === 1 ? 14 : 12;
      if (n < 2) r.poly([[x0, y0, 0], [x1, y1, 0], [x1, y1, wide], [x0, y0, wide]], finish, [.2, 1, 0], plain); else for (let k = 0; k < n; k++) { const [p, q, y, z] = [lerp(x0, x1, k / n), lerp(x0, x1, (k + 1) / n), lerp(y0, y1, k / n), lerp(y0, y1, (k + 1) / n)]; r.poly([[p, z, 0], [q, z, 0], [q, z, wide], [p, z, wide]], finish, [0, 1, 0], plain); r.poly([[p, z, 0], [p, y, 0], [p, y, wide], [p, z, wide]], finish, [1, 0, 0], plain); }
      r.poly([[x0, y0 - .55, 0], [x1, y1 - .55, 0], [x1, y1 - .55, wide], [x0, y0 - .55, wide]], finish, [0, -1, 0], plain);
      for (const [z, s] of [[0, -1], [wide, 1]]) {
        const d = z - s * .18, run = (lo, hi) => { for (const e of [z, d]) b.quad([x0, y0 + lo, e], [x1, y1 + lo, e], [x1, y1 + hi, e], [x0, y0 + hi, e], stone, paint); b.quad([x0, y0 + hi, z], [x1, y1 + hi, z], [x1, y1 + hi, d], [x0, y0 + hi, d], stone, paint); };
        run(-.55, .16); if (!fine) continue; run(.78, .93); const post = (x, y, h) => b.box(face(x, z - s * .09, 0, 1), -.15, .15, y - .4, y + h, -.15, .15, stone, 'fblrt', paint);
        if (i === 1) { post(...path[0], 1.3); post((x0 + x1) / 2, (y0 + y1) / 2, 1.17); post(...path[1], 1.17); } else if (i === 2) post(...path[2], 1.17); else { post((x0 + x1) / 2, (y0 + y1) / 2, 1.17); post(...path[3], 1.17); }
      }
    }
    if (fine) r.block([a, a + flat, .1, wide - .1], BASE - .4, [a, a + flat, .1, wide - .1], half - .5, brick, 'fblr', plain); b.flush();
  }

  /** 북동쪽 단 위의 흰 성모상. */
  function statue() {
    const x = 28.4, z = .3, f = face(x, z, .78, -.6258), stone = '#e6e6e1'; box(f, -.75, .75, FLOOR, FLOOR + .22, -.75, .75, '#a7a59d', 'fblrt'); box(f, -.5, .5, FLOOR + .22, FLOOR + .6, -.5, .5, '#c4c2ba', 'fblrt');
    spun(m, [x, z], [[.5, 5.15], [.42, 5.7], [.36, 6.4], [.42, 6.95], [.34, 7.25], [.14, 7.4], [.19, 7.55], [.2, 7.75], [.1, 7.95], [0, 7.98]], 8, stone, matt);
    for (const s of S) { const p = (u, y, w) => m.on(f, u * s, y, w); quad(p(.25, 7.2, .1), p(.8, 6.75, .3), p(.78, 6.6, .3), p(.28, 6.75, .1), stone); quad(p(.25, 7.2, -.06), p(.8, 6.75, .2), p(.78, 6.6, .2), p(.28, 6.6, -.06), stone); quad(p(.25, 7.2, .1), p(.8, 6.75, .3), p(.8, 6.75, .2), p(.25, 7.2, -.06), stone); quad(p(.28, 6.75, .1), p(.78, 6.6, .3), p(.78, 6.6, .2), p(.28, 6.6, -.06), stone); }
  }
}
