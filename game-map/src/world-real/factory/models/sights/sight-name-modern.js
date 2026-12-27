// 정본: [낙원상가](../../../../../../design/landmarks/MODERN-CANON.md#낙원상가)
// 실제 간판의 한글과 영문 대문자. 가운데를 먼저 잡고 자간을 반영해 글자의 왼쪽 위아래를 맞춘다.
import { letters } from '../letters.js';
import { metal } from './parts-modern.js';

export function label(m, f, words, centre, y, out, size, color, gap = .13, thick = .118, finish = metal) {
  if (!m.fine) return;
  const width = [...words].reduce((w, ch) => w + size * (gap + (ch === ' ' ? .4 : ch < '가' ? .72 : 1)), 0);
  const x = centre - (width - size * (gap + .1)) * .5;
  letters(m, f, words, x, y, out, size, color, { gap, thick, finish });
}
