// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#흥천사)
// 흥천사의 극락보전과 명부전. 극락보전은 앞과 양옆 사진 석 장, 명부전은 정면 사진에서 카메라와 함께 치수를 재어 옮겼다.
import { Mason, face } from '../mason.js';
import { dragon } from './temple-carved.js';
import { brush, hall } from './temple-hall.js';
import { flowers, guardian, lotusLeaf } from './temple-paint.js';

const heung = { post: '#6a2924', board: '#74312b', green: '#2f6f55', beam: '#3f7a5c', red: '#7a4034', arm: '#2f7f63', rafter: '#4a7a58', rafterEnd: '#c79a88', eave: '#6b3a30', soffit: '#7a2f2a', panel: '#2f5f4c', white: '#8f9a7c', yellow: '#97793f', inlay: '#2f6a58', purlin: '#3f6a54' };
const crown = [[.34, '#3f8070'], [.05, '#c9774a']];

/** 극락보전: 정면 3칸, 측면 3칸, 3출목 다포, 겹처마 팔작. 바깥 문짝을 젖히고 꽃살문 두 짝을 닫아 두었다. */
export function heungcheonsaGeukrakbojeon(lib, options) {
  const m = new Mason(lib, options), sink = 1.2, L = 4.59, W = 3, green = '#1f7a52', lift = .4;
  const leaf = x => [{ x, y: [lift + .72, 2.62], hue: '#d3d6d2', frame: green }, { x, y: [lift + .1, lift + .72], hue: '#1f4a40', frame: green, mark: lotusLeaf }];
  const front = { type: 'panels', trim: [[.05, '#2f55c4'], [.05, '#a5453a']], rows: [...leaf([.03, .25]), ...leaf([.75, .97]), { x: [.255, .745], y: [lift + .72, 2.62], n: 2, hue: '#1a2a26', frame: '#259080', mark: flowers('#2f7f6c', ['#c98a80', '#8fb0a0', '#7a4a52']) }, { x: [.255, .745], y: [lift + .1, lift + .72], n: 2, hue: '#2a6a5c', frame: '#259080' }] };
  const king = { y: [lift + .06, 2.7], hue: '#1f8a7c', frame: '#2f4fc0', mark: guardian(['#a04a38', '#b9a68c', '#d9a585', '#c9c2ae']) }, wall = { type: 'panels', rows: [king] };
  const saint = { type: 'panels', rows: [{ y: [1.52, 2.7], hue: '#3f8f80', frame: '#2f4fc0', mark: guardian(['#c9c9c2', '#a5a8a2', '#d9b596', '#d5d3c6']) }, { y: [lift + .06, 1.4], hue: '#74312b' }] }, plain = { type: 'panels', rows: [{ y: [lift + .06, 1.4], hue: '#74312b' }, { y: [1.52, 2.7], hue: '#74312b' }] };
  const door = { type: 'panels', rows: [{ x: [.05, .5], y: [lift + .1, 2.6], hue: '#231a17' }, ...leaf([.5, .97])] };
  hall(m, {
    front: [3.03, 3.12, 3.03], side: [1.94, 2.12, 1.94], base: { h: .42, sink, low: 2.4, tiers: 1, out: [1.5, 1.5, 1.3, 1.5], color: '#b9b4aa', cap: '#cbc7bd', stairs: [{ at: 0, u: 0, width: 11.6, deep: .34, rail: 0 }] },
    post: { tall: 2.78, r: .2, stone: .41, crown, verse: [.44, 2.36] }, tie: .45, bracket: { steps: 3, step: .29, rise: .175, between: [2, 2], sides: [1, 1], arm: [.26, .36], tongue: .075, motif: ['#8a5a3c', '#c99a4a'] },
    roof: { kind: 'paljak', out: 1.8, rise: 3.35, drop: -.15, belly: true, ridge: 3.9, hip: .42, curl: .62, crestTall: .42, saddle: .16, slim: .85, rafter: .34, tile: '#74777a', crest: '#4d5256', gable: { color: '#7a2f2a' }, lap: .5 },
    doors: [front, wall, plain, [saint, saint, door]],
    sign: { text: '殿寶樂極', y: 3.86, w: .96, width: 1.78, height: .6, lean: .32, size: .38, pitch: .1, thick: .17, edge: .1, frame: '#5a3a30', board: '#1d1b1b', ink: '#e3c98c' }, color: heung,
  });
  // 고막이 벽돌과 가운데 칸 두 기둥의 용머리
  const red = m.finish('brick', '#b0564a', .2, .3); for (const [f, half] of [[face(0, W + .02, 0, 1), L], [face(L + .02, 0, 1, 0), W], [face(0, -W - .02, 0, -1), L], [face(-L - .02, 0, -1, 0), W]]) m.sheet(f, [[-half, .42, 0], [half, .42, 0], [half, .82, 0], [-half, .82, 0]], red);
  if (m.fine) { const at = brush(m); for (const x of [-1.56, 1.56]) dragon(at, m, face(x, W + .26, 0, 1), 3.5, .5, '#a39c90'); at.flush(); }
  return m.build('흥천사 극락보전');
}

/** 명부전: 정면 3칸, 측면 2칸, 겹처마 맞배. 네 짝 띠살문 위에 파란 고창이 있고 붉은 현판을 세로로 걸었다. */
export function heungcheonsaMyeongbujeon(lib, options) {
  const m = new Mason(lib, options), wall = { type: 'panels', rows: [{ y: [.14, 1.34], hue: '#3f7f72', frame: '#2f4fa0' }, { y: [1.48, 2.76], hue: '#3f7f72', frame: '#2f4fa0' }] };
  hall(m, {
    front: [2.93, 3.36, 2.93], side: [2.96, 2.96], base: { h: .22, low: 1.9, out: [1.35, .9, .6, .9], color: '#b5b0a2', cap: '#c6c1b2' },
    post: { tall: 2.86, r: .18, stone: .2, crown: [[.3, '#3a4f7a'], [.05, '#c9774a']], verse: [.36, 2.3] }, tie: .5, bracket: { steps: 2, step: .3, rise: .17, between: [2, 2], arm: [.26, .36], tongue: .07, motif: ['#8a6a4c', '#3f7a62'] },
    roof: { kind: 'matbae', out: 1.76, over: 1.55, rise: 3.1, drop: -.33, belly: true, curl: .3, crestTall: .4, saddle: .2, slim: .85, rafter: .34, tile: '#74777a', crest: '#4d5256', gable: { color: '#7a2f2a' }, head: .6 },
    doors: [{ type: 'strap', leaves: 4, over: .28 }, wall, wall, wall],
    sign: { text: '冥府殿', down: true, y: 3.66, w: .84, width: .44, height: 1.02, lean: .2, size: .3, pitch: .06, thick: .17, edge: .06, frame: '#5a3a2a', board: '#a52a20', ink: '#eac33f' },
    color: { ...heung, door: '#2a8a6c', lattice: '#2f8f74', paper: '#1f5a4a', transom: '#1f2f78', transomBar: '#4f66b8', surround: [[.05, '#7a86c4'], [.06, '#b5563f']], lowPanel: '#cfc6b0', lowMotif: ['#a03c30', '#d9a07c', '#27406b'], lowTall: .17, strap: { gap: .06, bands: [[0, .2], [.4, .6], [.8, 1]], rungs: 4 } },
  });
  return m.build('흥천사 명부전');
}
