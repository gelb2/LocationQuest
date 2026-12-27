// 정본: [대한의원 본관](../../../../../../design/landmarks/MODERN-CANON.md#대한의원-본관)
// 본관과 동쪽 별관 사이의 뜰. 쐐기돌 세 개가 창 위의 벽돌 아치를 잡는다.
import { metal } from './parts-modern.js';

export function wedges(m, f, { u0, u1, y1, arch }, s) {
  if (!m.fine) return;
  const c = (u0 + u1) / 2;
  for (const d of [-1, 0, 1]) {
    const x = c + (u1 - u0) * d * .635, h = d ? y1 - arch : y1;
    const pts = [[x - .102, h - .047], [x + .102, h - .047], [x + .142 + d * .104, h + .352], [x - .142 + d * .104, h + .352]];
    m.plate(f, pts, [], .089, s.trim, { rim: .092 });
  }
}

export function cellar(m, f, left, right, vents, s) {
  if (!m.fine) return;
  const face = m.finish('brick', '#654438', .36, .6);
  m.slab(f, left, right, -1.57, .772, .17, .245, face, 'flr');
  m.slab(f, left, right, .751, .898, -.017, .307, s.trim, 'flrtu');
  for (const u of vents) {
    m.slab(f, u - .197, u + .197, -.12, .292, .24, .251, s.edge, 'f');
    m.slab(f, u - .26, u + .26, .292, .438, .229, .282, s.trim, 'flrtu');
    for (let i = -1; i <= 1; i++) m.bar(f, u + i * .103, .126, .266, [.017, .346, .013], '#47403c', metal);
  }
}
