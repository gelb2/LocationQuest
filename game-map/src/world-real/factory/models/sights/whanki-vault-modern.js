// 정본: [환기미술관 본관](../../../../../../design/landmarks/MODERN-CANON.md#환기미술관-본관)
// 납을 입힌 동판이 양 끝의 곡면을 덮고 두 지붕 사이로 빛이 들어온다.
import { face, front } from '../mason.js';
import { wall } from './parts-modern.js';

const sill = 10.72, spring = 13.575, peak = 16.95, half = 4.45;
const west = face(0, 0, -1, 0), east = face(14.15, 0, 1, 0);

// 둥근 지붕을 잇는 판을 호의 길이에 따라 나눈다. 이음은 판에 붙이고 처마 양 끝까지 돌린다.
function vault(m, s, z) {
  const n = m.fine ? 32 : 10;
  const arc = (i, d, x) => {
    const t = Math.PI * i / n;
    return [x, spring + (peak - spring + d) * Math.sin(t), z + (half + d) * Math.cos(t)];
  };
  for (let i = 0; i < n; i++) {
    const nz = Math.cos(Math.PI * (i + .5) / n);
    const skin = (a, b, d, color) => {
      m.poly([arc(i, d, a), arc(i, d, b), arc(i + 1, d, b), arc(i + 1, d, a)], color, [0, 1, nz]);
    };
    skin(-.065, 14.209, 0, s.copper);
    if (m.fine) {
      for (let j = 0; j <= 17; j++) {
        const x = j * 14.15 / 17, width = j === 0 || j === 17 ? .073 : .024;
        skin(x - width, x + width, .036, s.trim);
        for (const a of [x - width, x + width]) {
          m.poly([arc(i, -.005, a), arc(i, .036, a), arc(i + 1, .036, a), arc(i + 1, -.005, a)],
            s.trim, [a > x ? 1 : -1, 0, 0]);
        }
      }
    }
    for (const end of [0, 14.15]) {
      const hint = [end ? 1 : -1, 0, 0];
      m.poly([[end, spring, z], arc(i, 0, end), arc(i + 1, 0, end)], s.copper, hint);
      if (!m.fine) continue;
      const b = end ? 14.21 : -.067;
      m.poly([arc(i, 0, b), arc(i, -.312, b), arc(i + 1, -.312, b), arc(i + 1, 0, b)], s.trim, hint);
      m.poly([arc(i, -.312, b), arc(i + 1, -.312, b), arc(i + 1, -.312, end), arc(i, -.312, end)],
        s.trim, [0, -1, -nz]);
    }
  }
  if (!m.fine) return;
  // 위로 올라가면서 한 줄씩 엇갈리는 거멀접기.
  for (const f of [west, east]) {
    const u = f === west ? z : -z;
    const width = y => half * Math.sqrt(Math.max(0, 1 - ((y - spring) / (peak - spring)) ** 2));
    for (let j = 0; j < 4; j++) {
      const y = spring - 1.12 + j * 1.092;
      const r = y + .024 < spring ? half : width(y + .024);
      m.slab(f, u - r, u + r, y, y + .024, 0, .022, s.trim, 'f');
      for (let i = -3; i <= 3; i++) {
        const a = (i + j % 2 / 2) * 1.253;
        if (Math.abs(a) + .05 > half) continue;
        const h = spring + (peak - spring) * Math.sqrt(1 - ((Math.abs(a) + .04) / half) ** 2);
        m.slab(f, u + a, u + a + .025, y + .024, Math.min(y + 1.092, h), 0, .022, s.trim, 'f');
      }
    }
  }
}

function skylight(m, s) {
  for (const z of [-12.18, -8.9]) {
    m.poly([[-.036, spring, z], [14.194, spring, z], [14.194, 14.62, -10.54], [-.036, 14.62, -10.54]],
      s.top, [0, 1, z + 10.54]);
    if (!m.fine) continue;
    for (let j = 0; j < 16; j++) {
      const x = j * 14.15 / 15;
      m.poly([[x - .033, spring + .016, z], [x + .033, spring + .016, z],
        [x + .033, 14.648, -10.54], [x - .033, 14.648, -10.54]], s.trim, [0, 1, z + 10.54]);
    }
  }
  m.box(-.042, 14.19, 14.58, 14.7, -10.61, -10.47, s.trim);
  for (const f of [west, east]) {
    const u = f === west ? -10.54 : 10.54;
    m.sheet(f, [[u - 1.64, spring, .008], [u + 1.64, spring, .008], [u, 14.622, .008]], s.top);
    m.slab(f, u - 1.55, u + 1.55, spring - .125, spring + .043, -.07, .596, s.trim, 'flrtu');
    if (m.fine) m.slab(f, u - .039, u + .039, spring, 14.645, -.03, .094, s.oxide, 'flrt');
  }
}

export function galleries(m, s) {
  const small = [2.98, 5.57, 8.16, 10.75, 13.34].map(u =>
    ({ u0: u - .311, u1: u + .311, y0: 7.46, y1: 8.083, bars: [0, 0] }));
  wall(m, front, 0, 14.15, -4.243, sill, s.stone, small, { depth: .195, glass: '#576372', frame: '#6b726a' });
  const slot = { u0: -11.068, u1: -10.012, y0: 5.45, y1: 13.333, bars: [0, 2] };
  wall(m, west, -21.08, 0, -4.243, sill, s.stone,
    [{ ...slot, y1: sill - .023 }], { glass: '#9dbcbf', frame: '#636f78', depth: .12 });
  m.box(0, 14.15, -4.243, sill, -21.08, 0, s.stone, 'br');
  wall(m, west, -21.08, 0, sill, spring, s.copper,
    [{ ...slot, y0: sill, bars: [0, 0] }], { glass: '#98b9be', frame: '#636f78', depth: .12 });
  wall(m, east, 0, 21.08, sill, spring, s.copper,
    [{ u0: 9.49, u1: 11.59, y0: sill + .051, y1: 13.341, bars: [0, 0] }], { glass: '#49666c' });
  m.box(0, 14.15, sill, spring, -21.08, 0, s.copper, 'b');
  const strip = { u0: 1.117, u1: 14.026, y0: 11.12, y1: 13.014, bars: [9, 1] };
  wall(m, front, 0, 14.15, sill, spring, s.copper, [strip], { glass: '#77999e', frame: '#d2d4c9', depth: .147 });
  m.box(.409, 14.944, 13.45, 13.632, -.226, 1.158, s.trim, 'fblrtu');
  m.box(.411, 14.942, 13.4, 13.47, -.031, 1.046, s.oxide, 'flrtu');
  if (m.fine) {
    for (let i = 0; i <= 10; i++) {
      const x = strip.u0 + (strip.u1 - strip.u0) * i / 10;
      m.box(x - .051, x + .051, sill - .017, 13.478, -.091, .123, s.trim);
    }
    m.box(1.136, 14.07, 11.069, 11.133, -.17, .16, s.trim, 'flrtu');
    for (const z of [-11.078, -10.004]) m.box(-.137, .121, 5.431, spring, z - .048, z + .048, s.trim);
    m.box(.897, 1.005, 2.14, 13.477, -.073, .086, s.edge, 'flrtu');
    for (let y = 3; y < sill; y += 1.085) m.box(.857, 1.049, y, y + .059, -.034, .099, s.trim);
  }
  for (const z of [-half, -21.08 + half]) vault(m, s, z);
  skylight(m, s);
}
