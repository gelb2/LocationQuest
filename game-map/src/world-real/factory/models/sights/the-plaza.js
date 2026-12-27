// 정본: [호텔 전용 모형 · 더플라자](../../../../../../design/landmarks/HOTEL-CANON.md#더플라자)
// 더플라자(1976, 22층). 윤곽은 브이월드 11140000107560, 층과 칸, 띠의 높이는 정면 사진 네 장에 카메라를 맞춰 쟀다.
// 원점은 서울광장 쪽 정면의 동쪽 아래, x는 서쪽, z는 광장 쪽이다. y=0은 지도의 건물 바닥값(30m)이다.
import { Mason } from '../mason.js';
import { chillers, crate, roomGlow } from '../curtain.js';
import { block, glazed, helipad, inset, mix, plain, roof, shopfront, sides, wall } from './parts-hotel.js';
import { letters } from '../letters.js';
import { seeded } from '../../../mesh-utils.js';

const foot = -1, soffit = 3.85, holeLow = 5.7, holeHigh = 8.35, deckTop = 10.2, bandB = [12.3, 14.2], bandA = [17.2, 19.2], roomLow = 20.5, roomHigh = 69.25, sill = 70.95, crownLow = 74, crownHigh = 82.3, ridge = 87.4;
// 객실 벽의 능선(칸 사이 가장 나온 선)이 지나는 점: 동쪽 끝에서 서쪽 끝, 그리고 뒷면.
const tower = [[3.4, -24.1], [4.3, -19.3], [6.8, -16.2], [61.03, -9.83], [64.91, -8.85], [83.03, -1.65], [85.2, -3.9], [89.5, -8.6], [91.9, -14.5], [63.1, -26.8], [57.7, -27.6], [28.3, -29.9], [3.7, -32]];
const cells = [1, 1, 14, 1, 5, 1], deep = .9, wide = 1.8, tall = 1.6, first = 22.2, storey = 2.98, skipFloor = 1;
const crown = [[3.6, -24], [7.5, -16.12], [61.03, -9.83], [64.91, -8.85], [84.25, -1.17], [85.6, -3.6], ...tower.slice(7)];
const podium = [[3.2, -22.9], [7.7, -14.2], [11.8, -7.1], [61.5, -2.1], [69.3, -4.1], [81.2, .1], [83.4, -2.1], [86, -3.6]];
const bronze = ['#b3a896', '#afa492', '#b7ac9b', '#aba190'], curtain = ['#a9b7ba', '#9fadb1', '#b4bfbf', '#93a3a8'], bare = ['#3a444a', '#454f55'], frame = '#24272a', matte = { rough: .55, metal: .3 }, pane = { rough: .22, metal: .1 };
const rect = (u0, u1, y0, y1, w) => [[u0, y0, w], [u1, y0, w], [u1, y1, w], [u0, y1, w]];

const rows = Array.from({ length: 16 }, (_, j) => first + storey * j + (j > 7 ? skipFloor : 0));
const edges = [roomLow, ...rows.slice(1).map((y, j) => (y + rows[j]) / 2 - .22), roomHigh];

/** 객실 벽 한 면: 칸마다 창이 네모뿔대 바닥으로 들어가 있고, 칸 사이와 층 사이의 능선이 가장 나온다. */
function rooms(m, f, cols, seed) {
  const cw = f.L / cols, rand = seeded(seed), ww = Math.min(wide, cw * .56);
  if (!m.fine) {
    m.leaf(f, rect(0, f.L, roomLow, roomHigh, 0), mix(bronze[0], '#7d7568', .3), matte);
    rows.forEach((y, j) => {
      m.leaf(f, rect(0, f.L, y + tall / 2, edges[j + 1], .03), '#797166', matte);
      for (let i = 0; i < cols; i++) { const u = cw * (i + .5); m.leaf(f, rect(u - ww / 2, u + ww / 2, y - .75, y + .75, .06), j === 15 || rand() < .14 ? bare[0] : '#869196', pane); }
    });
    return;
  }
  rows.forEach((y, j) => { for (let i = 0; i < cols; i++) {
    const a = cw * i, b = a + cw, c = edges[j], d = edges[j + 1], p = (a + b - ww) / 2, q = p + ww, r = y - tall / 2, s = y + tall / 2, o = [[a, c, 0], [b, c, 0], [b, d, 0], [a, d, 0]], n = rect(p, q, r, s, -deep), tone = mix(bronze[Math.floor(rand() * 4)], '#8d8372', rand() * .16);
    for (let k = 0; k < 4; k++) { const t = (k + 1) % 4; m.leaf(f, [o[k], o[t], n[t], n[k]], tone, matte); }
    m.leaf(f, n, frame, matte);
    m.leaf(f, rect(a - .02, a + .02, c, d, .006), '#736a5d', matte); m.leaf(f, rect(a, b, c - .02, c + .02, .006), '#736a5d', matte);
    const top = j === 15, drawn = !top && rand() < (f.L < 4.05 && cols === 1 && f.L > 3.95 ? .25 : .86), glow = top ? 0 : roomGlow('window', rand(), -.1), e = .05, cuts = top ? [p + e, q - e] : [p + e, p + ww * .24, p + ww * .27, p + ww * .74, p + ww * .77, q - e];
    for (let k = 0; k < cuts.length; k += 2) m.leaf(f, rect(cuts[k], cuts[k + 1], r + e, s - .12, -deep + .015), (drawn ? curtain : bare)[Math.floor(rand() * (drawn ? 4 : 2))], { ...pane, glow });
  } });
}

// 꺾인 띠는 바깥선과 안쪽선의 모서리를 짝지어 잇는다. 두 벽의 밑판이 꺾임에서 겹치지 않는다.
function band(m, ring, count, low, high, depth, finish, undersideOnly = false) {
  const inner = inset(ring, depth);
  const at = ([x, z], y) => [x, y, z];
  sides(ring).slice(0, count).forEach((f, i) => {
    const surface = (y, up) => m.poly([at(inner[i], y), at(inner[i + 1], y), at(ring[i + 1], y), at(ring[i], y)], finish, [0, up, 0]);
    if (!undersideOnly) {
      plain(m, f, 0, f.L, low, high, finish);
      if (m.fine) surface(high, 1);
    }
    surface(low, -1);
  });
}

// 2층 벽에 난 둥근 구멍. 정면 사진에서 따라 그려 벽면 좌표로 옮겼다: [왼쪽 끝에서 m, 구멍 띠 아래에서 m].
const holes = {
  front: [[[1.4, 2.42], [1.4, 2.01], [.8, 1.45], [.5, 1.52], [.7, 2.1]], [[2.6, 2.26], [3.6, 1.96], [4.6, 1.11], [4.3, .48], [3.4, .32], [2.2, .38], [1.8, .82], [1.9, 1.73]], [[5.3, 2.4], [6, 2.28], [6.2, 1.74], [6, 1.23], [5.4, 1.3], [4.9, 1.7], [4.8, 2.23]], [[5.9, .93], [5.8, .56], [5.3, .16], [4.9, .17], [5.1, .6]], [[8.4, 2.29], [8.3, 1.68], [7.8, .71], [7.1, .16], [6.7, .16], [6.6, .69], [7.1, 1.7]], [[9.8, 2.3], [10.8, 1.99], [11.4, 1.15], [11.3, .35], [10.5, .16], [9.3, .16], [8.6, .84], [8.9, 1.87]], [[11.5, 2.42], [12, 2.03], [12.3, 1.47], [12.1, 1.34], [11.6, 1.76]], [[14.8, 2.3], [15.7, 2], [15.8, .99], [15.4, .22], [14.3, .16], [13, .22], [12.5, .8], [13.2, 1.74]], [[17.4, 2.14], [18.1, 1.81], [17.8, 1.27], [17.3, 1.22], [16.7, 1.71], [16.8, 2.06]], [[16.9, 1], [17.9, .74], [18.5, .22], [17.8, .16], [16.5, .16], [16.2, .42], [16.3, .87]], [[19.2, 2.17], [20.3, 2], [20.5, 1.41], [20, .63], [19.5, .2], [19, .36], [18.8, 1.96]], [[21, .93], [21.6, .65], [21.6, .21], [20.7, .18], [20.5, .51]], [[21.8, 2.15], [23.4, 1.67], [24.4, .77], [24.7, .19], [22.9, .16], [22.3, .47], [21.8, 1.5]], [[24.4, 2.31], [24.8, 1.98], [25.2, 1.38], [25, 1.21], [24.4, 1.7], [24.2, 2.17]], [[27, 2.25], [27.4, 1.77], [27.1, .55], [26.7, .18], [25.7, .18], [25.4, .65], [26, 1.67]], [[28.3, 2.28], [29, 1.81], [29.7, .86], [29.9, .2], [29.2, .17], [28.5, .84], [28.1, 1.79]], [[31.1, 2.32], [31.5, 2.01], [31.1, 1.27], [30.5, 1.24], [30, 1.69], [30.3, 2.15]], [[31, .92], [31.5, .48], [31.6, .19], [30.5, .17], [30.5, .7]], [[32.3, 2.25], [33.3, 2.2], [34.6, 1.51], [35.2, .53], [34.6, .2], [32.4, .17], [32, .62], [32, 1.74]], [[36.1, 2.31], [36.2, 1.98], [35.7, 1.36], [35.4, 1.42], [35.6, 2.04]], [[38.7, 2.19], [38.7, 1.6], [38.4, .58], [37.9, .22], [36, .2], [35.8, .54], [36.6, 1.48], [37.9, 2.1]], [[39.8, .89], [40.1, .46], [40, .2], [38.8, .18], [38.8, .58]], [[41.1, 2.21], [41.6, 1.96], [41.5, .62], [41.3, .21], [40.8, .32], [40.3, 1.33], [39.9, 1.77], [40.3, 2.08]], [[42.9, 2.22], [43.5, 1.93], [42.9, 1.27], [42.3, 1.24], [42.1, 1.82], [42.4, 2.13]], [[43, .91], [43.3, .5], [43.1, .24], [42.2, .22], [42.4, .71]], [[44.4, 2.3], [45.7, 2.06], [46.8, 1.3], [47.1, .55], [46.5, .28], [44.4, .22], [44, .95], [44, 1.86]]],
  turn: [[[2.5, .99], [2.2, .38], [1.5, .51], [1.2, 1.25], [1.5, 1.86], [2.2, 1.73]], [[4.2, 1.42], [4, .68], [3.3, .82], [2.9, 1.6], [3.3, 2.3], [4, 2.2]], [[7, 1.33], [6.5, .72], [5.5, .95], [5, 1.7], [5.5, 2.3], [6.5, 2.1]]],
  west: [[[1.3, 1.9], [2.4, 1.9], [2.5, 1], [1.6, .2], [1.2, .35], [1.2, 1.3]], [[3.2, 1.95], [4.2, 1.75], [3.9, 1.25], [3, 1.25], [2.9, 1.65]], [[3, .9], [3.8, .6], [4, .2], [2.8, .25]], [[5.2, 2.05], [5.4, 1.2], [5.1, .45], [4.5, .3], [4.7, 1.3]], [[5.9, 1.95], [6.6, 1.9], [6.3, 1.5], [5.8, 1.6]], [[7.5, 1.95], [8.7, 1.85], [8.2, .6], [7.4, .3], [5.9, .4], [6.1, .95]], [[9.6, 2.2], [10.3, 1.6], [10.2, .7], [9.5, .35], [9, .8], [9, 1.7]], [[11, 2.1], [11.35, 1.5], [11.1, .8], [10.7, 1], [10.7, 1.7]], [[12.1, 2.3], [12.4, 1.5], [12, .4], [11.7, .9], [11.65, 1.9]]],
  east: [[[4.5, 1.67], [3.9, .62], [2.7, .38], [2.1, 1.2], [2.8, 2.25], [3.9, 2.45]], [[6.1, 1.37], [5.8, .35], [5.2, .25], [4.9, 1.13], [5.2, 2.22], [5.8, 2.34]], [[7.5, 1.1], [7.2, .4], [6.6, .3], [6.4, .85], [6.7, 1.6], [7.2, 1.7]]],
  end: [[[4.4, 1.35], [3.7, .67], [2.3, .5], [1.5, 1], [2.3, 1.7], [3.7, 1.85]], [[6.9, 1.2], [6.7, .4], [6.2, .35], [6, 1.05], [6.2, 1.8], [6.7, 1.85]], [[9, 1.1], [8.7, .3], [8.1, .25], [7.8, .95], [8.1, 1.8], [8.7, 1.85]]],
};
const round = p => p.flatMap((b, i) => { const n = p.length, a = p[(i + n - 1) % n], c = p[(i + 1) % n], d = p[(i + 2) % n]; return [b, [0, 1].map(k => (9 * (b[k] + c[k]) - a[k] - d[k]) / 16)]; });
/** 2층 벽: 베이지 판에 둥근 구멍을 뚫고 뒤에 어두운 유리를 댄다. */
function pebbles(m, f, list, stone, stretch = 1) {
  const h = holeHigh - holeLow, box = [[0, holeLow], [f.L, holeLow], [f.L, holeHigh], [0, holeHigh]];
  if (!m.fine) { m.leaf(f, rect(0, f.L, holeLow, holeHigh, 0), '#8c8982', matte); return; }
  const cut = list.map(p => round(p).map(([u, y]) => [Math.max(.1, Math.min(f.L - .1, u * stretch)), holeLow + Math.max(.1, Math.min(h - .1, y))]));
  m.plate(f, box, cut, 0, stone, { depth: .3 }); m.leaf(f, rect(0, f.L, holeLow, holeHigh, -.45), '#23282a', { rough: .15, metal: .3, glow: -.45 });
}

/** 간판 띠: 이음매가 보이는 금속 판 세 줄. */
function crownWall(m, f, u0, u1) {
  if (!m.fine) { m.leaf(f, rect(u0, u1, crownLow, crownHigh, 0), '#9a9080', matte); return; }
  const n = Math.round((u1 - u0) / 1.5) || 1, k = 3, cw = (u1 - u0) / n, rh = (crownHigh - crownLow) / k, rand = seeded(Math.round(f.L * 7) + 3);
  m.leaf(f, rect(u0, u1, crownLow, crownHigh, 0), '#5c554b', matte);
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) m.leaf(f, rect(u0 + cw * i + .03, u0 + cw * (i + 1) - .03, crownLow + rh * j + .03, crownLow + rh * (j + 1) - .03, .02), mix('#a29889', '#938a7b', rand() * .5), matte);
}

export function thePlaza(lib, place = {}) {
  const m = new Mason(lib, place), deepTone = (kind, color, wear, dirt) => ({ ...m.finish(kind, color, wear, dirt), tint: lib.tintFor(kind, color, .02, 4) });
  const tile = deepTone('mosaic', '#304d43', .1, .2), rib = deepTone('louver', '#40383b', .1, .2), dark = deepTone('metal-cassette', '#4a4a4b', .15, .25), brick = deepTone('tile', '#463d40', .15, .3), slope = m.finish('metal-roof', '#a1938a', .2, .3);
  const beige = m.finish('stucco', '#b3a998', .2, .35), ledge = m.finish('metal-cassette', '#b8b0a4', .2, .35), blank = m.finish('concrete', '#857f76', .3, .45), deck = m.finish('concrete', '#8b8b86', .3, .4), pale = m.finish('concrete', '#c4c2ba', .3, .4), warm = m.finish('stone-large', '#a2988a', .2, .3);
  const T = sides(tower).slice(0, 6), out = inset(tower, -.45), G = sides(inset(tower, .9)).slice(0, 6), C = sides(crown), edge = [...podium, [84, -12], [10, -20]], P = sides(edge).slice(0, 7), outer = inset(edge, -.12), V = sides(inset(crown, 1.2)).slice(0, 5);

  // 객실 벽과 그 아래의 매끈한 띠.
  T.forEach((f, i) => { rooms(m, f, cells[i], 11 + i * 7); plain(m, f, 0, f.L, bandA[1] - .05, roomLow, beige); });
  // 뒷면과 서쪽 옆면은 창을 내지 않은 벽이다(사진 없음).
  sides(tower).slice(6).forEach(f => plain(m, f, 0, f.L, foot, crownHigh, blank));

  // 저층부: 초록 띠 둘(A, B)과 그 사이의 들어간 유리.
  for (const [start, end] of [bandA, bandB]) band(m, out, 6, start, end, 1.4, tile);
  G.forEach((f, i) => {
    const west = i > 3, o = { spandrel: 0, seed: i + 3, room: 2 };
    if (west) glazed(m, f, 0, f.L, bandB[1], bandA[0], { ...o, bay: 1.3, rows: 1, tones: ['#b3afa6', '#aaa69d', '#bbb7ae'], frame: '#6f6b64', finish: { rough: .5, metal: .15, glow: -.3 } });
    else glazed(m, f, 0, f.L, bandB[1], bandA[0], { ...o, bay: 3.9, rows: 1, tones: m.fine ? ['#59626a', '#4c555b', '#30363a'] : ['#42494f', '#383f44', '#23282b'], frame: '#2a2c2d' });
    glazed(m, f, 0, f.L, deckTop - .6, bandB[0], { ...o, bay: west ? 2 : 3.9, rows: 1, tones: west ? ['#5a3b33', '#4a3632', '#3a3230'] : ['#4a5256', '#3b4246', '#565e60'], frame: '#2a2727' });
  });
  // 광장 쪽으로 나온 2층과 3층 정원의 난간: 초록 띠 둘 사이에 둥근 구멍이 난 벽.
  const kinds = ['end', 'east', 'front', 'turn', 'west'], garden = [...podium.slice(0, 7), [82.69, -2.19], ...tower.slice(1, 5).reverse()];
  band(m, outer, 7, soffit, holeLow, .6, tile);
  band(m, outer, 7, holeHigh, deckTop, .55, tile);
  P.forEach((f, i) => { if (i < 5) pebbles(m, f, holes[kinds[i]], beige, i === 2 ? 1.04 : 1); else plain(m, f, 0, f.L, holeLow, holeHigh, beige); });
  m.floor(garden, deckTop - .6, deck);
  if (m.fine) {
    const rand = seeded(41), f = P[2]; for (const g of [P[1], P[2], P[3], P[4]]) block(m, g, 0, g.L, deckTop - .6, deckTop, -.46, -.45, '#6a5a48', matte, 'f');
    for (let i = 0; i < 3; i++) for (let u = 1.6 + i * .7; u < 47; ) { const long = 1.6 + rand() * 3, a = -1.1 - i * 1.55, thick = .5 + rand() * .5, h = .35 + rand() * .55; block(m, f, u, u + long, deckTop - .6, deckTop - .6 + h, a - thick, a, ['#4f6a3c', '#5a7542', '#455e35', '#667f4b'][Math.floor(rand() * 4)], { rough: .95 }, 'flrt'); u += long + .5 + rand() * 1.8; }
  }

  // 처마 천장은 초록 띠 아랫면에서 45㎜ 위에 있고, 하부 석재는 유리문과 바닥선에서 맞닿는다.
  // 1층: 처마 밑의 찻길, 초록 기둥 여섯, 안쪽 유리벽, 동쪽 벽돌 덩이, 서쪽 어두운 유리와 돌기둥.
  const L = T[2], lamp = { rough: .7, glow: -.55 };
  for (const q of [[podium[1], podium[2], tower[2]], [podium[2], podium[3], tower[3], tower[2]], [podium[3], podium[4], tower[4], tower[3]], [podium[4], podium[5], tower[5], tower[4]]]) { const p = q.map(([x, z]) => m.place([x, soffit + .045, z])); m.parts.flat(p.slice(2).flatMap((_, i) => [...p[0], ...p[i + 2], ...p[i + 1]]), '#cbbfa8', lamp); }
  if (m.fine) shopfront(m, L, 4.5, L.L, 0, soffit, { bay: 3.4, plane: -.6, door: [22, 30], seed: 5, tones: ['#5b4a38', '#6b563f', '#4d4236'], bar: 2.8 }); else m.leaf(L, rect(0, L.L, 0, soffit, -.6), '#5b4a38', { rough: .3, glow: -.6 });
  m.sheet(L, rect(0, L.L, foot, 0, -.6), warm, [0, 0, 1]);
  for (const [p, q] of [[[60.9, -10.4], [65.2, -9.3]], [[65.2, -9.3], [70, -4.7]]]) { const f = wall(p, q); shopfront(m, f, 0, f.L, 0, soffit, { bay: 2.4, plane: 0, seed: 8, tones: ['#5b4a38', '#4d4236'] }); m.sheet(f, rect(0, f.L, foot, 0, 0), warm, [0, 0, 1]); }
  for (const u of [.6, 8.5, 24.5, 32.6, 40.7, 47.2]) { const p = m.on(P[2], u, 0, -1.3); m.box(p[0] - .55, p[0] + .55, foot, soffit, p[2] - .55, p[2] + .55, tile, m.fine ? 'fblr' : 'fl'); }
  const low = [[3.1, -23], [7.1, -15.4], [11.4, -14.9], [11.4, -17]]; sides(low).slice(0, 3).forEach((f, i) => { plain(m, f, 0, f.L, foot, soffit, brick); if (m.fine && i === 1) for (let u = .3; u < f.L - .2; u += .32) block(m, f, u, u + .09, .3, soffit - .2, 0, .12, '#1f1c1d', matte, 'fr'); });
  shopfront(m, P[4], .4, P[4].L - 1.2, 0, soffit, { bay: 2.4, plane: -.9, seed: 9, tones: ['#2b3033', '#33393c', '#262a2d'], door: [6] }); m.sheet(P[4], rect(0, P[4].L, foot, 0, -.9), warm, [0, 0, 1]);
  m.slab(P[4], P[4].L - 1.2, P[4].L, foot, soffit, -.9, 0, warm, 'fl'); for (const f of P.slice(5)) plain(m, f, 0, f.L, foot, soffit, warm);

  // 처마(라운지 앞 난간), 들어간 라운지 유리, 간판 띠.
  const balcony = inset(tower, -.3);
  band(m, balcony, 6, roomHigh, sill, 2.2, ledge);
  if (m.fine) for (const f of sides(balcony).slice(0, 6)) { for (let u = 1.3; u < f.L - .3; u += 1.3) m.leaf(f, rect(u - .015, u + .015, roomHigh, sill, .012), '#8a837a', matte); }
  V.forEach((f, i) => glazed(m, f, 0, f.L, sill, crownLow, { bay: 3.9, rows: 1, spandrel: 0, tones: ['#272c2f', '#30363a', '#22272a'], frame: '#4d483f', line: .14, seed: 21 + i, room: 1 }));
  C.slice(1, 4).forEach(f => crownWall(m, f, 0, f.L));
  band(m, crown, 5, crownLow, crownLow, 1.4, dark, true);
  for (const [f, a, b, s] of [[C[0], 0, C[0].L - 1.2, 'fr'], [C[4], 1.2, C[4].L, 'fl']]) { plain(m, f, 0, f.L, crownLow, crownHigh, dark); m.slab(f, a, b, sill - .1, crownLow, -1.3, 0, dark, s); }
  // 객실 벽과 끝 탑 사이를 막는 벽.
  for (const [p, q] of [[[3.4, -24.3], [6, -24.3]], [[83.2, -4.9], [86.2, -3.5]]]) { const f = wall(p, q); plain(m, f, 0, f.L, foot, 81, dark); }
  // 간판 글자는 은회색 금속이 한 자씩 띄워져 있고 뒤판에 그늘이 진다. 자리는 사진에서 잰 띠의 왼쪽 끝부터의 거리(m).
  const sign = C[1]; if (m.fine) for (const [c, u] of [['T', 1.8], ['H', 6], ['E', 10], ['P', 16.5], ['L', 20.5], ['A', 24.5], ['Z', 28.4], ['A', 32.4]]) { letters(m, sign, c, u - .49, 79.63, .06, 1.6, '#24211d', { thick: .15, finish: matte }); letters(m, sign, c, u - .55, 79.7, .125, 1.6, '#bdbbb8', { thick: .13, finish: { rough: .45, metal: .3, glow: -1.1 } }); }
  else m.leaf(sign, rect(1.3, 33, 80.2, 80.9, .06), '#7a6d58', { rough: .5, glow: -.3 });

  // 양 끝의 어두운 골판 탑 셋.
  const shaft = (ring, y0, y1, stone = rib) => { sides(ring).forEach(f => plain(m, f, 0, f.L, y0, y1, stone)); if (m.fine) roof(m, ring, y1 - .5, y1, stone, deck, .3); else m.floor(ring, y1, deck); };
  shaft([[0, -25.6], [3.4, -24.1], [3.7, -32], [.7, -32.1]], foot, 84.5);
  shaft([[92.7, -7.2], [95.2, -12.9], [91.9, -14.5], [89.4, -8.7]], foot, 84.8);
  shaft([[85.7, -3.3], [87.4, -2.1], [91.2, -6.5], [89.5, -7.8]], foot, 77.8);
  shaft([[86.6, -2.75], [87.4, -2.1], [91.2, -6.5], [90.3, -7.2]], 77.8, 81.4, m.finish('stucco', '#8f8a82', .2, .3));

  // 옥상: 헬기장, 앞이 비스듬한 기계실 지붕과 그 뒤 설비 칸, 굴뚝, 서쪽 옥상의 실외기.
  roof(m, crown, 81.2, crownHigh, ledge, pale, .5); helipad(m, 18.9, -22.4, 81.2, 10.6, { turn: .1 });
  const a = [30.2, -16.4], b = [62.5, -13.1], c = [64.2, -18.5], d = [31.2, -21.5], e = [63.6, -25.4], g = [30.9, -28.2];
  m.poly([[a[0], 81.2, a[1]], [b[0], 81.2, b[1]], [c[0], ridge, c[1]], [d[0], ridge, d[1]]], slope, [0, 1, 1]);
  m.poly([[a[0], 81.2, a[1]], [d[0], ridge, d[1]], [d[0], 81.2, d[1]]], slope, [-1, 0, 0]); m.poly([[b[0], 81.2, b[1]], [c[0], ridge, c[1]], [c[0], 81.2, c[1]]], slope, [1, 0, 0]);
  for (const [p, q] of [[c, e], [e, g], [g, d]]) { const f = wall(p, q); plain(m, f, 0, f.L, 81.2, ridge - .4, dark); }
  if (m.fine) roof(m, [d, c, e, g], 83, ridge - .4, dark, deck, .4);
  else m.floor([d, c, e, g], 83, deck);
  crate(m, 53.6, 62.8, 83, 86.4, -24.9, -20.4, '#5d5a55', matte, '#6a665f'); crate(m, 57.4, 59.8, 86.4, 91.5, -24.6, -22.6, '#6b5850', matte, '#2b2725');
  if (m.fine) { chillers(m, 32.2, 37.7, -27.4, -22.6, 83, 2.9); chillers(m, 39.9, 44.4, -26.8, -21.6, 83, 2.9); chillers(m, 47.4, 52.2, -26.2, -21.2, 83, 2.9); crate(m, 10.4, 15.4, 81.2, 83.4, -30.6, -28.9, '#d5d4ce', matte); for (const [x, z] of [[67.4, -19.9], [69.9, -18.9], [76.8, -17.2]]) chillers(m, x - 1, x + 1, z - 1, z + 1, 81.2, 1.6, 2); }
  return m.build('더플라자');
}
