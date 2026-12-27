// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#조계사-대웅전)
// 조계사 대웅전(1938): 정면 7칸, 측면 4칸, 바깥 5출목 다포, 겹처마 팔작지붕. 돌기단 위에 남쪽을 보고 선다.
import { Mason } from '../mason.js';
import { haetae } from './stone-beast.js';
import { bare, onlyOn, threeJewels } from './temple-carved.js';
import { hall } from './temple-hall.js';

const base = { h: 1.6, out: [4.5, 2.8, 2.8, 2.8] }, front = [3.97, 3.97, 4.87, 4.87, 4.87, 3.97, 3.97], side = [4.32, 4.33, 4.33, 4.32];
/** 정면 한 칸: 문 위의 비천 조각 셋과 두 짝 조각문. */
const leaf = (plant, wide) => ({ type: 'carved', plant, over: { n: 3, y: [5.02, 5.95], width: .78 }, door: { leaves: 2, width: wide ? .7 : .74, y: [wide ? .75 : 1.3, 4.65], panels: wide ? [[0, .16, true], [.18, .56], [.56, 1]] : [[0, 1]] } });
const over = { n: 3, y: [5.02, 5.95], width: .86 }, window = { type: 'carved', plant: 'peony', over, door: { leaves: 3, width: .9, y: [2.75, 4.65] }, low: { n: 3, y: [.5, 2.5] } };
const flank = [{ type: 'carved', over: { ...over, vents: 5 }, door: { leaves: 2, width: .8, y: [.55, 4.1] } }, { type: 'carved', plant: 'peony', over, door: { leaves: 2, width: .5, y: [.55, 4.65], side: '#3f8d96', panels: [[0, .14, true], [.16, .56], [.58, 1]] } }, window, window];

export function jogyesaDaeungjeon(lib, options) {
  const m = new Mason(lib, options);
  hall(m, {
    front, side,
    base: { ...base, color: '#b3ab9b', stairs: [{ at: 0, u: -6.9, width: 1.5 }, { at: 0, u: 6.9, width: 1.5 }, { at: 1, u: -5.6, width: 4.6, deep: .44 }, { at: 2, u: 0, width: 3.4 }, { at: 3, u: 5.6, width: 4.6, deep: .44 }] },
    post: { tall: 6.4, r: .33, stone: 1.2, crown: [[.12, '#2f56a6'], [.42, '#4aa793'], [.12, '#e6e0d0'], [.14, '#3566b4']], verse: [1.35, 5.72] }, tie: .98,
    bracket: { steps: 5, step: .4, rise: .37, between: [2, 2, 3, 3], arm: [.34, .46], tongue: .11 },
    roof: { kind: 'paljak', out: 5, rise: 6.9, ridge: 14.8, hip: .44, curl: 2.15, sweep: 3.2, crestTall: .8, head: 1.15, rafter: .45, gable: { color: '#9c3a35', emblem: onlyOn(1, threeJewels), r: 1.4, at: .42 } },
    doors: [[leaf('plum'), leaf('pine'), leaf('peony', true), leaf('peony', true), leaf('peony', true), leaf('bamboo'), leaf('pine')], flank, bare({ type: 'carved', over, low: { n: 3, y: [.5, 4.4] } }), flank.map(bare).toReversed()],
    sign: { text: '殿雄大', y: 9.75, w: 2.25, width: 3.5, height: 1.25, lean: .42, size: .92, pitch: .3, thick: .17, edge: .17, frame: '#a8452f', board: '#1c1a17', ink: '#e4bf55' },
    color: { post: '#7f3232', wall: '#4f2829', board: '#4f2829', door: '#2f7d62', trim: '#d8bd4c', frame: '#2f6f60', blue: '#4a74b8', beam: '#3d7c69', green: '#3d7a62', arm: '#3b5f86', red: '#8f4637', rafter: '#37644e', rafterEnd: '#b06f45', eave: '#21392f', soffit: '#264539', panel: '#2b4d40' },
  });
  // 정면 앞의 돌 해태: 사진에 나온 계단 곁의 둘과 남동쪽 모서리의 하나.
  const stone = m.finish('stone', '#a59f92', .5, .6);
  for (const [x, z] of [[-8.6, 14.4], [8.6, 14.4], [17.8, 14.3]]) { const ring = (k, y0, q, y1, sides) => m.block([x - k, x + k, z - k, z + k], y0, [x - q, x + q, z - q, z + q], y1, stone, sides, { eaves: null }); ring(.5, -.3, .42, .3, 'fblrt'); ring(.27, .3, .25, .85, 'fblr'); ring(.42, .85, .5, 1.1, 'fblrtu'); haetae(m, [x, 1.1, z], .95, stone); }
  return m.build('조계사 대웅전');
}

/** 조계사 일주문: 정면 3칸, 측면 2칸의 맞배 다포 문. 우정국로 쪽 계단 위에 동쪽을 보고 서고, 높은 돌 초석 위에 붉은 기둥을 올렸다. */
export function jogyesaIljumun(lib, options) {
  const m = new Mason(lib, options), bays = [5.1, 5.6, 5.1], side = [2.15, 2.15];
  const { floor } = hall(m, {
    front: bays, side, base: { h: .78, out: [1.5, .9, 1.5, .9], color: '#a9a499', stairs: [{ at: 0, u: 0, width: 13.4, deep: .36 }, { at: 2, u: 0, width: 13.4, deep: .36 }] },
    post: { tall: 4.3, r: .33, stone: 1.6, round: true, crown: [[.09, '#23272a'], [.32, '#3f9a80'], [.09, '#c9774a'], [.3, '#2f8a6c'], [.12, '#3f6fb0']], verse: [1.5, 3.9] }, tie: .95,
    bracket: { steps: 4, step: .38, rise: .36, between: [3, 3], arm: [.3, .42], tongue: .11 },
    roof: { kind: 'matbae', out: 3.4, over: 1.8, rise: 3.1, curl: .75, sweep: 2.6, crestTall: .7, saddle: .5, rafter: .42 },
    doors: [null, null, null, null],
    sign: { text: '大韓佛敎總本山曹溪寺', y: 6.95, w: 1.85, width: 5.3, height: .98, lean: .3, size: .43, pitch: .16, thick: .15, edge: .17, frame: '#a03a38', board: '#1a1b22', ink: '#dfb84c' },
    color: { post: '#7d2b26', beam: '#3f8a72', green: '#3d8a6c', arm: '#3b6a8c', red: '#a4483a', rafter: '#3a7a5e', rafterEnd: '#c98a5a', eave: '#21402f', soffit: '#24483a', panel: '#2d5a48', board: '#5c2a26' },
  });
  // 가운데 줄의 굵은 기둥 넷
  const stone = m.finish('stone', '#c8c2b5', .3, .4), sides = m.fine ? 10 : 4;
  for (const x of [-7.9, -2.8, 2.8, 7.9]) for (const [y0, y1, r, wall] of [[floor, floor + 1.6, .46, true], [floor + 1.6, floor + 5.2, .4, false]]) { const at = Array.from({ length: sides + 1 }, (_, i) => { const a = i * 2 * Math.PI / sides; return [Math.cos(a), Math.sin(a)]; }); for (let i = 0; i < sides; i++) { const [a, b] = [at[i], at[i + 1]], quad = [[x + a[0] * r, y0, a[1] * r], [x + b[0] * r, y0, b[1] * r], [x + b[0] * r, y1, b[1] * r], [x + a[0] * r, y1, a[1] * r]]; if (wall) m.poly(quad, stone, [a[0] + b[0], 0, a[1] + b[1]]); else m.parts.flat([0, 1, 2, 0, 2, 3].flatMap(k => m.place(quad[k])), '#7d2b26', { rough: .7, metal: 0 }); } }
  return m.build('조계사 일주문');
}
