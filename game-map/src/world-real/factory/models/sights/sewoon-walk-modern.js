// 정본: [세운전자상가](../../../../../../design/landmarks/MODERN-CANON.md#세운전자상가)
// 세운광장에서 청계천으로 이어지는 양쪽 보행로. 본동과 보행로의 변이 나란하지 않다.
import { face } from '../mason.js';
import { edges, metal } from './parts-modern.js';

const join = '#585d5d', steel = '#c8c7bc';

function shutters(m, s, f, length) {
  const spans = 22, pitch = length / spans;
  m.slab(f, 0, length, 3.83, 4.219, -.018, .541, s.concrete, 'flrtu');
  m.slab(f, 0, length, 6.913, 7.537, 0, .22, s.rim, 'flru');
  if (!m.fine) return;
  const shade = m.finish('louver', '#ada99c', .41, .52);
  for (let i = 0; i < spans; i++) {
    const a = i * pitch, b = a + pitch;
    m.slab(f, a, a + .127, 4.211, 6.97, -.019, .346, s.concrete, 'flr');
    m.slab(f, a + .121, b, 4.213, 6.88, .018, .067, shade, 'f');
    m.slab(f, a + .085, b - .033, 6.886, 7.439, .157, .356, s.screen, 'flru');
    for (const h of [4.73, 4.849, 5.33, 5.448]) {
      m.slab(f, a + .123, b, h, h + .039, .05, .084, h < 5 ? s.ochre : s.rim, 'f');
    }
  }
}

// 기둥은 교량이 시작되는 두 끝과 본동 안쪽에서 받친다. 종로28길 중심선에서 동쪽 기둥까지 최소 2.8m다.
function colonnade(m, s, east) {
  const position = z => east ? 4.81 - z * .004 : 43.146 + z * .009;
  const left = z => east ? .013 - z * .0038 : 35.374 - z * .0019;
  const right = z => east ? 6.41 + z * .001 : 47.681 + z * .0097;
  for (let i = 0; i < 12; i++) {
    const z = -105.65 + i * 9.193, x = position(z);
    m.box(x - .329, x + .329, -2.14, 7.19, z - .336, z + .336, s.rim, 'fblr');
    m.box(left(z), right(z), 7.11, 7.699, z - .331, z + .331, s.concrete, 'fblru');
    if (!m.fine) continue;
    m.box(x - .431, x + .431, -2.13, .504, z - .45, z + .45, s.curb);
    m.block([x - .321, x + .321, z - .228, z + .228], 5.968,
      [x - 1.512, x + 1.512, z - .228, z + .228], 7.13, s.rim, 'fblr');
    for (const sign of [-1, 1]) {
      m.box(x - .441, x + .441, 7.01, 7.683, z + sign * .234 - .041, z + sign * .234 + .041, s.lower, 'fblru');
    }
  }
}

function handrail(m, s, f, length) {
  const hi = length - .33;
  m.slab(f, .341, hi, 7.085, 7.852, -.261, .034, s.rim, 'flru');
  m.slab(f, .344, hi, 9.347, 9.459, -.186, -.023, s.screen, 'fblrtu');
  const n = m.fine ? 52 : 12;
  for (let i = 0; i <= n; i++) {
    const u = .366 + (hi - .41) * i / n;
    m.slab(f, u - .044, u + .044, 8.121, 9.384, -.144, -.091, s.screen, m.fine ? 'fblr' : 'fb');
  }
  if (!m.fine) return;
  for (const h of [8.37, 8.822]) m.bar(f, length / 2, h, -.112, [hi - .357, .037, .052], join, metal);
  m.bar(f, length / 2, 8.213, -.073, [hi - .357, .063, .091], steel, metal);
}

export function sewWalk(m, style, deck, core) {
  for (const { i, f, length } of edges(core)) if (i % 2) shutters(m, style, f, length);
  for (const { i, f, length } of edges(deck)) {
    if (!(i % 2)) continue;
    colonnade(m, style, i === 3);
    handrail(m, style, f, length);
  }
}
