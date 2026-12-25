// 정본: [3D 에셋 생성·적층·조립](../../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 쌍탑 한 채. 기둥을 쌓고 정면, 옆면과 뒷면, 난간을 붙인다.
import { applied, circle, panelled } from '../gothic.js';
import { face, front } from '../mason.js';
import { levels, set } from './sizes.js';
import { towerCrown } from './tower-crown.js';
import { towerFront } from './tower-front.js';
import { towerSides } from './tower-sides.js';

export function tower(kit, s) {
  const { m, ashlar, rough, trim, stack } = kit;
  const X = (a, b) => s > 0 ? [a, b] : [-b, -a], o = s > 0 ? 'r' : 'l', i_ = s > 0 ? 'l' : 'r', outerX = i => 22.5 - set(i);
  const shaftA = i => [...X(20.35, outerX(i)), -3.7, -set(i)], shaftC = i => [...X(15.45, 16.95), -2.6, -set(i)], shaftD = i => [...X(6.75, 8.6), -3, -set(i)];
  stack(shaftA, levels, 'f' + o + i_ + 'b'); stack(shaftC, levels, 'flr'); stack(shaftD, levels, 'flr');
  // 여덟모 모서리 기둥.
  for (let i = 0; i < 7; i++) {
    const ring = (r, y) => circle(s * 18.65, -1.15 - set(i), r, 8, Math.PI / 8).map(([x, z]) => [x, y, z]), y0 = levels[i], y1 = levels[i + 1];
    const tube = (r0, a, r1, b, finish, eaves) => { const p = ring(r0, a), q = ring(r1, b); for (let k = 0; k < 8; k++) { const t = (k + 1) * Math.PI / 4; if (Math.sin(t) > -.1) m.poly([p[k], p[(k + 1) % 8], q[(k + 1) % 8], q[k]], finish, [Math.cos(t), .1, Math.sin(t)], { eaves }); } };
    tube(1.42, y0, 1.42, y1 - .42, ashlar, y1); if (m.fine) tube(1.58, y1 - .42, 1.58, y1 - .18, trim); tube(1.58, y1 - (m.fine ? .18 : .42), 1.3, y1 + .12, trim);
    if (m.fine) m.poly(ring(1.58, y1 - .42), trim, [0, -1, 0], { shade: .7 });
  }
  const fu = (a, b) => X(a, b); // 정면 좌표의 u는 모형의 x와 같다.
  for (let i = 0; i < 7; i++) {
    const y0 = levels[i], y1 = levels[i + 1], [a, b] = fu(15.6, 20.6), z = -.85 - set(i);
    m.slab(front, a, b, y0, y1, z - 1, z, rough, 'f');
    if (!m.fine) continue;
    const plain = i < 5;
    for (const [p, q, w] of [[20.35, outerX(i), -set(i)], [15.45, 16.95, -set(i)], [6.75, 8.6, -set(i)]]) {
      const [u0, u1] = fu(p, q), mid = (u0 + u1) / 2, half = (u1 - u0) / 2;
      if (plain) { panelled(m, front, u0 + .1, u1 - .1, y1 - .55, w, trim); continue; }
      // 위 두 층의 기둥에는 첨탑이 붙는다: 아래는 둘, 위는 하나.
      const hgt = y1 - y0;
      for (const k of [-1, 1]) applied(m, front, mid + k * half * .52, half * .4, y0 + .12, y0 + hgt * .27, y0 + hgt * .5, w, w + .55, trim);
      applied(m, front, mid, half * .62, y0 + hgt * .2, y0 + hgt * .64, y0 + hgt * .92, w, w + .34, trim);
    }
    const side = face(s * outerX(i), 0, s, 0), [u0, u1] = s > 0 ? [0.1 + set(i), 3.6] : [-3.6, -.1 - set(i)];
    if (plain) { const c = (u0 + u1) / 2; panelled(m, side, u0 + .1, c - .1, y1 - .55, 0, trim); panelled(m, side, c + .1, u1 - .1, y1 - .55, 0, trim); }
    else for (const c of [u0 + (u1 - u0) * .25, u0 + (u1 - u0) * .75]) { const h = y1 - y0; applied(m, side, c, .58, y0 + .12, y0 + h * .56, y0 + h * .88, 0, .42, trim); }
  }
  towerFront(kit, s, X); towerSides(kit, s, X, o, i_, outerX); towerCrown(kit, s, X, outerX);
}
