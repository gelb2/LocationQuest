// 정본: [한국은행 화폐박물관](../../../../../../design/landmarks/MODERN-CANON.md#한국은행-화폐박물관)
// 서남쪽 날개의 네모난 탑, 둥근 지붕창과 두 정면 돔. 2015년 국가유산청 사진에서 처마와 창 높이를 읽었다.
import { face } from '../mason.js';
import { belt, cover, dome, drum, hipRoof, holesAt, metal, sheet, wall, walls } from './parts-modern.js';

const dark = '#363e36', lead = '#5d665d', slate = '#495653', patina = { rough: .77, metal: .23 };

export function wingWall(m, e, granite, trim, frame) {
  const tower = e.i === 2, at = tower ? [3.32] : [1.99, 6.53, 11.07];
  const upper = { y0: tower ? 8.61 : 8.82, y1: tower ? 11.39 : 11.54, w: 1.92, arch: .146, bars: [3, 4] };
  const lower = { y0: tower ? 4.21 : 4.32, y1: tower ? 6.46 : 6.71, w: .91, bars: [1, 3], pane: 'lower' };
  wall(m, e.f, 0, e.length, -1.5, tower ? 14.26 : 13.34, granite, [
    ...holesAt(at, [upper]), ...holesAt(at.flatMap(u => [u - .565, u + .565]), [lower]),
  ], { frame, sill: trim, depth: .164, seed: e.i, glass: '#534d42' });
  if (!m.fine) return;
  for (const u of at) {
    m.slab(e.f, u - .226, u + .226, upper.y1 - .03, upper.y1 + .76, -.066, .165, trim, 'flrtu');
    m.slab(e.f, u - 1.13, u + 1.13, upper.y0 - .207, upper.y0, 0, .229, trim, 'flrtu');
  }
  if (tower) {
    for (const u of [.522, 1.67, 2.82, 3.97, 5.12, 6.02]) m.slab(e.f, u - .151, u + .151, 13.359, 14.24, -.05, .348, trim, 'flru');
  } else {
    for (const u of [4.26, 8.8]) {
      m.slab(e.f, u - .635, u + .635, .067, 10.594, 0, .15, granite, 'flr');
      m.slab(e.f, u - .742, u + .742, 10.41, 10.666, 0, .212, trim, 'flrtu');
      m.plate(e.f, [[u - .743, 10.664], [u, 11.317], [u + .743, 10.664]], [], .207, trim, { rim: .23 });
    }
  }
}

function roofEye(m, x, z, y, trim) {
  const f = face(x, z, 0, 1);
  const eye = (r, out) => Array.from({ length: 12 }, (_, i) => {
    const a = i * Math.PI / 6;
    return [r * Math.cos(a), y + r * Math.sin(a), out];
  });
  m.leaf(f, eye(.636, .04), '#292c2b', metal);
  if (!m.fine) {
    m.slab(f, -.49, .49, y - .49, y + .48, -4.18, -.013, trim, 'lrtu');
    return;
  }
  const rim = eye(.714, .119), inside = eye(.556, .148);
  for (let i = 0; i < 12; i++) {
    const j = (i + 1) % 12;
    m.sheet(f, [rim[i], rim[j], inside[j], inside[i]], trim);
    const back = p => [p[0], p[1], -4.18];
    m.sheet(f, [rim[i], rim[j], back(rim[j]), back(rim[i])], trim, [rim[i][0], rim[i][1] - y, 0]);
  }
  drum(m, x, z, .167, .031, y + .59, y + 1.06, trim, { sides: 7 });
}

export function wingRoof(m, granite, trim) {
  const top = [[.1, -36.8], [6.5, -36.6], [6.8, -38.6], [20.6, -39.3], [20.6, -50.69], [25.9, -50.8], [26.1, -58.2], [2.3, -58.3], [2.1, -43], [0, -41.3]];
  walls(m, top, 11.48, 13.34, granite, { skip: e => e.i === 0 || e.i === 2 });
  belt(m, top, 13.26, 13.53, .327, trim, e => e.i < 2 || e.i > 7);
  cover(m, top, 13.53, slate);
  hipRoof(m, 2.24, 25.98, -58.21, -38.88, 13.53, 5.42, lead, { over: .286, run: 8.63, material: patina });
  const tower = top.slice(0, 2).concat([[6.73, -42.49], [1.88, -42.52], [.08, -41.3]]);
  walls(m, tower, 13.23, 14.26, granite, { skip: e => e.i === 0 });
  belt(m, tower, 14.19, 14.58, .46, trim);
  cover(m, tower, 14.58, slate);
  // 네모난 모서리에서 안쪽으로 휘어 올라간 지붕.
  const levels = [[14.58, 3.536], [15.46, 2.114], [16.75, .963], [17.79, .387], [18.73, .141]];
  const steps = m.fine ? levels : [levels[0], levels[2], levels[4]];
  const x = 3.32, z = -39.66;
  for (let j = 1; j < steps.length; j++) {
    const [y, a] = steps[j - 1], [h, b] = steps[j];
    const rect = r => [x - r, x + r, z - r * .919, z + r * .919];
    m.block(rect(a), y, rect(b), h, m.finish('metal-roof', '#6f796a', .23, .29));
  }
  drum(m, x, z, .078, .034, 18.64, 21.8, null, { sides: 5, color: dark, material: metal });
  const edge = m.finish('metal-roof', '#30302d', .12, .24);
  for (const u of [12.18, 16.88]) roofEye(m, u, -42.34, 16.49, edge);
  if (m.fine) {
    for (const dx of [-2.69, 2.69]) drum(m, x + dx, -37.08, .359, .022, 14.46, 15.73, edge, { sides: 5 });
  }
}

export function towerRoof(m, x, z, trim) {
  drum(m, x, z, 4.55, 4.55, 14.91, 15.82, trim, { sides: 20, cap: false });
  if (m.fine) {
    const at = (r, j) => [x + r * Math.cos(j * Math.PI / 12), 15.82, z + r * Math.sin(j * Math.PI / 12)];
    for (let j = 0; j < 24; j++) sheet(m, [at(4.48, j), at(4.77, j), at(4.77, j + 1), at(4.48, j + 1)], dark, metal, [0, -1, 0]);
  }
  const levels = [[15.82, 4.77], [16.08, 4.77], [16.63, 3.47], [17.32, 2.96], [17.93, 2.76]];
  const profile = m.fine ? levels : [levels[0], levels[2], levels[4]];
  for (let i = 1; i < profile.length; i++) {
    const [y, a] = profile[i - 1], [h, b] = profile[i];
    drum(m, x, z, a, b, y, h, null, { sides: 24, color: lead, material: patina, cap: false });
  }
  dome(m, x, z, 2.76, 17.93, 2.78, '#444941', { sides: 28, rings: 7, material: patina });
  if (m.fine) {
    for (let i = 0; i < 14; i++) {
      const a = i * Math.PI / 7, outward = [Math.cos(a), 0, Math.sin(a)];
      const arc = (j, dy) => {
        const t = j / 5, rad = a + t * Math.PI / 7, y = 16.96 + .587 * (2 * t - 1) ** 2 + dy;
        const r = (y < 17.32 ? 3.47 - .51 * (y - 16.63) / .69 : 2.96 - .2 * (y - 17.32) / .61) + .041;
        return [x + r * Math.cos(rad), y, z + r * Math.sin(rad)];
      };
      for (let j = 0; j < 5; j++) sheet(m, [arc(j, 0), arc(j + 1, 0), arc(j + 1, .112), arc(j, .112)], '#222a23', patina, outward);
      const rib = (j, step) => {
        const t = j * Math.PI / 14, r = 2.782 * Math.cos(t);
        return [x + r * Math.cos(a + step), 17.93 + 2.801 * Math.sin(t), z + r * Math.sin(a + step)];
      };
      for (let j = 0; j < 6; j++) sheet(m, [rib(j, 0), rib(j, .026), rib(j + 1, .026), rib(j + 1, 0)], '#333a32', patina, outward);
    }
  }
  drum(m, x, z, .831, .712, 20.59, 21.66, null, { sides: 8, color: '#2e3528', material: metal });
  drum(m, x, z, 1.062, .115, 21.66, 22.77, null, { sides: 8, color: dark, material: metal });
  drum(m, x, z, .089, .021, 22.77, 24.8, null, { sides: 4, color: '#2b2f2d', material: metal });
}
