// 정본: [근대 건물과 관광코스의 곳](../../../../../../design/landmarks/MODERN-CANON.md#배재학당역사박물관)
// 배재학당역사박물관(옛 배재학당 동관, 1916). 붉은 벽돌 2층과 반지하, 함석 모임지붕에 지붕창 셋과 굴뚝 둘, 돌기둥 현관.
// 윤곽은 대장 11140000016047, 정면은 위키미디어 공용 East hall of Pai Chai school.JPG. 옆면·뒷면은 사진 없음.
import { Mason, face } from '../mason.js';
import { letters } from '../letters.js';
import { belt, column, cover, hipRoof, holesAt, opening, pediment, stairs, wall, walls } from './parts-modern.js';

const W = 24.2, D = 16.8, ring = [[0, 0], [W, 0], [W, -D], [0, -D]], roof = '#4d4742', white = '#e9e6dc';

export function paiChaiEastHall(lib, place = {}) {
  const m = new Mason(lib, place);
  const brick = m.finish('brick', '#a5523a', .3, .4), stone = m.finish('stone', '#c9c0ad', .3, .4), trim = m.finish('concrete', '#e4dfd2', .2, .3), band = m.finish('brick', '#7f3c2c', .3, .4);
  const front = face(0, 0, 0, 1), c = W / 2;
  const rows = [{ y0: .35, y1: 1.45, w: 1.1, bars: [1, 0] }, { y0: 2.9, y1: 5.3, w: 1.15, bars: [1, 3] }, { y0: 6.5, y1: 8.9, w: 1.15, bars: [1, 3] }];
  const sash = { frame: white, sill: trim, trim, depth: .2 };
  wall(m, front, 0, W, -1.2, 10.1, brick, [
    ...holesAt([2.6, 4.05, 6.75, 8.2, 16, 17.45, 20.15, 21.6], rows),
    ...holesAt([c - 1.45, c, c + 1.45], [{ y0: 6.9, y1: 8.8, w: .85, arch: .42, bars: [1, 2] }]),
    { u0: c - 1.4, u1: c + 1.4, y0: 1.75, y1: 4.6, door: true, bars: [3, 1] }], { ...sash, seed: 5 });
  walls(m, ring, -1.2, 10.1, brick, { pitch: 2.5, margin: .7, rows, ...sash, skip: e => e.nz > .9, seed: 9 });
  belt(m, ring, -1.2, .15, .12, stone);
  belt(m, ring, 1.75, 2.15, .14, stone);
  belt(m, ring, 5.75, 6.05, .08, band);
  belt(m, ring, 9.7, 10.1, .25, band);
  belt(m, ring, 10.1, 10.5, .7, m.finish('concrete', '#6b655e', .3, .4));
  // 모임지붕과 지붕창 셋, 굴뚝 둘.
  hipRoof(m, 0, W, -D, 0, 10.5, 4.2, roof, { over: .8, material: { rough: .5, metal: .35 } });
  const dormer = face(0, -2.6, 0, 1);
  for (const [u, w] of [[4.9, 3.2], [c, 4], [W - 4.9, 3.2]]) {
    wall(m, dormer, u - w / 2, u + w / 2, 11.1, 12.95, trim, [{ u0: u - w / 2 + .3, u1: u + w / 2 - .3, y0: 11.4, y1: 12.7, bars: [5, 1] }], { frame: white, depth: .1 });
    for (const s of [-1, 1]) m.slab(face(u + s * w / 2, -2.6, s, 0), 0, 3, 11.1, 12.95, 0, 0, trim, 'f');
    pediment(m, dormer, u - w / 2, u + w / 2, 13.2, .95, trim, { out: .25, thick: .22 });
    hipRoof(m, u - w / 2 - .1, u + w / 2 + .1, -7, -2.6, 13.3, .95, roof, { gable: true, along: 'z', over: .15, material: { rough: .5, metal: .35 } });
  }
  for (const x of [c - 3.3, c + 3.3]) { m.box(x - .55, x + .55, 11.5, 15.9, -6.4, -5.3, brick); m.box(x - .7, x + .7, 15.9, 16.3, -6.55, -5.15, stone, 'fblrtu'); }
  // 현관: 돌계단, 기둥 둘씩, 흰 박공.
  m.box(c - 3.3, c + 3.3, -1.2, 1.75, 0, 2.5, brick, 'flrt');
  stairs(m, front, c - 1.6, c + 1.6, -.1, 1.75, 2.5, stone, { n: 9, tread: .27 });
  for (const x of [c - 2.8, c - 2, c + 2, c + 2.8]) column(m, x, 2.1, 1.75, 5.1, .23, trim, { sides: 8 });
  m.box(c - 3.3, c + 3.3, 5.1, 5.85, 0, 2.5, trim, 'flrtu');
  const porch = face(0, 2.4, 0, 1);
  pediment(m, porch, c - 3.1, c + 3.1, 6.1, 1.35, trim, { out: .3, thick: .28 });
  hipRoof(m, c - 3.2, c + 3.2, 0, 2.5, 6.15, 1.35, roof, { gable: true, along: 'z', over: .15 });
  m.slab(porch, c - 2.2, c + 2.2, 5.15, 5.75, 0, .14, m.finish('wood', '#2e2620', .2, .3), 'flrtu');
  if (m.fine) letters(m, porch, '배재학당역사박물관', c - 2.05, 5.27, .17, .36, '#efe8d4', { gap: .1 });
  cover(m, ring, 10.45, '#57514c');
  return m.build('Pai Chai East Hall');
}
