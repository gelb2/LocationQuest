// 정본: [근대 건물과 관광코스의 곳](../../../../../../design/landmarks/MODERN-CANON.md#한국은행-화폐박물관)
// 한국은행 화폐박물관(옛 본관, 1912, 화강석 2층). 윤곽은 대장 11140000083330, 정면(남동)은 위키미디어 공용 Bank of Korea 20070103.jpg, 지붕은 브이월드 항공 사진.
// 원점은 정면 왼쪽 끝과 정면 가장 바깥선이 만나는 곳. 옆면과 뒷면은 사진 없음: 정면의 창 두 단을 같은 높이로 두었다.
import { Mason, face } from '../mason.js';
import { letters } from '../letters.js';
import { balusters, belt, column, cover, dome, drum, hipRoof, holesAt, opening, pediment, stairs, wall, walls, metal } from './parts-modern.js';

const ring = [[20.6, -39.3], [6.8, -38.6], [6.5, -36.6], [.1, -36.8], [0, -41.3], [2.1, -43], [2.3, -58.3], [26.1, -58.2], [25.9, -50.8], [35.3, -50.2], [35.2, -44.5], [45.5, -44.2], [45.6, -46.6], [53.9, -46.7], [53.9, -44.1], [63.7, -44.3], [63.7, -50.7], [83, -47.4], [82.8, -38.5], [74.9, -39.1], [75.2, -.6], [63.4, -.2], [63.7, -6.7], [34.9, -7.2], [35, -.1], [23.4, 0], [23.7, -3.6], [20.6, -11.9]];
const towers = [[20.9, -7.3], [77.9, -7]];
const slate = '#535f58', domeGreen = '#3f4643', frame = '#4a4238';

export function bankOfKoreaMuseum(lib, place = {}) {
  const m = new Mason(lib, place);
  const granite = m.finish('stone', '#d8d2c2', .25, .35), base = m.finish('stone', '#b9b3a5', .35, .45), trim = m.finish('concrete', '#e2ddce', .2, .3), shade = m.finish('concrete', '#a9a394', .3, .4);
  const low = { y0: 1.7, y1: 4.9, bars: [3, 3] }, high = { y0: 6.6, y1: 9.8, arch: .45, bars: [3, 2] };
  const rows = [{ ...low, w: 1.9 }, { ...high, w: 1.9 }];
  // 앞쪽 가운데와 두 날개는 따로 창을 놓는다.
  const special = e => e.nz > .9 && e.mid[1] > -9;
  walls(m, ring, -1.5, 11.5, granite, { pitch: 4.6, margin: .8, rows, frame, trim, skip: special, seed: 3 });
  const south = z => face(0, z, 0, 1);
  wall(m, south(-7), 34.9, 63.7, -1.5, 11.5, granite, [
    ...holesAt([38.4, 43.7, 55, 60.3], [{ ...low, w: 2.5 }, { ...high, w: 2.3 }]),
    { u0: 47.9, u1: 50.7, y0: 1.2, y1: 5.1, arch: 1.2, door: true, bars: [1, 1] }, { u0: 48.1, u1: 50.5, y0: 6.6, y1: 9.8, arch: .45, bars: [1, 2] }], { frame, trim, seed: 11 });
  for (const [a, b] of [[23.4, 35], [63.4, 75.2]]) {
    const c = (a + b) / 2, f = south(0);
    wall(m, f, a, b, -1.5, 12.4, granite, holesAt([c], [{ y0: 1.7, y1: 5, w: 3.3, bars: [3, 3] }, { y0: 6.6, y1: 10.4, w: 3.3, arch: .9, bars: [3, 2] }]), { frame, trim, seed: a });
    // 두 층을 꿰는 벽기둥과 머리 장식.
    for (const u of [a + .6, a + 2.9, b - 2.9, b - .6]) {
      m.slab(f, u - .42, u + .42, 1.1, 11.6, 0, .22, trim, 'flr');
      if (m.fine) { m.slab(f, u - .58, u + .58, 10.9, 11.6, 0, .34, trim, 'flrtu'); m.slab(f, u - .3, u + .3, 9.9, 10.9, .22, .3, shade, 'flru'); }
    }
    m.slab(f, a - .1, b + .1, 11.6, 12.4, 0, .4, trim, 'flrtu');
    pediment(m, f, a + .2, b - .2, 12.72, 2.9, granite, { inner: shade, out: .45 });
    // 박공 위 둥근 장식.
    m.plate(f, opening(c - 1.1, c + 1.1, 15.6, 16.9, 1.1), [], .1, trim, { rim: .5 });
    hipRoof(m, a + .3, b - .3, -15, -.4, 12.4, 3, slate, { gable: true, along: 'z', over: 0 });
  }
  // 기단, 1층과 2층 사이 줄띠, 처마.
  belt(m, ring, -1.5, 1.1, .22, base);
  belt(m, ring, 5.5, 5.95, .25, trim);
  belt(m, ring, 10.95, 11.55, .55, trim);
  // 지붕 난간.
  if (m.fine) {
    for (const [u0, u1, z] of [[35, 45.4, -7], [53.2, 63.5, -7]]) balusters(m, south(z), u0, u1, 11.55, 1.25, trim);
    balusters(m, face(2.3, 0, -1, 0), -58, -43, 11.55, 1.1, trim, { pitch: .8 });
    balusters(m, face(75, 0, 1, 0), 11, 38.5, 11.55, 1.1, trim, { pitch: .8 });
  } else balusters(m, south(-7), 35, 63.5, 11.55, 1.25, trim);
  // 가운데 지붕 위 작은 아치 장식.
  const mid = south(-7.6);
  wall(m, mid, 46.6, 52, 11.5, 14.1, granite, holesAt([47.9, 49.3, 50.7], [{ y0: 12.2, y1: 13.7, w: .8, arch: .4 }]), { frame, depth: .2, rim: .6 });
  m.slab(mid, 46.3, 52.3, 14.1, 14.55, -.6, .3, trim, 'flrtu');
  m.plate(mid, opening(47, 51.6, 14.55, 16.4, 1.85), [], .05, granite, { rim: .6 });
  m.slab(mid, 48.5, 50.1, 15, 15.7, 0, .12, shade, 'flrtu');
  // 현관 차양: 돌기둥 넷, 엔태블러처, 머리 장식, 계단.
  for (const x of [45.8, 47.7, 50.9, 52.8]) { column(m, x, -2.6, 1.2, 6.5, .43, trim, { sides: 12 }); column(m, x, -6.6, 1.2, 6.5, .36, trim, { sides: 8 }); }
  m.box(44.9, 53.7, -.4, 1.2, -7, -1.9, base, 'flrt');
  m.box(45.1, 53.5, 6.5, 7.6, -7, -2, trim, 'flrtu');
  m.box(44.7, 53.9, 7.6, 8, -7, -1.6, trim, 'flrtu');
  if (m.fine) balusters(m, south(-2.2), 45.2, 53.4, 8, .75, trim, { pitch: .5 });
  m.plate(south(-1.9), opening(47.9, 50.7, 8, 9.7, 1.1), [], 0, trim, { rim: .5 });
  stairs(m, south(-1.9), 45.6, 53, -.4, 1.2, 0, base, { n: 6, tread: .3 });
  // 네 모서리 가운데 정면의 둥근 탑 둘: 3층 창, 처마, 북, 반구 지붕, 첨두.
  for (const [i, [cx, cz]] of towers.entries()) {
    const circle = (r, n) => Array.from({ length: n }, (_, k) => [cx + Math.cos((k + .5) * Math.PI * 2 / n) * r, cz + Math.sin((k + .5) * Math.PI * 2 / n) * r]);
    const body = circle(4.75, m.fine ? 14 : 8);
    walls(m, body, -1.5, 14.4, granite, { pitch: 1.9, margin: .1, frame, trim: m.fine ? trim : undefined, depth: .18, seed: 31 + i,
      holes: e => e.nz > -.7 && e.i % 2 === 0 ? holesAt([e.length / 2], [{ y0: 1.9, y1: 4.4, w: 1.1, bars: [1, 2] }, { y0: 6.8, y1: 9, w: 1.1, bars: [1, 1] }, { y0: 11.7, y1: 13.8, w: 1.15, arch: .575, bars: [1, 0] }]) : [] });
    belt(m, body, -1.5, 1.1, .22, base); belt(m, body, 5.5, 5.95, .22, trim); belt(m, body, 10.95, 11.5, .4, trim); belt(m, body, 14.4, 15, .6, trim);
    drum(m, cx, cz, 4.55, 4.55, 15, 16.1, trim, { sides: 16 });
    drum(m, cx, cz, 4.85, 4.85, 16.1, 16.45, null, { sides: 16, color: domeGreen, material: metal });
    dome(m, cx, cz, 4.35, 16.45, 4.1, domeGreen, { sides: 18, rings: 5 });
    drum(m, cx, cz, 1.05, .95, 20.3, 21.4, null, { sides: 8, color: domeGreen, material: metal });
    dome(m, cx, cz, 1.25, 21.4, .7, domeGreen, { sides: 8, rings: 2 });
    drum(m, cx, cz, .08, .02, 22.1, 24.2, null, { sides: 4, color: '#2b2f2d', material: metal });
  }
  // 지붕(동판·슬레이트). 마루가 덮지 않는 자리는 평지붕으로 막는다.
  cover(m, ring, 11.45, '#6d736d');
  hipRoof(m, 22, 74, -38, -9, 11.55, 3.4, slate, { over: 0 });
  hipRoof(m, 2.6, 25.6, -58, -38, 11.55, 3, slate, { over: 0 });
  hipRoof(m, 36, 53.6, -46, -30, 11.55, 3, slate, { over: 0 });
  hipRoof(m, 63.7, 82.4, -49.6, -37, 11.55, 3, slate, { over: 0 });
  // 정면 앞 돌 이름판.
  m.box(37.2, 44.2, -.4, 1.1, -.9, -.4, base, 'fblrt');
  if (m.fine) letters(m, south(-.4), '한국은행 화폐박물관', 37.5, .35, .03, .48, '#2a2a28', { finish: { rough: .6 } });
  return m.build('Bank of Korea Money Museum');
}
