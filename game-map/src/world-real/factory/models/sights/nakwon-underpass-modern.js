// 정본: [낙원상가](../../../../../../design/landmarks/MODERN-CANON.md#낙원상가)
import { face } from '../mason.js';
import { label } from './sight-name-modern.js';
import { wall } from './parts-modern.js';

// 안국동 쪽 마지막 방은 꺾인 벽 아래에 있다. 도로 폭을 빼면 기둥과 유리문 두 짝이 들어간다.
function northernStudio(m, base, stone) {
  const origin = face(44.81, -167.31, -9.28 / 29.68768, -28.2 / 29.68768);
  const [x, , z] = m.on(origin, 27.896, 0, -.419);
  const f = face(x, z, origin.nx, origin.nz);
  const sign = m.finish('panel', '#81458c', .13, .18);
  m.slab(f, 0, 1.692, -1.32, 1.169, -7.41, 0, base, 'fblrt');
  m.slab(f, 0, 1.692, 1.169, 6.478, -7.41, 0, stone, 'blr');
  wall(m, f, 0, 1.692, 1.169, 4.807, stone, [{ u0: .081, u1: 1.603, y0: 1.209, y1: 4.733, door: true, bars: [1, 1] }],
    { glass: '#728c90', frame: '#cecbb7', depth: .18 });
  m.slab(f, -.031, 1.723, 4.787, 6.199, -.216, .164, sign, 'flrtu');
  m.slab(f, .02, 1.674, 6.19, 6.491, -.211, .069, stone, 'flr');
  label(m, f, '서울생활문화센터', .862, 5.538, .18, .172, '#fffae8');
  label(m, f, '낙원', .855, 5.184, .18, .179, '#fffae8');
  if (!m.fine) return;
  for (const u of [.763, .928]) m.slab(f, u - .016, u + .016, 2.016, 2.606, -.162, .016, stone, 'flrtu');
}

// 남쪽과 북쪽 사진에서 보행로 위의 콘크리트 보와 그 사이의 등 두 줄이 보인다.
function soffit(m, f, width, count, stone) {
  for (let i = 0; i < count; i++) {
    const w = -1.218 - 5.898 * i;
    m.slab(f, 2.23, width - 2.34, 6.241, 6.466, w - .487, w, stone, 'fblru');
    if (!m.fine) continue;
    for (const u of [width * .317, width * .691]) {
      const light = m.finish('metal-cassette', '#585852', .18, .23);
      m.slab(f, u - .282, u + .282, 6.329, 6.462, w - 2.374, w - 1.638, light, 'fblru');
      m.bar(f, u, 6.32, w - 2.011, [.378, .036, .427], '#fff3cc', { rough: .42, glow: .36 });
    }
  }
}

// 삼일대로의 진입로와 가운데 교차로를 피해 서쪽 처마 아래 두 줄로 나뉜다.
// 종로에서 안국동으로 갈수록 지도 높이가 오르므로 문턱도 한 칸씩 높인다.
export function studios(m, base, stone) {
  const dx = Math.sin(.224), dz = -Math.cos(.224);
  const origin = (u, depth) => [.03 + u * dx - depth * dz, -6.92 + u * dz + depth * dx];
  northernStudio(m, base, stone);
  soffit(m, face(0, -6.88, -dx, -dz), 30.91, 8, stone);
  soffit(m, face(44.81, -167.31, -9.28 / 29.68768, -28.2 / 29.68768), 29.69, 6, stone);
  for (let i = 0; i < 10; i++) {
    const w = i < 5 ? 10.44 : 7.37;
    const start = i < 5 ? 1.9 + i * 10.59 : 64.28 + (i - 5) * 7.53;
    const outside = i === 0 ? .32 : .84;
    const bottom = (start + w * .5) * .0074;
    const top = bottom + 3.38;
    const a = origin(start, outside), b = origin(start + w, outside + 5);
    const f = face(a[0], a[1], dz, -dx);
    m.slab(f, -w, 0, -1.32, bottom, -5, 0, base, 'flrt');
    const sideGlass = [{ u0: -w + .237, u1: -.293, y0: bottom + .17, y1: top - .19, bars: [i < 5 ? 6 : 4, 1], door: true }];
    wall(m, f, -w, 0, bottom, top, stone, sideGlass, { glass: '#4f6260', frame: '#bfc3be', depth: .164 });
    if (i === 0) {
      const entry = face(a[0], a[1], -dx, -dz);
      const guide = m.finish('panel', '#713d7e', .14, .18);
      const front = [{ u0: .18, u1: 4.82, y0: bottom + .16, y1: top - .053, bars: [4, 1], door: true }];
      wall(m, entry, 0, 5, bottom, top, stone, front, { glass: '#33484a', frame: '#babbb8' });
      m.slab(entry, .005, 4.995, top - .04, top + 1.441, -.346, .047, guide, 'flrtu');
      label(m, entry, '서울생활문화센터', 2.89, top + .679, .073, .339, '#f8eddb');
      label(m, entry, '낙원', 1.94, top + .252, .073, .259, '#f8eddb');
      if (m.fine) {
        m.slab(entry, .57, .716, top + .35, top + .809, .048, .102, stone);
        m.slab(entry, 1.019, 1.163, top + .35, top + .809, .048, .102, stone);
        const at = t => [.867 + Math.cos(t) * .243, top + .78 + Math.sin(t) * .271, .101];
        for (let j = 0; j < 10; j++) {
          const p = Math.PI / 10;
          const lo = at(j * p), hi = at((j + 1) * p);
          m.sheet(entry, [lo, hi, [hi[0], hi[1] + .11, .101], [lo[0], lo[1] + .11, .101]], stone);
        }
      }
    }
    m.slab(f, -w, 0, bottom, top, -5, 0, stone, i === 0 ? 'lt' : 'lrt');
    m.slab(face(b[0], b[1], -dz, dx), -w, 0, -1.32, top, -.1, 0, stone, 'f');
    if (!m.fine) continue;
    m.slab(f, -w, 0, top - .09, top + .086, -5, .138, base, 'flrtu');
    for (const u of [-w + .16, -.155]) m.slab(f, u - .075, u + .076, bottom, top, -.12, .081, stone, 'flr');
    if (i === 0) continue;
    m.slab(f, -w + .41, -w + 1.31, top - .68, top - .4, -.006, .072, m.finish('panel', '#754687'), 'flrt');
  }
}
