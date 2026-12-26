// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#고척스카이돔)
// 고척스카이돔(2015). 물방울 모양 평면 위에 낮게 부푼 은색 돔, 밑은 흰 기둥과 안으로 들어간 유리, 그 위는 배가 부른 은색 외피 한 덩어리.
// 윤곽은 수치지도 B0010000000SINDH3. 원점은 뾰족한 남쪽 끝, x는 동쪽 가까운 방향, z는 남쪽이 +.
import { Mason, face } from '../mason.js';
import { letters } from '../letters.js';
import { band, hoop, resample, scaled, solid, strut } from './parts-large.js';

const outline = [[-73.3, -129.9], [-75.9, -100.4], [-75.4, -76.7], [-72.1, -40.6], [-63.4, -17.1], [-45.2, -4.9], [-31.7, 0], [-6.7, -3.1], [13, -10.4], [40.5, -40.3], [64.3, -76.5], [73.4, -101], [75.9, -117], [73.5, -146.3], [62.1, -183.4], [48.7, -197], [15.5, -209.6], [-4.8, -209.8], [-25, -204.3], [-51.6, -182], [-68.8, -147.9]];
const c = [0, -112];

export function gocheokDome(lib, place = {}) {
  const m = new Mason(lib, place), n = m.fine ? 56 : 14;
  const ring = resample(outline, n), base = m.finish('concrete', '#a8a59c', .3, .4), white = m.finish('concrete', '#dddcd4', .2, .3);
  const silver = ['#c6cbce', '#c0c5c8', '#cbcfd2'], metal = { rough: .34, metal: .6 };
  // 낮은 기단, 안으로 들어간 유리와 그 앞의 흰 기둥, 붉은 현수막 띠.
  band(m, scaled(ring, c, 1.02, 0), scaled(ring, c, 1.02, 3), c, base);
  band(m, scaled(ring, c, 1.02, 3), scaled(ring, c, .94, 3), c, base, { up: 1 });
  hoop(m, scaled(ring, c, .94, 3), scaled(ring, c, .94, 14), c, '#3c474f', { rough: .15, metal: .45 }, { tones: ['#3c474f', '#465159', '#343e45'] });
  band(m, scaled(ring, c, .985, 11.4), scaled(ring, c, .985, 14), c, white);
  const feet = scaled(ring, c, .985, 3), heads = scaled(ring, c, .985, 14);
  for (let i = 0; i < n; i++) strut(m, feet[i], heads[i], 1.1, '#dddcd4', { rough: .8, metal: 0 });
  if (m.fine) hoop(m, scaled(ring, c, .988, 9.8), scaled(ring, c, .988, 11.4), c, '#9b2f36', { rough: .6 });
  // 배가 부른 은색 외피: 바닥에서 14m 위로 한 덩어리다.
  const shells = [[1, 14], [1.025, 22], [1.035, 31], [1.01, 39], [.93, 48], [.79, 57], [.6, 63], [.39, 66.5], [.17, 68]];
  hoop(m, scaled(ring, c, .94, 14), scaled(ring, c, 1, 14), c, '#8f979b', metal, { up: -1 });
  for (let i = 1; i < shells.length; i++) hoop(m, scaled(ring, c, ...shells[i - 1]), scaled(ring, c, ...shells[i]), c, '#c6cbce', metal, { tones: !m.fine ? undefined : i < 6 ? silver : ['#e6e7e2', '#dfe1dc'], up: i < 3 ? .1 : 1.4 });
  const top = scaled(ring, c, .17, 68);
  for (let i = 0; i < n; i++) solid(m, [[c[0], 68.6, c[1]], top[i], top[(i + 1) % n]], '#e9eae5', { rough: .5, metal: .2 }, [0, 1, 0]);
  // 외피의 가로 이음 두 줄과 북쪽 큰길 쪽의 이름.
  for (const [k, y] of [[1.028, 22], [1.013, 39]]) {
    const a = scaled(ring, c, k + .002, y);
    for (let i = 0; i < n; i++) strut(m, a[i], a[(i + 1) % n], .35, '#8e969a');
  }
  if (m.fine) for (let j = 1; j < shells.length; j++) {
    const a = scaled(ring, c, shells[j - 1][0] + .002, shells[j - 1][1] + .1), b = scaled(ring, c, shells[j][0] + .002, shells[j][1] + .1);
    for (let i = 0; i < n; i += 2) strut(m, a[i], b[i], .14, '#a2aaae');
  }
  if (m.fine) {
    const north = face(0, -214.8, 0, -1);
    letters(m, north, 'SKY DOME', -18, 25, .3, 5.2, '#f4f5f2', { thick: .16 });
    letters(m, north, 'GOCHEOK', -7, 31.6, .3, 2.2, '#f4f5f2', { thick: .14 });
  }
  return m.build('Gocheok Sky Dome');
}
