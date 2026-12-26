// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#여의도순복음교회-대성전)
// 여의도순복음교회 대성전(1973): 옅은 녹색 돔 지붕의 둥근 예배실을 붉은 벽돌의 고리 건물이 감싸고, 정면에 네모난 앞 탑과 넓은 계단, 앞마당에 두 기둥이 받치는 십자가 탑이 선다.
// 원점은 대조표 윤곽의 가운데이고 북서쪽이 +z다. 평면은 윤곽과 항공 사진, 높이는 남서쪽에서 찍은 사진 한 장에서 푼 카메라로 쟀고 강 건너 사진 두 장으로 확인했다. 높이 0은 길바닥이다.
import { strokesOf } from '../letters.js';
import { Mason, face } from '../mason.js';
import { spun, turned } from './round-parts.js';

const D = Math.PI / 180, c = [-7, -10.2], drum = 29.4, S = [-1, 1], top = 32.85, sill = 7.8, head = 26.8, eave = 28.75, tower = 36.5, bay = 7.55;
// 앞 탑의 앞면: 가운데와 바깥 방향, 반폭. 바깥 방향은 서북서(방위 289.6도)다.
const M = [19.06, 34.6], N = [.5113, .8594], wide = 9.65, back = 14.8;

export function yeouidoFullGospel(lib, options) {
  const m = new Mason(lib, options), { fine } = m, front = face(...M, ...N);
  const brick = m.finish('brick', '#935f51', .25, .35), white = m.finish('concrete', '#e8e7e2', .2, .3), cap = m.finish('concrete', '#c9c7c0', .3, .4), green = m.finish('concrete', '#5b9c7d', .35, .45), dim = m.finish('concrete', '#6c756f', .5, .6), step = m.finish('stone', '#b3b0a8', .4, .5), screen = m.finish('metal-cassette', '#b7b8b7', .2, .3);
  const glass = { rough: .22, metal: .35, glow: .1 }, metal = { rough: .45, metal: .6 }, matte = { rough: .85, metal: 0 }, rect = (a, b, y0, y1) => [[a, y0], [b, y0], [b, y1], [a, y1]], leaf = (f, path, w, color, finish = matte) => m.leaf(f, path.map(([u, y]) => [u, y, w]), color, finish);
  const at = (r, a) => [c[0] + Math.sin(a * D) * r, c[1] + Math.cos(a * D) * r], out = ([x, z]) => m.on(front, x, 0, z).filter((_, i) => i !== 1);
  /** 둥근 벽의 한 칸을 평면 하나로 세운 벽면. a0~a1은 정면(+z)에서 +x 쪽으로 도는 각. */
  const panel = (r, a0, a1) => { const a = (a0 + a1) / 2, h = r * Math.sin(Math.abs(a1 - a0) / 2 * D), k = r * Math.cos((a1 - a0) / 2 * D); return [face(c[0] + Math.sin(a * D) * k, c[1] + Math.cos(a * D) * k, Math.sin(a * D), Math.cos(a * D)), h]; };
  const plain = (r, a0, a1, y0 = -1, y1 = top, per = fine ? 6 : 16) => { const n = Math.max(1, Math.round((a1 - a0) / per)); for (let i = 0; i < n; i++) { const [f, h] = panel(r, a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n); m.slab(f, -h, h, y0, y1, 0, 0, brick, 'f'); } };
  /** 위에서 볼 때 시계 반대 방향으로 a에서 b까지 가는 곧은 벽. */
  const wallTo = (a, b, y0 = -1, y1 = top) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L]; m.slab(face((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, ...n), -L / 2, L / 2, y0, y1, 0, 0, brick, 'f'); };

  /** 벽돌 기둥 사이의 길고 넓은 유리창 한 칸. street면 1층에도 유리를 둔다. */
  const windowBay = (r, a0, a1, street) => {
    const [f, h] = panel(r, a0, a1), g = h * .925, deep = .5;
    m.slab(f, -h, h, head, top, 0, 0, brick, 'f'); m.slab(f, -h, h, street ? 5.2 : -1, sill, 0, 0, brick, 'f', { eaves: null });
    if (!fine) { leaf(f, rect(-h, h, sill, head), -.05, '#39434a', glass); m.slab(f, -h, -h + .5, sill, head, 0, 0, brick, 'f', { eaves: null }); if (street) leaf(f, rect(-h, h, -.5, 5.2), -.05, '#3b4145', glass); return; }
    for (const s of S) m.slab(f, s < 0 ? -h : g, s < 0 ? -g : h, sill, head, -deep, 0, brick, s < 0 ? 'fr' : 'fl', { eaves: null }); m.slab(f, -g, g, sill - .1, sill, -deep, 0, cap, 't'); m.slab(f, -g, g, head, head + .1, -deep, 0, brick, 'u');
    const w = -deep; leaf(f, rect(-g, g, sill, 14.2), w, '#36424b', glass); leaf(f, rect(-g, g, 14.2, 15.8), w, '#23282c', { rough: .5, metal: .2 }); leaf(f, rect(-g, g, 15.8, head), w, '#3b4851', glass);
    for (let i = 1; i < 5; i++) { const u = -g + 2 * g * i / 5; m.leaf(f, [[u - .06, sill, w + .06], [u + .06, sill, w + .06], [u + .06, head, w + .06], [u - .06, head, w + .06]], '#6f7a80', metal); }
    for (const y of [sill + .06, 11, 14.2, 15.8, 19.4, 23, head - .06]) m.leaf(f, [[-g, y - .05, w + .08], [g, y - .05, w + .08], [g, y + .05, w + .08], [-g, y + .05, w + .08]], '#6f7a80', metal);
    leaf(f, rect(-.5, .5, 20.7, 21.6), w + .1, '#d5d8d8', { rough: .5, metal: .1 });
    if (street) { for (const s of S) m.slab(f, s < 0 ? -h : g, s < 0 ? -g : h, -1, 5.2, -deep, 0, brick, s < 0 ? 'fr' : 'fl', { eaves: null }); leaf(f, rect(-g, g, -.5, 5.2), w, '#333c42', glass); m.slab(f, -g, g, 5.2, 5.3, -deep, 0, brick, 'u'); for (const u of [-g / 3, g / 3]) leaf(f, rect(u - .06, u + .06, 0, 5.2), w + .05, '#80888c', metal); leaf(f, rect(-g, g, 3.3, 3.45), w + .06, '#80888c', metal); }
  };
  /** 앞 탑 양옆의 좁은 틈: 흰 콘크리트 가로판 열두 장이 사다리처럼 쌓인다. */
  const ladder = (a, b) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L], f = face((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, ...n), h = L / 2; m.slab(f, -h, h, -1, 31.45, -.9, -.9, brick, 'f'); m.slab(f, -h, h, 29.6, 31.45, -.9, -.2, brick, 'fut');
    for (const s of S) m.sheet(f, [[s * h, -1, -.9], [s * h, -1, 0], [s * h, 31.45, 0], [s * h, 31.45, -.9]], brick, [-s, 0, 0], { eaves: 31.45 });
    for (let i = 0; i < 12; i++) { const y = 28.81 - i * 1.78; if (fine) m.slab(f, -h + .2, h - .2, y - 1.3, y, -.9, -.25, white, 'ftu', { eaves: null }); else leaf(f, rect(-h, h, y - 1.3, y), -.85, '#d3d2cd'); }
  };

  // ── 고리 건물: 앞 탑 오른쪽(남서) 여덟 칸, 왼쪽(북) 세 칸, 북동쪽의 민 벽돌벽.
  const R = 49.3, joint = [[25.36, 25.98], [8.9, 35.53]], first = at(R, 45.3), last = at(48.8, 15.7);
  ladder(first, joint[0]); for (let i = 0; i < 8; i++) windowBay(R, 45.6 + bay * i, 45.6 + bay * (i + 1), true); wallTo(at(R, 45.6), first); plain(R, 45.6 + bay * 8, 113);
  ladder(joint[1], last); wallTo(last, at(48.8, 15.4)); for (let i = 0; i < 3; i++) windowBay(48.8, 15.4 - bay * (i + 1), 15.4 - bay * i, false); plain(48.8, -11.1, 15.4 - bay * 3);
  const side = [at(48.8, -11.1), [-19.6, 36.82], [-19.26, 28.55], [-20.52, 29.25], [-24.79, 27.31], [-24.61, 19.23]]; for (let i = 1; i < side.length; i++) wallTo(side[i - 1], side[i]);
  wallTo(side.at(-1), at(drum, -35)); wallTo(side.at(-1), at(35.2, -31), -1, top); plain(35.2, -90, -31); wallTo([-42.12, -10.13], [-36.4, -10.47]); const rear = [at(R, 113), [25.96, -29.43], [24.66, -31.43], [20.05, -31.51], [16.18, -28.37]]; for (let i = 1; i < rear.length; i++) wallTo(rear[i], rear[i - 1]);
  // 지붕과 안쪽 난간벽.
  const line = (r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => at(r, a0 + (a1 - a0) * i / n)), k = fine ? 1 : .4, inner = line(drum, -35, 128, Math.round(40 * k));
  m.floor([...line(R, 113, 45.3, Math.round(14 * k)), joint[0], joint[1], ...line(48.8, 15.7, -11.1, Math.round(6 * k)), ...side.slice(1), ...inner, [20.05, -31.51], [24.66, -31.43], [25.96, -29.43]], top - .9, green);
  m.floor([...line(35.2, -31, -90, Math.round(10 * k)), ...line(drum, -90, -35, Math.round(10 * k))], 28.2, dim);
  const lip = (list, y0, y1, w = .35, floor = top - .9) => { for (let i = 1; i < list.length; i++) { const [a, b] = [list[i - 1], list[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L], f = face((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, ...n); m.slab(f, -L / 2, L / 2, y0, y1, -w, 0, cap, fine ? 'ft' : 't', { eaves: null }); if (y1 === top) m.sheet(f, rect(-L / 2, L / 2, floor, y1).map(([u, y]) => [u, y, -w]), brick, [0, 0, -1]); } };
  lip([at(R, 113), ...line(R, 113, 45.3, Math.round(14 * k)).slice(1)].toReversed(), top - .25, top); lip(line(48.8, -11.1, 15.7, Math.round(6 * k)), top - .25, top); lip(line(35.2, -90, -31, Math.round(10 * k)), top - .25, top, .35, 28.2);
  for (let i = 0, n = Math.round(30 * k); i < n; i++) { const [f, h] = panel(drum, -35 + 163 * i / n, -35 + 163 * (i + 1) / n); m.sheet(f, rect(-h, h, eave - .4, top + .1).map(([u, y]) => [u, y, 0]), white, [0, 0, -1], { eaves: null }); }
  turned(m, c, [[drum + .4, top + .1], [drum, top + .1]], Math.round(40 * k), white, { from: (90 - 128) * D, to: (90 + 35) * D, eaves: null });

  // 남서쪽 고리 지붕 끝에 나란한 냉각탑 셋.
  for (const x of [22.5, 28.5, 34.5]) { m.box(x - 2.6, x + 2.6, top - .9, top + 2, -26.5, -19.5, cap); if (fine) for (const z of [-24.8, -21.2]) spun(m, [x, z], [[1.3, top + 2.02], [0, top + 2.03]], 10, '#3a3f41', matte); }

  // ── 예배실의 둥근 벽과 옅은 녹색 돔 지붕.
  plain(drum, 127, 270, -1, eave + .3, fine ? 7 : 20); plain(drum, -90, -35, 28, eave + .3, fine ? 7 : 20); turned(m, c, [[drum, eave - .2], [26.2, eave]], fine ? 60 : 20, green, { eaves: null });
  const rise = 3.5, dome = (fine ? [0, .15, .32, .5, .68, .85, 1] : [0, .5, 1]).map(t => [Math.max(1.5, 26.2 * (1 - t)), eave + rise * (1 - (1 - t) ** 2)]); spun(m, c, dome, fine ? 72 : 20, fine ? i => i % 2 ? '#a9bfa8' : '#a3b9a2' : '#a4bba3', { rough: .5, metal: .25 }); spun(m, c, [[1.5, eave + rise - .1], [1.5, eave + rise + .5], [.9, eave + rise + .7], [.05, eave + rise + .8]], fine ? 12 : 5, '#8fa891', { rough: .5, metal: .25 });

  // ── 앞 탑: 큰 화면판, 글자, 계단 위의 문, 꼭대기의 흰 십자가.
  const hole = rect(-8.7, 8.7, 15.1, 28.65), gate = rect(-7.4, 7.9, 7.4, 11.7); m.plate(front, rect(-wide, wide, -1, tower), fine ? [hole, gate] : [], 0, brick, { depth: 2, eaves: tower });
  if (fine) { m.sheet(front, hole.map(([u, y]) => [u, y, -2]), brick, [0, 0, 1], { eaves: 28.65 }); m.sheet(front, rect(-7.8, 7.8, 15.7, 28.2).map(([u, y]) => [u, y, -1.9]), screen, [0, 0, 1], { eaves: null }); leaf(front, gate, -2, '#4c4238', glass); for (let i = 0; i <= 8; i++) m.bar(front, -7.4 + 15.3 * i / 8, 9.55, -1.94, [.12, 4.3, .1], '#8a8580', metal); m.bar(front, .25, 10.1, -1.92, [15.3, .12, .1], '#8a8580', metal); m.slab(front, -7.8, 8.3, 11.7, 12.1, 0, 1.6, white, 'flrtu', { eaves: null }); } else { leaf(front, rect(-7.8, 7.8, 15.7, 28.2), .05, '#a9aaa8'); leaf(front, gate, .05, '#4c4238', glass); }
  for (const s of S) { const p = m.on(front, s * wide, 0, 0), f = face(p[0], p[2], front.tx * s, front.tz * s); m.slab(f, s > 0 ? 0 : -back, s > 0 ? back : 0, -1, tower, 0, 0, brick, 'f'); }
  m.slab(face(...out([0, -back]), -N[0], -N[1]), -wide, wide, top - 1, tower, 0, 0, brick, 'f'); m.floor([[-wide, 0], [wide, 0], [wide, -back], [-wide, -back]].map(out), tower - .02, cap); m.floor([[-wide + .4, -.4], [wide - .4, -.4], [wide - .4, -back + .4], [-wide + .4, -back + .4]].map(out), tower, green);
  const bright = { rough: .4, metal: .05, glow: .5 }, cross = '#f2f2ee'; m.bar(front, 0, (tower + 46.4) / 2, -2.2, [.62, 46.4 - tower, .62], cross, bright); m.bar(front, 0, 44.45, -2.2, [4.5, .62, .6], cross, bright);
  /** u0~u1에 글자를 고르게 벌려 단다. */
  const words = (text, u0, u1, y, size, thick) => { if (!fine) { leaf(front, rect(u0, u1, y + size * .2, y + size * .8), .05, '#c9b4ae'); return; } const pitch = (u1 - u0) / text.length, w = pitch * .82; [...text].forEach((char, i) => { for (const path of strokesOf(char)) for (let q = 1; q < path.length; q++) { const [ax, ay] = [u0 + pitch * (i + .09) + path[q - 1][0] * w, y + path[q - 1][1] * size], [bx, by] = [u0 + pitch * (i + .09) + path[q][0] * w, y + path[q][1] * size], L = Math.hypot(bx - ax, by - ay) || 1, d = [(bx - ax) / L * thick, (by - ay) / L * thick]; m.leaf(front, [[ax - d[0] + d[1], ay - d[1] - d[0], .12], [bx + d[0] + d[1], by + d[1] - d[0], .12], [bx + d[0] - d[1], by + d[1] + d[0], .12], [ax - d[0] - d[1], ay - d[1] + d[0], .12]], '#f4f3ef', bright); } }); };
  words('여의도', -9.3, -3, 31.95, 1.45, .11); words('순복음', -2.8, 3.3, 32.4, 2.4, .16); words('교회', 3.5, 9, 32.05, 1.6, .12);

  // ── 앞마당에서 문까지 오르는 넓은 계단.
  const w0 = 1.8, run = 12, high = 7.4, half = 9, count = fine ? 24 : 1; m.sheet(front, [[-half, high, 0], [half, high, 0], [half, high, w0], [-half, high, w0]], step, [0, 1, 0]);
  if (fine) for (let i = 0; i < count; i++) { const y = high * (1 - i / count), w = w0 + run * i / count; m.slab(front, -half, half, y - high / count, y, w, w + run / count, step, 'ft', { eaves: null }); } else m.sheet(front, [[-half, 0, w0 + run], [half, 0, w0 + run], [half, high, w0], [-half, high, w0]], step, [0, 1, 1]);
  for (const s of S) { const u = s * half; for (const [q, e] of [[u, -s], [u + s * .4, s]]) m.sheet(front, [[q, -1, 0], [q, -1, w0 + run], [q, .6, w0 + run], [q, high + .6, w0], [q, high + .6, 0]], cap, [e, 0, 0]); m.sheet(front, [[u, .6, w0 + run], [u + s * .4, .6, w0 + run], [u + s * .4, high + .6, w0], [u, high + .6, w0]], cap, [0, 1, 1]); m.sheet(front, [[u, high + .6, 0], [u + s * .4, high + .6, 0], [u + s * .4, high + .6, w0], [u, high + .6, w0]], cap, [0, 1, 0]); m.sheet(front, [[u, -1, w0 + run], [u + s * .4, -1, w0 + run], [u + s * .4, .6, w0 + run], [u, .6, w0 + run]], cap, [0, 0, 1]); }
  if (fine) for (const u of [-3, 3]) for (const d of [-.12, .12]) { const p = (w, y) => [u + d, y, w]; m.leaf(front, [p(w0, high + .85), p(w0, high + .95), p(w0 + .01, high + .95), p(w0 + .01, high + .85)], '#b9bdbf', metal); for (const w of [w0, w0 + run / 3, w0 + run * 2 / 3, w0 + run - .3]) m.bar(front, u + d, high * (1 - (w - w0) / run) + .45, w, [.06, .95, .06], '#b9bdbf', metal); m.sheet(front, [[u + d - .04, .9, w0 + run], [u + d + .04, .9, w0 + run], [u + d + .04, high + .9, w0], [u + d - .04, high + .9, w0]], cap, [0, 1, 1]); }
  crossTower(face(...m.on(front, 0, 0, 51.5).filter((_, i) => i !== 1), ...N));
  return m.build('여의도순복음교회 대성전');

  /** 앞마당의 십자가 탑: 위에서 안으로 꺾여 모이는 흰 기둥 둘과 그 사이에 걸린 철골 십자가. */
  function crossTower(f) {
    const o = 5.2, t = .95, d = 1.7, sh = 32.9, apex = 37.3, gap = .7;
    for (const s of S) {
      const path = [[s * o, -1], [s * o, sh], [s * gap, apex], [s * gap, apex - 1.9], [s * (o - t), sh - .55], [s * (o - t), -1]];
      for (const e of S) for (const list of [[0, 1, 4, 5], [1, 2, 3, 4]]) m.sheet(f, list.map(i => [...path[i], e * d]), white, [0, 0, e], { eaves: apex });
      for (const [a, b, n] of [[0, 1, [s, 0, 0]], [1, 2, [s, 1.2, 0]], [2, 3, [-s, 0, 0]], [3, 4, [-s, -1.2, 0]], [4, 5, [-s, 0, 0]]]) m.sheet(f, [[...path[a], -d], [...path[a], d], [...path[b], d], [...path[b], -d]], white, n, { eaves: null });
    }
    const steel = '#c3c8cb', lean = { rough: .5, metal: .4 }; if (!fine) { leaf(f, rect(-.4, .4, 15.1, 30), 0, steel, lean); leaf(f, rect(t - o, o - t, 25.8, 27), 0, steel, lean); leaf(f, rect(-gap, gap, apex - 1.4, apex - .5), 0, steel, lean); return; }
    for (const y of [apex - .5, apex - 1.3]) m.bar(f, 0, y, 0, [gap * 2, .1, .1], steel, lean);
    const truss = (from, to, half, across) => { const n = Math.round((to - from) / (half * 2)), at = (v, q, w) => across ? [v, q, w] : [q, v, w], strip = (a, b, r = .035) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, p = [-(b[1] - a[1]) / L * r, (b[0] - a[0]) / L * r]; m.leaf(f, [[a[0] - p[0], a[1] - p[1], a[2]], [b[0] - p[0], b[1] - p[1], b[2]], [b[0] + p[0], b[1] + p[1], b[2]], [a[0] + p[0], a[1] + p[1], a[2]]], steel, lean); };
      for (const w of S) for (const q of S) m.bar(f, ...(across ? [(from + to) / 2, 26.4 + q * half] : [q * half, (from + to) / 2]), w * half, across ? [to - from, .1, .1] : [.1, to - from, .1], steel, lean);
      for (let i = 0; i < n; i++) for (const w of S) { const a = from + (to - from) * i / n, b = from + (to - from) * (i + 1) / n, base = across ? 26.4 : 0; strip(at(a, base - half, w * half), at(b, base + half, w * half)); strip(at(a, base + half, w * half), at(b, base - half, w * half)); strip(at(b, base - half, w * half), at(b, base + half, w * half)); } };
    truss(15.1, 30, .5, false); for (const s of S) truss(s > 0 ? .5 : t - o, s > 0 ? o - t : -.5, .55, true);
  }
}
