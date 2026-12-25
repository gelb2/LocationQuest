// 정본: [3D 에셋 생성·적층·조립](../../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
import { face } from '../mason.js';
import { podium, foot } from './sizes.js';

/** 문 앞 기단과 계단, 양쪽 청동 군상의 받침과 난간. 항공 사진과 5872567a에서 쟀다. */
export function terrace(kit) {
  const { m, ashlar, trim, carved, paving, treads, rail } = kit;
  // 정면 폭 전체의 낮은 계단. 땅이 앞으로 기울어 아래 단은 땅속까지 이어 둔다.
  const L = 5.2, half = 23.4, rise = podium / 12, count = 26, zAt = i => L + i * .36 + (i > 6 ? 1.4 : 0) + (i > 14 ? 1.4 : 0);
  m.box(-half, half, foot, 0, -2, L, paving, 'lrt', { eaves: 0 });
  for (let i = 1; i <= count; i++) {
    const y = -rise * i, z0 = zAt(i - 1), z1 = zAt(i);
    m.slab(face(0, z0, 0, 1), -half, half, y, y + rise, 0, 0, treads, 'f', { shade: .6 }); m.poly([[-half, y, z0], [half, y, z0], [half, y, z1], [-half, y, z1]], treads, [0, 1, 0]);
    if (m.fine) m.slab(face(0, z0, 0, 1), -half, half, y + rise - .045, y + rise, 0, .02, carved, 'f', { eaves: null });
    for (const s of [-1, 1]) m.slab(face(s * half, 0, s, 0), s > 0 ? -z1 : z0, s > 0 ? -z0 : z1, foot, y, 0, 0, treads, 'f');
  }
  for (const s of [-1, 1]) {
    const X = (a, b) => s > 0 ? [a, b] : [-b, -a], px = s * 17.1, pz = L + 1.1;
    m.box(...X(15.9, 18.3), foot, 0, L, L + 2.2, ashlar, 'flrt');
    if (!m.fine) continue;
    // 청동 군상 받침과 세 사람.
    m.box(px - .95, px + .95, 0, 1.3, pz - .8, pz + .8, ashlar, 'fblr'); m.box(px - 1.08, px + 1.08, 1.3, 1.5, pz - .93, pz + .93, trim, 'fblrtu'); m.box(px - 1.08, px + 1.08, 0, .2, pz - .93, pz + .93, trim, 'fblrt');
    const bronze = { rough: .42, metal: .75 }, tone = '#5d4530', at = (x, y, z) => m.place([px + x, 1.5 + y, pz + z]);
    for (const [x, z, k, arm] of [[0, 0, 1.12, 1], [-.62, .3, .92, 0], [.62, .25, .9, -1]]) {
      const q = (a, b, c) => at(x + a * k, b * k, z + c * k);
      for (const t of [-1, 1]) m.parts.bar(q(t * .13, 0, t * .08), q(t * .1, .95, 0), .1 * k, tone, { end: .13 * k, sides: 7, ...bronze });
      m.parts.bar(q(0, .88, 0), q(0, 1.45, .03), .19 * k, tone, { end: .25 * k, sides: 9, ...bronze }); m.parts.ball([.24 * k, .3 * k, .26 * k], q(0, 1.75, .05), tone, bronze);
      m.parts.bar(q(-.24, 1.4, 0), q(-.45, arm > 0 ? 2.05 : 1.0, .2), .075 * k, tone, { sides: 6, ...bronze }); m.parts.bar(q(.24, 1.4, 0), q(.5, arm < 0 ? 1.95 : 1.05, .22), .075 * k, tone, { sides: 6, ...bronze });
      m.parts.bar(q(0, .95, -.12), q(.05, .25, -.3), .24 * k, tone, { end: .1 * k, sides: 7, ...bronze });
    }
    const post = (x, z, y) => { m.box(x - .32, x + .32, y - 2.4, y + 1.15, z - .32, z + .32, ashlar, 'fblr'); m.box(x - .42, x + .42, y + 1.15, y + 1.35, z - .42, z + .42, trim, 'fblrtu'); };
    const top = [s * 18.5, L + .2], low = [s * 18.5, zAt(12)], out = [s * 23, L + .1];
    rail(top, low, 0, -podium); if (s > 0) rail(top, out, 0, 0); else rail(out, top, 0, 0); post(...top, 0); post(...low, -podium); post(...out, 0);
  }
}
