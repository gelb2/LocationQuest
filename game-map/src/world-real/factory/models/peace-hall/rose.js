// 정본: [3D 에셋 생성·적층·조립](../../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
import { circle, quatrefoil } from '../gothic.js';
import { front } from '../mason.js';

/** 장미창: 테두리 고리, 꽃잎 살, 안쪽 고리와 살, 가운데 네잎. */
export function rose(kit, u, y, R, w, petals, size) {
  const { m, carved } = kit;
  const big = size === 'great', seg = big ? 40 : 20, ring = (a, b, out) => { const p = [...circle(u, y, a, seg), [u + a, y]], q = [...circle(u, y, b, seg), [u + b, y]]; m.band(front, p, w + out, q, w + out, carved); m.edge(front, q, w + out, w - .12, carved, false, true); };
  ring(R, R * .87, .06); ring(R * .56, R * .48, .05); if (big) ring(R * .22, R * .15, .05);
  const spoke = (r0, r1, count, half, turn) => { for (let i = 0; i < count; i++) { const a = turn + i * 2 * Math.PI / count, c = Math.cos(a), s = Math.sin(a), at = (r, k) => [u + c * r - s * k, y + s * r + c * k, w + .03]; m.sheet(front, [at(r0, -half), at(r1, -half), at(r1, half), at(r0, half)], carved); } };
  spoke(R * .56, R * .87, petals, R * .022, 0); spoke(R * (big ? .22 : .08), R * .48, big ? 16 : 8, R * .025, .1);
  // 꽃잎 머리의 둥근 장식: 살 사이마다 바깥 고리에서 안으로 나온 삼각 돌기.
  for (let i = 0; i < petals; i++) for (const k of [0, 1]) {
    const a = (i + k) * 2 * Math.PI / petals, b = (i + .5) * 2 * Math.PI / petals, at = (r, t) => [u + Math.cos(t) * r, y + Math.sin(t) * r, w + .04];
    m.sheet(front, [at(R * .88, a), at(R * .88, b), at(R * .72, a)], carved);
  }
  // 장미 뒤의 어두운 황록 유리.
  const disc = circle(u, y, R, seg), tone = ['#5c5a34', '#4a5236', '#6d6638', '#40493a'];
  disc.forEach((p, i) => { const q = disc[(i + 1) % seg]; m.leaf(front, [[u, y, w - .13], [...p, w - .13], [...q, w - .13]], tone[i % 4], { rough: .2, metal: .15, glow: .5 }); });
  if (big) m.plate(front, circle(u, y, R * .17, 12), [quatrefoil(u, y, R * .12, 2)], w + .07, carved);
}
