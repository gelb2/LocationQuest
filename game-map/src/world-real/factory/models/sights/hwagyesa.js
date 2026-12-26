// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#화계사)
// 화계사의 대웅전과 명부전. 정면과 비스듬한 사진 석 장에서 카메라와 함께 칸 너비, 기둥과 처마와 용마루 높이를 재어 옮겼다.
import { Mason } from '../mason.js';
import { turned } from './round-parts.js';
import { hall } from './temple-hall.js';
import { bars, scripture } from './temple-paint.js';

const none = { eaves: null };
/** 화계사 단청: 녹이 앉은 듯한 뇌록에 살구색과 붉은색을 섞고, 문짝은 밝은 청록이다. */
const hwagye = { post: '#6b2b27', board: '#6b2d29', green: '#4f7d62', beam: '#7d7156', red: '#80543f', arm: '#5f8f78', rafter: '#5f8a5c', rafterEnd: '#c9836a', eave: '#6e4a3a', soffit: '#4d6a4e', panel: '#5c6f55', door: '#26907c', lattice: '#3a9c89', paper: '#c6ccc1', transom: '#2f3179', transomBar: '#3d4390', white: '#c4bfa6', yellow: '#b8914d', inlay: '#5a4a8c', purlin: '#6b7a58' };
const lotus = [[.14, '#2f9a83'], [.05, '#c9774a']], wood = '#b56b43', teal = '#25a08a';
const mural = { frame: '#3f55bd', mark: scripture(['#3f7a68', '#5b8f7c', '#4e7d5b', '#8a4f33', '#e0b98a', '#3a5fb0']), hue: '#7fa99d' };
/** 노란 널벽 위에 파란 테의 벽화를 건 칸. */
const story = (board, picture, hue = '#cf9a45') => ({ type: 'panels', rows: [{ y: board, hue, frame: '#2c211a' }, { ...mural, y: picture }] });

/** 돌계단 곁의 석등: 네모난 받침, 연꽃, 기둥, 여섯모 불집과 지붕돌, 구슬을 포갠 머리. */
function lantern(m, x, y, z, k, stone) {
  const n = m.fine ? 8 : 4, tier = profile => turned(m, [x, z], profile.map(([r, h]) => [r * k, y + h * k]), n, stone, none); m.box(x - .55 * k, x + .55 * k, y - .6, y + .2 * k, z - .55 * k, z + .55 * k, stone, 'fblrt', none);
  tier(m.fine ? [[.46, .2], [.48, .34], [.26, .52], [.24, .6], [.16, .66], [.21, .85], [.16, 1.04], [.17, 1.22], [.38, 1.36], [.42, 1.5], [0, 1.5]] : [[.46, .2], [.18, .6], [.18, 1.2], [.42, 1.4], [0, 1.5]]); tier([[.23, 1.5], [.23, 1.94]]);
  for (const a of m.fine ? [0, 1, 2, 3] : []) { const c = Math.cos(a * Math.PI / 2 + .3927), s = Math.sin(a * Math.PI / 2 + .3927); m.box(x + c * .2 * k - .05, x + c * .2 * k + .05, y + 1.58 * k, y + 1.86 * k, z + s * .2 * k - .05, z + s * .2 * k + .05, m.finish('stone', '#3c3d3b', .3, .4), 'fblr', none); }
  tier(m.fine ? [[.3, 1.93], [.62, 2], [.58, 2.1], [.24, 2.3], [.12, 2.36], [.1, 2.44], [.2, 2.5], [.1, 2.58], [.17, 2.68], [.1, 2.78], [.12, 2.88], [0, 3.04]] : [[.3, 1.93], [.6, 2.04], [.2, 2.34], [.16, 2.6], [0, 3.04]]);
}

/** 대웅전: 정면 3칸, 측면 3칸, 3출목 다포, 겹처마 팔작. 바깥 문짝을 젖혀 두고 안쪽 유리문이 보인다. */
export function hwagyesaDaeungjeon(lib, options) {
  const m = new Mason(lib, options), sink = 2, leaf = x => [{ x, y: [.5, 1.98], hue: '#c3cbbf', frame: teal }, { x, y: [.13, .49], hue: teal }], side = story([.16, 1.06], [1.2, 2.02]);
  const front = { type: 'panels', trim: [[.05, '#5a4a9c'], [.045, '#b8503f']], rows: [...leaf([.03, .27]), ...leaf([.73, .97]), { x: [.275, .725], y: [.13, .58], n: 2, hue: wood, frame: '#8d5030' }, { x: [.275, .725], y: [.58, 1.98], n: 2, hue: '#1d1512', frame: wood, mark: bars(2, 5, '#9c5b38') }] };
  const plain = { type: 'panels', rows: [{ y: [.16, 1.06], hue: '#cf9a45', frame: '#2c211a' }, { y: [1.2, 2.02], hue: '#cf9a45', frame: '#2c211a' }] };
  hall(m, {
    front: [2.92, 2.88, 2.92], side: [1.94, 3.02, 1.94], base: { h: .3, sink, low: 3.2, out: [2.35, 3, 1.6, 3], color: '#b9b6ab', cap: '#c9c6bb', stairs: [{ at: 0, u: 0, width: 14.4, deep: .3 }] },
    post: { tall: 2.15, r: .19, stone: .14, crown: lotus, verse: [.14, 2], verseColor: '#dcdcd4' }, tie: .52, bracket: { steps: 3, step: .27, rise: .27, between: [2, 2], arm: [.24, .34], tongue: .07, motif: ['#a85a3c', '#d9a640'] },
    roof: { kind: 'paljak', out: 1.78, rise: 2.72, drop: .12, belly: true, ridge: 3.24, hip: .4, curl: .72, crestTall: .4, saddle: .2, slim: .85, rafter: .36, tile: '#7d8084', crest: '#4d5256', gable: { color: '#6b2a26' }, lap: .55 },
    doors: [front, [{ type: 'grid', leaves: 2 }, plain, plain], plain, [side, side, side]],
    sign: { text: '殿雄大', y: 3.33, w: .8, width: 1.4, height: .48, lean: .25, size: .42, pitch: .12, thick: .16, edge: .07, frame: '#8a4a38', board: '#17171a', ink: '#eab42c' },
    color: hwagye,
  });
  // 기단 위의 석등 한 쌍과 계단 아래 왼쪽의 석등
  const stone = m.finish('stone', '#d3d2ca', .3, .45); for (const x of [-6.85, 6.85]) lantern(m, x, .3, 5.2, .72, stone); lantern(m, -4.4, -sink, 10.3, .95, stone);
  return m.build('화계사 대웅전');
}

/** 명부전: 정면 3칸, 측면 2칸, 붉은 풍판을 단 맞배. 문 위에 남색 교창이 길게 이어진다. */
export function hwagyesaMyeongbujeon(lib, options) {
  const m = new Mason(lib, options), wall = story([.2, 1.6], [1.74, 2.6], '#d8bb66'), plain = { type: 'panels', rows: [{ y: [.2, 1.6], hue: '#d8bb66' }, { y: [1.74, 2.6], hue: '#d8bb66' }] };
  hall(m, {
    front: [2.47, 3.02, 2.47], side: [3.1, 3.1], base: { h: .3, low: 2.6, out: [1.2, .8, .6, .8], color: '#a9a69b', cap: '#c1beb2' },
    post: { tall: 2.7, r: .17, stone: .16, crown: [[.3, '#3a5a86'], [.05, '#a5563f']], verse: [.42, 2.12], verseColor: '#dcdcd4' }, tie: .3, bracket: { steps: 0, step: .3, rise: .2 },
    roof: { kind: 'matbae', out: 1.32, over: .93, rise: 1.62, drop: .32, belly: true, curl: .22, crestTall: .34, saddle: .2, slim: .8, rafter: .34, tile: '#85888b', crest: '#4d5256', gable: { color: '#6b2a26' } },
    doors: [{ type: 'grid', leaves: 4, over: .52 }, wall, plain, plain],
    sign: { text: '殿府冥', y: 2.98, w: .42, width: 1.02, height: .3, lean: .3, size: .27, pitch: .1, thick: .15, edge: .07, frame: '#5a2b26', board: '#1c1a1c', ink: '#dcdad0' },
    color: { ...hwagye, green: '#35607a', beam: '#4a5a5c', door: '#1f7f78', lattice: '#2f8f86', paper: '#5e8f8c', lowPanel: '#1f7f78', lowTall: .22, surround: [[.06, '#8a3a34']], board: '#7a2f2a' },
  });
  return m.build('화계사 명부전');
}
