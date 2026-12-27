// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#개운사)
// 개운사의 대웅전, 미타전, 그리고 산령각·금륜전·천태각을 한 지붕에 둔 전각. 정면 사진에서 카메라와 함께 치수를 재어 옮겼다.
import { Mason, face } from '../mason.js';
import { ball, turned } from './round-parts.js';
import { dragon } from './temple-carved.js';
import { brush, hall } from './temple-hall.js';
import { flowers, lotusLeaf } from './temple-paint.js';

const none = { eaves: null }, paint = { rough: .7, metal: 0 };
const gaeun = { post: '#742a26', board: '#5e2a24', green: '#2f8068', beam: '#2f7a62', red: '#7a3f34', arm: '#2f8a6c', rafter: '#2f7f5e', rafterEnd: '#d08e80', eave: '#23463a', soffit: '#23463a', panel: '#2b5a49', white: '#a9b592', yellow: '#b0894a', inlay: '#2f5f8a', purlin: '#2f6a54' };
const crown = [[.34, '#2f8f78'], [.05, '#c9774a']], board = (...rows) => ({ type: 'panels', rows: rows.map(y => ({ y, hue: '#6a2c27' })) });

/** 대웅전: 정면 5칸, 4출목 다포, 겹처마 팔작. 높은 축대 위에 서고 가운데로 긴 돌계단이 오른다. */
export function gaeunsaDaeungjeon(lib, options) {
  const m = new Mason(lib, options), { fine } = m, sink = 3.2, W = 5.46, petal = flowers('#3f8f7a', ['#c98a3c', '#b9a552', '#4a76a0', '#a8503f', '#7fa58a']);
  const door = n => ({ type: 'panels', rows: [{ y: [.72, 2.42], n, hue: '#25483f', frame: '#2f8566', mark: petal }, { y: [.3, .72], n, hue: '#2c4a78', frame: '#2f8566', mark: lotusLeaf }, { x: [.07, .93], y: [2.66, 3.16], hue: '#3f5f3a', frame: '#7a3a2e' }, { x: [.12, .88], y: [3.26, 3.42], hue: '#a8842f' }] });
  hall(m, {
    front: [2.42, 3.45, 3.6, 3.45, 2.42], side: [2.42, 3.04, 3.04, 2.42], base: { h: .3, sink, low: 1.3, out: [2.1, 2.1, 1.8, 2.1], color: '#c2bcb0', cap: '#cfcabf', stairs: [{ at: 0, u: 0, width: 4.7, deep: .42 }] },
    post: { tall: 3.5, r: .24, stone: .14, crown, verse: [.3, 3.1] }, tie: .92, bracket: { steps: 4, step: .42, rise: .16, between: [1, 2, 2], arm: [.28, .4], tongue: .08, motif: ['#8a5530', '#c0853a'] },
    roof: { kind: 'paljak', out: 3.55, rise: 4.05, drop: .05, ridge: 7.3, hip: .4, curl: .72, crestTall: .62, saddle: .82, rafter: .36, tile: '#5a5e63', crest: '#45494d', gable: { color: '#6a2c27' }, belly: true },
    doors: [[door(2), door(4), door(4), door(4), door(2)], board([.3, 1.7], [1.85, 3.38]), board([.3, 1.7], [1.85, 3.38])],
    sign: { text: '殿雄大', y: 5.15, w: 2.02, width: 2.86, height: .84, lean: .3, size: .74, pitch: .14, thick: .19, edge: .13, frame: '#8a3f34', board: '#191512', ink: '#e8b85a' }, color: gaeun,
  });
  if (fine) { const at = brush(m); for (const x of [-1.8, 1.8]) dragon(at, m, face(x, W + .3, 0, 1), 4.62, .85, '#b9a89a'); at.flush(); }
  // 화단을 둔 아랫단과 다듬은 돌을 쌓은 축대
  const wall = m.finish('stone-large', '#c6b594', .35, .5), cap = m.finish('stone', '#cdc7bb', .3, .4), top = -.92, r = [-12.3, 12.3, 5.2, 11.2]; m.block(r, -3.6, r, top - .18, wall, 'flr'); const lip = [-12.4, 12.4, 5.2, 11.3]; m.block(lip, top - .18, lip, top, cap, fine ? 'flrtu' : 'flrt', none);
  // 계단 난간과 돌기둥 넷, 아래 두 기둥 위의 돌사자
  const stone = m.finish('stone', '#cbc6ba', .3, .45), foot = 15.4, head = W + 2.2, n = fine ? 8 : 4;
  for (const x of [-2.35, 2.35]) {
    m.box(x - .19, x + .19, -sink - .6, -sink + 1.35, foot - .2, foot + .2, stone, 'fblrt', none); m.box(x - .14, x + .14, .1, 1.1, head - .14, head + .14, stone, 'fblrt', none);
    turned(m, [x, foot], fine ? ball(-sink + 1.63, .27, -70, 90, 5) : [[.24, -sink + 1.35], [.24, -sink + 1.8], [0, -sink + 1.92]], n, stone, none); if (fine) turned(m, [x, foot + .12], ball(-sink + 1.92, .2, -80, 90, 4), n, stone, none);
    turned(m, [x, head], fine ? ball(1.28, .18, -70, 90, 4) : [[.16, 1.1], [0, 1.42]], n, stone, none);
    const f = face(x, 0, 1, 0), bar = (lift, half) => { for (const k of [-1, 1]) m.sheet(face(x + k * half, 0, k, 0), [[-k * head, .9 + lift - .16, 0], [-k * foot, -sink + 1.1 + lift - .16, 0], [-k * foot, -sink + 1.1 + lift, 0], [-k * head, .9 + lift, 0]], stone, [0, 0, 1]); m.sheet(f, [[-head, .9 + lift, -half], [-head, .9 + lift, half], [-foot, -sink + 1.1 + lift, half], [-foot, -sink + 1.1 + lift, -half]], stone, [0, 1, 0]); }; bar(0, .1);
  }
  // 축대 양 끝의 석등 한 쌍
  for (const x of [-11.1, 11.1]) { const y = top, z = 8.6, tier = p => turned(m, [x, z], p.map(([a, b]) => [a, y + b]), n, stone, none); m.box(x - .62, x + .62, y, y + .22, z - .62, z + .62, stone, 'fblrt', none); tier(fine ? [[.52, .22], [.5, .42], [.3, .6], [.2, .7], [.24, .9], [.18, 1.1], [.2, 1.24], [.44, 1.36], [.46, 1.48], [0, 1.48]] : [[.52, .22], [.2, .7], [.2, 1.24], [.46, 1.42], [0, 1.48]]); if (fine) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.box(x + a * .2 - .06, x + a * .2 + .06, y + 1.48, y + 1.92, z + b * .2 - .06, z + b * .2 + .06, stone, 'fblr', none); else m.box(x - .24, x + .24, y + 1.48, y + 1.92, z - .24, z + .24, stone, 'fblr', none); tier([[.3, 1.9], [.66, 1.98], [.6, 2.1], [.26, 2.28], [.12, 2.34]]); tier(fine ? [[.12, 2.34], [.24, 2.42], [.1, 2.5], [.2, 2.6], [.1, 2.7], [.14, 2.8], [0, 2.96]] : [[.2, 2.34], [0, 2.96]]); }
  return m.build('개운사 대웅전');
}

/** 문짝을 젖힌 칸: 바깥 두 짝은 흰 종이를 바른 안쪽이 보이고 가운데는 비어 어둡다. */
const opened = (frame, paper) => ({ type: 'panels', rows: [...[[.02, .25], [.75, .98]].flatMap(x => [{ x, y: [.98, 2.2], hue: paper, frame }, { x, y: [.5, .98], hue: frame }]), { x: [.255, .745], y: [.5, 2.2], hue: '#201917' }, { x: [.03, .97], y: [2.36, 2.48], hue: '#b39a5e' }, { x: [.02, .98], y: [2.54, 2.76], hue: '#4757a8' }] });

/** 미타전: 정면 3칸, 겹처마 맞배. 둥근 초석이 높고 기둥 위는 공포 없이 창방이 처마를 받는다. */
export function gaeunsaMitajeon(lib, options) {
  const m = new Mason(lib, options);
  hall(m, {
    front: [2.77, 2.76, 2.77], side: [2.16, 2.16], base: { h: .42, low: 2, out: [.62, .55, .5, .55], color: '#b5b0a5', cap: '#bdb8ad' }, post: { tall: 2.59, r: .17, stone: .28, round: true, crown, verse: [.42, 2.42] }, tie: .3, bracket: { steps: 0, step: .3, rise: .2 },
    roof: { kind: 'matbae', out: 1.7, over: 1.26, rise: 1.5, drop: .4, curl: .24, crestTall: .32, saddle: .58, slim: .8, rafter: .34, tile: '#5f6368', crest: '#45494d', gable: { color: '#742a26' } },
    doors: [{ type: 'strap', leaves: 4, over: .36 }, board([.36, 1.4], [1.52, 2.5]), board([.36, 1.4], [1.52, 2.5])],
    sign: { text: '殿陀弥', y: 3.04, w: .34, width: 1.24, height: .4, lean: .34, size: .36, pitch: .1, thick: .17, edge: .08, frame: '#8a3f3a', board: '#1a1614', ink: '#e0b45a' },
    color: { ...gaeun, door: '#1f9a88', lattice: '#23a08c', paper: '#c3c8c0', transom: '#a8925a', transomBar: '#8f7a48', surround: [[.09, '#2f7a5a']], lowPanel: '#1f9a88', lowMotif: ['#33508a', '#b8584a'], lowTall: .2, strap: { gap: .075, bands: [[0, .16], [.42, .58], [.84, 1]], rungs: 4 } },
  });
  return m.build('개운사 미타전');
}

/** 산령각·금륜전·천태각: 한 채의 세 칸에 현판을 하나씩 걸었다. */
export function gaeunsaSamseonggak(lib, options) {
  const m = new Mason(lib, options), sign = { y: 3.32, w: .4, width: .84, height: .34, lean: .5, size: .27, pitch: .1, thick: .17, edge: .06, frame: '#8a3f34', board: '#191512', ink: '#e8e4d8' };
  hall(m, {
    front: [2.58, 2.84, 2.58], side: [2.1, 2.1], base: { h: .4, low: 2.4, out: [1.3, .8, .6, .8], color: '#c0b098', cap: '#c4b8a4' }, post: { tall: 2.8, r: .16, stone: .31, round: true, crown, verse: [.44, 2.5] }, tie: .34, bracket: { steps: 0, step: .3, rise: .2 },
    roof: { kind: 'matbae', out: 1.5, over: 1.4, rise: 2, drop: -.05, curl: .24, crestTall: .32, saddle: .4, slim: .8, rafter: .32, tile: '#5f6368', crest: '#45494d', gable: { color: '#742a26' }, belly: true },
    doors: [opened('#2c9a68', '#c9c6ad'), board([.4, 1.5], [1.62, 2.7]), board([.4, 1.5], [1.62, 2.7])],
    signs: [{ ...sign, u: 2.71, text: '閣台天' }, { ...sign, u: 0, text: '殿輪金', ink: '#e8b85a' }, { ...sign, u: -2.71, text: '閣靈山' }], color: gaeun,
  });
  return m.build('개운사 산령각·금륜전·천태각');
}
