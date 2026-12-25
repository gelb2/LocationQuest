// 정본: [3D 에셋 생성·적층·조립](../../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 탑 꼭대기의 난간.
import { quatrefoil } from '../gothic.js';
import { face } from '../mason.js';
import { grow } from '../masonry.js';
import { set } from './sizes.js';

export function towerCrown(kit, s, X, outerX) {
  const U = z => s > 0 ? -z : z, V = z => s > 0 ? z : -z;
  const { m, ashlar, trim, paving } = kit;
  // 총안 난간: 모서리와 가운데의 높은 기둥 사이에 네잎 구멍을 뚫은 판.
  const top = 59.25, k = set(6), cap = (x0, x1, z0, z1, h) => { const r = [...X(x0, x1), z0, z1]; m.block(r, top, r, top + h - .3, ashlar, 'fblru'); m.block(grow(r, .17), top + h - .3, grow(r, .17), top + h, trim, 'fblrtu'); };
  cap(20.35, outerX(6), -3.1, -k, 3.1); cap(17.25, 20.05, -2.6 - k * .2, -k + .3, 3.45); cap(15.45, 16.95, -1.7, -k, 3.15); cap(6.75, 8.6, -2.6, -k, 3.15);
  cap(11.35, 12.65, -k - 1.1, -k - .05, 3.1); cap(19.55, 22.05, -13.6, -10.5, 3.6); cap(6.75, 8.6, -12.3, -10.5, 3.15); cap(11.35, 12.65, -12.3, -11.5, 3.1); cap(15.4, 16.9, -12.3, -11.5, 3.1);
  const pierced = (f, a, b) => {
    const c = (a + b) / 2, h = Math.min(.62, (b - a) * .22), L = top + 1.65, T = top + 2.55, holes = m.fine ? [quatrefoil(c, top + .5, .36, 3), quatrefoil((a + c - h) / 2 - .08, top + .5, .32, 3), quatrefoil((b + c + h) / 2 + .08, top + .5, .32, 3), quatrefoil((a + c - h) / 2 - .08, top + 1.22, .28, 2, 3, Math.PI / 2), quatrefoil((b + c + h) / 2 + .08, top + 1.22, .28, 2, 3, Math.PI / 2), [[c - .3, top + 1.15], [c + .3, top + 1.15], [c + .3, top + 1.75], [c, top + 2.3], [c - .3, top + 1.75]]] : [];
    m.plate(f, [[a, top - .1], [b, top - .1], [b, L], [c + h, L], [c + h, T], [c - h, T], [c - h, L], [a, L]], holes, 0, trim, { depth: .3, rim: .3, back: true });
  };
  const fr = face(0, -k - .35, 0, 1), ou = face(s * (outerX(6) - .6), 0, s, 0), inn = face(s * 7.2, 0, -s, 0);
  for (const [a, b] of [[8.6, 11.35], [12.65, 15.45]]) { const [p, q] = X(a, b); pierced(fr, p, q); const [p2, q2] = [-q, -p]; pierced(face(0, -11.8, 0, -1), p2, q2); }
  const cut = (f, map, a, b) => { const [p, q] = [map(a), map(b)].sort((x, y) => x - y); pierced(f, p, q); };
  cut(ou, U, -3.1, -6.8); cut(ou, U, -6.8, -10.5); cut(inn, V, -2.6, -6.5); cut(inn, V, -6.5, -10.5);
  const deck = [...X(7, outerX(6) - .4), -12, -k - .4];
  m.block(deck, 59, deck, 59.1, paving, 't');
}
