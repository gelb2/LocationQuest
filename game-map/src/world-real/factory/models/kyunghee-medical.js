// 정본: [3D 에셋 생성·적층·조립](../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 경희의료원 본관(건축물대장 '의료원본관(27)', 지상 16층, 높이 65.5m, 1987 사용승인). 낮은 2층 몸체는 브이월드 윤곽 11230000233500 그대로이고,
// 그 남쪽 끝에 병동 탑이 선다. 광장에서 세면 몸체 2층, 병실 11층, 간판 층, 옥탑 2층이다. 65.5m는 옥탑 꼭대기이고 간판 벽 위는 사진에서 58.6m다. 탑의 자리와 활처럼 나온 동쪽 면은 브이월드 항공 사진, 층 나눔·발코니·창·간판은 Dushan Hanuska의 사진에서 쟀다.
// 원점은 동쪽 정면의 남쪽 아래 모서리, x는 북쪽(정면을 볼 때 오른쪽), z는 동쪽(바깥)이다.
import { Mason, face } from './mason.js';
import { chillers, crate, curtain, pierced, railing } from './curtain.js';
import { letters } from './letters.js';

const FOOT = -4, FLOORS = 2, FLOOR = 4.2, LOW = 8.6, STOREY = 3.8, ROWS = 11, TOP = LOW + ROWS * STOREY, PEAK = 58.6, HIGH = 65.5;
const pane = ['#5b6d77', '#4d5e68', '#687b85', '#536570'], brown = '#7d6e63', matt = { rough: .85 }, dark = { rough: .6, metal: .2 };
/** 낮은 몸체의 윤곽. 브이월드 윤곽을 모형 좌표로 옮긴 것이다. */
const ring = [[87.92, -33.37], [87.9, -25.25], [92.4, -24.95], [92.13, -7.3], [90.7, -7.32], [90.79, -2.0], [87.53, -1.93], [87.56, 4.83], [72.06, 5.17], [72.14, 0.0], [0.0, 0.0], [0.04, -35.43], [87.92, -33.37]];
/** 탑: 남쪽 끝 0.4에서 북쪽 42까지. 동쪽 면은 양 끝 6m가 뒤로 물러서고 가운데 30m가 활처럼 나온다. */
export const tower = { south: .4, north: 42, west: -31.5, east: -7.6, bow: [6.4, 36], rise: 3.4 };
const rows = Array.from({ length: ROWS }, (_, k) => LOW + k * STOREY);
const bowZ = x => { const [a, b] = tower.bow, t = (x - a) / (b - a) * 2 - 1; return tower.east + .5 + tower.rise * (1 - t * t); };

export function kyungheeMedical(lib, place = {}) {
  const m = new Mason(lib, place), wall = m.finish('stucco', '#e2dac7', .2, .3), edge = m.finish('stucco', '#eee7d8', .1, .25), deckTone = m.finish('concrete', '#8f938c', .2, .35), green = m.finish('concrete', '#6d8f7c', .2, .35), shade = m.finish('concrete', '#8b8578', .2, .3);
  // 두 짝 유리 사이에 갈색 판이 낀 병실 창과, 그 아래 튀어나온 창대와 받침돌.
  const ward = (f, a, b, y, units) => {
    const w = (b - a) / units;
    for (let i = 0; i < units; i++) {
      const u = a + i * w, v = u + w, c = u + w * .36, d = u + w * .64; m.leaf(f, [[c, y + .95, -.24], [d, y + .95, -.24], [d, y + 2.95, -.24], [c, y + 2.95, -.24]], brown, matt);
      if (!m.fine) continue;
      m.parts.bar(m.place(m.on(f, u, y + 1.75, -.12)), m.place(m.on(f, v, y + 1.75, -.12)), .03, '#2c3236', { sides: 4, ...dark });
    }
    if (!m.fine) return;
    m.slab(f, a - .15, b + .15, y + .68, y + .93, 0, .38, edge, 'flrtu'); for (let k = 0; k <= units * 2; k++) { const u = a + .15 + (b - a - .3) * k / (units * 2); m.slab(f, u - .12, u + .12, y + .42, y + .68, 0, .3, edge, 'flru'); }
  };
  const wards = (f, L, y0, y1, spans, seed) => {
    pierced(m, f, 0, L, y0, y1, 0, spans.flatMap(([a, b]) => rows.map(y => [a, b, y + .95, y + 2.95])), wall, { depth: .3, tones: pane, frame: '#2c3236', bay: 1.1, row: 2, seed });
    for (const [a, b, units] of spans) for (const y of rows) ward(f, a, b, y, units);
  };

  // 1. 낮은 2층 몸체: 층마다 검은 띠창, 얇은 기둥, 튀어나온 처마 띠.
  ring.slice(1).forEach((b, i) => {
    const a = ring[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .05) return;
    const nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L, o = nz * (b[0] - a[0]) - nx * (b[1] - a[1]) > 0 ? a : b, f = face(o[0], o[1], nx, nz), n = Math.max(1, Math.round(L / 5.4)), w = L / n, front = nz > .9 && L > 30;
    const holes = L < 3 ? [] : Array.from({ length: FLOORS }, (_, j) => j).flatMap(j => Array.from({ length: n }, (_, q) => [q * w + .3, (q + 1) * w - .3, j * FLOOR + (j ? 1.15 : front ? .1 : 1.1), j * FLOOR + 3.3]));
    pierced(m, f, 0, L, FOOT, LOW, 0, holes, wall, { depth: .35, tones: pane, frame: '#20262a', bay: 1.2, row: 1.1, seed: i + 2 });
    if (L < 3) return;
    for (let j = 1; m.fine && j < FLOORS; j++) m.slab(f, 0, L, j * FLOOR - .1, j * FLOOR + .25, 0, .22, edge, 'flrtu');
    m.slab(f, -.4, L + .4, LOW - 1.15, LOW + .35, 0, .8, edge, 'flrtu'); m.slab(f, 0, L, LOW, LOW + .35, -.3, -.3, edge, 'f');
  });
  m.floor(ring.slice(0, -1), LOW, green);

  // 2. 병동 탑. 활꼴 면은 [창, 발코니 여섯 칸, 창]이고 물러선 양 끝에도 창이 한 칸씩 있다.
  const { south, north, west, east, bow } = tower, [b0, b1] = bow, cuts = [b0, b0 + 6, ...Array.from({ length: 5 }, (_, i) => b0 + 6 + (b1 - b0 - 12) * (i + 1) / 6), b1 - 6, b1], at = cuts.map(x => [x, bowZ(x)]);
  for (const [a, b, seed] of [[south, b0, 11], [b1, north, 13]]) { const L = b - a; wards(face(a, east, 0, 1), L, LOW, TOP + .9, [[.8, L - .8, 1]], seed); }
  at.slice(1).forEach((b, i) => {
    const a = at[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), f = face(a[0], a[1], -(b[1] - a[1]) / L, (b[0] - a[0]) / L), open = i > 0 && i < at.length - 2;
    if (!open) wards(f, L, LOW, TOP + .9, [[.75, L - .55, 1]], 20 + i);
    else for (const [j, y] of rows.entries()) {
      m.slab(f, 0, L, y - .4, y + .95, -.25, 0, edge, 'ftu'); m.slab(f, 0, L, y + .1, y + .95, -.25, -.25, wall, 'f');
      m.slab(f, 0, L, y - .4, j ? y : y + .02, -2, -.25, shade, j ? 'ut' : 't');
      curtain(m, f, 0, L, y, y + STOREY - .4, -2, { bay: 1.2, row: 1.75, tones: pane, frame: '#23292d', seed: i * 12 + j, rooms: 'window' });
      if (i % 2 === 0 && m.fine) m.slab(f, L - .2, L + .2, y + .95, y + STOREY - .4, -2, -.4, wall, 'flr');
    }
    if (open) m.slab(f, 0, L, TOP - .4, TOP + .9, -2, 0, edge, 'fu');
    // 간판 벽과 그 아래 그늘진 틈.
    m.slab(f, 0, L, TOP + .9, TOP + 1.7, -.6, -.6, shade, 'f'); m.slab(f, 0, L, TOP + 1.7, PEAK, -.6, 0, m.finish('metal-cassette', '#f1f1ee', .05, .1), 'ftu');
    if (m.fine) for (let u = .35; u < L; u += .7) m.slab(f, u - .1, u + .1, TOP + .9, TOP + 1.7, -.6, -.1, edge, 'flr');
  });
  // 활꼴 면 양 끝의 세로 기둥과 간판 벽의 옆면, 뒷면.
  for (const [x, side] of [[b0, -1], [b1, 1]]) {
    m.box(x - .55, x + .55, LOW, TOP + 1.3, east, bowZ(x) + .75, edge, 'flrt');
    m.slab(face(x, 0, side, 0), side < 0 ? east - 6 : -bowZ(x), side < 0 ? bowZ(x) : 6 - east, TOP, PEAK, 0, 0, m.finish('metal-cassette', '#f1f1ee', .05, .1), 'f');
  }
  for (let i = 2; i < at.length - 2; i++) if (i === 4 && m.fine) m.parts.bar(m.place([at[i][0], LOW, at[i][1] - .5]), m.place([at[i][0], TOP, at[i][1] - .5]), .16, '#d8d0be', { sides: 8, ...matt });
  for (const i of [1, at.length - 2]) { const [x, z] = at[i]; m.box(x - .3, x + .3, LOW, TOP + .9, z - 2.2, z + .3, edge, 'flrt'); }
  // 남쪽 끝벽은 모서리 곁에 층마다 세로 틈창, 북쪽 끝벽과 서쪽 벽은 병실 창.
  const deep = east - west; wards(face(south, 0, -1, 0), 0, LOW, LOW + .01, [], 1);
  pierced(m, face(south, west, -1, 0), 0, deep, LOW, TOP + .9, 0, rows.flatMap(y => [[deep - 3.6, deep - 1, y + .45, y + 3.05], [deep - 8.2, deep - 6.4, y + .95, y + 2.95], [5, 7, y + .95, y + 2.95], [11, 13, y + .95, y + 2.95]]), wall, { depth: .5, tones: pane, frame: '#2c3236', bay: 1, row: 1.25, seed: 41 });
  pierced(m, face(north, east, 1, 0), 0, deep, LOW, TOP + .9, 0, rows.flatMap(y => [3, 9, 15].map(u => [u, u + 2.2, y + .95, y + 2.95])), wall, { depth: .3, tones: pane, frame: '#2c3236', bay: 1.1, row: 2, seed: 43 });
  { const L = north - south, n = 7, w = L / n; wards(face(north, west, 0, -1), L, LOW, TOP + .9, Array.from({ length: n }, (_, i) => [i * w + .9, (i + 1) * w - .9, 1]), 51); }
  m.floor([[south, west], [south, east], [b0, east], ...at, [b1, east], [north, east], [north, west]], TOP, deckTone);
  // 3. 옥상: 간판 벽 뒤의 기계실과 승강기탑.
  m.box(b0 + 1, b1 - 1, TOP, PEAK - .6, east - 6, east + .4, wall, 'blt'); m.box(10, 30, TOP, TOP + 2.6, west + 1.4, west + 10, wall, 'fblrt'); m.box(18, 27, TOP, HIGH, west + 11, east - 6.4, wall, 'fblrt'); if (m.fine) for (const y of [TOP + 4.4, HIGH - .4]) m.slab(face(18, east - 6.4, 0, 1), -.2, 9.2, y, y + .4, 0, .25, edge, 'flrtu');
  for (const [a, b] of [[[south, west], [south, east]], [[south, east], [b0, east]], [[b1, east], [north, east]], [[north, east], [north, west]], [[north, west], [south, west]]]) railing(m, [a[0], TOP + .9, a[1]], [b[0], TOP + .9, b[1]], 1, '#8fa3b0', 2.4);
  // 4. 낮은 몸체의 옥상: 큰 방의 지붕 셋, 냉각탑, 동쪽 처마 위에 늘어선 세모 돌판.
  crate(m, 73, 88.5, LOW, LOW + 4.6, -27, -8.4, '#d9d1bf', matt, '#3a4a42'); crate(m, 61, 72.4, LOW, LOW + 3.8, -20, -12, '#dcdcd6', matt, '#e3e5e2'); crate(m, 44.5, 57.5, LOW, LOW + 3.4, -29, -10, '#d9d1bf', matt, '#3f6a8c'); chillers(m, 61, 72, -29.5, -23.5, LOW, 2.6);
  const fin = m.finish('stucco', '#f0eadc', .1, .3); for (let x = 44; x < 86; x += m.fine ? 2.2 : 11) { const z = -4.2; for (const [d, k] of [[-.2, -1], [.2, 1]]) m.poly([[x + d, LOW, z - .9], [x + d, LOW, z + 1.1], [x + d, LOW + 2.6, z - .9]], fin, [k, 0, 0]); m.poly([[x - .2, LOW, z + 1.1], [x + .2, LOW, z + 1.1], [x + .2, LOW + 2.6, z - .9], [x - .2, LOW + 2.6, z - .9]], fin, [0, .6, 1]); m.poly([[x - .2, LOW, z - .9], [x + .2, LOW, z - .9], [x + .2, LOW + 2.6, z - .9], [x - .2, LOW + 2.6, z - .9]], fin, [0, 0, -1]); }
  // 5. 간판: 초록 고리와 남색 글자가 활꼴 벽을 따라 한 자씩 놓인다.
  const size = 2.3, y = TOP + 2.6, on = x => { const i = Math.min(at.length - 2, Math.max(0, cuts.findIndex(v => v > x) - 1)), a = at[i], b = at[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [face(a[0], a[1], -(b[1] - a[1]) / L, (b[0] - a[0]) / L), (x - a[0]) / (b[0] - a[0]) * L]; };
  if (m.fine) [...'경희의료원'].forEach((char, i) => { const [f, u] = on(15.6 + i * 3.1); letters(m, f, char, u, y, .22, size, '#1f3566', { thick: .16, finish: { rough: .5, metal: .1, glow: .35 } }); });
  const [f, u] = on(12.4), disc = (cu, cy, r, hole, color, w) => { for (let k = 0; k < 14; k++) { const p = k * Math.PI / 7, q = (k + 1) * Math.PI / 7, v = (r, t) => [cu + Math.cos(t) * r, cy + Math.sin(t) * r, w]; m.leaf(f, [v(hole, p), v(r, p), v(r, q), v(hole, q)], color, matt); } };
  disc(u - .7, y + 1.7, 1.15, .55, '#1f8a78', .2); disc(u + .5, y + .7, .95, 0, '#4a5f92', .22); disc(u - .8, y + .2, .8, 0, '#8d9dbb', .24);
  return m.build('경희의료원 본관');
}
