// 정본: [구 공업전습소 본관](../../../../../../design/landmarks/MODERN-CANON.md#구-공업전습소-본관)
import { face } from '../mason.js';
import { drum, metal, opening, painted, sheet, wall } from './parts-modern.js';
import { courtRoof } from './hip-modern.js';

// 마루 한가운데의 환기탑. 아래로 벌어지는 치마, 네 면 살창, 둥근 장식을 따로 만든다.
function lantern(m, u, z, { siding, trim, flashing }) {
  const rect = a => [u - a, u + a, z - a, z + a];
  m.block(rect(1.96), 12.86, rect(1.12), 15.99, siding);
  m.block(rect(1.39), 15.92, rect(1.39), 16.13, trim, 'fblrtu');
  for (const s of [-1, 1]) {
    for (const f of [face(u, z + 1.09 * s, 0, s), face(u + 1.09 * s, z, s, 0)]) {
      wall(m, f, -1.09, 1.09, 16.1, 18.18, siding, [
        { u0: -.48, u1: .48, y0: 16.31, y1: 17.92, arch: .47, bars: [0, 7] },
      ], { depth: .16, frame: '#b8c2c8', glass: '#637278', trim: m.fine ? trim : undefined });
      if (m.fine) for (const x of [-.946, .946]) {
        m.plate(f, [[x - .18, 16.12], [x + .18, 16.12], [x + .09, 18.16], [x - .09, 18.16]], [], .13, trim, { rim: .22 });
      }
    }
  }
  m.block(rect(1.41), 18.12, rect(1.41), 18.24, flashing, 'fblrtu');
  m.block(rect(1.42), 18.24, rect(.65), 18.61, trim, 'fblrt');
  const at = a => [.963 * Math.cos(a), 18.78 + .7 * Math.sin(a)];
  const count = m.fine ? 9 : 4;
  for (let j = 0; j < count; j++) {
    const [r, h] = at(-.69 + j * 2.26 / count), [s, b] = at(-.69 + (j + 1) * 2.26 / count);
    drum(m, u, z, r, j + 1 === count ? 0 : s, h, b, trim, { sides: 16, cap: false });
  }
  drum(m, u, z, .23, .058, 19.43, 19.73, null, { color: '#787974', material: metal, sides: 8 });
  drum(m, u, z, .048, .018, 19.73, 21.44, null, { color: '#5c5e57', sides: 5 });
}

// 반원통 지붕창의 처마와 안쪽 끝을 큰 지붕에 묻는다.
function dormer(m, x, { trim, flashing }) {
  const z = -7.04, f = face(x, z, 0, 1), n = m.fine ? 12 : 6;
  const path = r => opening(-r, r, 12.04, 12.55 + r, r, n);
  m.plate(f, path(.82), [opening(-.54, .54, 12.54, 13.09, .47, n)], 0, trim, { depth: .14 });
  m.leaf(f, opening(-.55, .55, 12.49, 13.1, .49, n).map(p => [...p, -.124]), '#6e7776', painted);
  const ridge = path(.85).slice(2);
  for (let i = 1; i < ridge.length; i++) {
    const [a, b] = ridge[i - 1], [c, d] = ridge[i];
    m.sheet(f, [[a, b, .14], [c, d, .14], [c, d, -2.54], [a, b, -2.54]], flashing, [a + c, b + d - 25.1, 0]);
  }
  m.band(f, path(.74).slice(2), .14, ridge, .14, trim);
  if (!m.fine) return;
  for (let i = 0; i < 4; i++) {
    const y = 12.59 + .119 * i, r = Math.sqrt(.545 ** 2 - (y - 12.54) ** 2);
    m.slab(f, -r, r, y, y + .04, -.09, .02, trim, 'f');
  }
  m.slab(f, -.89, .89, 12.46, 12.56, -.41, .2, trim, 'flrtu');
}

export function instituteRoof(m, style) {
  courtRoof(m, [-.49, 9.03, 27.36, 36.05], [-18.41, -3.44, .42, .42], 10.82, 3.52, '#667785', '#596872');
  const { flashing, trim } = style;
  // 서쪽의 중앙 박공에서 본지붕까지 잇는 짧은 마루.
  for (const s of [-1, 1]) {
    const low = 18.22 + s * 2.06;
    sheet(m, [[low, 11.02, -3.93], [18.22, 12.65, -3.93], [18.22, 12.65, -7.95], [low, 11.02, -7.95]], '#768793', painted, [s, 1, 0]);
  }
  lantern(m, 18.28, -10.76, style);
  for (const x of [10.25, 26.02]) dormer(m, x, style);
  for (const x of [6.95, 28.65]) {
    drum(m, x, -10.93, .42, .068, 14.13, 14.88, flashing, { sides: 8 });
    drum(m, x, -10.93, .14, 0, 14.83, 15.1, trim, { sides: 7 });
  }
}
