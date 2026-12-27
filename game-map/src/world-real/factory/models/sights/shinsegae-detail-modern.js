// 정본: [신세계백화점 본점 본관](../../../../../../design/landmarks/MODERN-CANON.md#신세계백화점-본점-본관)
// 분수대 쪽 출입구에서 올려다보이는 新世界 세 글자와 난간 밑 꽃무늬다.
import { inscription } from './relief-modern.js';
import { holesAt, painted, sheet, wall } from './parts-modern.js';

const plaque = [
  [[[2, .39], [2.76, 1.38]], [[.45, 1.91], [4.98, 1.62]], [[1.22, 2.36], [1.74, 3.71]],
    [[4.16, 2.28], [3.42, 3.86]], [[.11, 4.09], [5.13, 3.81]], [[.31, 5.88], [4.77, 5.58]],
    [[2.66, 4.21], [2.56, 9.54], [1.84, 9.14]], [[1.72, 6.6], [.26, 8.07]],
    [[3.55, 6.47], [4.47, 7.33]], [[9.11, .52], [7.71, 1.12], [5.98, 1.6], [5.6, 6.21], [5.14, 7.99], [4.17, 9.38]],
    [[5.81, 4.15], [9.84, 3.55]], [[8.13, 4.01], [8.22, 9.69]]],
  [[[.11, 4.17], [9.9, 3.61]], [[2.21, 1.92], [2.28, 8.63], [9.19, 8.43]],
    [[4.57, .75], [4.59, 6.76], [7.12, 6.56], [7.32, .48]]],
  [[[1.79, .76], [8.22, .42], [8.16, 4.47], [2.14, 4.72], [1.79, .76]],
    [[5, .74], [4.96, 4.45]], [[2.08, 2.67], [8.19, 2.42]],
    [[4.51, 4.69], [3.37, 5.87], [1.78, 6.8], [.22, 7.24]], [[5.83, 4.55], [7.68, 5.63], [9.8, 6.33]],
    [[3.9, 6.12], [3.67, 8.38], [2.59, 9.63]], [[6.45, 5.94], [6.64, 9.53]]],
];

export function namePlate(m, f, trim, base) {
  plaque.forEach((glyph, i) => {
    const u = -.96 + i * .68;
    inscription(m, f, glyph, u, 9.18, .464, .569, '#140f0d', .098);
    inscription(m, f, glyph, u - .016, 9.21, .487, .569, '#ffe5bb', .079);
  });
  // 시계 아래 반원형 틀의 양 끝은 입면의 짧은 수평선과 만난다.
  const half = r => Array.from({ length: 21 }, (_, i) => [Math.cos(i * Math.PI / 20) * r, 11.58 - Math.sin(i * Math.PI / 20) * r]);
  m.band(f, half(1.025), .403, half(1.145), .328, trim);
  for (const sign of [-1, 1]) {
    const u = sign * 1.202;
    m.slab(f, u - .246, u + .246, 11.487, 11.622, .216, .402, trim, 'flrtu');
    for (const y of [9, 9.855, 10.059]) m.slab(f, u - .087, u + .087, y, y + .088, .387, .465, base, 'flrtu');
    for (let j = 0; j < 7; j++) m.slab(f, u - .051, u + .051, 9.089 + j * .109, 9.173 + j * .109, .396, .432, trim, 'flru');
  }
}

export function soffit(m, f, centre, width) {
  // 돌판 안쪽의 팔각 윤곽과 꽃 테두리를 수평면에 놓는다.
  const n = Math.round(width / .871);
  for (let i = 0; i < n; i++) {
    const u = centre + width * ((i + .5) / n - .5);
    const loop = (r, y, petals) => Array.from({ length: petals ? 16 : 8 }, (_, j) => {
      const a = Math.PI * 2 * (j + (petals ? 0 : .5)) / (petals ? 16 : 8), extent = petals && j % 2 ? r * .74 : r;
      return m.on(f, u + Math.cos(a) * extent, y, .662 + Math.sin(a) * extent);
    });
    const rim = loop(.366, 13.237), outer = loop(.404, 13.271);
    for (let k = 0; k < rim.length; k++) {
      const j = (k + 1) % rim.length;
      sheet(m, [rim[k], rim[j], outer[j], outer[k]], '#a49a87', painted, [0, -1, 0]);
    }
    sheet(m, rim, '#d7cfc0', painted, [0, -1, 0]);
    const flower = loop(.265, 13.224, true), c = m.on(f, u, 13.211, .662);
    for (let k = 0; k < flower.length; k++) {
      sheet(m, [c, flower[k], flower[(k + 1) % flower.length]], '#a5957c', painted, [0, -1, 0]);
    }
    sheet(m, loop(.103, 13.202), '#e2d9bf', painted, [0, -1, 0]);
  }
}

// 골목으로 돌아가는 서벽은 길 쪽에 세로로 두 줄, 처마 아래에는 양쪽에 세 칸씩 창이 있다.
export function alleyWall(m, { f, length, i }, stone, trim, base) {
  const street = i === 1;
  const high = street ? [[1.62, 4.94], [6.25, 9.87], [11.43, 15.48]]
    : [[2.24, 7.36], [9.24, 14.74], [16.65, 21.83]];
  const wide = street ? [2.86, 7.476, 12.636] : [4.86, 11.96, 19.334];
  const holes = high.map(([u0, u1]) => ({ u0, u1, y0: 19.68, y1: 21.63, bars: [2, 0] }));
  const levels = [[6.65, 8.64], [10.16, 12.97], [14.79, 17.08]];
  if (street) holes.push(...holesAt(wide.slice(0, 2), levels.map(([y0, y1]) => ({ y0, y1, w: 2.64, bars: [1, 0] }))));
  holes.push(...holesAt(wide, [{ y0: .14, y1: 4.3, w: street ? 3.42 : 4.26, bars: [1, 0], door: true, tone: '#99aeb8' }]));
  wall(m, f, 0, length, -1, 24.63, stone, holes, { depth: .28, frame: '#918e85', glass: '#6c7479', sill: trim });
  if (!m.fine) return;
  for (const u of wide) {
    m.slab(f, u - .322, u + .322, 4.816, 5.051, 0, .067, base, 'flrtu');
    m.leaf(f, [[u - .231, 4.88], [u + .231, 4.88], [u + .231, 5.014], [u - .231, 5.014]].map(p => [...p, .082]), '#34312b', painted);
  }
  if (street) {
    for (const u of wide.slice(0, 2)) {
      for (const [a, b] of levels) {
        m.slab(f, u - .07, u + .07, a, b, -.265, -.015, trim, 'flr');
        m.slab(f, u - 1.408, u + 1.408, a - .155, a, -.06, .124, trim, 'flrtu');
      }
    }
  } else {
    for (const u of [1.02, 8.31, 15.61, 22.78]) {
      m.slab(f, u - .54, u + .54, 5.61, 17.23, 0, .626, stone, 'flr');
      for (const h of [5.64, 16.91]) m.slab(f, u - .616, u + .616, h, h + .26, 0, .714, trim, 'flrtu');
    }
  }
  const u = street ? length - 1.03 : 1.07;
  m.slab(f, u - .917, u + .917, 5.48, 24.6, -.08, .411, stone, 'flrtu');
  for (const y of [5.46, 17.18, 21.74, 24.49]) {
    m.slab(f, u - 1.058, u + 1.058, y, y + .299, -.054, .593, trim, 'flrtu');
  }
}
