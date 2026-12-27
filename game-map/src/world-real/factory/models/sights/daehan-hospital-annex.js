// 정본: [대한의원 본관](../../../../../../design/landmarks/MODERN-CANON.md#대한의원-본관)
import { Mason } from '../mason.js';
import { belt, cover, edges, hipRoof, metal, sheet } from './parts-modern.js';
import { annexSide } from './daehan-apertures-modern.js';

const eaves = 4.79, roof = '#69655f';
const outline = [[29.29, -19.52], [29.26, -10.71], [24.69, -10.6], [24.63, -6.96], [25.72, -5.81],
  [25.76, -1.21], [24.59, 0], [19.86, -.13], [18.78, -1.06], [18.7, -4.65], [16.23, -4.7],
  [16.18, -5.31], [9.82, -5.15], [9.78, -3.12], [3.74, -3.09], [3.6, -10.83], [.18, -10.83],
  [0, -18.59], [3.72, -18.6], [3.71, -19.29]];

// 낮은 복도가 별관과 본관의 돌 기단에 함께 닿는다. 동남쪽 끝은 두 모서리가 깎여 있다.
export function daehanHospitalAnnex(lib, place) {
  const m = new Mason(lib, place);
  const s = {
    edge: m.finish('metal-cassette', '#262320'), grey: m.finish('stone', '#abaca1'),
    brick: m.finish('brick', '#ac6047', .35, .47), trim: m.finish('stone', '#d4cbb9', .27, .38),
    curb: m.finish('stone-large', '#9c9284', .41, .45), copper: m.finish('metal-cassette', '#554a40', .41, .43),
  };
  for (const edge of edges(outline)) annexSide(m, edge, s);
  m.box(-.29, .55, -1.59, 4.69, -18.53, -10.91, s.brick, 'fbt');
  cover(m, outline, eaves, roof);
  belt(m, outline, -1.575, .827, .21, s.curb);
  const raised = e => e.i >= 3 && e.i <= 8 || e.i === 13;
  belt(m, outline, 4.58, eaves, .267, s.copper, raised);
  // 평면에서 잰 용마루의 양 끝이 벽 중앙에서 동쪽으로 치우친다.
  const a = [12.44, 9.18, -12.235], b = [18.03, 9.18, -12.235];
  for (const [z, side] of [[-19.73, -1], [-4.74, 1]]) {
    sheet(m, [[3.38, eaves, z], [24.96, eaves, z], b, a], roof, metal, [0, 1, side]);
  }
  for (const [x, tip, side] of [[3.38, a, -1], [24.96, b, 1]]) {
    sheet(m, [[x, eaves, -19.73], [x, eaves, -4.74], tip], roof, metal, [side, 1, 0]);
  }
  hipRoof(m, -.25, 8.41, -18.59, -10.82, eaves, 1.3, roof, { over: .2, material: metal, run: 1.72 });
  hipRoof(m, 19.81, 29.29, -19.52, -10.61, eaves, 1.91, roof, { over: .24, material: metal, run: 3.21 });
  hipRoof(m, 3.72, 9.78, -13.93, -3.1, eaves, 1.48, roof, { over: .25, material: metal, run: 3.24 });
  const chamfer = [...outline.slice(3, 10), [18.64, -6.91]];
  const tip = [22.23, 8.8, -3.56];
  for (const { f, i, length, nx, nz } of edges(chamfer)) {
    if (i >= 6) m.slab(f, 0, length, 4.59, 7.18, -.1, 0, s.brick, 'f');
    const a = chamfer[i], b = chamfer[(i + 1) % chamfer.length];
    const p = ([x, z]) => [x, 7.18, z];
    sheet(m, [p(a), p(b), tip], roof, metal, [nx, 1, nz]);
    if (m.fine) m.parts.bar(m.place(p(a)), m.place(tip), .057, '#45403a', { ...metal, sides: 4 });
  }
  belt(m, chamfer, 6.993, 7.18, .307, s.copper);
  if (!m.fine) return m.build('daehan-hospital-annex');
  belt(m, outline, 4.29, 4.39, .118, s.trim, raised);
  const seam = (a, b, size = .026) => m.parts.bar(m.place(a), m.place(b), size, '#453f38', { ...metal, sides: 4 });
  seam(a, b, .071);
  for (const [z, sign] of [[-19.73, 1], [-4.74, -1]]) {
    for (const [x, peak] of [[3.38, a], [24.96, b]]) seam([x, eaves, z], peak, .061);
    for (let i = 0; i < 32; i++) {
      const x = 3.64 + .681 * i, d = Math.min((x - 3.38) / 9.06, (24.96 - x) / 6.93, 1);
      seam([x, 4.8, z], [x, 4.8 + 4.39 * d, z + sign * 7.495 * d]);
    }
  }
  return m.build('daehan-hospital-annex');
}
