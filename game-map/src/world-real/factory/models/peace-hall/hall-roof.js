// 정본: [3D 에셋 생성·적층·조립](../../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 객석 지붕과 어긋난 무대 뒷벽.
import { face } from '../mason.js';
import { foot, wingLevels } from './sizes.js';

export function hallRoof(kit) {
  const { m, ashlar, rough, carved, roofing, string, bay, blindWindow } = kit;
  const ridge = 36.6, eave = 31.2, half = 24, far = -63.5;
  for (const s of [-1, 1]) m.poly([[s * half, eave, -12.2], [0, ridge, -12.2], [0, ridge, far], [s * half, eave, far]], roofing, [s, 1, 0], { eaves: ridge });
  for (const s of [-1, 1]) m.plate(face(0, -12.2, 0, 1), s > 0 ? [[6.8, 29], [24, 29], [24, eave], [6.8, ridge - 1.5]] : [[-24, 29], [-6.8, 29], [-6.8, ridge - 1.5], [-24, eave]], [], 0, rough);

  // ---- 무대 쪽 ----
  const west = -75.4, east = -81.0, back = x => west + (east - west) * (x + 21) / 42.5, low = 32;
  m.poly([[-half, eave, far], [0, ridge, far], [21.5, low, back(21.5)], [-21, low, back(-21)]], roofing, [0, 1, -.2]);
  m.poly([[0, ridge, far], [half, eave, far], [21.5, low, back(21.5)]], roofing, [0, 1, -.2]);
  {
    const dx = 42.5, dz = east - west, L = Math.hypot(dx, dz), f = face(.25, back(.25), dz / L, -dx / L);
    const a = -L / 2, count = 7, p = L / count;
    for (let i = 0; i < 4; i++) bay(f, a, -a, wingLevels[i], wingLevels[i + 1], 0, []);
    bay(f, a, -a, 28.9, 32.6, 0, []); for (const y of [...wingLevels.slice(1), 32.7]) string(f, a, -a, y, 0, .3);
    for (let i = 0; i <= count; i++) {
      const u = a + p * i;
      for (let k = 0; k < 4; k++) m.slab(f, u - .7, u + .7, wingLevels[k], wingLevels[k + 1], 0, 1 - k * .18, ashlar, 'flrt');
      m.slab(f, u - .5, u + .5, 28.9, 33.8, -.4, .35, ashlar, 'flrt'); const c = m.on(f, u, 33.8, 0); m.spire(c, .42, 1.6, carved, { crockets: 2 });
      if (i < count) for (const [y0, sp] of [[9.6, 15.8], [20.7, 25.6]]) blindWindow(f, u + p / 2, 1, y0, sp, 1.6);
    }
  }
  // 어긋난 뒷벽의 옆면.
  m.box(21.4, 21.5, foot, 32.6, east, -74.9, rough, 'r'); m.box(-21, -20.9, foot, 32.6, west - .2, west + .4, rough, 'l');
}
