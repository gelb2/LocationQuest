// 정본: [3D 에셋 생성·적층·조립](../../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 가운데 칸 위의 다락과 박공, 그 뒤의 지붕.
import { mullions, opening, quatrefoil, stained, tracery } from '../gothic.js';
import { face, front } from '../mason.js';

export function gable(kit) {
  const { m, ashlar, rough, trim, carved, roofing, string, lancet, bay, hole } = kit;
  const z = -1.9, lights = [[-4.35], [-2.65], [0], [2.65], [4.35]].map(([u]) => [u, .58, 34.7, 36.1, .95]);
  bay(front, -6.8, 6.8, 34.1, 37.8, z, lights.map(([u, h, a, b, r]) => hole(u, h, a, b, r, .16, m.fine ? 4 : 2)), ashlar);
  for (const [u, h, a, b, r] of lights) lancet(front, u, h, a, b, r, z, { rows: 2, reveal: .35, seed: 80 + Math.round(u), pier: .16, foil: .27, n: m.fine ? 4 : 2, tones: 'sea' });
  string(front, -6.8, 6.8, 37.95, z, .35, .35);
  const rake = [[-5.9, 37.8], [5.9, 37.8], [5.9, 39.2], [0, 47.4], [-5.9, 39.2]], slim = m.fine ? 4 : 2;
  const blind = [[-2.75, .72, 38.4, 40.4, 1.2], [2.75, .72, 38.4, 40.4, 1.2], [0, .62, 38.4, 40.7, 1.2], [0, .42, 42.7, 43.9, .9]];
  m.plate(front, rake, [...blind.map(([u, h, a, b, r]) => opening(u, h, a, b, r, slim)), ...(m.fine ? [-4.5, 4.5].map(u => quatrefoil(u, 39.0, .66, 3)) : [])], z, ashlar, { depth: .4, eaves: 47 });
  m.slab(front, -5.6, 5.6, 38, 41.5, z - 1, z - .42, carved, 'f'); m.slab(front, -1, 1, 41.5, 45, z - 1, z - .42, carved, 'f');
  stained(m, front, opening(0, .62, 38.4, 40.7, 1.2, slim), z - .36, [-.62, 0, .62], [38.4, 39.2, 40, 40.8, 41.9], { tones: 'sea', seed: 88 });
  if (m.fine) for (const [u, h, a, b, r] of blind) { mullions(m, front, [u], a, b, [], u - h, u + h, z - .4, z - .16, .12, trim); tracery(m, front, u, h, b, r, { y: b - .1, finish: trim, w: z - .12, depth: .18, foil: h * .4, n: slim }); }
  // 박공의 기운 갓돌과 돌기.
  for (const s of [-1, 1]) {
    const dir = [5.9 / Math.hypot(5.9, 8.2), 8.2 / Math.hypot(5.9, 8.2)], nrm = [dir[1], dir[0]], p = (t, k) => [s * (5.9 - 5.9 * t + nrm[0] * k), 39.2 + 8.2 * t + nrm[1] * k];
    for (const [k0, k1, out] of [[-.55, -.25, .12], [-.25, .12, .34], [.12, .4, .2]]) {
      m.sheet(front, [[...p(0, k0), z + out], [...p(1, k0), z + out], [...p(1, k1), z + out], [...p(0, k1), z + out]], trim);
      m.sheet(front, [[...p(0, k1), z - .5], [...p(1, k1), z - .5], [...p(1, k1), z + out], [...p(0, k1), z + out]], trim, [s * nrm[0], nrm[1], 0]);
      m.sheet(front, [[...p(0, k0), z], [...p(1, k0), z], [...p(1, k0), z + out], [...p(0, k0), z + out]], trim, [-s * nrm[0], -nrm[1], 0]);
    }
    if (m.fine) for (let i = 1; i < 12; i++) { const t = i / 12, [u, y] = p(t, .4); m.spire([u, y - .05, z], .12, .42, carved, { crockets: 0 }); }
    const post = (u, half, y0, y1, tip, zz = z, d = .3) => { m.box(u - half, u + half, y0, y1, zz - half, zz + d + half * .6, ashlar, 'flrb'); m.box(u - half - .08, u + half + .08, y1 - .22, y1, zz - half - .08, zz + d + half * .6 + .08, trim, 'flrbu'); m.spire([u, y1, zz + d / 2], half * 1.05, tip - y1, carved, { crockets: 4 }); };
    post(s * 1.25, .36, 34.2, 47.2, 50.7); post(s * 3.75, .3, 42.0, 44.6, 47.3, z - .2); post(s * 6.15, .34, 34.2, 40.6, 43.6, z - .1);
    post(s * 2.6, .24, 43.4, 45.4, 47.4, z - 1.2);
  }
  m.box(-.9, .9, 44.8, 48.3, z - 1.5, z + .15, ashlar, 'flrb'); m.spire([0, 48.3, z - .7], 1.05, 4.2, carved, { crockets: 6, sides: 8, turn: Math.PI / 8 });
  if (m.fine) for (const [y, h] of [[45.2, .6], [46.1, .5], [47, .42]]) m.sheet(front, [[-h, y, z + .2], [h, y, z + .2], [0, y + h * 1.5, z + .2]], carved);
  // 박공 뒤의 가파른 지붕과 뒤 난간.
  for (const s of [-1, 1]) m.poly([[s * 6.9, 37.8, z - .5], [0, 47.0, z - .5], [0, 47.0, -11.3], [s * 6.9, 37.8, -11.3]], roofing, [s, 1, 0]);
  m.plate(face(0, -11.3, 0, -1), [[-6.9, 34], [6.9, 34], [6.9, 38.2], [0, 47.6], [-6.9, 38.2]], [], 0, rough, { rim: .4 });
}
