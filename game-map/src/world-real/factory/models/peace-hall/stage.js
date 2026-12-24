// 정본: [3D 에셋 생성·적층·조립](../../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
import { quatrefoil } from '../gothic.js';
import { face } from '../mason.js';
import { foot } from './sizes.js';

/** 무대 양옆의 박공 지붕 덩어리. 지붕마루는 동서 방향이다. 항공 사진의 자리: 서쪽 x -34.7~-21, z -63.6~-76, 동쪽 x 21.3~33.6, z -62.8~-75. */
export function stage(kit, s) {
  const { m, ashlar, rough, trim, carved, dark, roofing, stack, string, lancet, bay, hole } = kit;
  const [x0, x1, z0, z1] = s < 0 ? [21, 34.3, -76, -63.6] : [21.3, 33.6, -75, -62.9], X = (a, b) => s > 0 ? [a, b] : [-b, -a], o = s > 0 ? 'r' : 'l', eave = 34.2, ridge = 41.6, zm = (z0 + z1) / 2;
  const ys = [foot, 8.2, 14.1, 21.6, 28.9, eave], fr = face(0, z1, 0, 1), bk = face(0, z0, 0, -1), out = face(s * x1, 0, s, 0), U = z => s > 0 ? -z : z, [p, q] = X(x0, x1), [v0, v1] = [U(z1), U(z0)].sort((a, b) => a - b), vm = (v0 + v1) / 2;
  for (let i = 0; i < ys.length - 1; i++) {
    bay(fr, p, q, ys[i], ys[i + 1], 0, []); bay(bk, -q, -p, ys[i], ys[i + 1], 0, []); if (i !== 3) bay(out, v0, v1, ys[i], ys[i + 1], 0, []);
    for (const [f, a, b] of [[fr, p, q], [bk, -q, -p], [out, v0, v1]]) string(f, a, b, ys[i + 1] + .1, 0, .28);
  }
  // 박공 벽: 세 쪽 창, 장식 박공, 모서리 기둥과 뿔.
  const three = [-2.6, 0, 2.6].map(k => vm + k);
  bay(out, v0, v1, 21.6, 28.9, 0, three.map(u => hole(u, .8, 22.6, 25.6, 1.6, .3)));
  for (const u of three) lancet(out, u, .8, 22.6, 25.6, 1.6, 0, { rows: 3, plain: true, tones: 'aisle', seed: 300 + Math.round(u), pier: .3 });
  const peak = [[v0, eave], [v1, eave], [vm, ridge + .9]], holes = m.fine ? [quatrefoil(vm, 36.4, 1.15, 3), quatrefoil(vm - 2.5, 34.9, .7, 3, 3, Math.PI / 2), quatrefoil(vm + 2.5, 34.9, .7, 3, 3, Math.PI / 2), quatrefoil(vm, 38.6, .45, 2, 3, Math.PI / 2)] : [];
  m.plate(out, peak, holes, .1, trim, { depth: .3, rim: .5, back: true }); m.plate(out, [[v0, eave], [v1, eave], [vm, ridge]], [], -.22, rough);
  const inn = face(s * x0, 0, -s, 0); m.plate(inn, [[-v1, 29], [-v0, 29], [-v0, eave], [-vm, ridge + .9], [-v1, eave]], [], 0, rough, { rim: .5, back: true });
  for (const x of [x0, x1]) m.spire([s * (x === x0 ? x + .2 : x - .1), ridge + .8, zm], .42, 2, carved, { crockets: 2 });
  for (const t of [z1, z0]) m.poly([[s * x0, eave + .3, t], [s * x1, eave + .3, t], [s * x1, ridge, zm], [s * x0, ridge, zm]], roofing, [0, 1, Math.sign(t - zm)], { eaves: ridge });
  for (const [x, z] of [[x1, z1], [x1, z0], [x0 + .6, z1]]) {
    stack(i => [...X(x - 1.5, x + .7 - .12 * i), z - (z === z0 ? .7 : 1.4), z + (z === z0 ? 1.4 : .7) - .1 * i], ys, 'fblr');
    for (const k of x === x1 ? [-1.1, .1] : [-.7]) { m.box(s * (x + k) - .4, s * (x + k) + .4, eave, 36.6, z - .4, z + .4, ashlar, 'fblr'); m.spire([s * (x + k), 36.6, z], .4, 2.2, carved, { crockets: 2 }); }
  }
  // 앞뒤 처마 위 난간.
  for (const f of [fr, bk]) { const [a, b] = f === fr ? [p, q] : [-q, -p]; m.slab(f, a, b, eave, eave + .9, -.35, -.05, trim, 'ft'); }
  // 바깥으로 내민 여러모 벽. 항공 사진에서 서쪽에 보인다.
  if (s < 0) {
    const bow = [[v0 + 2.2, 0], [v0 + 3.8, 1.9], [v1 - 3.8, 1.9], [v1 - 2.2, 0]], y1 = 20.6;
    for (let i = 1; i < bow.length; i++) { const [a, aw] = bow[i - 1], [b, bw] = bow[i]; for (const [l, h] of [[foot, 8.2], [8.2, 14.1], [14.1, y1]]) { m.sheet(out, [[a, l, aw], [b, l, bw], [b, h, bw], [a, h, aw]], ashlar, [(aw - bw) * .5, 0, 1], { eaves: h }); m.sheet(out, [[a, h - .35, aw + .2], [b, h - .35, bw + .2], [b, h + .05, bw], [a, h + .05, aw]], trim, [(aw - bw) * .3, .3, 1]); } }
    m.sheet(out, bow.map(([a, d]) => [a, y1, d]), trim, [0, 1, 0]);
    for (const u of [vm - 1.1, vm + 1.1]) m.slab(out, u - .35, u + .35, .5, 17.5, 1.9, 1.93, dark, 'f');
  }
}
