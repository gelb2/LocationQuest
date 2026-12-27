// 정본: [서대문형무소의 담과 망루](../../../../../../design/landmarks/MODERN-CANON.md#서대문형무소의-담과-망루)
import { Mason } from '../mason.js';
import { prisonMaterials } from './prison-modern.js';
import { plinth, prisonWall, tower } from './wall-modern.js';

export function seodaemunRearTower(lib, options) {
  const m = new Mason(lib, options), s = prisonMaterials(m);
  s.brick = m.finish('brick', '#9f7361', .81, .58);
  // 담은 망루 자리에서 나눈다. 뒷담 서쪽 끝의 지면이 동쪽보다 약 2.7m 낮다.
  prisonWall(m, [[-119.22, -4.7, 2.05], [-71.92, -3.72, 2.71], [-42.55, -3.11, 3.21], [.59, -2.23, 4.03]], s, 3.87, -1);
  prisonWall(m, [[3.04, -2.16, 4.13], [26, -1.7, 4.37], [55.38, -1.09, 4.21], [74.96, -.69, 4.27], [94.55, -.29, 4.72]], s, 3.87, -1);
  // 담 밖 보도와 탑이 만나는 석축. 대장 너비는 기단에서 맞춘다.
  plinth(m, 1.82, -1.83, 1.81, s);
  tower(m, 1.82, -1.83, 1.49, 8.17, s);
  return m.build('seodaemun-rear-tower');
}
