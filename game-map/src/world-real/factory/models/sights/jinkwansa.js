// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#진관사)
// 진관사의 전각 여덟. 전각마다 정면 사진에서 카메라와 함께 칸 너비, 기둥과 처마와 용마루 높이를 재어 옮겼다.
import { Mason, face } from '../mason.js';
import { ball, spun, turned } from './round-parts.js';
import { bare, hoop, threeJewels } from './temple-carved.js';
import { hall } from './temple-hall.js';

const none = { eaves: null }, paint = { rough: .7, metal: 0 };
/** 진관사 단청: 짙은 뇌록 바탕에 붉은 기둥, 흰 바탕에 붉은 꽃을 그린 서까래 마구리. */
const jinkwan = { post: '#6f2b28', board: '#5c2523', green: '#2f6a5b', beam: '#356257', red: '#7d463a', arm: '#3c6d7f', rafter: '#2f7261', rafterEnd: '#d39a84', eave: '#1f4338', soffit: '#23493e', panel: '#24463d', door: '#3f8a72', lattice: '#8fae9f', paper: '#d5d8d2', transom: '#44528f', white: '#b9b89f', yellow: '#a58d4c' };
const crown = [[.1, '#e6ddc8'], [.2, '#2f8f7c'], [.08, '#c9774a']], motif = ['#c4663f', '#5aa78d'];
/** 벽에 걸린 불화의 어림: 둥근 테 안의 산수. */
const picture = ({ quad }, m, f, x0, x1, y0, y1, w, seed) => { const p = (u, y, d) => m.on(f, x0 + (x1 - x0) * u, y0 + (y1 - y0) * y, w + d), at = .35 + Math.abs(seed % 4) * .1; for (const [a, b, h, hue, d] of [[0, 1, .16, '#6f7a6c', .008], [at - .3, at + .1, .5, '#7b817c', 0], [at, at + .4, .36, '#a08f78', .004]]) quad(p(Math.max(0, a), .03, d), p(Math.min(1, b), .03, d), p(Math.min(1, b - .08), h, d), p(Math.max(0, a + .08), h, d), hue, paint); quad(p(at + .02, .1, .012), p(at + .14, .1, .012), p(at + .12, .55, .012), p(at + .04, .55, .012), '#5a4038', paint); };
/** 네 짝이나 두 짝의 빗살문 한 칸. */
const doors = (leaves, over = .36, type = 'cross') => ({ type, leaves, over });

/** 계단 앞에 세우는 석등: 연꽃 받침, 기둥, 불집, 지붕돌, 다섯 단의 머리 장식. */
function stoneLantern(m, x, y, z, stone) {
  const n = m.fine ? 10 : 4, tier = profile => turned(m, [x, z], profile.map(([r, h]) => [r, y + h]), n, stone, none);
  tier(m.fine ? [[.5, -.6], [.5, .06], [.46, .16], [.24, .3], [.16, .34], [.15, .98], [.3, 1.06], [.36, 1.1], [.36, 1.2], [0, 1.2]] : [[.5, -.6], [.46, .16], [.16, .34], [.15, 1], [.36, 1.1], [0, 1.2]]);
  if (m.fine) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.box(x + a * .13 - .045, x + a * .13 + .045, y + 1.2, y + 1.56, z + b * .13 - .045, z + b * .13 + .045, stone, 'fblr', none); else m.box(x - .15, x + .15, y + 1.2, y + 1.56, z - .15, z + .15, stone, 'fblr', none);
  tier([[.2, 1.55], [.5, 1.6], [.47, 1.7], [.2, 1.8], [.1, 1.84]]); tier(m.fine ? [[.12, 1.84], [.2, 1.9], [.12, 1.97], [.1, 2.04], [.25, 2.1], [.23, 2.16], [.1, 2.2], [.17, 2.28], [.1, 2.36], [.17, 2.44], [.1, 2.54], [.13, 2.66], [0, 2.84]] : [[.16, 1.84], [.2, 2.14], [0, 2.84]]);
}

/** 대웅전: 정면 5칸, 측면 3칸, 3출목 다포, 겹처마 팔작의 푸른 기와집. */
export function jinkwansaDaeungjeon(lib, options) {
  const m = new Mason(lib, options), sink = .6, wall = { type: 'panels', rows: [{ y: [.18, 1.25], hue: '#6d2b27' }, { y: [1.38, 2.08], hue: '#b9bdb4', frame: '#5d4a48', mark: picture }, { y: [2.24, 2.96], hue: '#b9bdb4', frame: '#4c5fa6', mark: picture }] };
  hall(m, {
    front: [2.43, 2.43, 2.43, 2.43, 2.43], side: [2.33, 2.33, 2.33], base: { h: .61, sink, low: 1.8, out: [1.5, 1.93, 1.5, 1.93], color: '#b8a48c', cap: '#b5b0a5', stairs: [{ at: 0, u: 0, width: 1.9, deep: .25 }] },
    post: { tall: 3.36, r: .19, stone: .3, crown: [[.26, '#2f9a83'], [.06, '#c9774a']], verse: [.4, 3.02] }, tie: .62, bracket: { steps: 3, step: .36, rise: .323, between: [1, 1, 1], arm: [.3, .42], tongue: .08, motif },
    roof: { kind: 'paljak', out: 2.62, rise: 2.72, drop: .67, ridge: 5.95, hip: .41, curl: .78, crestTall: .55, saddle: .43, rafter: .36, tile: '#456b8c', crest: '#3d566c', gable: { color: '#7d322d' } },
    doors: [doors(2, .38), [doors(2, .75), bare(wall), bare(wall)], { type: 'panels', rows: [{ y: [.2, 1.5], hue: '#b98a72', frame: '#7d3b33' }, { y: [1.62, 3.2], hue: '#b98a72', frame: '#7d3b33' }] }, [wall, wall, doors(2, .75)]],
    sign: { text: '殿雄大', y: 4.89, w: 1.05, width: 1.86, height: .72, lean: .36, size: .46, pitch: .24, thick: .15, edge: .12, frame: '#7c3a2c', board: '#17181a', ink: '#e6ad2c' },
    color: { ...jinkwan, lowPanel: '#a8627b', lowTall: .17 },
  });
  // 마당의 석등 한 쌍과 그 사이의 배례석
  const stone = m.finish('stone', '#cfc9bc', .3, .45), y = -sink, z = 7.73; for (const x of [-2.18, 2.18]) stoneLantern(m, x, y, z, stone);
  m.box(-.72, .72, y + .7, y + .84, z - .35, z + .35, stone, 'fblrtu', none); m.box(-.5, .5, y + .22, y + .7, z - .25, z + .25, stone, 'fblr', none); m.box(-.6, .6, y - .6, y + .22, z - .3, z + .3, stone, 'fblrt', none); turned(m, [0, z], [[.17, y + .84], [.2, y + 1.05], [.17, y + 1.28], [0, y + 1.44]], m.fine ? 8 : 4, stone, { eaves: null, squash: .6 });
  return m.build('진관사 대웅전');
}

/** 명부전: 정면 3칸, 측면 2칸, 3출목 다포, 겹처마 팔작. 가운데 칸이 넓고 옆 칸은 세 짝 문이다. */
export function jinkwansaMyeongbujeon(lib, options) {
  const m = new Mason(lib, options), brown = { type: 'panels', rows: [{ y: [.2, 1.2], hue: '#a8703f', frame: '#5c2523' }, { y: [1.32, 2.75], hue: '#a8703f', frame: '#5c2523' }] };
  hall(m, {
    front: [2.76, 3.72, 2.76], side: [2.84, 2.84], base: { h: .72, sink: .8, low: 1.6, out: [1.8, 1.18, 1.3, 1.18], color: '#b5a48c', cap: '#c3bcae', stairs: [{ at: 0, u: 0, width: 3, deep: .27 }] },
    post: { tall: 3, r: .19, stone: .26, crown, verse: [.2, 2.5] }, tie: .55, bracket: { steps: 3, step: .33, rise: .343, between: [1, 2, 1], arm: [.28, .4], tongue: .075, motif },
    roof: { kind: 'paljak', out: 2.65, rise: 1.75, drop: .6, ridge: 4.1, hip: .45, curl: .55, crestTall: .42, saddle: .33, rafter: .35, tile: '#2f7285', crest: '#38545c', gable: { color: '#6d2c2a', emblem: (at, mm, f, y, r) => hoop(at, mm, f, y, r, .09, '#3a4f9c', '#8f7a3e'), r: .42, at: .42 } },
    doors: [[doors(3), doors(4), doors(3)], brown, brown],
    sign: { text: '殿府冥', y: 4.54, w: .8, width: 1.3, height: .5, lean: .36, size: .34, pitch: .2, thick: .14, edge: .1, frame: '#8a4636', board: '#1b1816', ink: '#e2a833' },
    color: { ...jinkwan, surround: [[.07, '#c06a7a'], [.05, '#6b78b8']], lowPanel: '#a8627b', lowMotif: ['#d9b6c0', '#7d3b4f'], lowTall: .2, door: '#2f8f7c' },
  });
  return m.build('진관사 명부전');
}

/** 나한전: 정면 3칸, 측면 1칸, 맞배지붕. 옆벽 위에 벽화 넉 장을 걸고 아래는 살구색 벽이다. */
export function jinkwansaNahanjeon(lib, options) {
  const m = new Mason(lib, options);
  const mountain = ({ quad }, mm, f, x0, x1, y0, y1, w, seed) => { const p = (u, y) => mm.on(f, x0 + (x1 - x0) * u, y0 + (y1 - y0) * y, w), tone = ['#8b8f88', '#a39a86', '#5d6f78'], shift = Math.abs(seed % 5) * .09; for (let i = 0; i < 3; i++) { const c = (.2 + i * .3 + shift) % .8 + .1; quad(p(Math.max(0, c - .18), .04), p(Math.min(1, c + .18), .04), p(Math.min(1, c + .06), .4 + i * .08), p(Math.max(0, c - .06), .44 + i * .08), tone[i], paint); } const c = .5 + (seed % 3) * .1; quad(p(c - .05, .12), p(c + .05, .12), p(c + .035, .6), p(c - .035, .6), '#d9d4c6', paint); };
  const side = { type: 'panels', rows: [{ y: [.2, 1.62], hue: '#c9714f' }, { y: [1.75, 2.4], n: 2, hue: '#3b434b', frame: '#3a50b4', mark: mountain }, { y: [2.6, 3.24], n: 2, hue: '#3b434b', frame: '#3a50b4', mark: mountain }] };
  hall(m, {
    front: [2.38, 2.68, 2.38], side: [4.62], base: { h: .24, sink: .2, low: 1.3, out: [.59, .5, .5, .5], color: '#9c9488', cap: '#a8a195' },
    post: { tall: 3.02, r: .18, stone: .24, crown: [[.5, '#2f7f70'], [.08, '#c9774a']], verse: [.2, 2.4] }, tie: .5, bracket: { steps: 1, step: .42, rise: .11, between: [0, 0], arm: [.5, .5], tongue: .08, motif },
    roof: { kind: 'matbae', out: 1.74, over: 1.38, rise: 1.1, drop: .38, curl: .24, crestTall: .34, saddle: .1, slim: .8, rafter: .34, tile: '#3f6483', crest: '#3d566c', gable: { color: '#3c5a50' } },
    doors: [doors(2, .3), side, { type: 'panels', rows: [{ y: [.2, 1.62], hue: '#c9714f' }, { y: [1.75, 2.9], hue: '#c9714f' }] }, bare(side)],
    sign: { text: '殿漢羅', y: 3.31, w: 1.05, width: 1.16, height: .42, lean: .22, size: .32, pitch: .12, thick: .15, edge: .06, frame: '#3f4a48', board: '#191a1b', ink: '#c9973f' },
    color: { ...jinkwan, door: '#3f7f4c', lattice: '#5f8f66', paper: '#cfd0c9', transom: '#4b2426', transomBar: '#4f9f84', surround: [[.09, '#7f8fd0'], [.07, '#c94f33']], lowPanel: '#3f7f4c', lowMotif: ['#8f9f98', '#b5503f'], lowTall: .24, board: '#6a2724', red: '#4d5a4a' },
  });
  return m.build('진관사 나한전');
}

/** 홍제루: 정면 3칸, 측면 2칸의 맞배 누각. 마당 쪽에 붉은 난간을 두른 마루가 있고 칸마다 네 짝 빗살문을 달았다. */
export function jinkwansaHongjeru(lib, options) {
  const m = new Mason(lib, options), { fine } = m, W = 3.66, deep = 1, red = '#7f2b29', wall = { type: 'panels', rows: [{ y: [.15, 1.1], hue: '#b9735a' }, { y: [1.22, 2.4], hue: '#b9735a' }] };
  hall(m, {
    front: [4.12, 4.12, 4.12], side: [3.66, 3.66], base: { h: .68, low: 1.9, out: [deep, .15, .15, .15], kind: 'wood', color: '#5b2321', cap: '#6d2a27' },
    post: { tall: 2.55, r: .19, stone: .06, crown, verse: [.1, 2.2] }, tie: .6, bracket: { steps: 2, step: .34, rise: .305, between: [0, 0], arm: [.45, .6], tongue: .085, motif },
    roof: { kind: 'matbae', out: 1.79, over: 1.82, rise: 2.57, drop: .54, curl: .34, crestTall: .45, saddle: .42, rafter: .36, tile: '#2f8390', crest: '#2f4f58', gable: { color: '#33604f' } },
    doors: [doors(4, .42), wall, wall],
    sign: { text: '樓濟弘', y: 4.08, w: .75, width: 2.02, height: .5, lean: .2, size: .4, pitch: .4, thick: .14, edge: .1, frame: '#6d2c28', board: '#191819', ink: '#e0ac2f' },
    color: { ...jinkwan, door: '#3d7564', paper: '#a5b3a9', lattice: '#6a9080', lowPanel: '#3d7564', lowMotif: ['#c9b8d0', '#4f5fae', '#d9d3c4'], lowTall: .17, transom: '#5560a8', surround: [[.05, '#8a2f2c']] },
  });
  // 마루 난간: 하엽이 달린 동자기둥 위의 둥근 난간대. 가운데 칸은 드나드는 자리라 비웠다.
  const f = face(0, W + deep - .08, 0, 1); for (const [a, b] of [[-6.2, -.9], [.9, 6.2]]) { for (const y of fine ? [.8, .98, 1.16] : [1.16]) m.bar(f, (a + b) / 2, y, 0, [b - a, y > 1.1 ? .07 : .04, .06], red, paint); const n = Math.round((b - a) / (fine ? .66 : 2.6)); for (let i = 0; i <= n; i++) m.bar(f, a + (b - a) * i / n, .92, 0, [.07, .48, .07], red, paint); }
  return m.build('진관사 홍제루');
}

/** 동정각: 한 칸 네모 종각. 높은 돌기단 위에 붉은 살창을 두르고 모임지붕 꼭대기에 돌 절병통을 얹었다. */
export function jinkwansaDongjeonggak(lib, options) {
  const m = new Mason(lib, options), { fine } = m, base = 1.15, half = 1.54, edge = half + 1.1, slats = { type: 'slats', rails: [.42, 1.6], tip: 1.72, gap: .23 };
  const { top } = hall(m, {
    front: [half * 2], side: [half * 2], base: { h: base, low: .9, out: 1.1, kind: 'stone-rough', color: '#c4baa9', cap: '#cfc8ba', stairs: [{ at: 0, u: 0, width: 1.58, deep: .3 }] },
    post: { tall: 2.15, r: .15, stone: .22, crown: [[.12, '#2f9a83'], [.05, '#c9774a']], verse: [.32, 1.98] }, tie: .45, bracket: { steps: 3, step: .28, rise: .29, between: [2], arm: [.2, .28], tongue: .06, motif: ['#2b3f3a', '#1d2a28'] },
    roof: { kind: 'moim', out: 1.71, rise: 1.26, drop: .5, curl: .42, sweep: 2.6, slim: .8, rafter: .3, tile: '#5b6064', finial: [[.2, .4], [.29, .46], [.27, .59], [.15, .63], [.25, .7], [.24, .82], [.12, .87], [.2, .93], [.16, 1.05], [.02, 1.16]], finialColor: '#bcb7ab' },
    doors: [{ ...slats, door: .82 }, slats, slats, slats],
    sign: { text: '閣靜動', y: 3.89, w: .78, width: 1.12, height: .36, lean: .3, size: .27, pitch: .3, thick: .14, edge: .08, frame: '#7f3328', board: '#1c1a19', ink: '#e8b73a' },
    color: { ...jinkwan, board: '#6d2320', post: '#6d2623', beam: '#3f6f62' },
  });
  spun(m, [0, 0], [[.62, top - .16], [.56, top + .06], [.36, top + .16], [.33, top + .32], [.21, top + .41]], fine ? 12 : 5, '#474b4e', { rough: .8 }); // 절병통을 받치는 기와
  // 살 위의 낙양각과 안에 매단 종
  for (const f of [face(0, half, 0, 1), face(half, 0, 1, 0), face(0, -half, 0, -1), face(-half, 0, -1, 0)]) if (fine) for (let i = 0; i < 9; i++) { const u = -1.2 + i * .3, h = [.42, .26, .17, .14, .18, .14, .17, .26, .42][i]; m.bar(f, u, base + 2.15 - h / 2, 0, [.29, h, .05], i % 2 ? '#7a6a58' : '#6b7663', paint); }
  spun(m, [0, 0], fine ? [[.44, 1.75], [.47, 1.86], [.44, 2.1], [.4, 2.6], [.3, 2.84], [0, 2.92]] : [[.45, 1.75], [.4, 2.6], [0, 2.92]], fine ? 14 : 5, '#5e6a5c', { rough: .55, metal: .5 });
  // 계단 위아래의 연꽃 머리 돌기둥 넷과 기단 가장자리의 돌
  const stone = m.finish('stone', '#cdc5b6', .3, .45); for (const x of [-.98, .98]) for (const [z, y, h] of [[edge + .02, base - .1, .52], [edge + 1.86, -.3, .92]]) { m.box(x - .17, x + .17, y, y + h, z - .17, z + .17, stone, 'fblrt', none); turned(m, [x, z], fine ? [[.13, y + h], [.19, y + h + .06], [.17, y + h + .12], ...ball(y + h + .27, .19, -45, 80, 5), [0, y + h + .47]] : [[.18, y + h], [.18, y + h + .3], [0, y + h + .46]], fine ? 10 : 4, stone, none); }
  return m.build('진관사 동정각');
}

/** 산신을 모신 작은 전각의 옆과 뒤: 아래는 네모난 돌을 쌓고 위는 붉은 널이다. */
const rubble = { type: 'stonewall', tall: 1.62, stone: 'stone-rough', hue: '#d8cdbd', above: '#5c2523' };
const small = { ...jinkwan, door: '#3f9c8b', lattice: '#58aa99', paper: '#c9cdc6', beam: '#2f6a5b', lowPanel: '#2f5f7a', lowMotif: ['#8fc0c4', '#c9973f', '#8a3c33'], lowTall: .2, surround: [[.05, '#5f74b4'], [.06, '#b8693c']], strap: { gap: .07, bands: [[0, .2], [.42, .62], [.84, 1]], rungs: 4 } };

/** 독성전: 한 칸짜리 맞배. 네 짝 띠살문을 달았다. */
export function jinkwansaDokseongjeon(lib, options) {
  const m = new Mason(lib, options);
  hall(m, {
    front: [2.44], side: [2.24], base: { h: .25, sink: .3, low: 1.2, out: [.75, .4, .3, .4], color: '#a89a88', cap: '#b3a893' }, post: { tall: 2.18, r: .14, stone: .2, crown: [[.3, '#2f7f70']], verse: [.6, 1.9] }, tie: .4,
    bracket: { steps: 0, step: .3, rise: .2 }, roof: { kind: 'matbae', out: 1.1, over: .5, rise: .44, drop: .3, curl: .08, crestTall: .24, saddle: .1, slim: .6, rafter: .26, tile: '#5b6166', gable: { color: '#5c2523' } },
    doors: [doors(4, .16, 'strap'), rubble, rubble], sign: { text: '殿聖獨', y: 2.5, w: .6, width: .72, height: .22, lean: .3, size: .18, pitch: .16, thick: .14, edge: .04, frame: '#3a2a22', board: '#1d1a18', ink: '#d9a63a' }, color: { ...small, transom: '#33456f' },
  });
  return m.build('진관사 독성전');
}

/** 칠성각: 정면 3칸, 측면 1칸 맞배. 가운데 칸은 네 짝, 옆 칸은 두 짝 띠살문이다. 현판은 사진에 나오지 않아 달지 않았다. */
export function jinkwansaChilseonggak(lib, options) {
  const m = new Mason(lib, options), door = n => doors(n, .12, 'strap');
  hall(m, {
    front: [1.27, 2, 1.27], side: [3.36], base: { h: .52, sink: .25, low: 1.3, tiers: 2, tread: .4, out: [.75, .5, .4, .5], color: '#a89a88', cap: '#b3a893' }, post: { tall: 1.9, r: .13, stone: .14, crown: [[.26, '#2f7f70']], verse: [.25, 1.72] }, tie: .36,
    bracket: { steps: 0, step: .3, rise: .2 }, roof: { kind: 'matbae', out: 1.1, over: .58, rise: .85, drop: .3, curl: .12, crestTall: .26, saddle: .14, slim: .6, rafter: .26, tile: '#5b6166', gable: { color: '#5c2523' } },
    doors: [[door(2), door(4), door(2)], { ...rubble, tall: 1.25, above: '#8a6a55' }, { ...rubble, tall: 1.25 }], color: small,
  });
  return m.build('진관사 칠성각');
}

/** 적묵당: 정면 3칸, 측면 2칸, 검은 기와의 팔작. 합각에 흰 삼보륜을 그렸다. */
export function jinkwansaJeokmukdang(lib, options) {
  const m = new Mason(lib, options), skin = '#c98a6d', wood = '#a8713f', grille = ({ quad }, mm, f, x0, x1, y0, y1, w) => { for (let i = 1; i < 14; i++) { const x = x0 + (x1 - x0) * i / 14; quad(mm.on(f, x - .02, y0, w), mm.on(f, x + .02, y0, w), mm.on(f, x + .02, y1, w), mm.on(f, x - .02, y1, w), '#7d5138', paint); } }, pane = ({ quad }, mm, f, x0, x1, y0, y1, w) => { for (const [a, b, c, d] of [[.46, .54, 0, 1], [0, 1, .3, .35], [0, 1, .65, .7]]) quad(mm.on(f, x0 + (x1 - x0) * a, y0 + (y1 - y0) * c, w), mm.on(f, x0 + (x1 - x0) * b, y0 + (y1 - y0) * c, w), mm.on(f, x0 + (x1 - x0) * b, y0 + (y1 - y0) * d, w), mm.on(f, x0 + (x1 - x0) * a, y0 + (y1 - y0) * d, w), '#5b3428', paint); };
  const top = { y: [2.2, 2.68], hue: '#4a2a22', frame: '#7d3b30', mark: grille }, bay = { type: 'panels', rows: [{ x: [.24, .76], y: [.14, 2.1], n: 2, hue: wood }, { x: [0, .22], y: [.8, 2.02], hue: '#b9c4bd', frame: '#6d3a2c', mark: pane }, { x: [.78, 1], y: [.8, 2.02], hue: '#b9c4bd', frame: '#6d3a2c', mark: pane }, { x: [0, .22], y: [.14, .7], hue: '#8f4738' }, { x: [.78, 1], y: [.14, .7], hue: '#8f4738' }, top] };
  const wall = { type: 'panels', rows: [{ y: [.14, 1.32], hue: skin }, { y: [1.46, 2.68], hue: skin }] };
  hall(m, {
    front: [3.77, 3.7, 3.77], side: [3.3, 3.3], base: { h: .45, sink: .3, low: 1.5, tiers: 2, tread: .5, out: [.9, .7, .6, .7], color: '#8f9290', cap: '#a2a5a2' },
    post: { tall: 2.8, r: .19, stone: .2, crown: [[.12, '#e0a07c'], [.34, '#3a8a5f'], [.08, '#c9774a']] }, tie: .45, bracket: { steps: 1, step: .42, rise: .12, between: [0, 0], arm: [.4, .4], tongue: .08 },
    roof: { kind: 'paljak', out: 1.95, rise: 2.35, drop: .5, ridge: 5.05, hip: .4, curl: .55, crestTall: .52, saddle: .4, rafter: .36, tile: '#63686c', gable: { color: '#7a2a28', emblem: (at, mm, f, y, r) => (f.nx < 0 ? threeJewels(at, mm, f, y, r, '#e9e6dc', .06, '#3f8a72') : hoop(at, mm, f, y, r, r * .18, '#3f8a72')), r: .56, at: .36 } },
    doors: [[bay, bay, { type: 'panels', rows: [{ y: [.14, 2.06], hue: skin }, top] }], wall, wall],
    sign: { text: '堂默寂', y: 3.6, w: .5, width: 1.16, height: .36, lean: .2, size: .3, pitch: .22, thick: .15, edge: .06, frame: '#6d2422', board: '#1a1718', ink: '#e8e2c8' },
    color: { ...jinkwan, green: '#2f7a50', beam: '#3a8458', rafter: '#3f8a5a', rafterEnd: '#c98a68', soffit: '#2c5a40', eave: '#2a4a38', board: '#5e2220', post: '#6a201f' },
  });
  return m.build('진관사 적묵당');
}
