// 정본: [대한민국역사박물관](../../../../../../design/landmarks/MODERN-CANON.md#대한민국역사박물관)
// 광장 쪽 수평 띠는 꼭대기를 포함해 일곱 줄이다. 주 출입구 북쪽은 아래 네 층을 열어 둔다.
import { face, front } from '../mason.js';
import { wall } from './parts-modern.js';

function fins(m, f, a, b, y, top, every, depth, pale, edge) {
  if (!m.fine) return;
  const count = Math.round((b - a) / every);
  for (let j = 0; j <= count; j++) {
    const u = a + (b - a) * j / count;
    m.slab(f, u - .048, u + .048, y, top, -.022, depth, j % 2 ? pale : edge, 'flr');
  }
}

export function veil(m, pale, strip, glass) {
  const chalk = m.finish('panel', '#eceae2', .07, .13);
  const frost = m.finish('panel', '#faf6ee', .044, .079);
  const top = i => 6.641 + i * 3.319;
  const north = face(0, 0, -1, 0);
  const south = face(60.356, 0, 1, 0);
  // 각 층의 흰 유리와 수직 살을 따로 둬서 돌출된 금속 띠 아래로 그림자가 생긴다.
  for (let i = 0; i <= 6; i++) {
    const left = i < 2 ? 11.817 : -.49, y = top(i);
    m.box(left, 60.953, y - .116, y + .111, -24.03, .875, pale, 'fblrtu');
    if (m.fine) m.box(left + .062, 60.867, y - .241, y - .089, -23.995, .795, strip, 'fblru');
    if (i === 6) continue;
    const low = y + .08, high = top(i + 1) - .076;
    if (i === 5) {
      wall(m, front, 0, 60.354, low, high, frost,
        [{ u0: 13.22, u1: 47.61, y0: low + .077, y1: high - .04, bars: [35, 1] }],
        { depth: .257, frame: '#818b8d', glass: '#738893' });
      fins(m, front, 13.22, 47.61, low, high, .954, .623, pale, chalk);
      fins(m, front, .12, 13.08, low, high, .43, .308, pale, chalk);
      fins(m, front, 47.88, 60.31, low, high, .43, .308, pale, chalk);
    } else {
      const a = Math.max(0, left + .104);
      m.slab(front, a, 60.355, low, high, -.149, 0, frost, 'f');
      // 사진의 전광판 뒤에 가려지는 세 줄은 살을 만들지 않는다.
      fins(m, front, i > 1 ? 54.45 : a, 60.264, low, high, .488, .167, chalk, pale);
    }
    const x = i < 2 ? 11.92 : 0;
    const end = i < 2 ? face(x, 0, -1, 0) : north;
    m.slab(end, -23.77, 0, low, high, -.084, .016, frost, 'f');
    if (i < 2 || i === 5) fins(m, end, -23.61, -.1, low, high, .591, .197, pale, chalk);
    m.slab(south, .033, 23.86, low, high, -.081, .029, frost, 'f');
    fins(m, south, .132, 23.77, low, high, .627, .145, pale, chalk);
    const rear = face(60.355, -23.802, 0, -1);
    m.slab(rear, 0, 60.355 - x, low, high, -.17, .018, glass, 'f');
    if (i === 0) continue;
    const a = 8.4, b = 41.32;
    m.leaf(rear, [[a, low, .105], [b, low, .105], [b, high, .105], [a, high, .105]], '#24353e', { rough: .14, metal: .3, glow: -.07 });
    if (m.fine) for (let j = 0; j < 12; j++) {
      const u = a + (b - a) * j / 12;
      m.slab(rear, u, u + .073, low, high, .086, .183, strip, 'f');
    }
  }
}
