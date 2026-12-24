// 정본: [3D 에셋 생성·적층·조립](../../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 탑의 옆면과 뒷면.
import { face } from '../mason.js';
import { foot, levels, set } from './sizes.js';

export function towerSides(kit, s, X, o, i_, outerX) {
  const { m, ashlar, stack, string, lancet, bay, hole } = kit;
  // 바깥 옆면: 좁은 창이 있는 물러난 벽과 뒤 모서리 탑.
  const side = face(s * 19.9, 0, s, 0), U = z => s > 0 ? -z : z, [c0, c1] = [U(-3.6), U(-10.5)].sort((a, b) => a - b), cu = (c0 + c1) / 2;
  const openings = [[8.2, .3, 4.2, 1.1], [19.5, 9.4, 15.6, 1.3], [34.1, 20.9, 26.3, 1.3], [46.3, 35.4, 42.6, 1.5], [59.2, 47.6, 54.4, 1.5]];
  let low = foot;
  for (const [top, y0, spring, rise] of openings) {
    bay(side, c0, c1, low, top, 0, [hole(cu, 1.0, y0, spring, rise, .36)]);
    lancet(side, cu, 1.0, y0, spring, rise, 0, { rows: 6, plain: true, tones: 'aisle', seed: Math.round(y0 * 3) + s, pier: .36, reveal: .45, split: [2, 3] });
    string(side, c0, c1, top + .1, 0, .2); low = top;
  }
  stack(i => [...X(19.6, 22.75 - set(i) * .5), -13.6, -10.4], levels, 'fb' + o);
  // 안쪽 옆면(가운데 박공 위)과 뒷면.
  const inner = face(s * 7.1, 0, -s, 0), V = z => s > 0 ? z : -z, back = face(0, -12.1, 0, -1);
  for (const [yb, yt, y0, spring] of [[34.1, 46.3, 35.2, 42.4], [46.3, 59.2, 47.4, 54.3]]) {
    const [i0, i1] = [V(-2.9), V(-10.6)].sort((a, b) => a - b), q = [i0 + (i1 - i0) * .27, i0 + (i1 - i0) * .73];
    bay(inner, i0, i1, yb, yt, 0, q.map(c => hole(c, .7, y0, spring, 1.5, .32)));
    for (const c of q) lancet(inner, c, .7, y0, spring, 1.5, 0, { rows: 5, seed: Math.round(c * 5 + y0), pier: .32, plain: yb < 40 });
    const mid = (i0 + i1) / 2; m.slab(inner, mid - .45, mid + .45, yb, yt, 0, .4, ashlar, 'flr');
    string(inner, i0, i1, yt + .1, 0, .3);
    const [k0, k1] = X(8.6, 19.6).map(x => -x).sort((a, b) => a - b), r = [k0 + (k1 - k0) * .3, k0 + (k1 - k0) * .7];
    bay(back, k0, k1, yb, yt, 0, yb > 40 ? r.map(c => hole(c, .86, y0, spring, 1.7, .34)) : []);
    if (yb > 40) for (const c of r) lancet(back, c, .86, y0, spring, 1.7, 0, { rows: 5, seed: Math.round(c * 3 + y0), plain: true, tones: 'shade' });
    string(back, k0, k1, yt + .1, 0, .3);
  }
  stack(i => [...X(6.75, 8.6), -12.3, -10.5], levels, 'fb' + i_ + o, ashlar, 5);
}
