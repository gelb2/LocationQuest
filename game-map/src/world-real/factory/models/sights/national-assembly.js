// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#국회의사당)
// 국회의사당. 화강석 기단 위의 본관, 둘레의 팔각기둥 24개, 얇은 처마판, 옅은 청록 돔. 윤곽은 브이월드 11560000261600.
// 원점은 정면(동남쪽) 가운데 아래, x는 정면을 보고 오른쪽, z는 바깥.
import { Mason } from '../mason.js';
import { drum, dome, lid, pier, punched, shell, sides, solid, stairs } from './parts-large.js';

export function nationalAssembly(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('concrete', '#dcd8cc', .2, .25), base = m.finish('concrete', '#b9b3a5', .3, .35), deep = m.finish('concrete', '#c6c0b1', .2, .3), roof = m.finish('concrete', '#a9a69c', .3, .3);
  const top = 3.5, head = 31;
  // 낮은 기단과 정면 계단.
  const podium = [-77, 77, -113.8, -12];
  shell(m, podium, 0, top, base); lid(m, podium, top, deep);
  stairs(m, -26, 26, -12, 11, top, deep, 10);
  // 본관: 기둥 뒤로 물러난 벽과 여섯 줄 창.
  const body = [-56, 56, -92, -23];
  punched(m, body, top, head, m.finish('concrete', '#d2cdc0', .2, .3), { floors: [[4.6, 7.6], [9, 12], [13.4, 16.4], [17.8, 20.8], [22.2, 25.2], [26.6, 29.4]], pitch: 4.4, width: 2.3, depth: .35, tone: ['#3a3f40', '#454a49', '#33393b'], frame: '#8a7a56' });
  // 팔각기둥 24개: 앞뒤 여덟, 옆 사이 넷씩. 처마판까지 곧게 선다.
  const xs = Array.from({ length: 8 }, (_, i) => -61 + i * 122 / 7), zs = [-97, -17];
  const post = (x, z) => { drum(m, x, z, 1.7, 1.45, top + 1, head, stone, m.fine ? 8 : 3, { a0: Math.PI / 8 }); pier(m, x, z, top, top + 1, 4, 4, base); };
  for (const z of zs) for (const x of xs) post(x, z);
  for (const x of [-61, 61]) for (let i = 1; i <= 4; i++) post(x, -97 + i * 16);
  // 넓고 얇은 처마판.
  const beam = [-66, 66, -102, -12];
  shell(m, beam, head, head + 2.8, stone); lid(m, beam, head + 2.8, roof);
  m.floor([[-66, -102], [66, -102], [66, -12], [-66, -12]], head, deep);
  // 돔: 작은 창이 둘러진 흰 북 위의 옅은 청록 돔.
  const cz = -57, y = head + 2.8, mint = '#a9cabd';
  drum(m, 0, cz, 26.5, 26.5, y, y + 5.5, stone, m.fine ? 48 : 12);
  if (m.fine) for (let i = 0; i < 48; i++) {
    const a = i * Math.PI / 24, d = .025, at = (b, h) => [Math.sin(b) * 26.6, h, cz + Math.cos(b) * 26.6];
    solid(m, [at(a - d, y + 1.8), at(a + d, y + 1.8), at(a + d, y + 3.8), at(a - d, y + 3.8)], '#454a49', { rough: .2, metal: .4 }, [Math.sin(a), 0, Math.cos(a)]);
  }
  drum(m, 0, cz, 27, 25.6, y + 5.5, y + 6.3, deep, m.fine ? 48 : 12);
  dome(m, 0, y + 6.3, cz, 25.6, 17, mint, { rough: .55, metal: .3 }, { n: m.fine ? 48 : 12, rows: m.fine ? 10 : 3, seam: '#8db3a5', seams: 24 });
  // 정면 가운데: 높은 청동 살창과 그 아래 현관.
  const door = sides(body).f[0], bronze = m.finish('metal-cassette', '#6a543a', .3, .3);
  m.slab(door, -8.5, 8.5, 12.6, 29.6, .05, .5, bronze, 'flrtu');
  if (m.fine) for (let x = -7; x <= 7; x += 1.75) m.slab(door, x - .12, x + .12, 12.6, 29.6, .5, .75, stone, 'flr');
  m.leaf(door, [[-8.5, top, .3], [8.5, top, .3], [8.5, 11.4, .3], [-8.5, 11.4, .3]], '#2f3332', { rough: .2, metal: .5 });
  m.slab(door, -12, 12, 11.4, 12.6, 0, 2.5, stone, 'flrtu');
  return m.build('National Assembly');
}
