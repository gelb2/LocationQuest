// 정본: [배재학당역사박물관](../../../../../../design/landmarks/MODERN-CANON.md#배재학당역사박물관)
// 2015년 동관 배면 전경과 우측면 돌계단. 동쪽의 작은 삼각 박공 아래에는 창 두 개가 있다.
import { drum, pediment } from './parts-modern.js';

export function rearWindows(m, f, c, stone, trim, brick) {
  pediment(m, f, c - 1.57, c + 1.57, 5.38, .85, trim, { inner: brick, out: .27, thick: .127 });
  if (!m.fine) return;
  for (const u of [c - 1.51, c - .14, c + .14, c + 1.51]) {
    m.slab(f, u - .108, u + .108, 4.84, 5.13, 0, .188, stone, 'flru');
    m.slab(f, u - .13, u + .13, 5.02, 5.28, 0, .244, trim, 'flrtu');
  }
  for (const u of [1.04, 10.126, 23.42]) {
    m.slab(f, u - .061, u + .061, -.19, 9.29, .106, .249, brick, 'flr');
    m.slab(f, u - .08, u + .08, 9.13, 9.32, .078, 1.16, brick, 'flru');
    for (const y of [1.91, 5.71, 8.95]) m.slab(f, u - .081, u + .081, y, y + .084, .092, .272, stone, 'flru');
  }
}

// 양쪽 돌계단의 둥근 시작돌, 채광창을 낸 문과 계단 옆의 낮은 목조 출입구.
export function stairPorch(m, f, c, stone, trim) {
  const u = c + (f.nx > 0 ? -3.13 : 3.13);
  const wood = m.finish('wood', '#624337', .35, .41), metal = m.finish('metal-roof', '#423b3b', .3, .4);
  const shade = m.finish('wood', '#392922', .3, .3);
  m.slab(f, u - 1.12, u + 1.12, -.35, 1.94, -.06, 1.47, wood, 'flr');
  m.sheet(f, [[u - 1.12, 1.94, 1.47], [u + 1.12, 1.94, 1.47], [u, 2.436, 1.47]], wood);
  for (const s of [-1, 1]) {
    const v = u + s * 1.47;
    m.sheet(f, [[u, 2.561, 0], [u, 2.561, 1.78], [v, 1.948, 1.78], [v, 1.948, 0]], metal, [s * .42, 1, 0]);
    m.sheet(f, [[u, 2.561, 1.78], [u, 2.345, 1.78], [v, 1.732, 1.78], [v, 1.948, 1.78]], metal);
    if (!m.fine) continue;
    m.sheet(f, [[u, 2.345, 0], [u, 2.345, 1.78], [v, 1.732, 1.78], [v, 1.732, 0]], metal, [-s * .42, -1, 0]);
    m.slab(f, v - .033, v + .033, 1.727, 1.953, 0, 1.78, metal, 'flr');
    for (const w of [.26, .957, 1.66]) {
      const bar = (x, y) => m.place(m.on(f, x, y, w));
      m.parts.bar(bar(u, 2.565), bar(v, 1.952), .027, '#766762', { sides: 4 });
    }
    const a = u + s * .784;
    m.slab(f, a - .182, a + .182, .132, 1.797, 1.462, 1.51, shade, 'flrtu');
    for (let j = 0; j < 18; j++) {
      const h = .202 + .089 * j;
      m.slab(f, a - .181, a + .181, h, h + .043, 1.491, 1.549, wood, 'ft');
    }
    m.slab(f, u + s * .534 - .025, u + s * .534 + .025, .037, 1.89, 1.48, 1.566, shade, 'flr');
    const [x, , z] = m.on(f, c + s * 1.135, 0, 3.027);
    drum(m, x, z, .232, .213, -.316, .333, stone, { sides: 14 });
  }
  if (!m.fine) return;
  m.slab(f, u - .502, u + .502, .037, 1.85, 1.435, 1.501, wood, 'flrtu');
  m.slab(f, u - .424, u + .424, .677, 1.695, 1.487, 1.527, metal, 'flrtu');
  m.slab(f, u - .022, u + .022, .671, 1.698, 1.51, 1.541, wood, 'flr');
  m.slab(f, u - .446, u + .446, 1.151, 1.203, 1.51, 1.555, wood, 'frltu');
  m.bar(f, u - .454, .806, 1.602, [.15, .051, .164], '#938979');
  const paint = m.finish('concrete', '#bbbec2', .17, .27);
  m.slab(f, c - .63, c + .63, 2.129, 3.074, -.122, -.021, paint, 'frlt');
  for (const h of [3.085, 3.546, 4.113, 4.259]) m.slab(f, c - .64, c + .64, h, h + .076, -.126, -.019, trim, 'flrtu');
  m.slab(f, c - .037, c + .037, 3.08, 4.176, -.117, -.018, trim, 'flr');
  m.bar(f, c + .534, 3.048, .028, [.135, .041, .157], '#93734d');
}
