// 정본: [낙원상가](../../../../../../design/landmarks/MODERN-CANON.md#낙원상가)
// 공연장에서 올려다본 남쪽 외벽은 폭이 다른 창이 비대칭으로 반복된다.
import { front } from '../mason.js';
import { label } from './sight-name-modern.js';
import { wall } from './parts-modern.js';

const centres = [2.31, 6.19, 9.41, 13.86, 17.63, 22.26, 25.7, 29.99, 33.54, 37.46, 40.77, 44.47, 47.68, 51.02];
const widths = [1.69, 2.62, 2.46, 1.66, 1.73, 2.47, 1.67, 1.55, 2.3, 1.48, 1.58, 2.23, 2.43, 1.59];
// 테라스 쪽 사진에서 실외기를 확인한 위치다. 왼쪽부터 칸 번호를 매겼다.
const units = [
  [1, 2, 4, 8], [4, 6, 8, 9], [0, 2, 4, 6, 8, 11], [0, 2, 4, 7, 8, 11],
  [0, 2, 5, 6, 8, 11], [0, 2, 5, 9, 11], [2, 3, 5, 10, 11], [2, 7, 9, 11], [3, 5, 9, 11], [2, 5, 9, 12],
];

function condenser(m, x, y, shell) {
  const grille = m.finish('louver', '#464c49', .43, .57);
  m.slab(front, x - .47, x + .47, y - .62, y - .024, -.023, .36, shell, 'flrtu');
  m.slab(front, x - .402, x + .06, y - .56, y - .085, .359, .38, grille, 'f');
}

export function flats(m, surface, cornice) {
  const holes = [], frames = m.finish('panel', '#88918f', .15, .16);
  for (let i = 0; i < 10; i++) {
    const y = 21.72 + 2.794 * i;
    if (!m.fine) {
      if (i) m.slab(front, 1.42, 51.86, y - 2.794 + 1.37, y, .092, .145, surface, 'f');
      continue;
    }
    for (const [j, x] of centres.entries()) {
      const w = widths[j], air = units[i].includes(j);
      holes.push({ u0: x - w * .5, u1: x + w * .5, y0: y, y1: y + 1.37, bars: [w > 2.4 ? 2 : 1, 0] });
      if (air) condenser(m, x - w / 2 + .46, y, (i + j) % 3 === 0 ? frames : cornice);
    }
    if (i) m.slab(front, -.049, 52.841, y - .76, y - .688, 0, .095, cornice, 'ftu');
  }
  wall(m, front, 0, 52.8, 21, 49.37, surface, holes,
    { depth: .16, frame: '#b5bab0', glass: '#465f60', sill: frames });
  // 휴대전화 화면에서도 남는 하나의 유리판 위에 창 사이의 흰 세로 벽을 붙인다.
  if (!m.fine) m.leaf(front, [[1.465, 21.72, .092], [51.815, 21.72, .092], [51.815, 48.236, .092], [1.465, 48.236, .092]],
    '#405352', { rough: .2, metal: .3, glow: -.076 });
  if (!m.fine) for (let j = 1; j < centres.length; j++) {
    const a = centres[j - 1] + widths[j - 1] * .5, b = centres[j] - widths[j] * .5;
    m.slab(front, a, b, 21.19, 49.16, .11, .171, surface, 'f');
  }
  label(m, front, '낙원아파트', 9.26, 48.648, .204, .927, '#953e28', .204, .145);
}
