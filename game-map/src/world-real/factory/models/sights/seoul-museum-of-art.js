// 정본: [근대 건물과 관광코스의 곳](../../../../../../design/landmarks/MODERN-CANON.md#서울시립미술관-서소문본관)
// 서울시립미술관 서소문본관(옛 대법원 청사, 1928년의 정면을 남기고 2002년 새로 지음). 갈색 타일 3층, 가운데 솟은 아치창 다섯, 세 아치 돌 현관.
// 윤곽은 대장 11140000003405, 정면(북)은 위키미디어 공용 Seoul Museum of Art (2014).jpg. 뒤쪽 새 건물은 항공 사진의 평지붕만 근거이고 벽은 사진 없음.
import { Mason, face } from '../mason.js';
import { letters } from '../letters.js';
import { balusters, belt, column, cover, edges, holesAt, opening, stairs, wall, walls } from './parts-modern.js';

// 앞의 옛 정면 건물(깊이 14 m)과 뒤의 새 전시동.
const old = [[4.7, -9.5], [30.5, -9.5], [45.9, -9.5], [67.7, -9.5], [67.7, -23], [4.7, -23]];
const rear = [[1.4, -23], [27.9, -23], [27.9, -28], [29.7, -30], [36.6, -29.3], [37.1, -21], [97, -21], [97.9, -37.5], [104, -40], [103.8, -47.8], [73.5, -48.3], [72.9, -55.6], [58.2, -55.2], [58.2, -45.7], [36.3, -44.9], [36.2, -35], [25.6, -34.8], [25.4, -40.9], [1.1, -40]];

export function seoulMuseumOfArt(lib, place = {}) {
  const m = new Mason(lib, place);
  const tile = m.finish('brick', '#95694a', .3, .35), dark = m.finish('brick', '#7a5138', .3, .35), stone = m.finish('stone-large', '#cfc8b9', .25, .35), trim = m.finish('concrete', '#d8cfbd', .25, .3), white = m.finish('stone', '#c4bcab', .3, .4), modern = m.finish('stone-large', '#bfb7a6', .2, .3);
  const front = face(0, -9.5, 0, 1), c = 38.3, sash = { frame: '#cfc9bb', sill: trim, depth: .22 };
  const rows = [{ y0: 1.3, y1: 3.9, w: 1.25, arch: .62, bars: [1, 1] }, { y0: 6, y1: 8.9, w: 1.15, bars: [1, 2] }, { y0: 10.4, y1: 13.3, w: 1.15, bars: [1, 2] }];
  for (const [a, b] of [[4.7, 30.7], [45.9, 67.7]]) {
    wall(m, front, a, b, -1, 15.2, tile, holesAt([...Array(a < 20 ? 9 : 8)].map((_, i) => a + 1.6 + i * (b - a - 3.2) / (a < 20 ? 8 : 7)), rows), { ...sash, seed: a });
  }
  walls(m, old, -1, 15.2, tile, { pitch: 3, rows, ...sash, skip: e => e.nz > .9, seed: 21 });
  belt(m, old, -1, .8, .18, stone); belt(m, old, 4.7, 5.15, .2, trim); belt(m, old, 14.1, 14.45, .3, trim); belt(m, old, 15.2, 16.1, .15, dark);
  // 처마 밑의 톱니 장식.
  if (m.fine) for (let u = 5; u < 67.5; u += .95) if (u < 30.3 || u > 46.1) m.slab(front, u, u + .4, 13.6, 14.1, 0, .2, trim, 'flru');
  // 가운데 솟은 몸: 3층의 아치창 다섯과 그 위 처마.
  const bay = face(0, -8.8, 0, 1);
  wall(m, bay, 30.7, 45.9, -1, 18.6, tile, holesAt([-4.4, -2.2, 0, 2.2, 4.4].map(v => c + v), [{ y0: 10.6, y1: 14.6, w: 1.55, arch: .77, bars: [1, 2] }]), { frame: '#cfc9bb', trim, depth: .4, seed: 4 });
  for (const s of [30.7, 45.9]) m.slab(face(s, -8.8, s < c ? -1 : 1, 0), s < c ? -.7 : 0, s < c ? 0 : .7, -1, 18.6, 0, 0, tile, 'f');
  m.box(30.7, 45.9, 15.2, 18.6, -14, -8.85, tile, 'blr');
  if (m.fine) {
    for (const u of [-5.5, -3.3, -1.1, 1.1, 3.3, 5.5].map(v => c + v)) column(m, u, -8.6, 10.6, 13.85, .17, trim, { sides: 8 });
    balusters(m, face(0, -8.6, 0, 1), c - 5.8, c + 5.8, 9.5, 1.05, trim, { pitch: .45 });
    for (let u = 31; u < 45.6; u += .75) m.slab(bay, u, u + .32, 17.4, 17.9, 0, .22, trim, 'flru');
  }
  m.slab(bay, 30.4, 46.2, 17.9, 18.4, 0, .45, trim, 'flrtu'); m.slab(bay, 30.6, 46, 18.6, 19, -.2, .2, dark, 'flrtu'); m.slab(bay, 30.5, 46.1, 8.9, 9.5, 0, .3, trim, 'flrtu');
  // 돌 현관: 아치 셋.
  const porch = face(0, 0, 0, 1), doors = [-4.7, 0, 4.7].map(v => c + v);
  m.plate(porch, [[30.8, -.6], [45.8, -.6], [45.8, 8], [30.8, 8]], doors.map(u => opening(u - 1.7, u + 1.7, -.55, 5.6, 1.7, m.fine ? 10 : 4)), 0, stone, { depth: .8 });
  for (const u of doors) {
    m.leaf(face(0, -1.6, 0, 1), opening(u - 1.7, u + 1.7, -.55, 5.6, 1.7, m.fine ? 10 : 4).map(([a, y]) => [a, y, 0]), '#232a2e', { rough: .12, metal: .3, glow: -.05 });
    if (!m.fine) continue;
    for (const k of [.12, .38]) { const at = r => Array.from({ length: 13 }, (_, i) => [u + Math.cos(i * Math.PI / 12) * (1.7 + r), 3.9 + Math.sin(i * Math.PI / 12) * (1.7 + r)]); m.band(porch, at(k), .12 + k / 4, at(k + .16), .12 + k / 4, white); }
    for (const x of [u - 1.95, u + 1.95]) column(m, x, .05, -.55, 3.9, .22, white, { sides: 8 });
  }
  for (const [x, s] of [[30.8, -1], [45.8, 1]]) m.plate(face(x, 0, s, 0), s < 0 ? [[-9.5, -.6], [0, -.6], [0, 8], [-9.5, 8]] : [[0, -.6], [9.5, -.6], [9.5, 8], [0, 8]], [], 0, stone);
  m.floor([[30.8, -9.5], [45.8, -9.5], [45.8, 0], [30.8, 0]], 8, stone);
  m.slab(porch, 30.6, 46, 7.2, 7.7, 0, .35, trim, 'flrtu');
  if (m.fine) { balusters(m, porch, 30.8, 45.8, 8, .8, stone, { pitch: .4, w0: -.3, w1: 0 }); letters(m, porch, '서울시립미술관  SEOUL MUSEUM OF ART', 32.2, 6.3, .12, .42, '#4a453c', { gap: .12 }); }
  stairs(m, porch, 30.8, 45.8, -1.6, -.55, 0, stone, { n: 5, tread: .45 });
  // 옥상 글자.
  if (m.fine) letters(m, front, 'SeMA', 56, 16.5, .3, 1.5, '#8a8d90', { finish: { rough: .4, metal: .5 } });
  cover(m, old, 15.25, '#7d8079');
  // 뒤쪽 전시동: 평지붕 덩어리.
  walls(m, rear, -1, 17, modern, { pitch: 5, rows: [{ y0: 2, y1: 4, w: 1.4 }, { y0: 9, y1: 12, w: 1.4 }], frame: '#44484a', seed: 33, skip: e => e.nz > .9 && e.mid[1] > -30 && e.mid[0] > 5 && e.mid[0] < 67 });
  cover(m, rear, 16.6, '#5f7f6e');
  belt(m, rear, 16.6, 17.2, .1, trim);
  if (m.fine) for (const [x, z] of [[14, -30], [50, -32], [82, -34]]) m.box(x - 3, x + 3, 16.6, 18.2, z - 2, z + 2, modern);
  return m.build('Seoul Museum of Art');
}
