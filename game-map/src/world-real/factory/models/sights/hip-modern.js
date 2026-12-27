// 정본: [구 공업전습소 본관](../../../../../../design/landmarks/MODERN-CANON.md#구-공업전습소-본관)
// 몸채와 양 날개의 지붕면을 추녀선에서 직접 맞댄다. 뒤로 뻗은 날개는 z의 부호만 바꾼다.
import { painted, sheet } from './parts-modern.js';

/** 왼쪽 끝, 꺾이는 두 곳, 오른쪽 끝. 뒤, 안마당, 양 끝의 처마선. */
export function courtRoof(m, [a, b, c, d], [back, inner, left, right], y, rise, color, seam) {
  const sign = Math.sign(inner - back), half = Math.abs(inner - back) / 2;
  const tip = (x, z, gap = 0) => [x, y + rise * gap / half, z - sign * gap];
  const panel = (...p) => sheet(m, p, color, painted);
  const ridge = (s, t) => {
    if (m.fine) m.parts.bar(m.place(s), m.place(t), .095, seam, { sides: 5, ...painted });
  };
  const ends = [];
  for (const [u, v, front] of [[a, b, left], [d, c, right]]) {
    const r = Math.abs(v - u) / 2, x = (u + v) / 2;
    const start = tip(u, back), end = tip(u, front), lip = tip(v, front), corner = tip(v, inner);
    const main = tip(u + Math.sign(v - u) * half, inner, half);
    const joint = tip(x, inner, r), endRidge = tip(x, front, r);
    panel(start, main, joint);
    panel(start, joint, endRidge, end);
    panel(end, lip, endRidge);
    panel(lip, corner, joint, endRidge);
    ridge(start, main);
    ridge(main, joint);
    ridge(joint, endRidge);
    ridge(corner, joint);
    ridge(end, endRidge);
    ridge(lip, endRidge);
    ends.push({ start, main, corner, joint });
  }
  const [l, r] = ends;
  panel(l.start, r.start, r.main, l.main);
  panel(l.corner, r.corner, r.joint, r.main, l.main, l.joint);
  ridge(l.main, r.main);
}
